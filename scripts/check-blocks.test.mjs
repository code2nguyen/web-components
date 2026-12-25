import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { blockFiles, compareBlocks, deadDocsLinks, shippedBlockFiles } from './check-blocks.mjs'

const docs = 'https://code2nguyen.github.io/web-components/'
const revision = (source) => createHash('sha256').update(source).digest('hex')

/** A registry and a site with one block that agree, for a test to break. */
function published() {
  const file = { filename: 'Chat.vue', source: '<template />', revision: revision('<template />') }
  const blocks = {
    chat: {
      docsUrl: `${docs}blocks/chat/`,
      sources: { vue: { url: `${docs}blocks/chat/vue.json`, version: '1.0.0', files: [{ filename: file.filename, revision: file.revision }] } },
    },
  }
  const record = { id: 'chat', framework: 'vue', version: '1.0.0', files: [file] }
  const site = {
    'blocks/index.json': { blocks: [{ id: 'chat', sources: { vue: './chat/vue.json' } }] },
    'blocks/chat/vue.json': record,
    'blocks/chat/index.html': '<h1>Chat</h1>',
    'llms.txt': `[Chat](${docs}blocks/chat/)`,
    'search-index.json': [{ href: '/web-components/blocks/chat/' }],
  }
  const read = (path) => (typeof site[path] === 'object' ? JSON.stringify(site[path]) : site[path])
  return { blocks, site, record, compare: () => compareBlocks(blocks, read) }
}

test('a registry and a site built from the same sources agree', () => {
  assert.deepEqual(published().compare(), [])
})

for (const [name, change, expected] of [
  ['a changed file', ({ record }) => Object.assign(record.files[0], { source: 'new', revision: revision('new') }), /chat vue: the registry has Chat\.vue/],
  ['a file that is not what its checksum says', ({ record }) => (record.files[0].source = 'edited'), /does not match its own SHA-256/],
  ['a file the registry does not know', ({ record }) => record.files.push({ filename: 'a.css', source: '', revision: revision('') }), /the site has .*a\.css/],
  ['another version', ({ record }) => (record.version = '1.0.1'), /for c2n 1\.0\.0, the site for 1\.0\.1/],
  ['a record at the wrong address', ({ record }) => (record.framework = 'react'), /serves chat react/],
  ['a missing record', ({ site }) => delete site['blocks/chat/vue.json'], /the site has no blocks\/chat\/vue\.json/],
  ['a missing page', ({ site }) => delete site['blocks/chat/index.html'], /no page at blocks\/chat\//],
  ['a block the site does not list', ({ site }) => (site['blocks/index.json'].blocks = []), /blocks\/index\.json has none/],
  ['a block llms.txt leaves out', ({ site }) => (site['llms.txt'] = ''), /llms\.txt does not list it/],
  ['a block the search leaves out', ({ site }) => (site['search-index.json'] = []), /search does not list it/],
  ['a registry with no blocks', ({ blocks }) => delete blocks.chat, /the registry has no blocks/],
])
  test(`reports ${name}`, () => {
    const state = published()
    change(state)
    assert.match(state.compare().join('\n'), expected)
  })

test('reports a docs address of the skill that the site does not have', () => {
  const read = (path) => ({ 'llms.txt': '', 'guides/forms/index.html': '', 'index.html': '' })[path]
  const text = `See ${docs}llms.txt, ${docs}guides/forms, ${docs}guides/forms/ and ${docs}. Not ${docs}guides/gone/.`
  assert.deepEqual(deadDocsLinks(text, read), ['guides/gone/'])
})

test('finds the source of a block in a package, as a file or as a JSON string, and not the block metadata', () => {
  const files = blockFiles()
  const { name, lines } = files.find((file) => file.name.endsWith('login/targets/react.tsx.txt'))
  assert.deepEqual(shippedBlockFiles(lines.join('\n'), files), [name])
  assert.deepEqual(shippedBlockFiles(JSON.stringify({ source: lines.join('\n') }), files), [name])
  assert.deepEqual(shippedBlockFiles(lines.slice(0, lines.length / 2).join('\n'), files), [])
  assert.deepEqual(shippedBlockFiles('{"id":"login","files":[{"filename":"Login.tsx"}]}', files), [])
})
