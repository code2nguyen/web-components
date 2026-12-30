import assert from 'node:assert/strict'
import { test } from 'node:test'
import { closestIndex, findStep, niceStep, rangeNum } from '../src/engines/native/scale.ts'
import { clean, ticks } from '../src/engines/native/ticks.ts'

test('clean drops the noise of a multiplication and leaves the value', () => {
  assert.equal(clean(0.1 * 3), 0.3)
  assert.equal(clean(1234.5678), 1234.5678)
  assert.equal(clean(0), 0)
  assert.ok(Number.isNaN(clean(NaN)))
})

test('ticks land on multiples of the step, inside the range, without float noise', () => {
  assert.deepEqual(ticks(0, 1, 0.1), [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])
  assert.deepEqual(ticks(3, 21, 5), [5, 10, 15, 20])
  assert.deepEqual(ticks(-7, 7, 5), [-5, 0, 5])
})

test('ticks keep every digit of a time in milliseconds', () => {
  assert.deepEqual(ticks(1798000000001, 1798000000101, 25), [1798000000025, 1798000000050, 1798000000075, 1798000000100])
  assert.deepEqual(ticks(1234567890120, 1234567890140, 5), [1234567890120, 1234567890125, 1234567890130, 1234567890135, 1234567890140])
  assert.deepEqual(ticks(123456, 123456.4, 0.1), [123456, 123456.1, 123456.2, 123456.3, 123456.4])
})

test('findStep has a step for values as large as a token balance in its smallest unit', () => {
  assert.equal(findStep(0, 1.1e18, 250, 30)[0], 2e17)
})

test('findStep takes the smallest step that leaves each label its room', () => {
  const [step, space] = findStep(0, 100, 300, 50)
  assert.equal(step, 20)
  assert.equal(space, 60)
})

test('niceStep is 1, 2, 3 or 5 times a power of ten', () => {
  for (const span of [0.07, 1, 42, 999, 1.3e7]) {
    const step = niceStep(span, 5)
    const lead = clean(step / 10 ** Math.floor(Math.log10(step) + 1e-9))
    assert.ok([1, 2, 3, 5, 10].includes(lead), `${span}: ${step}`)
  }
})

test('rangeNum holds the data and never loses an end', () => {
  for (const [low, high] of [
    [0, 10],
    [-3.2, 4.7],
    [1e6, 1.2e6],
    [5, 5],
    [0, 0],
  ]) {
    const [min, max] = rangeNum(low, high, 0.1, true)
    assert.ok(min <= low && max >= high && min < max, `${low}..${high}: ${min}..${max}`)
  }
})

test('closestIndex finds the nearest of a sorted list, at and past its ends too', () => {
  const values = [0, 10, 20, 40]
  assert.equal(closestIndex(-5, values), 0)
  assert.equal(closestIndex(14, values), 1)
  assert.equal(closestIndex(31, values), 3)
  assert.equal(closestIndex(99, values), 3)
})
