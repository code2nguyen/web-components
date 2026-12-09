import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'

import { SessionTimeout, type SessionExpireDetail, type SessionExtendDetail } from './session-timeout.ts'

const MINUTE = 60_000

// BroadcastChannel messages arrive on a later turn of the event loop, which the mocked timers do not run.
const delivered = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve))
}

/** A model connected to an activity target and, unless `channel` is false, to the other models of the test. */
function session(options: { channel?: string | false; warnBefore?: number } = {}) {
  const target = new EventTarget()
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel: false, ...options })
  const events: string[] = []
  for (const type of ['change', 'warn', 'extend', 'expire']) {
    model.addEventListener(type, (event) => {
      const detail = (event as CustomEvent<SessionExpireDetail | SessionExtendDetail>).detail
      events.push(detail ? `${type} ${JSON.stringify(detail)}` : `${type} ${model.state}`)
    })
  }
  model.connect(target)
  return { model, target, events }
}

const open: SessionTimeout[] = []

beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 }))
afterEach(() => {
  for (const model of open.splice(0)) model.disconnect()
  mock.timers.reset()
})

const track = <T extends { model: SessionTimeout }>(value: T): T => {
  open.push(value.model)
  return value
}

test('warns before the timeout and expires at it when nothing happens', () => {
  const { model, events } = track(session())
  assert.equal(model.state, 'active')
  assert.equal(model.remaining, 10 * MINUTE)
  assert.equal(model.warnsAt.getTime(), 1_000_000 + 8 * MINUTE)

  mock.timers.tick(8 * MINUTE - 1)
  assert.equal(model.state, 'active')
  mock.timers.tick(1)
  assert.equal(model.state, 'warning')
  assert.equal(model.remaining, 2 * MINUTE)

  mock.timers.tick(2 * MINUTE)
  assert.equal(model.state, 'expired')
  assert.equal(model.remaining, 0)
  assert.deepEqual(events, ['change warning', 'warn warning', 'change expired', 'expire {"reason":"idle","remote":false}'])
})

test('activity pushes the expiry back while active, and is ignored during the warning', () => {
  const { model, target } = track(session())
  mock.timers.tick(5 * MINUTE)
  target.dispatchEvent(new Event('keydown'))
  assert.equal(model.expiresAt.getTime(), Date.now() + 10 * MINUTE)

  mock.timers.tick(8 * MINUTE)
  assert.equal(model.state, 'warning')
  const expiresAt = model.expiresAt.getTime()
  target.dispatchEvent(new Event('pointerdown'))
  assert.equal(model.state, 'warning')
  assert.equal(model.expiresAt.getTime(), expiresAt)
})

test('extend keeps the session with the full timeout ahead', () => {
  const { model, events } = track(session())
  mock.timers.tick(9 * MINUTE)
  assert.equal(model.state, 'warning')
  model.extend()
  assert.equal(model.state, 'active')
  assert.equal(model.remaining, 10 * MINUTE)
  assert.deepEqual(events.slice(-2), ['change active', 'extend {"remote":false}'])
  mock.timers.tick(9 * MINUTE)
  assert.equal(model.state, 'warning')
})

test('expire ends the session once, and only start() begins a new one', () => {
  const { model, events } = track(session())
  model.expire()
  model.expire()
  model.extend()
  model.activity()
  assert.equal(model.state, 'expired')
  assert.deepEqual(events, ['change expired', 'expire {"reason":"sign-out","remote":false}'])
  const expiresAt = model.expiresAt.getTime()
  mock.timers.tick(30 * MINUTE)
  assert.equal(model.expiresAt.getTime(), expiresAt, 'the expiry of an ended session stays where it ended')

  model.start()
  assert.equal(model.state, 'active')
  assert.equal(model.remaining, 10 * MINUTE)
})

