import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateMarkup } from '../src/lib/validate.ts'
import type { ComponentEntry, ElementEntry, ElementGrammar, Registry } from '../src/registry-types.ts'

// A registry of its own, with the grammar the rules read: `data/registry.json` is a build artifact.
const element = (tag: string, grammar?: ElementGrammar, attributes: string[] = []): ElementEntry => ({
  tag,
  className: '',
  modulePath: `@c2n/components/${tag.slice(3)}`,
  description: '',
  attributes: attributes.map((name) => ({ name, type: '' })),
  slots: [{ name: 'footer' }, { name: 'item' }],
  events: [],
  cssParts: [],
  cssProperties: [],
  grammar,
})
const component = (id: string, elements: ElementEntry[], category = 'Layout'): ComponentEntry => ({
  id,
  package: `@c2n/${id}`,
  title: id,
  description: '',
  category,
  status: 'stable',
  docsUrl: '',
  elements,
  composition: { internal: [], slotted: [], usedBy: [] },
  install: { npm: '', import: '', importClass: '' },
  examples: [],
  hasGallery: false,
})
const tag = (name: string) => [{ tag: name }]
const components = [
  component('tabs', [
    element('c2-tabs', {
      accepts: [
        { slot: 'default', match: tag('c2-tab'), min: 1, max: null },
        { slot: 'default', match: [{ any: true }], min: 0, max: null },
      ],
    }),
    element('c2-tab', { parents: [{ tags: ['c2-tabs', 'c2-tab-nav'] }] }, ['for']),
    element('c2-tab-nav'),
  ]),
  component('table', [
    element('c2-table', { accepts: [{ slot: 'footer', match: tag('c2-pagination'), min: 0, max: 1 }] }),
    element('c2-table-column', { parents: [{ tags: ['c2-table'] }] }, ['field']),
  ]),
  component('pagination', [element('c2-pagination')]),
  component('select', [element('c2-select', { accepts: [{ slot: 'default', match: tag('c2-list-item'), min: 0, max: null, closed: true }] })]),
  component('list-item', [element('c2-list-item')]),
  component('menu', [element('c2-menu'), element('c2-menu-item', { parents: [{ tags: ['c2-menu'], slot: 'item' }] })]),
  component('form-field', [element('c2-form-field', { accepts: [{ slot: 'default', match: [{ protocol: 'field' }, { native: 'input' }], min: 1, max: 1 }] })]),
  component('text-field', [element('c2-text-field', { consumes: ['field'] })]),
  component('card', [element('c2-card', { avoids: [{ match: tag('c2-card'), on: 'descendant', reason: 'a card inside a card reads as nested boxes' }] })]),
  component('chat', [element('c2-chat', { avoids: [{ match: tag('c2-button'), on: 'child', slot: 'default', reason: 'it is not shown' }] })]),
  component('page-header', [element('c2-page-header', { reads: [{ attribute: 'primary', on: 'child', slot: 'footer', max: 1 }] })]),
  component('button', [element('c2-button')]),
  component('line-chart', [element('c2-line-chart', undefined, ['legend'])], 'Chart'),
  component('chart-legend', [
    element('c2-chart-legend', { references: [{ attribute: 'for', match: [{ category: 'chart' }], requires: { legend: 'none' } }] }, ['for']),
  ]),
]
const registry = {
  schemaVersion: 1,
  c2nVersion: '0.0.0',
  categories: ['Layout', 'Chart'],
  components: Object.fromEntries(components.map((c) => [c.id, c])),
  tagIndex: Object.fromEntries(components.flatMap((c) => c.elements.map((e) => [e.tag, c.id]))),
  packageIndex: {},
  theme: { package: '@c2n/theme', install: { npm: '', imports: [] }, tokens: [], mapping: {}, darkMode: '' },
  guides: {},
  protocols: { field: { providers: ['c2-form-field'], consumers: ['c2-text-field'] } },
} as unknown as Registry

const findings = (source: string, filename = 'snippet.html') => validateMarkup(registry, source, filename).findings.filter((f) => f.rule !== 'native-element')
const found = (source: string, filename = 'snippet.html') => findings(source, filename).map((f) => `${f.line}:${f.rule}`)
const severities = (source: string, filename = 'snippet.html') => findings(source, filename).map((f) => `${f.rule}:${f.severity}`)
const page = (body: string) => `<html><body>\n${body}\n</body></html>`

test('an element outside the container it needs is misplaced', () => {
  assert.deepEqual(found('<c2-card><c2-tab>A</c2-tab></c2-card>'), ['1:misplaced-element'])
  assert.deepEqual(found('<c2-tabs><c2-tab>A</c2-tab></c2-tabs>\n<c2-tab-nav><div><c2-tab>A</c2-tab></div></c2-tab-nav>'), [])
  const message = validateMarkup(registry, '<c2-card><c2-tab>A</c2-tab></c2-card>').findings[0].message
  assert.match(message, /`<c2-tab>` belongs inside `<c2-tabs>` or `<c2-tab-nav>` .* inside `<c2-card>`/)
})

