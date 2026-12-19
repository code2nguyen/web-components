import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../../src/session.ts'
import { createReleaseService, draft } from '../../src/release.ts'

const waitFor = async (predicate: () => boolean) => {
  const deadline = Date.now() + 15000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('SDK session did not reach expected state')
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
}
const pending = (session: ReturnType<typeof createSession>) => session.view().activity.find((item) => item.status === 'approval')?.approvalId

test('publishing requires the exact approved call and is idempotent', () => {
  const service = createReleaseService()
  assert.throws(() => service.publish('call', { markdown: draft }), /requires approval/)
  assert.throws(() => service.approve('call', { markdown: 'wrong' }), /exact release brief/)
  service.approve('call', { markdown: draft })
  assert.throws(() => service.publish('other', { markdown: draft }), /requires approval/)
  assert.equal(service.publish('call', { markdown: draft }).id, 'release-1.4')
  service.publish('call', { markdown: draft })
  assert.equal(service.writes, 1)
})

test('SDK streams tool activity, pauses for approval and executes once after an explicit approval', async () => {
  const session = createSession(() => {})
  try {
    await session.send('Prepare a release brief')
    await waitFor(() => session.view().status === 'approval')
    assert.equal(session.writes, 0)
    assert.equal(session.view().artifact?.markdown, draft)
    const id = pending(session)!
    await session.approve('unrelated', true)
    assert.equal(session.writes, 0)
    await session.approve(id, true)
    await waitFor(() => session.view().status === 'complete')
    assert.equal(session.writes, 1)
    assert.ok(session.view().activity.some((tool) => tool.label === 'Publish release brief' && tool.status === 'done'))
    await session.approve(id, true)
    assert.equal(session.writes, 1)
  } finally {
    await session.dispose()
  }
})

test('declining a real SDK tool approval preserves the draft without publishing', async () => {
  const session = createSession(() => {})
  try {
    await session.send('Prepare a release brief')
    await waitFor(() => session.view().status === 'approval')
    await session.approve(pending(session)!, false)
    await waitFor(() => session.view().status === 'complete')
    assert.equal(session.writes, 0)
    assert.ok(session.view().activity.some((tool) => tool.status === 'denied'))
    assert.equal(session.view().artifact?.markdown, draft)
  } finally {
    await session.dispose()
  }
})

test('provider errors are retryable and aborting a response cannot publish', async () => {
  const session = createSession(() => {})
  try {
    session.failOnce()
    await session.send('Prepare a release brief')
    assert.equal(session.view().status, 'error')
    const retry = session.retry()
    await waitFor(() => session.view().status === 'running')
    await session.stop()
    await retry
    assert.equal(session.view().status, 'stopped')
    assert.equal(session.writes, 0)
    assert.equal(session.view().messages.filter((message) => message.role === 'user').length, 1)
  } finally {
    await session.dispose()
  }
})