test('a disconnected model stops its timer and stops listening', () => {
  const { model, target } = track(session())
  model.disconnect()
  mock.timers.tick(20 * MINUTE)
  assert.equal(model.state, 'active')
  target.dispatchEvent(new Event('keydown'))
  assert.equal(model.expiresAt.getTime(), 1_000_000 + 10 * MINUTE)
})

test('warnBefore must be shorter than the timeout, and defaults to half a short one', () => {
  assert.throws(() => new SessionTimeout({ timeout: MINUTE, warnBefore: 5 * MINUTE, channel: false }), RangeError)
  assert.equal(new SessionTimeout({ timeout: MINUTE, warnBefore: -1, channel: false }).warnBefore, 0)
  assert.equal(new SessionTimeout({ timeout: 30_000, channel: false }).warnBefore, 15_000)
})

test('a short session starts active, and Stay signed in closes its warning', () => {
  const target = new EventTarget()
  const model = new SessionTimeout({ timeout: 30_000, channel: false })
  open.push(model)
  model.connect(target)
  assert.equal(model.state, 'active')
  mock.timers.tick(20_000)
  assert.equal(model.state, 'warning')
  model.extend()
  assert.equal(model.state, 'active')
})

test('extend on a session that never started does nothing', () => {
  const model = new SessionTimeout({ timeout: MINUTE, channel: false })
  const events: string[] = []
  model.addEventListener('extend', () => events.push('extend'))
  model.extend()
  assert.deepEqual(events, [])
})

test('a page restored from the back/forward cache asks the other tabs, and learns of a sign-out', async () => {
  const channel = `test-${Math.random()}`
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { defaultView: win })
  const target = Object.assign(new EventTarget(), { ownerDocument: doc })
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel })
  open.push(model)
  model.connect(target)
  // Another tab signed out while this page was in the cache: it answers the question with its end.
  const endedTab = new BroadcastChannel(channel)
  endedTab.onmessage = (event) => {
    if (event.data.type === 'sync') endedTab.postMessage({ type: 'state', at: Date.now() - MINUTE, ended: 'sign-out', endedAt: Date.now() })
  }
  try {
    mock.timers.tick(MINUTE)
    win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    await delivered()
    mock.timers.tick(250)
    assert.equal(model.state, 'expired')
  } finally {
    endedTab.close()
  }
})

test('Stay signed in pressed while the other tabs are asked survives the host moving again', async () => {
  const { model, target } = track(session({ channel: `test-${Math.random()}` }))
  mock.timers.tick(9 * MINUTE)
  model.disconnect()
  model.connect(target)
  model.extend()
  model.disconnect()
  model.connect(target)
  mock.timers.tick(250)
  assert.equal(model.state, 'active')
  assert.equal(model.remaining, 10 * MINUTE - 250, 'kept from the click, 250 ms before the answers')
})

test('tabs share one clock: activity, extend and sign out in one reach the others', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  mock.timers.tick(3 * MINUTE)
  const b = track(session({ channel }))
  await delivered()
  assert.equal(a.model.expiresAt.getTime(), b.model.expiresAt.getTime(), 'a new tab is activity for the open ones')

  mock.timers.tick(5 * MINUTE)
  a.target.dispatchEvent(new Event('wheel'))
  await delivered()
  assert.equal(b.model.expiresAt.getTime(), Date.now() + 10 * MINUTE)

  mock.timers.tick(8 * MINUTE)
  assert.equal(a.model.state, 'warning')
  assert.equal(b.model.state, 'warning')
  b.model.extend()
  await delivered()
  assert.equal(a.model.state, 'active')
  assert.ok(a.events.includes('extend {"remote":true}'))

  a.model.expire()
  await delivered()
  assert.equal(b.model.state, 'expired')
  assert.equal(b.events.at(-1), 'expire {"reason":"sign-out","remote":true}')
})

