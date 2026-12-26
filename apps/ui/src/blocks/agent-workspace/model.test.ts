import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { canSend, createPreview, initialState, toRows, type Activity, type WorkspaceState } from './model.ts'

const ask = (id: string) => ({ id, role: 'user' as const, text: 'Ask ' + id })
const reply = (id: string) => ({ id, role: 'assistant' as const, text: 'Answer ' + id })
const artifact = { title: 'Brief', markdown: 'Text', sources: [] }
const kinds = (state: Partial<WorkspaceState>) => toRows({ ...initialState(), ...state }).map(({ kind, id }) => [kind, ...id.split(':').slice(1)].join(' '))

test('rows follow what happened: the message, the tools, the answer, the result, then the question', () => {
  const publish: Activity = { id: 'p', label: 'Publish', status: 'approval', approvalId: 'x' }
  const read: Activity = { id: 'r', label: 'Read', status: 'done' }
  assert.deepEqual(kinds({ status: 'approval', messages: [ask('1'), reply('2')], activity: [publish, read], artifact }), [
    'message 1',
    'tool r',
    'message 2',
    'artifact',
    'approval p',
  ])
})

test('what follows an earlier message stays there, and without `after` it takes its usual place', () => {
  const messages = [ask('1'), reply('2'), ask('3')]
  const done: Activity = { id: 'p', label: 'Published', status: 'done', approvalId: 'x', after: '2' }
  const read: Activity = { id: 'r', label: 'Reading', status: 'running' }
  const activity = [done, read]
  assert.deepEqual(kinds({ status: 'running', messages, activity, artifact: { ...artifact, after: '2' } }), [
    'message 1',
    'message 2',
    'artifact',
    'tool p',
    'message 3',
    'tool r',
  ])
  // The assistant can go on after an answer.
  assert.deepEqual(kinds({ messages: [ask('1'), reply('2'), reply('4')], activity: [done] }), ['message 1', 'message 2', 'tool p', 'message 4'])
  // What follows a message that is no longer in the conversation is not lost.
  assert.deepEqual(kinds({ messages, activity: [{ ...done, after: 'gone' }] }).at(-1), 'tool p')
  assert.deepEqual(kinds({ messages: [reply('0')], activity: [read], status: 'running' }), ['tool r', 'message 0'])
})

test('a message and an activity can have the same ID', () => {
  const rows = toRows({ messages: [ask('1')], activity: [{ id: '1', label: 'Read', status: 'done' }], status: 'complete' })
  assert.equal(new Set(rows.map(({ id }) => id)).size, 2)
})

test('a tool can still run while another one waits for an answer', () => {
  const activity: Activity[] = [
    { id: 'r', label: 'Reading', status: 'running' },
    { id: 'p', label: 'Publish', status: 'approval', approvalId: 'x' },
  ]
  const read = (status: WorkspaceState['status']) =>
    toRows({ messages: [ask('1')], activity, status }).flatMap((row) => (row.kind === 'tool' ? [row.item.status] : []))
  assert.deepEqual(read('approval'), ['running'])
  assert.deepEqual(read('complete'), ['denied'])
})

test('the end of the list says what goes on when nothing else does', () => {
  const messages = [ask('1')]
  const read: Activity = { id: 'r', label: 'Reading', status: 'running' }
  assert.deepEqual(kinds({ status: 'running', messages }), ['message 1', 'working'])
  assert.deepEqual(kinds({ status: 'running', messages: [...messages, { ...reply('2'), streaming: true }] }), ['message 1', 'message 2'])
  assert.deepEqual(kinds({ status: 'stopped', messages, activity: [read] }), ['message 1', 'problem'])
  const failed = toRows({ messages, activity: [{ ...read, status: 'error' }], status: 'error', error: 'No answer.' })
  assert.deepEqual(failed.at(-1), { id: 'problem', kind: 'problem', text: 'No answer.', alarm: false, retry: true })
  // A host can report an error about a question that waits.
  const waiting = toRows({ messages, activity: [], status: 'approval', error: 'No service.' })
  assert.deepEqual(waiting.at(-1), { id: 'problem:error', kind: 'problem', text: 'No service.', alarm: true, retry: false })
})

