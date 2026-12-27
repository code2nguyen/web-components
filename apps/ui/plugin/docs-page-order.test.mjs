import assert from 'node:assert/strict'
import test from 'node:test'
import { DocsPageOrder, WholeCode } from './docs-page-order.mjs'

const text = (value) => ({ type: 'paragraph', children: [{ type: 'text', value }] })
const heading = (value, depth = 2) => ({ type: 'heading', depth, children: [{ type: 'text', value }] })
const code = (meta) => ({ type: 'code', lang: 'html', meta, value: '' })
const label = (node) => node.children?.[0]?.value ?? node.meta ?? node.type
const order = (children, path = '/site/src/content/components/button.mdx') => {
  const tree = { type: 'root', children }
  DocsPageOrder()(tree, { path })
  return tree.children
}

const page = () => [
  { type: 'mdxjsEsm', value: "import x from 'x'" },
  text('intro'),
  heading('Import'),
  code('tag=CodeBlock'),
  text('peer dependency'),
  heading('Usage'),
  text('how'),
  code('tag=UsageBlock,package=button'),
  text('after'),
  heading('Detail', 3),
  heading('Theming'),
  text('theming'),
]

test('the example comes first, then the import, the description with the usage text, and the sections', () => {
  assert.deepEqual(order(page()).map(label), [
    'mdxjsEsm',
    'Usage',
    'tag=UsageBlock,package=button',
    'Import',
    'tag=CodeBlock',
    'peer dependency',
    'About',
    'intro',
    'how',
    'after',
    'Detail',
    'Theming',
    'theming',
  ])
})

test('a section of Usage becomes a section of the page', () => {
  assert.equal(order(page()).find((node) => label(node) === 'Detail').depth, 2)
})

test('the Usage and Import headings are for screen readers only', () => {
  const hidden = order(page()).filter((node) => node.data?.hProperties?.className?.includes('visually-hidden'))
  assert.deepEqual(hidden.map(label), ['Usage', 'Import'])
})

test('a page without a description or usage text gets no About, and other content is left alone', () => {
  assert.ok(
    !order(page().filter((node) => !['intro', 'how', 'after'].includes(label(node))))
      .map(label)
      .includes('About'),
  )
  assert.deepEqual(order(page(), '/site/src/content/gallery/button.mdx').map(label), page().map(label))
})

test('short inline code stays on one line, long code may break', () => {
  const inline = (value) => ({ type: 'inlineCode', value })
  const tree = { type: 'root', children: [{ type: 'paragraph', children: [inline('--c2-card--gap'), inline('x'.repeat(60))] }] }
  WholeCode()(tree)
  assert.deepEqual(
    tree.children[0].children.map((node) => node.data?.hProperties.className),
    [['whole'], undefined],
  )
})
