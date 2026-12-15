import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectProtocols, grammarOf, parseAccepts, parseAvoids, parseParent, parseReads, parseReferences } from './cem-plugin-customize/grammar.js'

test('@accepts reads the slot, the alternatives, the count and closed', () => {
  assert.deepEqual(parseAccepts('default c2-tab 1..*'), { slot: 'default', match: [{ tag: 'c2-tab' }], min: 1, max: null })
  assert.deepEqual(parseAccepts('footer c2-pagination 0..1'), { slot: 'footer', match: [{ tag: 'c2-pagination' }], min: 0, max: 1 })
  assert.deepEqual(parseAccepts('default protocol:field | native:input|native:select 1 closed'), {
    slot: 'default',
    match: [{ protocol: 'field' }, { native: 'input' }, { native: 'select' }],
    min: 1,
    max: 1,
    closed: true,
  })
})

test('@accepts tells "any content" from "any number"', () => {
  assert.deepEqual(parseAccepts('default *'), { slot: 'default', match: [{ any: true }], min: 0, max: null })
  assert.deepEqual(parseAccepts('default c2-table-column *'), { slot: 'default', match: [{ tag: 'c2-table-column' }], min: 0, max: null })
  assert.deepEqual(parseAccepts('default c2-list-item'), { slot: 'default', match: [{ tag: 'c2-list-item' }], min: 0, max: null })
})

test('@accepts keeps a note after " - "', () => {
  assert.deepEqual(parseAccepts('default * - the panels, matched to tabs by id'), {
    slot: 'default',
    match: [{ any: true }],
    min: 0,
    max: null,
    note: 'the panels, matched to tabs by id',
  })
})

test('@accepts refuses what it cannot read, naming the line', () => {
  assert.throws(() => parseAccepts('c2-tab 1..*'), /@accepts c2-tab 1\.\.\*: "1\.\.\*" is not a tag/)
  assert.throws(() => parseAccepts('default Tab'), /"Tab" is not a tag/)
  assert.throws(() => parseAccepts('default c2-tab | '), /nothing after it/)
  assert.throws(() => parseAccepts('default c2-tab 3..1'), /ends below where it starts/)
  assert.throws(() => parseAccepts('default c2-tab many'), /"many" is not understood/)
  assert.throws(() => parseAccepts('default'), /no match given/)
})

test('@parent reads the tags, then a slot and a depth', () => {
  assert.deepEqual(parseParent('c2-tabs | c2-tab-nav'), { tags: ['c2-tabs', 'c2-tab-nav'] })
  assert.deepEqual(parseParent('c2-list depth=3'), { tags: ['c2-list'], depth: 3 })
  assert.deepEqual(parseParent('c2-page-header actions'), { tags: ['c2-page-header'], slot: 'actions' })
  assert.throws(() => parseParent('protocol:field'), /a parent is a tag/)
  assert.throws(() => parseParent('c2-list depth=deep'), /"depth=deep" is not understood/)
})

test('@reads and @references', () => {
  assert.deepEqual(parseReads('primary on child actions'), { attribute: 'primary', on: 'child', slot: 'actions' })
  assert.deepEqual(parseReads('app-shell-toggle on descendant'), { attribute: 'app-shell-toggle', on: 'descendant' })
  assert.throws(() => parseReads('primary in actions'), /expects "on child" or "on descendant"/)
  assert.deepEqual(parseReferences('for category:chart'), { attribute: 'for', match: [{ category: 'chart' }] })
  assert.deepEqual(parseReferences('for c2-line-chart | c2-bar-chart requires legend=none'), {
    attribute: 'for',
    match: [{ tag: 'c2-line-chart' }, { tag: 'c2-bar-chart' }],
    requires: { legend: 'none' },
  })
  assert.throws(() => parseReferences('for c2-line-chart needs legend'), /expected "requires <attribute>=<value>"/)
})

test('detectProtocols reads providers and consumers from the class source', () => {
  const source = `
    @provide({ context: selectedTabContext }) selected = ''
    @consume({ context: accordionContext, subscribe: true }) accordion
    private consumer = new ContextConsumer(this, {
      context: appShellContext,
      subscribe: true,
    })
    private field = new FieldContextConsumer(this)
  `
  assert.deepEqual(detectProtocols(source), { provides: ['selected-tab'], consumes: ['accordion', 'app-shell', 'field'] })
  assert.deepEqual(detectProtocols('class Plain {}'), { provides: [], consumes: [] })
})

