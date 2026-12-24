import { browser, lastMail, ORIGIN, signIn } from './setup.ts'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { eq } from 'drizzle-orm'
import { db, pool, schema } from '../../db/client.ts'
import { getViewer } from '../../lib/access.ts'
import { GET as list } from '../../app/api/orders/route.ts'
import { GET as values } from '../../app/api/orders/values/route.ts'
import { POST as exportRows } from '../../app/api/orders/export/route.ts'
import { POST as importRows } from '../../app/api/orders/import/route.ts'
import { PATCH as save } from '../../app/api/orders/[id]/route.ts'

after(() => pool.end())

type Client = ReturnType<typeof browser>
const patch = (client: Client, id: number, body: unknown) =>
  save(client.request(`/api/orders/${id}`, { method: 'PATCH', body }), { params: Promise.resolve({ id: String(id) }) })
const order = async (number: string) => (await db.select().from(schema.orders).where(eq(schema.orders.number, number)))[0]
const draft = { customer: 'New Name', email: 'new@example.com', city: '', status: 'paid', amount: 12.5, placedOn: '2026-03-01', note: '' }
const record = (number: string, extra = {}) => ({ ...draft, note: undefined, number, ...extra })
const rowsPath = '/api/orders?start=0&count=5'

test('without a session every route answers 401', async () => {
  const nobody = browser()
  assert.equal((await list(nobody.request(rowsPath))).status, 401)
  assert.equal((await values(nobody.request('/api/orders/values?field=city'))).status, 401)
  assert.equal((await exportRows(nobody.request('/api/orders/export', { method: 'POST', body: {} }))).status, 401)
  assert.equal((await importRows(nobody.request('/api/orders/import', { method: 'POST', body: {} }))).status, 401)
  assert.equal((await patch(nobody, 1, draft)).status, 401)
})

test('a wrong password signs nobody in, and an unknown address answers the same', async () => {
  const client = browser()
  const wrong = await client.auth('sign-in/email', { email: 'admin@example.com', password: 'not-the-password' })
  const unknown = await client.auth('sign-in/email', { email: 'nobody@example.com', password: 'not-the-password' })
  assert.deepEqual([wrong.status, unknown.status], [401, 401])
  assert.deepEqual(await wrong.json(), await unknown.json())
  assert.equal(client.cookies.size, 0)
})

test('nobody can create an account or an organization uninvited', async () => {
  const client = browser()
  assert.equal((await client.auth('sign-up/email', { email: 'x@example.com', password: 'long-enough-password', name: 'X' })).ok, false)
  await client.auth('email-otp/send-verification-otp', { email: 'x@example.com', type: 'sign-in' })
  assert.equal(await lastMail('x@example.com'), undefined, 'a stranger gets no mail')
  assert.equal((await db.select().from(schema.user).where(eq(schema.user.email, 'x@example.com'))).length, 0)
  const admin = await signIn('admin@example.com')
  assert.equal((await admin.auth('organization/create', { name: 'Mine', slug: 'mine' })).status, 403)
})

test('an organization never sees, finds or changes the orders of another', async () => {
  const south = await signIn('other@example.com')
  const result = await (await list(south.request(rowsPath))).json()
  assert.equal(result.total, 50)
  assert.ok(result.rows.every(({ number }: { number: string }) => number.startsWith('S-')))
  const north = await order('N-000001')
  assert.equal((await patch(south, north.id, { ...draft, version: 1 })).status, 404)
  const exported = await exportRows(south.request('/api/orders/export', { method: 'POST', body: { scope: 'selected', selectedKeys: [String(north.id)] } }))
  assert.deepEqual(await exported.json(), { rows: [] })
  // An order number belongs to its organization: the same one elsewhere is no conflict, and not revealed.
  const imported = await importRows(south.request('/api/orders/import', { method: 'POST', body: { records: [record('N-000001')] } }))
  assert.deepEqual(await imported.json(), { imported: 1, rejected: [] })
  // Naming another organization as the active one is refused too.
  assert.equal((await south.auth('organization/set-active', { organizationId: 'org-north' })).ok, false)
  assert.notEqual((await getViewer(south.request('/').headers))?.organizationId, 'org-north')
})

