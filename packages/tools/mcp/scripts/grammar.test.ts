import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contractDescription, mergeGrammar, oneSidedProtocols, protocolsOf, shownChildren } from './grammar.ts'
import type { ElementEntry, ElementGrammar } from '../src/registry-types.ts'

const element = (tag: string, grammar?: ElementGrammar) => ({ tag, grammar }) as ElementEntry

test('mergeGrammar adds what a superclass declares to the element’s own, once', () => {
  const columns = { slot: 'default', match: [{ tag: 'c2-table-column' }], min: 0, max: null }
  const merged = mergeGrammar([
    { accepts: [{ slot: 'toolbar', match: [{ any: true as const }], min: 0, max: null }], provides: ['pager'] },
    undefined,
    { accepts: [columns], provides: ['pager'], consumes: ['field'] },
    { accepts: [{ ...columns }] },
  ])
  assert.deepEqual(
    merged?.accepts?.map((accept) => accept.slot),
    ['toolbar', 'default'],
  )
  assert.deepEqual(merged?.provides, ['pager'])
  assert.deepEqual(merged?.consumes, ['field'])
})

test('mergeGrammar returns nothing for a chain that says nothing', () => {
  assert.equal(mergeGrammar([undefined, {}]), undefined)
})

test('protocolsOf lists providers and consumers by tag, sorted, with what is known of a core protocol', () => {
  const protocols = protocolsOf(
    [
      { elements: [element('c2-text-field', { consumes: ['field'] }), element('c2-form-field', { provides: ['field'] })] },
      { elements: [element('c2-checkbox', { consumes: ['field'] }), element('c2-badge')] },
      { elements: [element('c2-tabs', { provides: ['selected-tab'] })] },
    ],
    (name) => (name === 'field' ? { module: '@c2n/core/contexts/field.js', description: 'The field contract.' } : undefined),
  )
  assert.deepEqual(Object.keys(protocols), ['field', 'selected-tab'])
  assert.deepEqual(protocols.field, {
    module: '@c2n/core/contexts/field.js',
    description: 'The field contract.',
    providers: ['c2-form-field'],
    consumers: ['c2-checkbox', 'c2-text-field'],
  })
  assert.deepEqual(protocols['selected-tab'], { providers: ['c2-tabs'], consumers: [] })
})

test('contractDescription takes the first paragraph of the module’s opening doc comment', () => {
  const source = `import { x } from 'y'\n\n/**\n * Shared contract between a field\n * and its control.\n *\n * More detail.\n */\n\n/** Another. */\nexport const A = 1\n`
  assert.equal(contractDescription(source), 'Shared contract between a field and its control.')
  assert.equal(contractDescription('export const A = 1'), undefined)
})

test('oneSidedProtocols names a protocol with a provider and no consumer, or the reverse', () => {
  const problems = oneSidedProtocols({
    field: { providers: ['c2-form-field'], consumers: ['c2-text-field'] },
    pager: { providers: ['c2-table'], consumers: [] },
    swipe: { providers: [], consumers: ['c2-a', 'c2-b', 'c2-c', 'c2-d'] },
  })
  assert.equal(problems.length, 2)
  assert.match(problems[0], /protocol 'pager' has a provider \(c2-table\) and no consumer/)
  assert.match(problems[1], /protocol 'swipe' has consumers \(c2-a, c2-b, c2-c, …\) and no provider/)
})

test('a count of 0 turns what a superclass accepts into content to avoid', () => {
  const list = { accepts: [{ slot: 'default', match: [{ tag: 'c2-chat-message' }], min: 0, max: null }] }
  const history = { accepts: [{ slot: 'default', match: [{ tag: 'c2-chat-message' }], min: 0, max: 0, note: 'not shown: use items' }] }
  assert.deepEqual(mergeGrammar([history, list]), {
    avoids: [{ match: [{ tag: 'c2-chat-message' }], on: 'child', slot: 'default', reason: 'not shown: use items' }],
  })
  // Nor is it listed among the children to write.
  assert.deepEqual(shownChildren(['c2-chat-message', 'c2-button'], mergeGrammar([history, list])), ['c2-button'])
  assert.deepEqual(shownChildren(['c2-chat-message'], mergeGrammar([list])), ['c2-chat-message'])
})

test('what a subclass says of a slot replaces what it inherits for that slot', () => {
  const kanban = {
    accepts: [
      { slot: 'default', match: [{ tag: 'c2-kanban-column' }], min: 0, max: null },
      { slot: 'toolbar', match: [{ any: true as const }], min: 0, max: null },
    ],
  }
  const board = { accepts: [{ slot: 'default', match: [{ any: true as const }], min: 0, max: null, note: 'a legend' }] }
  assert.deepEqual(mergeGrammar([board, kanban]), {
    accepts: [
      { slot: 'default', match: [{ any: true }], min: 0, max: null, note: 'a legend' },
      { slot: 'toolbar', match: [{ any: true }], min: 0, max: null },
    ],
  })
  // Several lines of the class's own for one slot all stay.
  const tabs = {
    accepts: [
      { slot: 'default', match: [{ tag: 'c2-tab' }], min: 0, max: null },
      { slot: 'default', match: [{ any: true as const }], min: 0, max: null },
    ],
  }
  assert.equal(mergeGrammar([tabs, kanban])?.accepts?.filter((accept) => accept.slot === 'default').length, 2)
})