test('a container the file may not show is not a finding', () => {
  // A snippet or a component template: the container may be around it.
  assert.deepEqual(found('<c2-tab>A</c2-tab>'), [])
  assert.deepEqual(found('<c2-table-column field="a" />', 'Columns.tsx'), [])
  // A framework component or an expression between the two renders who knows what.
  assert.deepEqual(found('<c2-card><Tabs><c2-tab>A</c2-tab></Tabs></c2-card>', 'App.tsx'), [])
  assert.deepEqual(found('<c2-card>${when(x, () => html`<c2-tab>A</c2-tab>`)}</c2-card>', 'app.ts'), [])
  assert.deepEqual(found('<c2-card><my-tabs><c2-tab>A</c2-tab></my-tabs></c2-card>'), [])
  // A whole page with no container anywhere is certain.
  assert.deepEqual(found(page('<c2-tab>A</c2-tab>'), 'index.html'), ['2:misplaced-element'])
})

test('a child that belongs in a named slot of its container', () => {
  assert.deepEqual(found('<c2-menu><c2-menu-item></c2-menu-item></c2-menu>'), ['1:misplaced-element'])
  assert.deepEqual(found('<c2-menu><c2-menu-item slot="item"></c2-menu-item></c2-menu>'), [])
  assert.deepEqual(found('<c2-menu><c2-menu-item slot={where} /></c2-menu>', 'Menu.tsx'), [])
})

test('a closed slot refuses what it does not list', () => {
  assert.deepEqual(found('<c2-select>\n<c2-list-item>A</c2-list-item>\n<c2-button>B</c2-button>\n</c2-select>'), ['3:unexpected-child'])
  assert.deepEqual(found('<c2-select><c2-list-item>A</c2-list-item><span slot="footer">n</span></c2-select>'), [])
  // Unknown content never fails a closed slot.
  assert.deepEqual(found('<c2-select>{options.map((o) => <Option {...o} />)}<c2-button /></c2-select>', 'Select.tsx'), [])
  assert.deepEqual(found('<c2-select><slot></slot><c2-button>B</c2-button></c2-select>', 'Select.vue'), [])
})

test('too many or too few of a counted child', () => {
  const two = '<c2-table>\n<c2-pagination slot="footer"></c2-pagination>\n<c2-pagination slot="footer"></c2-pagination>\n</c2-table>'
  assert.deepEqual(found(two), ['3:child-count'])
  assert.deepEqual(found('<c2-table><c2-pagination slot="footer"></c2-pagination></c2-table>'), [])
  assert.deepEqual(found('<c2-tabs><div id="a">Panel</div></c2-tabs>'), ['1:child-count'])
  assert.deepEqual(found('<c2-form-field><c2-text-field></c2-text-field><input></c2-form-field>'), ['1:child-count'])
})

test('a count never fails on content the file does not fully show', () => {
  assert.deepEqual(found('<c2-tabs></c2-tabs>'), [])
  assert.deepEqual(found('<c2-tabs>{tabs.map((t) => <c2-tab>{t}</c2-tab>)}<div>Panel</div></c2-tabs>', 'Tabs.tsx'), [])
  assert.deepEqual(found('<c2-tabs><div v-for="p in panels">{{ p }}</div></c2-tabs>', 'Tabs.vue'), [])
  assert.deepEqual(found('<c2-tabs><my-panel></my-panel></c2-tabs>'), [])
  assert.deepEqual(found('<c2-tabs><div>Panel</div>'), [])
})

test('an id reference must name an element of the right kind', () => {
  assert.deepEqual(found('<c2-button id="sales"></c2-button>\n<c2-chart-legend for="sales"></c2-chart-legend>'), ['2:unresolved-reference'])
  assert.deepEqual(found('<c2-line-chart id="sales" legend="none"></c2-line-chart><c2-chart-legend for="sales"></c2-chart-legend>'), [])
  // Nothing with that id: certain only on a whole page whose ids are all written out.
  assert.deepEqual(found('<c2-chart-legend for="sales"></c2-chart-legend>'), [])
  assert.deepEqual(found(page('<c2-chart-legend for="sales"></c2-chart-legend>'), 'index.html'), ['2:unresolved-reference'])
  assert.deepEqual(found('<c2-line-chart id={id} /><c2-chart-legend for="sales" />', 'Chart.tsx'), [])
  assert.deepEqual(found('<c2-line-chart id="sales" /><c2-chart-legend for={id} />', 'Chart.tsx'), [])
})

test('the target of a reference needs what the reference requires', () => {
  assert.deepEqual(found('<c2-line-chart id="sales"></c2-line-chart>\n<c2-chart-legend for="sales"></c2-chart-legend>'), ['1:reference-requirement'])
  assert.deepEqual(found('<c2-line-chart id="sales" legend={legend} /><c2-chart-legend for="sales" />', 'Chart.tsx'), [])
})