test('activity another tab saw just before its warning ends the warning a lagging tab started', async () => {
  const channel = `test-${Math.random()}`
  const b = track(session({ channel }))
  const otherTab = new BroadcastChannel(channel)
  try {
    mock.timers.tick(8 * MINUTE)
    assert.equal(b.model.state, 'warning')
    // Activity the other tab recorded half a second before b's warning started, delivered just after it.
    otherTab.postMessage({ type: 'activity', at: Date.now() - 500 })
    await delivered()
    assert.equal(b.model.state, 'active')
    assert.equal(b.model.expiresAt.getTime(), Date.now() - 500 + 10 * MINUTE)
  } finally {
    otherTab.close()
  }
})

test('activity is told to the other tabs at most once per throttle window', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const listener = new BroadcastChannel(channel)
  const received: unknown[] = []
  listener.onmessage = (event) => received.push(event.data)
  try {
    mock.timers.tick(2000)
    for (let i = 0; i < 10; i += 1) {
      a.target.dispatchEvent(new Event('keydown'))
      mock.timers.tick(50)
    }
    await delivered()
    assert.equal(received.length, 1)
  } finally {
    listener.close()
  }
})

test('reconnecting resumes the session as it was: an expired one stays expired, a warning stays a warning', () => {
  const { model, target, events } = track(session())
  mock.timers.tick(9 * MINUTE)
  model.disconnect()
  model.connect(target)
  assert.equal(model.state, 'warning')
  assert.equal(model.remaining, MINUTE)
  model.expire()
  model.disconnect()
  model.connect(target)
  assert.equal(model.state, 'expired')
  assert.equal(events.filter((event) => event.startsWith('change')).length, 2)
})

test('activity after the expiry, before a late timer fires, does not bring the session back', () => {
  const { model, target } = track(session())
  // The laptop slept: the clock moved on, the timer has not fired yet.
  mock.timers.setTime(Date.now() + 30 * MINUTE)
  target.dispatchEvent(new Event('keydown'))
  assert.equal(model.state, 'expired')
  model.extend()
  assert.equal(model.state, 'expired')
})

test('a tab that shows again checks the clock, even when activity is watched on an element', () => {
  const page = new EventTarget()
  const card = Object.assign(new EventTarget(), { ownerDocument: page })
  const model = new SessionTimeout({ timeout: 10 * MINUTE, channel: false })
  open.push(model)
  model.connect(card)
  mock.timers.setTime(Date.now() + 9.5 * MINUTE)
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(model.state, 'warning')
})

test('scrolling is not activity by default: a page that scrolls by itself does not keep the session', () => {
  const { model, target } = track(session())
  mock.timers.tick(5 * MINUTE)
  target.dispatchEvent(new Event('scroll'))
  assert.equal(model.expiresAt.getTime(), 1_000_000 + 10 * MINUTE)
})

test('activity another tab sends after this tab expired does not revive it', async () => {
  const channel = `test-${Math.random()}`
  const b = track(session({ channel }))
  const otherTab = new BroadcastChannel(channel)
  try {
    mock.timers.setTime(Date.now() + 30 * MINUTE)
    otherTab.postMessage({ type: 'activity', at: Date.now() })
    otherTab.postMessage({ type: 'extend', at: Date.now() })
    await delivered()
    // Past its expiry, the tab asks the others for their clock; no live tab answers, so it ends.
    mock.timers.tick(250)
    assert.equal(b.model.state, 'expired')
    assert.ok(!b.events.some((event) => event.startsWith('extend')))
  } finally {
    otherTab.close()
  }
})

test('a model coming back asks the other tabs for the activity it missed before judging its clock', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  // b's host leaves the page for 20 minutes while the user keeps working in a.
  b.model.disconnect()
  for (let minute = 0; minute < 20; minute += 5) {
    mock.timers.tick(5 * MINUTE)
    a.target.dispatchEvent(new Event('keydown'))
  }
  b.model.connect(b.target)
  await delivered()
  mock.timers.tick(250)
  assert.equal(b.model.state, 'active')
  assert.equal(b.model.expiresAt.getTime(), a.model.expiresAt.getTime())
  assert.ok(!b.events.some((event) => event.startsWith('expire')))
})

