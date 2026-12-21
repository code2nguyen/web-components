import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VariableRowWindow } from './table-variable-window.ts'

test('measured body and detail offsets restore the same anchor', () => {
  const window = new VariableRowWindow()
  const rowAt = (index: number) => index
  window.configure(100, 36, [5], 80, rowAt, true)
  const before = window.anchor(400, 200)
  assert.deepEqual(before, { index: 8, within: 32 })
  assert.equal(window.measure(5, 100, 300, 5), true)
  const adjusted = window.restore(before, 200)
  assert.equal(adjusted, 684)
  assert.deepEqual(window.anchor(adjusted, 200), before)
  window.configure(100, 36, [], 80, rowAt, false)
  assert.equal(window.restore(before, 200), 384)
  window.configure(100, 36, [], 80, (index) => `replacement-${index}`, false)
  assert.equal(window.restore(before, 200), 320)
})

test('sparse measurements above 32-bit row counts preserve capped scroll coordinates', () => {
  const window = new VariableRowWindow()
  const count = 2 ** 32 + 100
  const target = 2 ** 32 + 20
  window.configure(count, 36, [target - 1], 120, (index) => index, true)
  assert.equal(window.measure(target - 1, 200, 600, target - 1), true)
  const position = window.scrollTo(target, 0, 320)
  const range = window.range(position, 320, 6)
  assert.ok(range.start <= target && target < range.end)
  assert.ok(range.end - range.start < 40)
  assert.ok(position < 8_200_000)
  const anchor = window.anchor(position, 320)
  assert.ok(Math.abs(window.restore(anchor, 320) - position) < 0.1)
})

test('non-integer counts and indices cannot enter the sparse height index', () => {
  const window = new VariableRowWindow()
  window.configure(10.5, 36, [], 0, (index) => index, true)
  assert.equal(window.range(0, 1000, 0).end, 10)
  assert.equal(window.measure(1.5, 100, undefined, 'row'), false)
  assert.equal(window.scrollTo(5.5, 0, 100), window.scrollTo(5, 0, 100))
  window.configure(Infinity, 36, [], 0, (index) => index, true)
  assert.equal(window.range(0, 100, 0).end, 0)
})