test('an approved action is over once the response is stopped or fails: nothing spins, and one can go on', () => {
  const messages = [ask('1')]
  const activity: Activity[] = [{ id: 'p', label: 'Publish', status: 'approved', approvalId: 'x' }]
  for (const status of ['running', 'approval'] as const) {
    assert.equal(canSend({ messages, activity, status }), false)
    assert.deepEqual(kinds({ messages, activity, status }), ['message 1', 'approval p'])
  }
  for (const status of ['stopped', 'error'] as const) {
    assert.equal(canSend({ messages, activity, status }), true)
    assert.deepEqual(kinds({ messages, activity, status }), ['message 1', 'tool p', 'problem'])
    // It may have been carried out before the response broke off.
    const row = toRows({ messages, activity, status })[1]
    assert.ok(row.kind === 'tool' && row.item.status === 'unconfirmed' && row.item.label === 'Publish (approved, not confirmed)')
  }
})

test('an action that was never confirmed stays so under the next message, without holding it back', () => {
  const messages = [ask('1'), ask('2')]
  const activity: Activity[] = [{ id: 'p', label: 'Publish', status: 'unconfirmed', approvalId: 'x', after: '1' }]
  assert.equal(canSend({ messages, activity, status: 'complete' }), true)
  const row = toRows({ messages, activity, status: 'complete' })[1]
  assert.ok(row.kind === 'tool' && row.item.label === 'Publish (approved, not confirmed)')
})

test('the preview keeps a question that waits until a new draft replaces it, and gives it back after Stop', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let state = initialState()
  const { dispatch } = createPreview(
    () => state,
    (next) => (state = next),
  )
  const questions = () => toRows(state).flatMap((row) => (row.kind === 'approval' ? [[row.item.approvalId!, row.busy]] : []))
  dispatch({ type: 'send', text: 'Brief' })
  assert.equal(canSend(state), false)
  mock.timers.tick(700)
  const [[first]] = questions()
  assert.deepEqual(questions(), [[first, false]])
  dispatch({ type: 'send', text: 'Shorter' })
  assert.deepEqual(questions(), [[first, true]])
  dispatch({ type: 'stop' })
  assert.deepEqual(questions(), [[first, false]])
  // Answered after Stop: nothing else starts until that is done.
  dispatch({ type: 'approve', id: String(first), approved: true })
  assert.ok(!kinds(state).includes('problem'))
  dispatch({ type: 'retry' })
  mock.timers.tick(700)
  assert.deepEqual([questions(), canSend(state)], [[], true])
  // What was stopped does not start again under the next message.
  dispatch({ type: 'send', text: 'Again' })
  dispatch({ type: 'stop' })
  dispatch({ type: 'send', text: 'And again' })
  assert.equal(state.activity.filter(({ status }) => status === 'running').length, 1)
  mock.timers.tick(700)
  assert.equal(questions().length, 1)
  assert.notEqual(questions()[0][0], first)
  // Only a question that still waits can be answered.
  const before = state
  dispatch({ type: 'approve', id: String(first), approved: true })
  assert.equal(state, before)
  mock.timers.reset()
})

test('the preview drops the error of a response once an earlier question is answered', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let state = initialState()
  const { dispatch } = createPreview(
    () => state,
    (next) => (state = next),
  )
  dispatch({ type: 'send', text: 'Brief' })
  mock.timers.tick(700)
  dispatch({ type: 'send', text: 'fail' })
  mock.timers.tick(700)
  assert.equal(state.status, 'error')
  const question = state.activity.find((item) => item.status === 'approval')!
  dispatch({ type: 'approve', id: question.approvalId!, approved: false })
  assert.ok(!toRows(state).some(({ kind }) => kind === 'problem'))
  mock.timers.reset()
})

test('the preview publishes once approved, and a publication that fails can be approved again', () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  let state = initialState()
  const { dispatch } = createPreview(
    () => state,
    (next) => (state = next),
  )
  const question = () => state.activity.find((item) => item.approvalId)!
  dispatch({ type: 'send', text: 'fail publish' })
  mock.timers.tick(700)
  const answer = () => dispatch({ type: 'approve', id: question().approvalId!, approved: true })
  answer()
  assert.equal(question().status, 'approved')
  assert.equal(canSend(state), false)
  mock.timers.tick(700)
  assert.deepEqual([question().status, question().error], ['approval', 'Not published. The draft is safe.'])
  answer()
  assert.equal(question().error, undefined)
  mock.timers.tick(700)
  assert.deepEqual([question().status, state.status], ['done', 'complete'])
  mock.timers.reset()
})
