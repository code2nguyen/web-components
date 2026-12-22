import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatSource, losesPrecision } from './source.ts'

test('formatting matches JSON.stringify and keeps numbers as written, with strings made readable', () => {
  for (const value of [null, 'a "b" \\ {[,:', [], {}, [[], {}], { a: [1, { b: 'x: y' }], c: {}, d: [true, null, -1.5e-7] }]) {
    assert.equal(formatSource(JSON.stringify(value)), JSON.stringify(value, null, 2))
    assert.equal(formatSource(JSON.stringify(value, null, 4)), JSON.stringify(value, null, 2))
  }
  assert.equal(formatSource('{"id":12345678901234567890,"n":1.0,"s":"\\u6771\\/\\n"}'), '{\n  "id": 12345678901234567890,\n  "n": 1.0,\n  "s": "東/\\n"\n}')
})

test('only numbers a double cannot hold lose precision', () => {
  for (const text of [
    '0',
    '-0',
    '1.0',
    '10e-1',
    '1e21',
    '100000000000000000000',
    '0.1',
    '0.30000000000000004',
    '1.50',
    '5e-324',
    '0.10000000000000001',
    '1.1000000000000001',
    '"12345678901234567890"',
  ])
    assert.equal(losesPrecision(`[${text}]`), false, text)
  for (const text of [
    '12345678901234567890',
    '12345678901234567',
    '9007199254740993',
    '72057594037927936',
    '36028797018963968',
    '1e400',
    '-1e-400',
    '0.1234567890123456789',
  ])
    assert.equal(losesPrecision(`[${text}]`), true, text)
})

test('a very long string is no obstacle', () => {
  for (const file of ['A'.repeat(12_000_000), '\n'.repeat(4_000_000)]) assert.equal(losesPrecision(JSON.stringify({ file })), false)
})
