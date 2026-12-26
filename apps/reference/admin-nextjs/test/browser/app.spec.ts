import AxeBuilder from '@axe-core/playwright'
import { expect, test as base, type Browser, type Page, type Route } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const PASSWORD = 'reference-app-1'

async function signIn(page: Page, email: string, url = '/sign-in') {
  await page.goto(url)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL('**/orders')
}

/** A context with the session `reset.ts` made for that role: the app allows few sign-ins in a row. */
async function open(browser: Browser, role: 'admin' | 'member') {
  const context = await browser.newContext({ storageState: `test-results/${role}.json` })
  return { context, page: await context.newPage() }
}

const test = base.extend<{ admin: Page; member: Page }>({
  admin: async ({ browser }, use) => {
    const { context, page } = await open(browser, 'admin')
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      // The refusals the tests ask for are logged by the browser itself.
      if (message.type() === 'error' && !/status of 4\d\d/.test(message.text())) errors.push(message.text())
    })
    await use(page)
    expect(errors).toEqual([])
    await context.close()
  },
  member: async ({ browser }, use) => {
    const { context, page } = await open(browser, 'member')
    await use(page)
    await context.close()
  },
})

const total = (page: Page) => page.locator('c2-table').evaluate((table: HTMLElementTagNameMap['c2-table']) => table.totalRows)
/** The total of a narrowed search or filter. While the answer is on its way the table counts 0 rows, which is no result. */
async function narrowedTotal(page: Page) {
  let rows = 0
  await expect
    .poll(async () => {
      rows = await total(page)
      return rows > 0 && rows < 100
    })
    .toBe(true)
  return rows
}

test('the orders are searched, sorted and exported by the server', async ({ admin: page }) => {
  await page.goto('/orders')
  await expect(page.getByRole('gridcell', { name: 'N-003000', exact: true })).toBeVisible()
  // The import of another test may have added one.
  expect(await total(page)).toBeGreaterThanOrEqual(3000)
  await page.getByRole('searchbox', { name: 'Search the orders' }).fill('hopper paris')
  const found = await narrowedTotal(page)
  const sorted = page.waitForResponse((response) => response.url().includes('sort=amount'))
  await page.getByRole('columnheader', { name: 'Total' }).getByText('Total').click()
  await sorted
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()])
  const lines = (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/)
  expect(lines).toHaveLength(found + 1)
  expect(lines.slice(1).every((line) => /Hopper/.test(line) && /Paris/.test(line))).toBe(true)
})

test('the tabs above the table and the filter of the status column show the same choice', async ({ admin: page }) => {
  await page.goto('/orders')
  const tab = (name: RegExp) => page.getByRole('radio', { name })
  await tab(/^To ship/).click()
  await narrowedTotal(page)
  await expect(page.locator('c2-badge', { hasText: 'Shipped' })).toHaveCount(0)
  // Two statuses at once, which no tab stands for, then none.
  const filter = (include?: string[]) =>
    page.locator('c2-table').evaluate((table: HTMLElementTagNameMap['c2-table'], value) => table.setColumnFilter('status', value), include && { include })
  await filter(['draft', 'paid'])
  await expect(tab(/^To ship/)).not.toBeChecked()
  await filter()
  await expect(tab(/^All/)).toBeChecked()
})

test('an order is opened, changed and saved', async ({ admin: page }) => {
  await page.goto('/orders')
  await page.getByRole('gridcell', { name: 'N-002999', exact: true }).click()
  await page.waitForURL(/orders\/\d+/)
  const customer = page.getByRole('textbox', { name: 'Customer' })
  await customer.fill('Renamed Customer')
  await expect(page.getByRole('status')).toHaveText('Not saved')
  await page.getByRole('spinbutton', { name: 'Amount' }).fill('12.5')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('Saved')
  // Back to it from the list: not the page as it was before the save.
  await page.locator('c2-app-shell').getByRole('link', { name: 'Orders', exact: true }).first().click()
  await page.waitForURL(/orders$/)
  await page.goBack()
  await expect(customer).toHaveValue('Renamed Customer')
  await page.reload()
  await expect(customer).toHaveValue('Renamed Customer')
  await expect(page.getByRole('spinbutton', { name: 'Amount' })).toHaveValue('12.5')
})