test('a model coming back with no other tab alive expires once nobody answers', async () => {
  const { model, target } = track(session({ channel: `test-${Math.random()}` }))
  model.disconnect()
  mock.timers.tick(30 * MINUTE)
  model.connect(target)
  await delivered()
  assert.equal(model.state, 'active', 'it waits for the answers first')
  mock.timers.tick(250)
  assert.equal(model.state, 'expired')
})

test('a sign-out before the first connect stays a sign-out', () => {
  const target = new EventTarget()
  const model = new SessionTimeout({ timeout: 10 * MINUTE, channel: false })
  open.push(model)
  model.expire()
  model.connect(target)
  assert.equal(model.state, 'expired')
})

test('the last activity of a throttle window is told to the other tabs too', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const listener = new BroadcastChannel(channel)
  const received: { at: number }[] = []
  listener.onmessage = (event) => received.push(event.data)
  try {
    mock.timers.tick(2000)
    a.target.dispatchEvent(new Event('keydown'))
    mock.timers.tick(900)
    a.target.dispatchEvent(new Event('keydown'))
    const last = Date.now()
    mock.timers.tick(200)
    await delivered()
    assert.equal(received.length, 2)
    assert.equal(received[1].at, last)
  } finally {
    listener.close()
  }
})

test('a tab that was frozen asks the others before an idle expiry, and follows a live one', async () => {
  const channel = `test-${Math.random()}`
  const b = track(session({ channel }))
  // Another tab where the user kept working: it answers b's question with its last activity.
  const liveTab = new BroadcastChannel(channel)
  liveTab.onmessage = (event) => {
    if (event.data.type === 'sync') liveTab.postMessage({ type: 'state', at: Date.now() - MINUTE })
  }
  try {
    // b was frozen for 20 minutes: its clock moved on, its timer has not fired, it read nothing.
    mock.timers.setTime(Date.now() + 20 * MINUTE)
    b.target.dispatchEvent(new Event('keydown'))
    assert.notEqual(b.model.state, 'expired', 'it asks before signing out')
    await delivered()
    mock.timers.tick(250)
    assert.equal(b.model.state, 'active')
    // The key that woke it counts too, at the moment it was pressed, once the live tab said the session is alive.
    assert.equal(b.model.expiresAt.getTime(), Date.now() - 250 + 10 * MINUTE)
    assert.ok(!b.events.some((event) => event.startsWith('expire')))
  } finally {
    liveTab.close()
  }
})

test('a model coming back learns of a sign-out it missed from the tabs that ended', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  b.model.disconnect()
  a.model.expire()
  b.model.connect(b.target)
  await delivered()
  mock.timers.tick(250)
  assert.equal(b.model.state, 'expired')
  assert.equal(b.events.at(-1), 'expire {"reason":"sign-out","remote":true}')
})

test('signing back in starts this tab only: a tab whose session ended stays ended, live tabs follow', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  const c = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel })
  open.push(c)
  await delivered()
  a.model.expire()
  await delivered()
  assert.equal(b.model.state, 'expired')
  mock.timers.tick(MINUTE)
  // c signed in again after the sign-out (its own page load); then a signs in too.
  c.connect(new EventTarget())
  await delivered()
  mock.timers.tick(MINUTE)
  a.model.start()
  await delivered()
  assert.equal(b.model.state, 'expired')
  assert.equal(c.expiresAt.getTime(), a.model.expiresAt.getTime())
})

