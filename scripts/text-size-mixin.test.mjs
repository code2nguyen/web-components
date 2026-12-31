// Safari on iOS reads only the prefixed name, and no engine the browser tests run in does: Chromium treats it as an
// alias, so a component test stays green when that line is lost. This reads the compiled CSS instead.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { compile, NodePackageImporter } from 'sass'

const components = fileURLToPath(new URL('../packages/components', import.meta.url))

/** The selectors whose rules set the property under both names. Vite resolves `@c2n/sass/…` itself; here, the component's node_modules do. */
function selectors(name) {
  const directory = join(components, name)
  const { css } = compile(join(directory, 'src', `${name}.scss`), {
    loadPaths: [join(directory, 'node_modules')],
    importers: [new NodePackageImporter(directory)],
  })
  return [...css.matchAll(/([^{};/]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /(^|\s)-webkit-text-size-adjust: 100%;/.test(body) && /(^|\s)text-size-adjust: 100%;/.test(body))
    .flatMap(([, selector]) => selector.split(',').map((part) => part.trim()))
}

// The text sized by the component's code font variable, and no other: labels, titles, buttons and slots follow the page.
const EXPECTED = {
  'code-viewer': ['.c2-code-viewer-body'],
  'code-editor': ['.c2-code-editor__surface', '.c2-code-editor__fallback', '.c2-code-editor__pending'],
  'log-viewer': ['[part=viewport]', '[part=empty]', '.probe'],
  'change-review': ['.file', '.stats', '.code'],
}

for (const [name, expected] of Object.entries(EXPECTED)) {
  test(`${name} opts its code out of the text enlargement of iOS, under both names`, () => {
    assert.deepEqual(selectors(name), expected)
  })
}