test('two people edit the same order, and nobody loses their words', async ({ admin, member }) => {
  await admin.goto('/orders')
  await admin.getByRole('gridcell', { name: 'N-002998', exact: true }).click()
  await admin.waitForURL(/orders\/\d+/)
  await member.goto(admin.url())
  await admin.getByRole('textbox', { name: 'Customer' }).fill('From Ada')
  await admin.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(admin.getByRole('status')).toHaveText('Saved')
  await member.getByRole('textbox', { name: 'Customer' }).fill('From Max')
  await member.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(member.getByText('theirs is “From Ada”, yours is “From Max”')).toBeVisible()
  await expect(member.getByRole('textbox', { name: 'Customer' })).toHaveValue('From Max')
  // Still changed while the question is open.
  await member.getByRole('textbox', { name: 'Customer' }).fill('From Max, again')
  await expect(member.getByText('yours is “From Max, again”')).toBeVisible()
  // Refused by the server, then corrected: no second question about the same change, and no error left.
  const refuse = (route: Route) => route.fulfill({ status: 422, json: { errors: { customer: 'Not this name' } } })
  await member.route('**/api/orders/*', refuse)
  await member.getByRole('button', { name: 'Save mine' }).click()
  await expect(member.getByText('Not this name').first()).toBeVisible()
  await member.unroute('**/api/orders/*', refuse)
  await member.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(member.getByRole('status')).toHaveText('Saved')
  await expect(member.getByText('Not this name')).toHaveCount(0)
  await expect(member.getByText('Someone else changed this order')).toBeHidden()
  await admin.reload()
  await expect(admin.getByRole('textbox', { name: 'Customer' })).toHaveValue('From Max, again')
})

test('a rule only the server knows shows on its field', async ({ admin: page }) => {
  await page.goto('/orders')
  await page.getByRole('gridcell', { name: 'N-002997', exact: true }).click()
  await page.waitForURL(/orders\/\d+/)
  // The seed ships this one.
  await page.getByRole('button', { name: /^Status/ }).click()
  await page.locator('c2-list-item[value=draft]').click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('A shipped order cannot go back to draft').first()).toBeVisible()
})

