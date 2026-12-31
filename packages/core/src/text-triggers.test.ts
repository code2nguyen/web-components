import assert from 'node:assert/strict'
import { test } from 'node:test'

import { findTextTrigger, matchSuggestions } from './text-triggers.ts'

const at = (text: string, triggers = '@ # /') => findTextTrigger(text, text.length, triggers)

test('a trigger is found at the start of a word, with the word typed so far', () => {
  assert.deepEqual(at('@'), { char: '@', query: '', from: 0 })
  assert.deepEqual(at('Ask @may'), { char: '@', query: 'may', from: 4 })
  assert.deepEqual(at('Line\n#bug'), { char: '#', query: 'bug', from: 5 })
})

test('a trigger inside a word, or one the caret has left, is not one', () => {
  assert.equal(at('maya@example.com'), null)
  assert.equal(at('and/or'), null)
  assert.equal(at('@maya '), null)
  assert.equal(at('Hello'), null)
  assert.equal(at('@maya', ''), null)
})

test('only the text before the caret counts', () => {
  assert.deepEqual(findTextTrigger('Ask @maya today', 7, '@'), { char: '@', query: 'ma', from: 4 })
})

test('the longest trigger wins', () => {
  assert.deepEqual(at('Hi {{first', '{ {{'), { char: '{{', query: 'first', from: 3 })
})

test('a word longer than the window is not searched from its middle', () => {
  assert.equal(at(`x${'@'.repeat(64)}`), null)
  assert.deepEqual(at(`@${'a'.repeat(63)}`), { char: '@', query: 'a'.repeat(63), from: 0 })
})

test('suggestions match their trigger, then their words, then anything', () => {
  const people = [
    { value: '@samir', label: 'Samir Amara', description: 'Design', trigger: '@' },
    { value: '@amelie', label: 'Amélie Roux', trigger: '@' },
    { value: '#design', trigger: '#' },
    { value: 'everywhere' },
  ]
  const labels = (char: string, query: string) => matchSuggestions(people, char, query).map((entry) => entry.value)
  assert.deepEqual(labels('@', ''), ['@samir', '@amelie', 'everywhere'])
  assert.deepEqual(labels('@', 'ame'), ['@amelie'])
  assert.deepEqual(labels('@', 'am'), ['@samir', '@amelie'])
  assert.deepEqual(labels('@', 'mir'), ['@samir'])
  assert.deepEqual(labels('@', 'desi'), ['@samir'])
  assert.deepEqual(labels('#', 'des'), ['#design'])
  assert.equal(matchSuggestions(people, '@', '', 2).length, 2)
})
