import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build, type Plugin } from 'vite'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const pieces = globSync('engines/echarts/*.ts', { cwd: src })

/** The modules an application's build keeps of `entry`, one of the modules that name pieces of ECharts. */
async function bundled(entry: string, plugins: Plugin[] = []): Promise<string[]> {
  const result = await build({
    root: src,
    configFile: false,
    logLevel: 'silent',
    plugins,
    build: { write: false, minify: false, rollupOptions: { input: `${src}${entry}`, preserveEntrySignatures: 'strict' } },
  })
  assert.ok('output' in result)
  return result.output.flatMap((file) =>
    file.type === 'chunk' ? Object.entries(file.modules).flatMap(([id, { renderedLength }]) => (renderedLength ? [id] : [])) : [],
  )
}

test('ECharts is not imported dynamically, which would keep every chart there is in the bundle', () => {
  for (const file of globSync('**/*.ts', { cwd: src })) {
    const code = readFileSync(`${src}${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')
    assert.doesNotMatch(code, /import\(\s*['"]echarts/, `${file}: read the piece off a static import in src/engines/echarts/`)
  }
})

test('a build keeps the charts a module names and drops the others', async () => {
  const modules = await bundled('engines/echarts/round.ts')
  const has = (chart: string) => modules.some((id) => id.includes(`/echarts/lib/chart/${chart}/`))
  assert.ok(has('pie') && has('gauge') && has('radar'))
  for (const chart of ['sankey', 'treemap', 'candlestick', 'graph', 'funnel']) assert.ok(!has(chart), `${chart} is in the bundle of a pie chart`)
})

test('only the chord module guards for a missing name, which makes some bundlers keep every chart', async () => {
  // The peer range starts at ECharts 5.5, which has no chord chart: webpack fails on the bare read there.
  const guarded = pieces.filter((file) =>
    / in (charts|components|echarts|features|renderers)\b/.test(readFileSync(`${src}${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')),
  )
  assert.deepEqual(
    guarded.map((file) => file.replaceAll('\\', '/')),
    ['engines/echarts/chord.ts'],
  )
  assert.ok(!(await bundled('engines/echarts/sankey.ts')).some((id) => /echarts\/lib\/chart\/(treemap|pie|chord)\//.test(id)))
})

test('the label layout the sankey and chord charts hide overlapping labels with is in the core', async () => {
  const modules = await bundled('engines/echarts/core.ts')
  assert.ok(modules.some((id) => id.includes('/echarts/lib/label/LabelManager')))
})

test('an application without the optional echarts peer still builds', async () => {
  // What Vite puts in the place of an optional peer that is not installed: a module without the names.
  const missing: Plugin = {
    name: 'missing-peer',
    enforce: 'pre',
    resolveId: (id) => (id.startsWith('echarts/') ? `\0${id}` : undefined),
    load: (id) => (id.startsWith('\0echarts/') ? 'export default {}' : undefined),
  }
  for (const piece of pieces) await assert.doesNotReject(bundled(piece, [missing]), piece)
})
