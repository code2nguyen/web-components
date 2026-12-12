import assert from 'node:assert/strict'
import test from 'node:test'
import { findInertElements } from './check-inert-elements.mjs'

const tags = (html) => findInertElements(html).map(({ tag }) => tag)

test('flags a light-DOM element left behind defer-hydration', () => {
  assert.deepEqual(tags('<div><c2-area-chart defer-hydration class="chart"></c2-area-chart></div>'), ['c2-area-chart'])
})

test('reports the line of each inert element', () => {
  assert.deepEqual(findInertElements('<main>\n\n<c2-stat defer-hydration></c2-stat>\n</main>'), [{ tag: 'c2-stat', line: 3 }])
})

test('ignores the element an astro-island wraps', () => {
  assert.deepEqual(tags('<astro-island uid="a"><c2-icon-button defer-hydration></c2-icon-button></astro-island>'), [])
})

test('flags a slotted child of an island, which nothing hydrates', () => {
  assert.deepEqual(tags('<astro-island><c2-menu defer-hydration><c2-menu-item defer-hydration></c2-menu-item></c2-menu></astro-island>'), ['c2-menu-item'])
})

test('ignores elements inside a declarative shadow root, which their Lit parent hydrates', () => {
  const html =
    '<c2-card defer-hydration-not><template shadowrootmode="open"><c2-button defer-hydration></c2-button></template></c2-card>' +
    '<c2-x><template shadowroot="open"><c2-y defer-hydration></c2-y></template></c2-x>'
  assert.deepEqual(tags(html), [])
})

test('the shadow root ends with its template: a light-DOM sibling after it is still checked', () => {
  assert.deepEqual(tags('<c2-card><template shadowrootmode="open"><slot></slot></template><c2-badge defer-hydration></c2-badge></c2-card>'), ['c2-badge'])
})

test('ignores tags quoted in scripts, comments and attribute values', () => {
  const html =
    '<script>const s = "<c2-chart defer-hydration></c2-chart>"</script>' +
    '<!-- <c2-chart defer-hydration> -->' +
    '<c2-copy-button value="<c2-icon defer-hydration></c2-icon>"></c2-copy-button>'
  assert.deepEqual(tags(html), [])
})

test('does not match an attribute that only contains the name', () => {
  assert.deepEqual(tags('<c2-chart data-defer-hydration="1" title="defer-hydration"></c2-chart>'), [])
})

test('void and self-closed elements do not unbalance the stack', () => {
  assert.deepEqual(tags('<template shadowrootmode="open"><img src="a.png"><br/><input></template><c2-chart defer-hydration></c2-chart>'), ['c2-chart'])
})

test('a character whose lowercase is longer does not shift the scan past a script', () => {
  assert.deepEqual(tags('<p>' + 'İ'.repeat(12) + '</p><SCRIPT>const s = "<c2-x defer-hydration>"</SCRIPT><c2-chart defer-hydration></c2-chart>'), ['c2-chart'])
})

test('a script ends only at a real </script> end tag, not at a longer name', () => {
  assert.deepEqual(tags('<script>const s = "</scriptx><c2-chart defer-hydration>"</script><c2-stat defer-hydration></c2-stat>'), ['c2-stat'])
})