test('the warning redraws when another tab moves the expiry within it', async () => {
  const channel = `test-${Math.random()}`
  const { model, events } = track(session({ channel }))
  const otherTab = new BroadcastChannel(channel)
  try {
    mock.timers.tick(9 * MINUTE)
    assert.equal(model.state, 'warning')
    const changes = events.filter((event) => event.startsWith('change')).length
    // Activity another tab saw 30 seconds ago, a moment before its own warning: still within this tab's warning.
    otherTab.postMessage({ type: 'activity', at: Date.now() - 8.5 * MINUTE })
    await delivered()
    assert.equal(model.state, 'warning')
    assert.equal(events.filter((event) => event.startsWith('change')).length, changes + 1)
    assert.equal(model.expiresAt.getTime(), Date.now() - 8.5 * MINUTE + 10 * MINUTE)
  } finally {
    otherTab.close()
  }
})

test('a warnBefore that is not a number falls back to the default minute', () => {
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: Number.NaN, channel: false })
  assert.equal(model.warnBefore, MINUTE)
})

test('an idle expiry with other tabs waits for their answer, then ends when none is alive', async () => {
  const { model, events } = track(session({ channel: `test-${Math.random()}` }))
  mock.timers.tick(8 * MINUTE)
  mock.timers.tick(2 * MINUTE)
  assert.equal(model.state, 'warning', 'still asking the other tabs')
  mock.timers.tick(250)
  assert.equal(model.state, 'expired')
  assert.equal(events.at(-1), 'expire {"reason":"idle","remote":false}')
})

test('a tab still showing an older, ended session does not end a newer one', async () => {
  const channel = `test-${Math.random()}`
  const old = track(session({ channel }))
  await delivered()
  old.model.expire()
  mock.timers.tick(MINUTE)
  // A fresh page load signs in again; later its host is re-attached and asks the other tabs.
  const fresh = track(session({ channel }))
  await delivered()
  mock.timers.tick(MINUTE)
  fresh.model.disconnect()
  fresh.model.connect(fresh.target)
  await delivered()
  mock.timers.tick(250)
  assert.equal(fresh.model.state, 'active')
})

test('a resync that waits does not end a session again, or end one started meanwhile', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  b.model.disconnect()
  a.model.expire()
  b.model.connect(b.target)
  await delivered()
  // While b waits for the answers, its session is started again.
  b.model.start()
  mock.timers.tick(250)
  assert.equal(b.model.state, 'active')
  b.model.expire()
  mock.timers.tick(250)
  assert.equal(b.events.filter((event) => event.startsWith('expire')).length, 1)
})

test('Stay signed in pressed while the other tabs are asked is applied once they answer', async () => {
  const channel = `test-${Math.random()}`
  const { model, target, events } = track(session({ channel }))
  mock.timers.tick(9 * MINUTE)
  assert.equal(model.state, 'warning')
  model.disconnect()
  model.connect(target)
  model.extend()
  assert.equal(model.state, 'warning', 'not yet: the answers are awaited')
  mock.timers.tick(250)
  assert.equal(model.state, 'active')
  assert.equal(model.remaining, 10 * MINUTE - 250, 'kept from the click, 250 ms before the answers')
  assert.ok(events.includes('extend {"remote":false}'))
})

test('a timeout that is not a positive number is refused', () => {
  assert.throws(() => new SessionTimeout({ timeout: undefined as unknown as number }), RangeError)
  assert.throws(() => new SessionTimeout({ timeout: 0 }), RangeError)
})

test('activity is told to the app at most once per throttle window, so it can keep the server session alive', () => {
  const { model, target } = track(session())
  const seen: number[] = []
  model.addEventListener('activity', (event) => seen.push((event as CustomEvent<{ at: number }>).detail.at))
  mock.timers.tick(2000)
  for (let i = 0; i < 5; i += 1) {
    target.dispatchEvent(new Event('keydown'))
    mock.timers.tick(100)
  }
  mock.timers.tick(1000)
  target.dispatchEvent(new Event('keydown'))
  assert.deepEqual(seen, [1_002_000, 1_003_500])
})

