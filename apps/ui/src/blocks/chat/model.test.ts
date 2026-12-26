import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSender, toRows, type Message } from './model.ts'

/** A chat whose service answers each attempt when the test says so. */
function open() {
  let messages: Message[] = []
  const attempts: { id: string; signal: AbortSignal; markRead: () => void; resolve: (reply?: Message) => void; reject: () => void }[] = []
  const sender = createSender((change) => (messages = change(messages)))
  const onSend = ({ id }: Message, signal: AbortSignal, markRead: () => void) =>
    new Promise<void | Message>((resolve, reject) => attempts.push({ id, signal, markRead, resolve, reject: () => reject(new Error('Offline')) }))
  const find = (text: string) => messages.find((message) => message.text === text)!
  return {
    attempts,
    /** Each message with what is shown under it. */
    get shown() {
      return toRows(messages, false).map(({ text, info }) => (info ? `${text}: ${info}` : text))
    },
    send: (text: string) => sender.send(text, onSend),
    retry: (text: string) => sender.retry(find(text), onSend),
    discard: (text: string) => sender.discard(find(text)),
    cancel: () => sender.cancel(),
  }
}
const settled = () => new Promise((resolve) => setImmediate(resolve))
const reply: Message = { id: 'reply', text: 'Hi', mine: false, time: '10:32' }

test('a message joins the conversation at once, then says sent and read', async () => {
  const app = open()
  app.send('  ')
  app.send('First')
  assert.deepEqual(app.shown, ['First: Sending…'])
  await settled()
  assert.match(app.attempts[0].id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  app.attempts[0].resolve()
  await settled()
  assert.deepEqual(app.shown, ['First: Sent'])
  app.attempts[0].markRead()
  assert.deepEqual(app.shown, ['First: Read'])
  app.send('Second')
  assert.deepEqual(app.shown, ['First: Read', 'Second: Sending…'])
  await settled()
  app.attempts[1].resolve(reply)
  await settled()
  assert.deepEqual(app.shown, ['First', 'Second: Read', 'Hi'], 'only the latest one read says so; a reply means that it was read')
})

test('messages are sent one after the other; each fails, is retried and settles in its place', async () => {
  const app = open()
  for (const text of ['First', 'Second', 'Third']) app.send(text)
  await settled()
  assert.equal(app.attempts.length, 1, 'a slow message is not overtaken')
  assert.deepEqual(app.shown, ['First: Sending…', 'Second: Sending…', 'Third: Sending…'])
  app.attempts[0].reject()
  await settled()
  app.attempts[1].reject()
  await settled()
  app.attempts[2].resolve()
  await settled()
  assert.deepEqual(app.shown, ['First: Not sent', 'Second: Not sent', 'Third: Sent'])
  app.retry('First')
  app.retry('First')
  await settled()
  assert.deepEqual(app.shown, ['First: Sending…', 'Second: Not sent', 'Third: Sent'])
  assert.equal(app.attempts.length, 4, 'one attempt at a time')
  assert.equal(app.attempts[3].id, app.attempts[0].id, 'a retry keeps the message ID')
  app.attempts[3].resolve()
  await settled()
  assert.deepEqual(app.shown, ['First: Sent', 'Second: Not sent', 'Third: Sent'])
})

test('a message read before the service answers says read', async () => {
  const app = open()
  app.send('First')
  await settled()
  app.attempts[0].markRead()
  app.attempts[0].resolve()
  await settled()
  assert.deepEqual(app.shown, ['First: Read'])
})

test('closing the chat stops what is on its way, which can be sent again', async () => {
  const app = open()
  app.send('First')
  app.send('Second')
  await settled()
  app.cancel()
  assert.equal(app.attempts[0].signal.aborted, true)
  await settled()
  assert.deepEqual(app.shown, ['First: Not sent', 'Second: Not sent'])
  app.discard('Second')
  app.retry('First')
  await settled()
  assert.equal(app.attempts.length, 2, 'the one that waited is not sent, and a service that never answers holds nothing back')
  app.attempts[0].resolve(reply)
  app.attempts[0].markRead()
  await settled()
  assert.deepEqual(app.shown, ['First: Sending…'], 'a stopped attempt says nothing more')
  app.attempts[1].resolve()
  await settled()
  assert.deepEqual(app.shown, ['First: Sent'])
  app.cancel()
  assert.equal(app.attempts[1].signal.aborted, true, 'nobody waits for a receipt once the chat is closed')
  app.attempts[1].markRead()
  assert.deepEqual(app.shown, ['First: Sent'])
})

test('a slow answer does not hold back the next message for long, and still counts', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const app = open()
  app.send('First')
  app.send('Second')
  await settled()
  assert.equal(app.attempts.length, 1)
  t.mock.timers.tick(10_000)
  await settled()
  app.attempts[1].resolve()
  await settled()
  assert.deepEqual(app.shown, ['First: Sending…', 'Second: Sent'])
  app.attempts[0].resolve(reply)
  await settled()
  assert.deepEqual(app.shown, ['First: Read', 'Second: Sent', 'Hi'])
})

test('Discard removes one message, also when double-clicked', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 10_000 })
  const app = open()
  app.send('First')
  app.send('Second')
  for (const turn of [0, 1]) {
    await settled()
    app.attempts[turn].reject()
  }
  await settled()
  app.discard('Second')
  app.discard('First')
  assert.deepEqual(app.shown, ['First: Not sent'])
  t.mock.timers.tick(600)
  app.discard('First')
  assert.deepEqual(app.shown, [])
})

test('the time shows once under a group of messages, and never on one that was not sent', () => {
  const say = (text: string, mine: boolean, status?: Message['status']): Message => ({ id: text, text, mine, time: text[0], status })
  const rows = [say('2 Hi', false), say('2', false), say('3', true, 'read'), say('4', true, 'failed'), say('5', true, 'sending'), say('6', true, 'sent')]
  assert.deepEqual(
    toRows(rows, true).map(({ info }) => info),
    ['', '2', '3 · Read', 'Not sent', '5 · Sending…', '6 · Sent'],
  )
  assert.deepEqual(
    toRows([say('1', false), say('2', false)], true).map(({ info }) => info),
    ['1', '2'],
  )
  assert.deepEqual(
    toRows([say('1', true, 'read'), say('2', true, 'failed'), say('3', true, 'read')], true).map(({ info }) => info),
    ['1 · Read', 'Not sent', '3 · Read'],
    'a message before one that was not sent still says that it arrived',
  )
  assert.deepEqual(
    toRows(rows, true).map(({ live }) => live),
    [false, false, false, true, true, true],
    'a screen reader hears the deliveries that can change, not an older line that loses its label',
  )
})