test('c2n-ignore silences a grammar finding on its line', () => {
  assert.deepEqual(found('<c2-card>\n<!-- c2n-ignore: rendered inside a tabs wrapper -->\n<c2-tab>A</c2-tab>\n</c2-card>'), [])
})

test('what does nothing is an error; a count, a reference and a container out of sight are warnings', () => {
  assert.deepEqual(severities('<c2-card><c2-tab>A</c2-tab></c2-card>'), ['misplaced-element:error'])
  assert.deepEqual(severities('<c2-menu><c2-menu-item></c2-menu-item></c2-menu>'), ['misplaced-element:error'])
  assert.deepEqual(severities('<c2-select><c2-button>B</c2-button></c2-select>'), ['unexpected-child:error'])
  assert.deepEqual(severities(page('<c2-tab>A</c2-tab>'), 'index.html'), ['misplaced-element:warning'])
  assert.deepEqual(severities('<c2-tabs><div>Panel</div></c2-tabs>'), ['child-count:warning'])
  assert.deepEqual(severities('<c2-button id="x"></c2-button><c2-chart-legend for="x"></c2-chart-legend>'), ['unresolved-reference:warning'])
  assert.deepEqual(severities('<c2-line-chart id="x"></c2-line-chart><c2-chart-legend for="x"></c2-chart-legend>'), ['reference-requirement:warning'])
})

test('more elements marked than the container acts on is a design warning', () => {
  const two =
    '<c2-page-header>\n<c2-button slot="footer" primary>Ship</c2-button>\n<c2-button slot="footer">Print</c2-button>\n<c2-button slot="footer" primary>Export</c2-button>\n</c2-page-header>'
  assert.deepEqual(severities(two), ['marked-child-count:warning'])
  assert.deepEqual(found(two), ['4:marked-child-count'])
  assert.match(findings(two)[0].message, /acts on the first one marked `primary` in its `footer` slot; this is number 2/)
  assert.deepEqual(found('<c2-page-header><c2-button slot="footer" primary>Ship</c2-button><c2-button slot="footer">Print</c2-button></c2-page-header>'), [])
})

test('marks that may not both render are not counted', () => {
  // Two branches of a condition, a bound mark, a loop: the file does not show how many are there at once.
  assert.deepEqual(
    found('<c2-page-header>{a ? <c2-button slot="footer" primary>A</c2-button> : <c2-button slot="footer" primary>B</c2-button>}</c2-page-header>', 'x.tsx'),
    [],
  )
  assert.deepEqual(
    found('<c2-page-header><c2-button slot="footer" primary>A</c2-button><c2-button slot="footer" primary={isMain}>B</c2-button></c2-page-header>', 'x.tsx'),
    [],
  )
  assert.deepEqual(
    found('<c2-page-header><c2-button slot="footer" primary>A</c2-button><c2-button v-if="b" slot="footer" primary>B</c2-button></c2-page-header>', 'x.vue'),
    [],
  )
})

test('content a container discourages is a design warning, through wrappers', () => {
  const nested = '<c2-card>\n<div>\n<c2-card>Inner</c2-card>\n</div>\n</c2-card>\n<c2-card>Beside</c2-card>'
  assert.deepEqual(severities(nested), ['discouraged-content:warning'])
  assert.deepEqual(found(nested), ['3:discouraged-content'])
  assert.equal(findings(nested)[0].message, '`<c2-card>` inside `<c2-card>`: a card inside a card reads as nested boxes.')
  assert.deepEqual(found('<c2-card>\n<!-- c2n-ignore: the inner card is a draggable widget -->\n<c2-card>Inner</c2-card>\n</c2-card>'), [])
})

test('content one slot does not show is fine in another slot', () => {
  assert.deepEqual(found('<c2-chat><c2-button>A</c2-button></c2-chat>'), ['1:discouraged-content'])
  assert.deepEqual(found('<c2-chat><c2-button slot="footer">A</c2-button></c2-chat>'), [])
})

test('a container further up is in sight: a c2 wrapper between the two is not a certain mistake', () => {
  assert.deepEqual(found('<c2-table><c2-card><c2-table-column field="a"></c2-table-column></c2-card></c2-table>'), [])
  assert.deepEqual(found('<c2-card><c2-button><c2-tab>A</c2-tab></c2-button></c2-card>'), ['1:misplaced-element'])
})

test('a mark counts by its presence, whatever its value', () => {
  assert.deepEqual(
    found('<c2-page-header><c2-button slot="footer" primary="false">A</c2-button><c2-button slot="footer" primary>B</c2-button></c2-page-header>'),
    ['1:marked-child-count'],
  )
})

test('a plain wrapper around what a closed slot takes is not reported', () => {
  assert.deepEqual(found('<c2-select><div><c2-list-item>A</c2-list-item></div></c2-select>'), [])
  assert.deepEqual(found('<c2-select><div><span>A</span></div></c2-select>'), ['1:unexpected-child'])
})