test('Sign out on a lone clock already past its expiry reports the end as idleness', () => {
  const { model, events } = track(session())
  mock.timers.setTime(Date.now() + 30 * MINUTE)
  model.expire()
  assert.equal(events.at(-1), 'expire {"reason":"idle","remote":false}')
})

test('a Stay signed in kept across a host move is not replayed when the host comes back much later', async () => {
  const { model, target, events } = track(session({ channel: `test-${Math.random()}` }))
  mock.timers.tick(MINUTE)
  model.disconnect()
  model.connect(target)
  model.extend()
  model.disconnect()
  mock.timers.tick(3 * MINUTE)
  model.connect(target)
  mock.timers.tick(250)
  assert.ok(!events.includes('extend {"remote":false}'))
})

test('two tabs asking at the same moment learn each other’s clock', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  mock.timers.tick(5 * MINUTE)
  a.target.dispatchEvent(new Event('keydown'))
  a.model.disconnect()
  b.model.disconnect()
  mock.timers.tick(6 * MINUTE)
  a.model.connect(a.target)
  b.model.connect(b.target)
  await delivered()
  mock.timers.tick(250)
  // a's keydown at 5 minutes keeps the session to 15: b learns it although both were asking.
  assert.equal(b.model.state, 'active')
  assert.equal(a.model.state, 'active')
})

test('two models coming back at once still learn of a sign-out made meanwhile in another tab', async () => {
  const channel = `test-${Math.random()}`
  const a1 = track(session({ channel }))
  const a2 = track(session({ channel }))
  const y = track(session({ channel }))
  await delivered()
  a1.model.disconnect()
  a2.model.disconnect()
  mock.timers.tick(MINUTE)
  y.model.expire()
  await delivered()
  a1.model.connect(a1.target)
  a2.model.connect(a2.target)
  await delivered()
  mock.timers.tick(250)
  assert.equal(a1.model.state, 'expired')
  assert.equal(a2.model.state, 'expired')
})

test('a Stay signed in kept while asking is not raised again after another tab extended the session', async () => {
  const channel = `test-${Math.random()}`
  const { model, target, events } = track(session({ channel }))
  const otherTab = new BroadcastChannel(channel)
  try {
    mock.timers.tick(9 * MINUTE)
    model.disconnect()
    model.connect(target)
    model.extend()
    otherTab.postMessage({ type: 'extend', at: Date.now() })
    await delivered()
    mock.timers.tick(250)
    assert.equal(events.filter((event) => event.startsWith('extend')).length, 1)
  } finally {
    otherTab.close()
  }
})

test('activity just before the warning, kept while the other tabs are asked, keeps the warning closed', async () => {
  const { model, target } = track(session({ channel: `test-${Math.random()}` }))
  mock.timers.tick(8 * MINUTE - 100)
  model.disconnect()
  model.connect(target)
  mock.timers.tick(50)
  target.dispatchEvent(new Event('keydown'))
  mock.timers.tick(200)
  assert.equal(model.state, 'active')
  assert.equal(model.expiresAt.getTime(), 1_000_000 + 8 * MINUTE - 50 + 10 * MINUTE)
})

test('a document given to connect is the one whose visibility and back/forward restores are watched', async () => {
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { nodeType: 9, defaultView: win })
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel: false })
  open.push(model)
  const states: string[] = []
  model.addEventListener('change', () => states.push(model.state))
  model.connect(doc)
  // The timer is late (the tab slept): the document's own visibilitychange settles the clock at once.
  mock.timers.setTime(Date.now() + 9 * MINUTE)
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(model.state, 'warning')
})

test('Sign out while the other tabs are asked signs them out too, as a sign-out', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  b.model.disconnect()
  mock.timers.setTime(Date.now() + 11 * MINUTE)
  a.target.dispatchEvent(new Event('keydown'))
  b.model.connect(b.target)
  b.model.expire()
  await delivered()
  assert.equal(a.model.state, 'expired')
  assert.equal(a.events.at(-1), 'expire {"reason":"sign-out","remote":true}')
  assert.equal(b.events.at(-1), 'expire {"reason":"sign-out","remote":false}')
})

