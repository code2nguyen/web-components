import assert from 'node:assert/strict'
import test from 'node:test'
import { MDXCodeBlockRemark, scopeCss } from './mdx-codeblock-remark.mjs'

const S = '[data-uid="u"]'
const squash = (css) => css.replace(/\s+/g, ' ').trim()

test('prefixes class-led and tag-led selectors with the frame', () => {
  const css = scopeCss('.muted { --a: 1; }\n  c2-chip.person, kbd { --b: var(--c, #fff); }', S)
  assert.equal(squash(css), `${S} .muted { --a: 1; } ${S} c2-chip.person, ${S} kbd { --b: var(--c, #fff); }`)
})

test('keeps commas inside functional pseudo-classes', () => {
  assert.equal(squash(scopeCss(':is(.a, .b) c2-chip { x: 1 }', S)), `${S} :is(.a, .b) c2-chip { x: 1 }`)
})

test('scopes inside @media, leaves @keyframes alone and drops comments', () => {
  const css = scopeCss('/* note, with { */ @media (max-width: 560px) { .a { x: 1 } } @keyframes spin { from { r: 0 } to { r: 1 } }', S)
  assert.equal(squash(css), `@media (max-width: 560px) { ${S} .a { x: 1 } } @keyframes spin { from { r: 0 } to { r: 1 } }`)
})

/** The element a fence of this markup becomes. */
function compiled(markup) {
  const tree = { type: 'root', children: [{ type: 'code', lang: 'html', meta: 'tag=MdxCodeBlock,label=Test', value: markup }] }
  MDXCodeBlockRemark()(tree)
  return tree.children[0].children.find((child) => child.name)
}
const attribute = (element, name) => element.attributes.find((item) => item.name.toLowerCase() === name).value

test('keeps the indentation of an attribute that spans several lines', () => {
  const yaml = 'services:\n  web:\n    image: acme/web\n\n    ports: [80]'
  assert.equal(attribute(compiled(`<c2-code-editor\n  label="Compose"\n  value="${yaml}"\n></c2-code-editor>`), 'value'), yaml)
  assert.equal(attribute(compiled(`<c2-code-editor value='${yaml}'></c2-code-editor>`), 'value'), yaml)
})

test('keeps it in a child element, and decodes entities as before', () => {
  const outer = compiled('<div>\n  <c2-code-viewer\n    code="if (a &amp;&amp; b) {\n  run()\n}"\n  ></c2-code-viewer>\n</div>')
  const viewer = outer.children.find((child) => child.name === 'CodeViewer')
  assert.equal(attribute(viewer, 'code'), 'if (a && b) {\n  run()\n}')
})