test('a member works with orders, and the server refuses the rest whatever the page shows', async () => {
  const member = await signIn('member@example.com')
  const target = await order('N-000010')
  assert.equal((await list(member.request(rowsPath))).status, 200)
  assert.equal((await patch(member, target.id, { ...draft, version: target.version })).status, 200)
  assert.equal((await importRows(member.request('/api/orders/import', { method: 'POST', body: { records: [record('M-1')] } }))).status, 403)
  assert.equal((await member.auth('organization/invite-member', { email: 'friend@example.com', role: 'admin', organizationId: 'org-north' })).status, 403)
  assert.equal((await member.auth('organization/update-member-role', { memberId: 'member-user-max', role: 'admin', organizationId: 'org-north' })).status, 403)
  assert.equal((await member.auth('organization/remove-member', { memberIdOrEmail: 'member-user-ada', organizationId: 'org-north' })).ok, false)
})

test('a change of role counts from the next request', async () => {
  const member = await signIn('member@example.com')
  const setRole = (role: string) => db.update(schema.member).set({ role }).where(eq(schema.member.id, 'member-user-max'))
  const attempt = async () => (await importRows(member.request('/api/orders/import', { method: 'POST', body: { records: [{}] } }))).status
  assert.equal(await attempt(), 403)
  await setRole('admin')
  assert.equal(await attempt(), 200)
  await setRole('constructor')
  assert.equal(await attempt(), 403)
  await setRole('member')
})

test('a change from another site is refused, signed in or not', async () => {
  const admin = await signIn('admin@example.com')
  for (const origin of ['https://evil.example', 'http://sub.localhost:3000', 'null']) {
    const request = admin.request('/api/orders/import', { method: 'POST', body: { records: [record('E-1')] }, headers: { origin } })
    assert.equal((await importRows(request)).status, 403, origin)
  }
  const bare = new Request(`${ORIGIN}/api/orders/import`, { method: 'POST', body: '{}', headers: { cookie: admin.request('/').headers.get('cookie')! } })
  assert.equal((await importRows(bare)).status, 403)
})

test('the second of two saves from the same version gets the first one back', async () => {
  const admin = await signIn('admin@example.com')
  const { id, version } = await order('N-000020')
  const results = await Promise.all(['First', 'Second'].map((customer) => patch(admin, id, { ...draft, customer, version })))
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409])
  const bodies = await Promise.all(results.map((response) => response.json()))
  const winner = bodies.find(({ customer }) => customer)
  const conflict = bodies.find(({ current }) => current)
  assert.deepEqual(conflict.current, winner)
  assert.equal(winner.version, version + 1)
  assert.equal(winner.city, null)
})

test('values that are not valid come back by field', async () => {
  const admin = await signIn('admin@example.com')
  const { id, version } = await order('N-000021')
  const response = await patch(admin, id, { ...draft, version, customer: ' ', email: 'x', amount: 1.234, placedOn: '2026-02-30', status: 'gone' })
  assert.equal(response.status, 422)
  assert.deepEqual((await response.json()).errors, {
    customer: 'Required',
    email: 'Enter an email address',
    amount: 'At most 2 decimals',
    placedOn: 'Enter a date',
    status: 'Choose a status',
  })
  // Nothing the form does not offer can be written through it.
  const sneaky = await patch(admin, id, { ...draft, version, organizationId: 'org-south', number: 'HACK' })
  assert.equal(sneaky.status, 200)
  assert.deepEqual([(await order('N-000021')).organizationId, (await order('N-000021')).id], ['org-north', id])
  assert.equal((await patch(admin, 2 ** 40, { ...draft, version })).status, 404)
})

