import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buttonState, devicesIntro, loadAccount, sample, shown, startAccount, type AccountState } from './model.ts'

const phone = { does: 'logout', id: 'phone', name: 'Safari on iPhone' } as const
const office = { does: 'logout', id: 'office', name: 'Firefox on Windows' } as const
const state = (notes: AccountState['notes']) => ({ ...startAccount(), notes })

test('only the action at work runs, and logging out the other devices holds back each of them', () => {
  const one = state({ 'logout phone': { text: '', busy: true } })
  assert.deepEqual(buttonState(one, phone), { running: true, disabled: false })
  for (const action of [office, { does: 'add' }, { does: 'others' }] as const) assert.deepEqual(buttonState(one, action), { running: false, disabled: false })
  const others = state({ others: { text: '', busy: true } })
  assert.deepEqual(buttonState(others, phone), { running: false, disabled: true })
  assert.deepEqual(buttonState(others, { does: 'others' }), { running: true, disabled: false })
  assert.deepEqual(buttonState(others, { does: 'add' }), { running: false, disabled: false })
  // One that failed can be tried again.
  assert.equal(buttonState(state({ 'logout phone': { text: '', failed: true } }), phone).running, false)
})

test('the devices section says when only this one is left', () => {
  const alone = { ...startAccount(), account: { ...sample, devices: sample.devices.filter(({ current }) => current) } }
  assert.equal(devicesIntro(alone), 'Only this device is logged in.')
  assert.equal(shown(alone, {}).others, false)
  assert.match(devicesIntro(startAccount()), /don’t recognize/)
  // A service that cannot list the devices may still have others.
  assert.match(devicesIntro(startAccount({ onLogOutOthers: async () => {} })), /don’t recognize/)
})

test('the lists that load end the loading line, and keep only what is still at work', () => {
  const loading = startAccount({ initial: null })
  assert.equal(loading.message, 'Loading…')
  assert.equal(loadAccount(loading, sample).message, '')
  const notes = { add: { text: 'Waiting for your passkey…', busy: true } }
  const failed = { others: { text: 'Couldn’t log out your other devices.', failed: true } }
  assert.deepEqual(loadAccount({ ...loading, notes: { ...notes, ...failed } }, sample).notes, notes)
})
