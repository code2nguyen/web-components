import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from '../src/server.ts'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { runnerImport } from 'vite'
import type { BlockSource } from '../../../../apps/ui/src/blocks/catalog.ts'
import { buildBlocks } from './blocks.ts'
import { callLogEntry } from '../src/call-log.ts'
import type { Registry } from '../src/registry-types.ts'

const uiRoot = fileURLToPath(new URL('../../../../apps/ui/src/', import.meta.url))

test('the registry pins the files served by every block endpoint', async () => {
  const blocks = await buildBlocks(uiRoot, 'https://example.org')
  for (const block of Object.values(blocks)) {
    const { module } = await runnerImport<{
      getStaticPaths(): { props: { framework: string } }[]
      GET(context: { props: { framework: string } }): Response
    }>(uiRoot + 'pages/blocks/' + block.id + '/[framework].json.ts', { configFile: false })
    const paths = module.getStaticPaths()
    assert.deepEqual(
      Object.keys(block.sources),
      paths.map(({ props }) => props.framework),
    )
    for (const path of paths) {
      const record = (await module.GET(path).json()) as BlockSource
      assert.equal(record.id, block.id)
      assert.equal(record.framework, path.props.framework)
      assert.deepEqual(block.sources[record.framework], {
        url: block.docsUrl + record.framework + '.json',
        version: record.version,
        files: record.files.map(({ filename, source }) => ({ filename, revision: createHash('sha256').update(source).digest('hex') })),
      })
    }
  }
  const log = callLogEntry({ blocks } as Registry, 'search_examples', { collection: 'blocks', query: 'autosave preferences' })
  assert.equal(log.results, undefined)
  assert.deepEqual(log.blockResults, ['notification-settings'])
})

test('older registries point block requests to the public index', async () => {
  const server = createServer({ c2nVersion: '1.0.0', categories: ['Forms'], components: {}, tagIndex: {}, packageIndex: {} } as Registry)
  const client = new Client({ name: 'legacy', version: '1' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await server.connect(a)
  await client.connect(b)
  try {
    for (const request of [
      { name: 'search_examples', arguments: { query: 'chat', collection: 'blocks' } },
      { name: 'get_pattern', arguments: { id: 'chat' } },
    ]) {
      const result = await client.callTool(request)
      assert.equal(result.isError, true)
      assert.match(JSON.stringify(result.content), /blocks\/index\.json/)
    }
  } finally {
    await client.close()
    await server.close()
  }
})
