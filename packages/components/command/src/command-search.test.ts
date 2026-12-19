import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fuzzyCommandScore } from './command-search.ts'

const score = (query: string, label: string, value = '', keywords = '') => fuzzyCommandScore(query, { label, value, keywords })

test('fuzzy search prefers exact labels, prefixes, word starts and compact partial matches', () => {
  const ranked = ['Set', 'Settings', 'Open Settings', 'Reset profile', 'Send text'].map((label) => score('set', label))
  assert.ok(ranked.every((value, index) => value > (ranked[index + 1] ?? 0)))
  assert.ok(score('stg', 'Settings') > score('stg', 'Start dragging'))
  assert.ok(score('set', 'Reset settings') > score('set', 'Reset profile'))
})

test('fuzzy search recognizes initials, accented labels, aliases and tokens across fields', () => {
  assert.ok(score('os', 'Open Settings') > 0)
  assert.equal(score('  RÉSUMÉ  ', 'Résumé'), score('resume', 'Resume'))
  assert.ok(score('open bill invoice', 'Open account', 'billing', 'payment, invoice') > 0)
  assert.equal(score('open impossible', 'Open account', 'billing', 'payment, invoice'), 0)
  assert.equal(score('xyz', 'Settings'), 0)
  assert.equal(score('   ', 'Settings'), 1)
})