test('an import saves the good records and reports each of the others', async () => {
  const admin = await signIn('admin@example.com')
  const records = [
    record('I-1'),
    record('I-2', { amount: '-3', email: '' }),
    record('I-1'),
    record('N-000001'),
    record('I-3', { amount: 19.900000000000002 }),
    record('I-4', { amount: ' ' }),
    'nonsense',
  ]
  const response = await importRows(admin.request('/api/orders/import', { method: 'POST', body: { records } }))
  const { imported, rejected } = await response.json()
  assert.equal(imported, 2)
  assert.deepEqual(rejected.slice(0, 5), [
    { row: 1, field: 'email', message: 'Enter an email address' },
    { row: 1, field: 'amount', message: 'Cannot be negative' },
    { row: 2, field: 'number', message: 'Twice in the file' },
    { row: 3, field: 'number', message: 'Already exists' },
    { row: 5, field: 'amount', message: 'Enter an amount' },
  ])
  assert.deepEqual([rejected.at(-1).row, rejected.at(-1).field], [6, ''])
  assert.equal((await order('I-3')).amount, 19.9)
  const many = await importRows(admin.request('/api/orders/import', { method: 'POST', body: { records: Array(5001).fill({}) } }))
  assert.equal(many.status, 422)
  const huge = await importRows(admin.request('/api/orders/import', { method: 'POST', body: `{"records":["${'x'.repeat(5_100_000)}"]}` }))
  assert.equal(huge.status, 413)
})

test('an invited person proves their address, joins with their role, and the invitation is spent', async () => {
  const admin = await signIn('admin@example.com')
  assert.equal((await admin.auth('organization/invite-member', { email: 'Zoe@Example.com', role: 'member', organizationId: 'org-north' })).status, 200)
  const invitation = (await lastMail('zoe@example.com')).body.match(/\/invite\/(\S+)/)![1]
  // Someone else who is signed in cannot use it.
  assert.equal((await (await signIn('other@example.com')).auth('organization/accept-invitation', { invitationId: invitation })).ok, false)
  const zoe = browser()
  await zoe.auth('email-otp/send-verification-otp', { email: 'zoe@example.com', type: 'sign-in' })
  const code = (await lastMail('zoe@example.com')).body.slice(0, 6)
  assert.equal((await zoe.auth('sign-in/email-otp', { email: 'zoe@example.com', otp: code })).status, 200)
  assert.equal(await getViewer(zoe.request('/').headers), null)
  assert.equal((await zoe.auth('organization/accept-invitation', { invitationId: invitation })).status, 200)
  assert.deepEqual((({ role, organizationId }) => ({ role, organizationId }))((await getViewer(zoe.request('/').headers))!), {
    role: 'member',
    organizationId: 'org-north',
  })
  assert.equal((await zoe.auth('organization/accept-invitation', { invitationId: invitation })).ok, false)
  assert.equal((await browser().auth('sign-in/email-otp', { email: 'zoe@example.com', otp: code })).ok, false)
})

test('a new password ends the other sessions, and its link works once', async () => {
  const before = await signIn('other@example.com')
  await browser().auth('request-password-reset', { email: 'other@example.com', redirectTo: '/reset-password' })
  const token = (await lastMail('other@example.com')).body.match(/reset-password\/([^?\s]+)/)![1]
  const reset = (password: string) => browser().auth('reset-password', { token, newPassword: password })
  assert.equal((await reset('short')).ok, false)
  assert.equal((await reset('a-new-long-password')).status, 200)
  assert.equal(await getViewer(before.request('/').headers), null)
  assert.equal((await reset('another-long-password')).ok, false)
  assert.equal((await browser().auth('sign-in/email', { email: 'other@example.com', password: 'a-new-long-password' })).status, 200)
})

test('a session that was revoked is refused at once', async () => {
  const [here, there] = [await signIn('member@example.com'), await signIn('member@example.com')]
  assert.equal((await list(there.request(rowsPath))).status, 200)
  assert.equal((await here.auth('revoke-other-sessions', {})).status, 200)
  assert.equal((await list(there.request(rowsPath))).status, 401)
  assert.equal((await list(here.request(rowsPath))).status, 200)
})