test('typing without a pause keeps telling the app, with other tabs on the channel', () => {
  const { model, target } = track(session({ channel: `test-${Math.random()}` }))
  const seen: number[] = []
  model.addEventListener('activity', () => seen.push(Date.now()))
  for (let i = 0; i < 40; i += 1) {
    mock.timers.tick(300)
    target.dispatchEvent(new Event('keydown'))
  }
  // 12 seconds of typing, a key every 300 ms: about one event a second, not one in all.
  assert.ok(seen.length >= 10, `${seen.length} activity events`)
})

test('before the session starts, the full timeout is ahead', () => {
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel: false })
  open.push(model)
  mock.timers.tick(30 * MINUTE)
  assert.equal(model.state, 'active')
  assert.equal(model.remaining, 10 * MINUTE)
  assert.equal(model.expiresAt.getTime(), Date.now() + 10 * MINUTE)
})

test('Stay signed in clicked just before the expiry, while the other tabs are asked, keeps the session', async () => {
  const { model, target, events } = track(session({ channel: `test-${Math.random()}` }))
  mock.timers.tick(10 * MINUTE - 100)
  model.disconnect()
  model.connect(target)
  mock.timers.tick(50)
  model.extend()
  mock.timers.tick(200)
  assert.equal(model.state, 'active')
  assert.ok(!events.some((event) => event.startsWith('expire')))
})

test('Sign out while disconnected still reaches the other tabs', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  a.model.disconnect()
  a.model.expire()
  await delivered()
  assert.equal(b.model.state, 'expired')
})

test('Stay signed in and a new sign-in on a disconnected model reach the other tabs, as Sign out does', async () => {
  const channel = `test-${Math.random()}`
  const a = track(session({ channel }))
  const b = track(session({ channel }))
  await delivered()
  a.model.disconnect()
  mock.timers.tick(9 * MINUTE)
  assert.equal(b.model.state, 'warning')
  a.model.extend()
  await delivered()
  assert.equal(b.model.state, 'active')
})

test('start() on a model the app disconnected runs no timer for a page that is gone', () => {
  const { model, events } = track(session())
  model.disconnect()
  model.start()
  const before = events.length
  mock.timers.tick(30 * MINUTE)
  assert.equal(events.length, before)
})

test('a Stay signed in held while asking is told to the other tabs with the moment of the click', async () => {
  const channel = `test-${Math.random()}`
  const { model, target } = track(session({ channel }))
  const otherTab = new BroadcastChannel(channel)
  const heard: { type: string; at?: number }[] = []
  otherTab.onmessage = (event) => heard.push(event.data)
  try {
    mock.timers.tick(10 * MINUTE - 200)
    model.disconnect()
    model.connect(target)
    mock.timers.tick(10)
    const clickedAt = Date.now()
    model.extend()
    mock.timers.tick(240)
    await delivered()
    assert.equal(heard.find((message) => message.type === 'extend')?.at, clickedAt)
  } finally {
    otherTab.close()
  }
})

test('a page going into the back/forward cache closes its channel, and asks the other tabs when it comes back', async () => {
  const channel = `test-${Math.random()}`
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { nodeType: 9, defaultView: win })
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel })
  open.push(model)
  model.connect(doc)
  const otherTab = new BroadcastChannel(channel)
  const heard: string[] = []
  otherTab.onmessage = (event) => heard.push(event.data.type)
  try {
    await delivered()
    win.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
    // A message sent while the page is cached does not reach it: its channel is closed.
    otherTab.postMessage({ type: 'expire', reason: 'sign-out' })
    await delivered()
    assert.equal(model.state, 'active')
    heard.length = 0
    win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    await delivered()
    assert.deepEqual(heard, ['sync'])
  } finally {
    otherTab.close()
  }
})