test('grammarOf joins the tags and the detected protocols', () => {
  const grammar = grammarOf(
    [
      { name: 'tag', text: 'c2-table' },
      { name: 'slotcomponent', text: 'c2-table-column' },
      { name: 'slotcomponent', text: 'c2-pagination' },
      { name: 'accepts', text: 'default c2-table-column closed' },
      { name: 'accepts', text: 'footer c2-pagination 0..1' },
      { name: 'provides', text: 'field' },
      { name: 'reads', text: 'primary on child actions' },
    ],
    '@provide({ context: pagerContext }) pager',
  )
  assert.deepEqual(grammar, {
    provides: ['pager', 'field'],
    accepts: [
      { slot: 'default', match: [{ tag: 'c2-table-column' }], min: 0, max: null, closed: true },
      { slot: 'footer', match: [{ tag: 'c2-pagination' }], min: 0, max: 1 },
    ],
    reads: [{ attribute: 'primary', on: 'child', slot: 'actions' }],
  })
  assert.equal(grammarOf([{ name: 'tag', text: 'c2-badge' }], 'class Badge {}'), undefined)
})

test('a @slotcomponent needs an @accepts line that names it', () => {
  const tags = [{ name: 'slotcomponent', text: 'c2-menu-item' }]
  assert.throws(() => grammarOf(tags), /@slotcomponent c2-menu-item: no @accepts line names it: add "@accepts <slot> c2-menu-item"/)
  assert.deepEqual(grammarOf([...tags, { name: 'accepts', text: 'menu c2-menu-item | native:hr' }]), {
    accepts: [{ slot: 'menu', match: [{ tag: 'c2-menu-item' }, { native: 'hr' }], min: 0, max: null }],
  })
})

test('a written protocol tag is refused when the source already shows it', () => {
  const source = '@provide({ context: pagerContext }) pager\nprivate field = new FieldContextConsumer(this)'
  assert.throws(() => grammarOf([{ name: 'provides', text: 'pager' }], source), /@provides pager: the source already shows this/)
  assert.throws(() => grammarOf([{ name: 'consumes', text: 'field' }], source), /@consumes field: the source already shows this/)
  // The other direction is not detected, so it is what a written tag is for.
  assert.deepEqual(grammarOf([{ name: 'consumes', text: 'pager' }], source), { provides: ['pager'], consumes: ['field', 'pager'] })
})

test('a grammar tag is its first line: the prose JSDoc attaches after it is not grammar', () => {
  const grammar = grammarOf([{ name: 'parent', text: 'c2-menu | c2-menubar-menu\n\nName the row with an `aria-label`.' }])
  assert.deepEqual(grammar, { parents: [{ tags: ['c2-menu', 'c2-menubar-menu'] }] })
})

test('@reads takes a limit, after the slot or without one', () => {
  assert.deepEqual(parseReads('primary on child actions max=1'), { attribute: 'primary', on: 'child', slot: 'actions', max: 1 })
  assert.deepEqual(parseReads('pinned on descendant max=2'), { attribute: 'pinned', on: 'descendant', max: 2 })
  assert.throws(() => parseReads('primary on child max=1 actions'), /"actions" is not understood/)
  assert.throws(() => parseReads('primary on child actions max=0'), /"max=0" is not understood/)
})

test('@avoids reads the match, where, and the reason it must give', () => {
  assert.deepEqual(parseAvoids('c2-card on descendant - a card inside a card reads as nested boxes'), {
    match: [{ tag: 'c2-card' }],
    on: 'descendant',
    reason: 'a card inside a card reads as nested boxes',
  })
  assert.deepEqual(parseAvoids('c2-table | category:chart on child - too wide - scroll instead'), {
    match: [{ tag: 'c2-table' }, { category: 'chart' }],
    on: 'child',
    reason: 'too wide - scroll instead',
  })
  assert.equal(parseAvoids('c2-card - nested boxes').on, 'descendant')
  assert.throws(() => parseAvoids('c2-card on descendant'), /needs its reason/)
  assert.throws(() => parseAvoids('* - anything'), /would discourage all content/)
  assert.throws(() => parseAvoids('c2-card on sibling - no'), /expected "on child" or "on descendant"/)
  assert.deepEqual(grammarOf([{ name: 'avoids', text: 'c2-card - nested boxes' }]), {
    avoids: [{ match: [{ tag: 'c2-card' }], on: 'descendant', reason: 'nested boxes' }],
  })
})
