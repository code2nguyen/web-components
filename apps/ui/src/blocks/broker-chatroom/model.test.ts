import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSender, defaults, startChat, toRows, type Message } from './model.ts'

const at = { time: '14:50', type: 'text' as const }
const maya: Message = { ...at, id: '1', sender: 'Maya Chen', mine: false, text: 'Hello' }
const alex: Message = { ...at, id: '2', sender: 'Alex Morgan', mine: true, text: 'Hi' }
const tom: Message = { ...at, id: '3', sender: 'Tom Reed', mine: false, text: 'Joining' }
const settled = () => new Promise((resolve) => setImmediate(resolve))

function open(initial: Message[] = []) {
  let chat = startChat(initial)
  const sender = createSender((change) => (chat = change(chat)))
  return {
    sender,
    get rows() {
      return toRows(chat, false)
    },
    async send(text: string, onSend: () => Promise<void>, retryId?: string, format: 'text' | 'json' = 'text') {
      if (!retryId) sender.input(format, text)
      await sender.send(chat, { onSend }, retryId)
      await settled()
    },
  }
}

test('names appear only when the side does not say who writes, once per row of messages', () => {
  const names = (messages: Message[], leftOnly = false) => toRows(startChat(messages), true, leftOnly).map(({ named }) => named)
  assert.deepEqual(names([maya, alex]), [false, false])
  assert.deepEqual(names([maya, { ...maya, id: '4' }, alex], true), [true, false, true])
  assert.deepEqual(names([maya, alex, tom]), [true, false, true])
  assert.deepEqual(names([maya, { ...alex, align: 'left' }]), [true, true])
  // The choice of the app wins over the one the block was copied with.
  defaults.leftOnly = true
  assert.deepEqual(names([maya, alex], false), [false, false])
  defaults.leftOnly = false
})

test('the line under a message says when, edited and the delivery of the latest one sent', async () => {
  assert.equal(toRows(startChat([maya]))[0].info, '14:50')
  const app = open([maya])
  await app.send('One', () => Promise.resolve())
  await app.send('Two', () => Promise.resolve())
  assert.deepEqual(
    app.rows.map(({ info, live }) => [info, live]),
    [
      ['', false],
      ['', false],
      ['Sent', true],
    ],
  )
  app.sender.edit(app.rows[2].id, new CustomEvent('edit-commit', { detail: { value: 'Two!' } }))
  assert.equal(app.rows[2].info, 'Edited · Sent')
  app.sender.format(new CustomEvent('change', { detail: { value: 'json' } }))
  const total = (value: number) => app.send(JSON.stringify({ type: 'value', title: 'Total', value }), () => Promise.resolve(), undefined, 'json')
  await total(1)
  app.sender.editData(app.rows[3].id)
  assert.equal(app.rows[3].info, 'Editing…')
  await total(2)
  assert.deepEqual([app.rows.length, app.rows[3].grid?.title, app.rows[3].info], [4, 'Total', 'Edited · Sent'])
})

test('a message that was not sent can be sent again with its ID, or discarded, and nothing else can', async () => {
  const app = open([alex])
  await app.send('Lost', () => Promise.reject(new Error('Offline')))
  const { id } = app.rows[1]
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  assert.deepEqual([app.rows[1].info, app.rows[1].failed], ['Not sent', true])
  await app.send('', () => Promise.resolve(), id)
  assert.deepEqual([app.rows[1].id, app.rows[1].info], [id, 'Sent'])
  await app.send('Lost again', () => Promise.reject(new Error('Offline')))
  app.sender.discard(app.rows[2].id)
  app.sender.discard(alex.id)
  assert.deepEqual(
    app.rows.map(({ text }) => text),
    ['Hi', 'Lost'],
  )
})

test('only one’s own data can be edited, one at a time, and a booked trade cannot', () => {
  const trade = (id: string, status: string, mine = true): Message => ({
    ...(mine ? alex : maya),
    id,
    type: 'json',
    text: undefined,
    data: { type: 'trade', title: 'T', size: '25m', level: '3.08%', desk: 'Treasury', time: '14:54', reference: 'A-1', status },
  })
  const app = open([alex, trade('5', 'Confirmed'), trade('6', 'In OMS'), trade('7', 'Settled'), trade('8', 'Confirmed', false)])
  const editable = () => app.rows.filter((row) => row.editable).map(({ id }) => id)
  assert.deepEqual(editable(), ['5'])
  app.sender.editData('6')
  assert.deepEqual(editable(), ['5'])
  app.sender.editData('5')
  assert.deepEqual(editable(), [])
})

test('a column has room for its longest text, marker and note included', () => {
  const width = (cell: object) => {
    const row = startChat([
      { ...alex, type: 'json', text: undefined, data: { type: 'table', title: 'T', columns: ['Δ'], value: [[{ value: 3.125, ...cell }]] } },
    ]).messages[0]
    assert.ok(row.grid?.type === 'table')
    return JSON.parse(row.grid.columns)[0].minWidth
  }
  assert.ok(width({ tone: 'changed' }) > width({}) + 12)
  assert.ok(width({ note: 'was 3.145 at noon' }) > 110)
})

test('numbers in a table share their decimals and line up on the right', () => {
  const grid = (value: (string | number)[][]) => {
    const row = startChat([{ ...alex, type: 'json', text: undefined, data: { type: 'table', title: 'Curve', columns: ['Tenor', 'Rate'], value } }]).messages[0]
    assert.ok(row.grid?.type === 'table')
    return { cells: row.grid.cells.map(({ value }) => value), align: JSON.parse(row.grid.columns).map(({ align }: { align: string }) => align) }
  }
  assert.deepEqual(
    grid([
      ['1M', 2.9],
      ['2M', 2.595],
    ]),
    { cells: ['1M', '2.900', '2M', '2.595'], align: ['start', 'end'] },
  )
  assert.deepEqual(
    grid([
      ['1M', 0.1 + 0.2],
      ['2M', 2.585],
    ]).cells,
    ['1M', '0.300', '2M', '2.585'],
  )
  assert.deepEqual(
    grid([
      ['1M', 1_000_000.1 + 0.2],
      ['2M', 5],
    ]).cells,
    ['1M', '1000000.3', '2M', '5.0'],
  )
  assert.deepEqual(
    grid([
      ['1M', 12345678901234.56],
      ['2M', 7],
    ]).cells,
    ['1M', '12345678901234.56', '2M', '7.00'],
  )
  assert.deepEqual(
    grid([
      ['1M', 10 / 3],
      ['2M', 3.17],
    ]).cells,
    ['1M', '3.3333333333333335', '2M', '3.17'],
  )
  // An order number keeps every digit.
  assert.deepEqual(
    grid([
      ['1M', 2024123100012345],
      ['2M', 7],
    ]).cells,
    ['1M', '2024123100012345', '2M', '7'],
  )
  assert.deepEqual(
    grid([
      ['1M', 1e-7],
      ['2M', 2],
    ]).cells,
    ['1M', '1e-7', '2M', '2'],
  )
  assert.deepEqual(
    grid([
      ['1M', 2.9],
      ['2M', 'n/a'],
    ]),
    { cells: ['1M', '2.9', '2M', 'n/a'], align: ['start', 'start'] },
  )
})