test('a page back from the cache whose visibility changes before pageshow waits for the other tabs', async () => {
  const channel = `test-${Math.random()}`
  const win = new EventTarget()
  const doc = Object.assign(new EventTarget(), { nodeType: 9, defaultView: win })
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel })
  open.push(model)
  model.connect(doc)
  const liveTab = new BroadcastChannel(channel)
  liveTab.onmessage = (event) => {
    if (event.data.type === 'sync') liveTab.postMessage({ type: 'state', at: Date.now() - MINUTE })
  }
  try {
    win.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
    mock.timers.setTime(Date.now() + 30 * MINUTE)
    doc.dispatchEvent(new Event('visibilitychange'))
    assert.notEqual(model.state, 'expired')
    win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    await delivered()
    mock.timers.tick(250)
    assert.equal(model.state, 'active')
  } finally {
    liveTab.close()
  }
})

test('the last activity of a window reaches the other tabs from a model the app drives itself', async () => {
  const channel = `test-${Math.random()}`
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel })
  open.push(model)
  const otherTab = new BroadcastChannel(channel)
  const heard: number[] = []
  otherTab.onmessage = (event) => event.data.type === 'activity' && heard.push(event.data.at)
  try {
    model.start()
    mock.timers.tick(2000)
    model.activity()
    mock.timers.tick(300)
    model.activity()
    mock.timers.tick(1000)
    await delivered()
    assert.equal(heard.at(-1), 1_000_000 + 2300)
  } finally {
    otherTab.close()
  }
})

test('a tab whose late timer has not fired yet settles its clock before answering another tab', async () => {
  const channel = `test-${Math.random()}`
  const { model } = track(session({ channel }))
  const asker = new BroadcastChannel(channel)
  const answers: { asking?: boolean }[] = []
  asker.onmessage = (event) => event.data.type === 'state' && answers.push(event.data)
  try {
    // The clock jumps past the expiry without the timer firing (a tab asleep in the background).
    mock.timers.setTime(Date.now() + 30 * MINUTE)
    asker.postMessage({ type: 'sync' })
    await delivered()
    assert.equal(answers.length, 1)
    assert.equal(answers[0].asking, true)
    // Past its expiry it now asks too, and ends once the window passes with no live tab.
    mock.timers.tick(250)
    assert.equal(model.state, 'expired')
  } finally {
    asker.close()
  }
})

test('a negative activityThrottle falls back to the default second', async () => {
  const channel = `test-${Math.random()}`
  const model = new SessionTimeout({ timeout: 10 * MINUTE, warnBefore: 2 * MINUTE, channel, activityThrottle: -5 })
  open.push(model)
  const otherTab = new BroadcastChannel(channel)
  let heard = 0
  otherTab.onmessage = (event) => event.data.type === 'activity' && (heard += 1)
  try {
    model.start()
    await delivered()
    heard = 0
    mock.timers.tick(2000)
    for (let i = 0; i < 5; i += 1) {
      model.activity()
      mock.timers.tick(10)
    }
    await delivered()
    assert.equal(heard, 1)
  } finally {
    otherTab.close()
  }
})

test('an answer whose time is not finite cannot move the clock out of reach', async () => {
  const channel = `test-${Math.random()}`
  const { model, target } = track(session({ channel }))
  const otherTab = new BroadcastChannel(channel)
  otherTab.onmessage = (event) => event.data.type === 'sync' && otherTab.postMessage({ type: 'state', at: Infinity })
  try {
    model.disconnect()
    mock.timers.setTime(Date.now() + 30 * MINUTE)
    model.connect(target)
    await delivered()
    mock.timers.tick(250)
    assert.equal(model.state, 'expired')
  } finally {
    otherTab.close()
  }
})
