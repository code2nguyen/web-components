import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'

const src = fileURLToPath(new URL('../src/engines/native/', import.meta.url))

/** What the engine may weigh for a page with one chart, in gzipped bytes. Being light is its reason to be: raise one only with a reason. */
const LIMIT = 20 * 1024
const LINES_LIMIT = 9 * 1024

/** Every module of the engine an application downloads for `entries`, minified, as one gzipped file each. */
async function weigh(entries: readonly string[]): Promise<number> {
  const result = await build({
    root: src,
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      rollupOptions: { input: entries.map((entry) => `${src}${entry}.ts`), external: /^(d3-|topojson)/, preserveEntrySignatures: 'strict' },
    },
  })
  assert.ok('output' in result)
  const files = new Map(result.output.flatMap((file) => (file.type === 'chunk' ? [[file.fileName, file] as const] : [])))
  // Only what the entries import statically: the graph's own dynamic imports are the other charts.
  const wanted = new Set<string>()
  const visit = (name: string) => {
    const file = files.get(name)
    if (!file || wanted.has(name)) return
    wanted.add(name)
    file.imports.forEach(visit)
  }
  for (const [name, file] of files) if (file.facadeModuleId && entries.some((entry) => file.facadeModuleId === `${src}${entry}.ts`)) visit(name)
  assert.ok(wanted.size >= entries.length)
  return [...wanted].reduce((sum, name) => sum + gzipSync(files.get(name)!.code, { level: 9 }).length, 0)
}

test('the built-in engine stays light for a line, area or bar chart', async () => {
  const size = await weigh(['cartesian'])
  assert.ok(size <= LINES_LIMIT, `${size} bytes, over ${LINES_LIMIT}`)
})

for (const chart of ['pie', 'gauge', 'radar', 'scatter', 'candlestick', 'bar', 'treemap', 'sunburst', 'sankey', 'chord'])
  test(`the built-in engine stays light for a ${chart} chart`, async () => {
    const size = await weigh(['graph', chart])
    assert.ok(size <= LIMIT, `${size} bytes, over ${LIMIT}`)
  })