test('a file is read, mapped and imported, and each refused row is named', async ({ admin: page }) => {
  await page.goto('/import')
  const csv =
    'Order number;Name;Email;City;Status;Total;Date\nB-1;Ada;ada@example.com;Paris;Paid;10.50;2026-03-15\nN-000001;Max;max@example.com;;paid;3;2026-03-16\n'
  await page.locator('c2-upload input[type=file]').setInputFiles({ name: 'orders.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await page.getByRole('button', { name: 'Import 2 rows' }).click()
  await expect(page.getByText('1 imported, 1 refused')).toBeVisible()
  await expect(page.getByText('Row 2, Number: Already exists')).toBeVisible()
  // The upload that comes back for another file works like the first, and so does the one after a change of mind.
  const another = { name: 'more.csv', mimeType: 'text/csv', buffer: Buffer.from(csv.replace('B-1', 'B-2')) }
  await page.getByRole('button', { name: 'Import another file' }).click()
  await page.locator('c2-upload input[type=file]').setInputFiles(another)
  await page.getByRole('button', { name: 'Choose another file' }).click()
  await page.locator('c2-upload input[type=file]').setInputFiles(another)
  await expect(page.getByRole('button', { name: 'Import 2 rows' })).toBeVisible()
})

test('a member sees no import, and its address is a 404', async ({ member: page }) => {
  await page.goto('/members')
  await expect(page.getByText('Ada Admin')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Import' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^(Actions for|Invite)/ })).toHaveCount(0)
  expect((await page.goto('/import'))?.status()).toBe(404)
})

test('an invited person joins with a code from their mail, and is removed', async ({ admin: page, browser }) => {
  await page.goto('/members')
  await page.getByRole('button', { name: 'Invite someone' }).click()
  await page.getByLabel('Email').fill('newcomer@example.com')
  await page.getByRole('button', { name: 'Send the invitation' }).click()
  await expect(page.getByText('Invitation sent to newcomer@example.com.')).toBeVisible()
  await expect(page.getByText('Invited as member')).toBeVisible()
  const context = await browser.newContext()
  const guest = await context.newPage()
  await guest.goto('/dev/mail')
  await guest
    .getByRole('link', { name: /\/invite\// })
    .first()
    .click()
  await guest.getByRole('button', { name: 'Send the code' }).click()
  await expect(guest.getByText('6-digit code')).toBeVisible()
  const mail = await context.newPage()
  await mail.goto('/dev/mail')
  // Not `innerText`: it is empty until the card around it is drawn.
  const code = (await mail.locator('.mail').first().textContent())!.slice(0, 6)
  expect(code).toMatch(/^\d{6}$/)
  await guest.locator('c2-otp-input input').first().click()
  await guest.keyboard.type(code)
  await guest.getByRole('button', { name: 'Join' }).click()
  await guest.waitForURL('**/orders')
  await expect(guest.getByRole('link', { name: 'Import' })).toHaveCount(0)
  // And is removed again, which ends their access at once.
  await page.reload()
  const row = page.getByRole('listitem').filter({ hasText: 'newcomer@example.com' })
  await row.getByRole('button', { name: /^Actions for/ }).click()
  await row.locator('c2-menu-item[value=remove]').click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(row).toHaveCount(0)
  await guest.goto('/orders')
  await guest.waitForURL('**/sign-in?reason=no-access')
  await context.close()
})

test('a passkey is added, then signs in', async ({ admin: page }) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  await page.goto('/account')
  await page.getByRole('button', { name: 'Add a passkey' }).click()
  await expect(page.getByRole('button', { name: /^Delete / })).toBeVisible()
  // Not "Sign out": the session is the one the other tests share.
  await page.context().clearCookies()
  await page.goto('/sign-in')
  await page.getByRole('button', { name: 'Use a passkey' }).click()
  await page.waitForURL('**/orders')
})

test('without a connection, signing out says that it did not work', async ({ member: page }) => {
  await page.goto('/orders')
  await page.waitForLoadState('networkidle')
  await page.context().setOffline(true)
  await page.getByRole('button', { name: /account menu$/ }).click()
  await page.locator('c2-menu-item[value=sign-out]').click()
  await expect(page.getByText('You are still signed in. The server could not be reached.')).toBeVisible()
})

for (const theme of ['light', 'dark']) {
  test(`no page has an accessibility violation in the ${theme} theme`, async ({ admin: page }) => {
    await page.addInitScript((value) => localStorage.setItem('orders-theme', value), theme)
    for (const path of ['/orders', '/orders/6', '/import', '/members', '/account']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      const found = violations.map(({ id, nodes }) => `${path} ${id}: ${nodes[0].html.slice(0, 120)}`)
      expect(found).toEqual([])
    }
  })
}

test('the pages before signing in have no accessibility violation', async ({ page }) => {
  for (const path of ['/sign-in?reason=idle', '/reset-password?token=x', '/invite/none', '/dev/mail']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(violations.map(({ id, nodes }) => `${path} ${id}: ${nodes[0].html.slice(0, 120)}`)).toEqual([])
  }
})

test('an idle user is warned, may stay, and is signed out in the end', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:3101' })
  const page = await context.newPage()
  await signIn(page, 'member@example.com')
  const warning = page.getByRole('alertdialog', { name: 'Are you still there?' })
  await expect(warning).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Stay signed in' }).click()
  await expect(warning).toBeHidden()
  await page.waitForURL('**/sign-in?reason=idle', { timeout: 25_000 })
  await expect(page.getByText('You were signed out because you were away.')).toBeVisible()
  await page.goto('/orders')
  await page.waitForURL('**/sign-in')
  await context.close()
})
