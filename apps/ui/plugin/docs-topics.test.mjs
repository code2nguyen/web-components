import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DocsTopics, GalleryCards, When } from './docs-topics.mjs'

const text = (value) => ({ type: 'text', value })
const heading = (title) => ({ type: 'heading', depth: 2, children: [text(title)] })
const paragraph = (value) => ({ type: 'paragraph', children: [text(value)] })
const page = (...nodes) => ({ type: 'root', children: nodes })
const DOCS = { path: '/site/src/content/components/grid.mdx' }
const TOPICS = {
  grid: [
    { id: 'edit', title: 'Edit', description: '', sections: [{ title: 'Checking a cell’s value', examples: ['Checked'] }] },
    { id: 'sort', title: 'Sort', description: '', sections: [{ title: 'Sort cycles' }] },
  ],
}
const sections = () => [
  { type: 'mdxjsEsm', value: 'import x from "x"' },
  heading('Usage'),
  heading('Import'),
  heading('About'),
  paragraph('What it is.'),
  heading('Sort cycles'),
  paragraph('Sorting.'),
  heading("Checking a cell's value"),
  paragraph('Checking.'),
  paragraph('More.'),
]
const named = (node) => node.attributes?.find(({ name }) => name === '$when')?.value.data.estree.body[0].expression

test('the sections are sorted into their topics, with the examples after the first paragraph', () => {
  const tree = page(...sections())
  DocsTopics(TOPICS)(tree, DOCS)
  const [esm, start, about, edit, sort] = tree.children
  assert.equal(esm.type, 'mdxjsEsm')
  assert.deepEqual(
    [start, about, edit, sort].map((topic) => named(topic).right.value),
    ['start', 'about', 'edit', 'sort'],
  )
  assert.deepEqual(
    edit.children.map((node) => node.name ?? node.type),
    ['heading', 'paragraph', 'TopicExamples', 'paragraph'],
  )
  assert.equal(edit.children[2].attributes.find(({ name }) => name === 'labels').value, '["Checked"]')
  assert.equal(sort.children.length, 2)
})

test('a section no topic names, and a name that is no section, fail the build', () => {
  assert.throws(() => DocsTopics(TOPICS)(page(...sections(), heading('Forgotten')), DOCS), /names the section "Forgotten"/)
  assert.throws(() => DocsTopics(TOPICS)(page(...sections().slice(0, 7)), DOCS), /has no section "Checking a cell’s value"/)
})

test('the overview of a family of components is all topics', () => {
  const file = { path: '/site/src/content/overviews/grid.mdx' }
  const tree = page(sections()[0], ...sections().slice(5))
  DocsTopics(TOPICS)(tree, file)
  assert.deepEqual(
    tree.children.slice(1).map((topic) => named(topic).right.value),
    ['edit', 'sort'],
  )
  assert.throws(() => DocsTopics(TOPICS)(page(paragraph('Lost.'), ...sections().slice(5)), file), /every text of an overview is in a section/)
})

test('a component without topics, and any other page, stays as it is', () => {
  for (const path of ['/site/src/content/components/button.mdx', '/site/src/content/guides/grid.mdx']) {
    const tree = page(...sections())
    DocsTopics(TOPICS)(tree, { path })
    assert.deepEqual(tree, page(...sections()))
  }
})

test('the cards, the code and the grids of a gallery know what a page borrows', () => {
  const element = (name, attributes = [], children = []) => ({ type: 'mdxJsxFlowElement', name, attributes, children })
  const card = element('MdxCodeBlock', [{ type: 'mdxJsxAttribute', name: 'label', value: 'Sorted' }])
  const code = element('CodeBlock')
  const grid = element('GalleryGrid', [], [card])
  GalleryCards()(page(grid, code), { path: '/site/src/content/gallery/grid.mdx' })
  assert.equal(named(card).operator, '||')
  assert.equal(named(card).right.arguments[0].value, 'Sorted')
  assert.equal(named(code).operator, '!')
  assert.equal(grid.attributes[0].name, 'only')
})

test('a condition goes around the element, whose other props stay', () => {
  const key = (name) => ({ type: 'Property', key: { type: 'Identifier', name }, value: { type: 'Identifier', name: `value_${name}` } })
  const inner = {
    type: 'CallExpression',
    callee: { type: 'Identifier', name: '_jsx' },
    arguments: [
      { type: 'Identifier', name: 'B' },
      { type: 'ObjectExpression', properties: [key('$when')] },
    ],
  }
  const outer = {
    type: 'CallExpression',
    callee: { type: 'Identifier', name: '_jsxs' },
    arguments: [
      { type: 'Identifier', name: 'A' },
      { type: 'ObjectExpression', properties: [key('id'), { ...key('children'), value: inner }] },
    ],
  }
  const program = { type: 'Program', body: [{ type: 'ExpressionStatement', expression: outer }] }
  When()(program)
  assert.equal(program.body[0].expression.type, 'CallExpression')
  const [id, children] = program.body[0].expression.arguments[1].properties
  assert.equal(id.key.name, 'id')
  assert.equal(children.value.type, 'ConditionalExpression')
  assert.equal(children.value.test.name, 'value_$when')
  assert.equal(children.value.consequent.arguments[1].properties.length, 0)
  assert.equal(children.value.alternate.value, null)
})
