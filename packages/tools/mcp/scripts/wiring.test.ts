import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeWiring, summarize, withoutGrammar, type WiringResult } from './readiness/wiring.ts'
import type { ElementEntry, ElementGrammar, Registry } from '../src/registry-types.ts'

const element = (tag: string, grammar?: ElementGrammar): ElementEntry => ({
  tag,
  className: '',
  modulePath: '',
  description: '',
  attributes: [{ name: 'for', type: '' }],
  slots: [{ name: 'actions' }],
  events: [],
  cssParts: [],
  cssProperties: [],
  grammar,
})
const components = {
  tabs: [
    element('c2-tabs', { accepts: [{ slot: 'default', match: [{ tag: 'c2-tab' }], min: 1, max: null }], provides: ['selected-tab'] }),
    element('c2-tab', { parents: [{ tags: ['c2-tabs'] }], consumes: ['selected-tab'] }),
  ],
  card: [element('c2-card')],
  button: [element('c2-button')],
  'page-header': [element('c2-page-header', { reads: [{ attribute: 'primary', on: 'child', slot: 'actions' }] })],
}
const registry = {
  components: Object.fromEntries(Object.entries(components).map(([id, elements]) => [id, { id, category: 'Layout', elements }])),
  tagIndex: Object.fromEntries(Object.entries(components).flatMap(([id, elements]) => elements.map((e) => [e.tag, id]))),
  packageIndex: {},
  theme: { package: '@c2n/theme', install: { npm: '', imports: [] }, tokens: [], mapping: {}, darkMode: '' },
  guides: {},
  protocols: { 'selected-tab': { providers: ['c2-tabs'], consumers: ['c2-tab'] } },
} as unknown as Registry
const task = { id: 'tabs', requirement: '', expect: [], tags: ['c2-tabs', 'c2-tab'] }

test('withoutGrammar leaves a registry as it was before the grammar, keeping what a container reads', () => {
  const before = withoutGrammar(registry)
  assert.equal(before.protocols, undefined)
  assert.equal(before.components.tabs.elements[0].grammar, undefined)
  assert.equal(before.components.tabs.elements[1].grammar, undefined)
  assert.deepEqual(before.components['page-header'].elements[0].grammar, { reads: [{ attribute: 'primary', on: 'child', slot: 'actions' }] })
  // The registry it was made from is untouched: both arms are graded against it.
  assert.ok(registry.components.tabs.elements[1].grammar?.parents)
})

test('gradeWiring counts grammar findings and a container attribute outside its container, apart from other errors', () => {
  const bad = gradeWiring(registry, task, '<c2-card><c2-tab>A</c2-tab></c2-card>\n<c2-button slot="actions" primary>Go</c2-button>\n<c2-tab nope>B</c2-tab>')
  assert.equal(bad.complete, false)
  assert.deepEqual(
    bad.wiring.map((line) => line.split(':')[0]),
    ['misplaced-element', 'unknown-attribute'],
  )
  assert.equal(bad.otherErrors, 1)
  const good = gradeWiring(registry, task, '<c2-tabs><c2-tab for="a">A</c2-tab><div id="a">Panel</div></c2-tabs>')
  assert.deepEqual(good, { complete: true, wiring: [], otherErrors: 0 })
  assert.deepEqual(gradeWiring(registry, task, ''), { complete: false, wiring: [], otherErrors: 0 })
})

test('the grammar-less registry finds no wiring bug in the same markup: the rules have nothing to check', () => {
  assert.deepEqual(gradeWiring(withoutGrammar(registry), task, '<c2-card><c2-tab>A</c2-tab></c2-card>').wiring, [])
})

test('summarize adds the arms up per task', () => {
  const grade = (wiring: number, complete = true) => ({ complete, wiring: Array.from({ length: wiring }, () => 'x'), otherErrors: 0 })
  const results: WiringResult[] = [
    { id: 'a', first: grade(2), final: grade(0), tools: ['get_component', 'validate_markup'], validated: true, costUsd: 0.4 },
    { id: 'b', first: grade(1), final: grade(1, false), tools: ['get_component'], validated: false, costUsd: 0.31 },
    { id: 'c', first: grade(0), final: grade(0), tools: [], validated: false },
  ]
  assert.deepEqual(summarize(results), {
    tasks: 3,
    complete: 2,
    firstDraftWiringBugs: 3,
    tasksWithFirstDraftBug: 2,
    finalWiringBugs: 1,
    tasksWithFinalBug: 1,
    finalOtherErrors: 0,
    calls: 3,
    costUsd: 0.71,
  })
})
