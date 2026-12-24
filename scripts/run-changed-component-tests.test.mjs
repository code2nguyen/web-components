import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  buildImportGraph,
  findComponentTestDirectories,
  hasGlobalTestImpact,
  rootManifestImpact,
  selectComponentTestDirectories,
  shardCount,
  shardMatrix,
} from './run-changed-component-tests.mjs'

const suites = ['packages/components/button/test', 'packages/components/chat-input/test', 'packages/components/select/test']

test('selects only directly changed component packages', () => {
  assert.deepEqual(selectComponentTestDirectories(['packages/components/button/src/button.ts', 'apps/ui/src/pages/index.astro'], suites), [
    'packages/components/button/test',
  ])
})

test('selects the @c2n/data suite for that package and for a core module it loads, without the umbrella', () => {
  const available = [...suites, 'packages/data/test', 'packages/umbrella/test']
  const graph = { packages: [{ directory: 'packages/data', name: '@c2n/data', specifiers: ['@c2n/core/csv.js'] }], iconPackages: {}, coreImports: { csv: [] } }
  assert.deepEqual(selectComponentTestDirectories(['packages/data/src/file.ts'], available, { graph }), ['packages/data/test'])
  assert.ok(selectComponentTestDirectories(['packages/core/src/csv.ts'], available, { graph }).includes('packages/data/test'))
})

test('selects every changed component package once', () => {
  assert.deepEqual(
    selectComponentTestDirectories(
      ['packages/components/select/src/select.ts', 'packages/components/chat-input/test/chat-input.spec.ts', 'packages/components/select/src/select.scss'],
      suites,
    ),
    ['packages/components/chat-input/test', 'packages/components/select/test'],
  )
})

test('runs all suites for shared runtime and test infrastructure changes', () => {
  for (const file of ['packages/core/src/dom-helper.ts', 'packages/tools/sass/variables.scss', 'tests/component-fixture.ts', 'playwright.config.ts']) {
    assert.equal(hasGlobalTestImpact([file]), true)
    assert.deepEqual(selectComponentTestDirectories([file], suites), suites)
  }
})

test('ignores packages without a component suite', () => {
  assert.deepEqual(selectComponentTestDirectories(['packages/components/table/src/table.ts'], suites), [])
})

test('runs the @c2n/components suite for any component change and for its own', () => {
  const withUmbrella = [...suites, 'packages/umbrella/test']
  assert.deepEqual(selectComponentTestDirectories(['packages/components/table/src/table.ts'], withUmbrella), ['packages/umbrella/test'])
  assert.deepEqual(selectComponentTestDirectories(['packages/components/button/src/button.ts'], withUmbrella), [
    'packages/components/button/test',
    'packages/umbrella/test',
  ])
  assert.deepEqual(selectComponentTestDirectories(['packages/umbrella/index.js'], withUmbrella), ['packages/umbrella/test'])
  assert.deepEqual(selectComponentTestDirectories(['apps/ui/src/pages/index.astro'], withUmbrella), [])
})

const graph = {
  packages: [
    { directory: 'packages/components/button', name: '@c2n/button', specifiers: ['@c2n/core/lit-helper.js', '@c2n/feather-icons/icons/x.js'] },
    { directory: 'packages/components/select', name: '@c2n/select', specifiers: ['@c2n/core/dom-helper.js', '@c2n/button'] },
    { directory: 'packages/components/chat-input', name: '@c2n/chat-input', specifiers: ['@c2n/core/contexts/field.js', '@c2n/symbols/symbols/empty.js'] },
    { directory: 'packages/icons/feather-icons', name: '@c2n/feather-icons', specifiers: [] },
    { directory: 'packages/icons/symbols', name: '@c2n/symbols', specifiers: ['@c2n/core/element-helper.js'] },
  ],
  iconPackages: { 'feather-icons': '@c2n/feather-icons', symbols: '@c2n/symbols' },
  coreImports: { 'dom-helper': [], 'lit-helper': [], 'element-helper': [], 'contexts/field': ['dom-helper'], 'pan-zoom': [] },
}
const withUmbrella = [...suites, 'packages/umbrella/test']
const noManifestImpact = { 'package.json': false, 'pnpm-lock.yaml': false, 'packages/core/package.json': false }

test('with an import graph, a core module runs every package loading it, directly or through another package', () => {
  // Select loads Button, which imports lit-helper.
  assert.deepEqual(selectComponentTestDirectories(['packages/core/src/lit-helper.ts'], withUmbrella, { graph }), [
    'packages/components/button/test',
    'packages/components/select/test',
    'packages/umbrella/test',
  ])
  // contexts/field imports dom-helper.
  assert.deepEqual(selectComponentTestDirectories(['packages/core/src/dom-helper.ts'], withUmbrella, { graph }), [
    'packages/components/chat-input/test',
    'packages/components/select/test',
    'packages/umbrella/test',
  ])
  // Through an icon set: the chat input loads symbols, which imports element-helper.
  assert.deepEqual(selectComponentTestDirectories(['packages/core/src/element-helper.ts'], withUmbrella, { graph }), [
    'packages/components/chat-input/test',
    'packages/umbrella/test',
  ])
  // A module nothing imports yet, and core's unit tests, reach no suite.
  assert.deepEqual(selectComponentTestDirectories(['packages/core/src/pan-zoom.ts', 'packages/core/src/pan-zoom.test.ts'], withUmbrella, { graph }), [])
})

test('with an import graph, an icon set runs the packages loading it; core config still runs everything', () => {
  assert.deepEqual(
    selectComponentTestDirectories(['packages/icons/feather-icons/src/icons/x.ts', 'packages/icons/feather-icons/src/icons/y.ts'], withUmbrella, { graph }),
    ['packages/components/button/test', 'packages/components/select/test', 'packages/umbrella/test'],
  )
  assert.deepEqual(selectComponentTestDirectories(['packages/core/tsconfig.json'], withUmbrella, { graph }), withUmbrella)
})

test('a component change runs its own suite, not those of the components built on it', () => {
  assert.deepEqual(selectComponentTestDirectories(['packages/components/button/src/button.ts'], withUmbrella, { graph }), [
    'packages/components/button/test',
    'packages/umbrella/test',
  ])
})

test('root manifests run everything unless the change cannot reach the suites', () => {
  const files = ['package.json', 'pnpm-lock.yaml', 'packages/core/package.json']
  for (const file of files) {
    assert.equal(hasGlobalTestImpact([file], { graph }), true)
    assert.equal(hasGlobalTestImpact([file], { graph, manifestImpact: { [file]: true } }), true)
    assert.equal(hasGlobalTestImpact([file], { graph, manifestImpact: noManifestImpact }), false)
  }
})

test('rootManifestImpact: new lockfile packages, workspace links and new core exports do not count', () => {
  const root = (extra) => JSON.stringify({ name: 'root', devDependencies: { vite: '7.0.0' }, ...extra })
  assert.equal(rootManifestImpact('package.json', root(), root()), false)
  assert.equal(rootManifestImpact('package.json', root(), root({ devDependencies: { vite: '7.1.0' } })), true)
  assert.equal(rootManifestImpact('package.json', undefined, root()), true)

  // A pnpm-lock.yaml in miniature: the root importer, one `packages` and one `snapshots` entry per resolved package.
  const lock = ({ snapshots = { 'lit@3.0.0': [] }, importers = [], overrides = '', rootLit = '3.0.0', rootExtra = [] } = {}) =>
    [
      "lockfileVersion: '9.0'",
      '',
      ...(overrides ? ['overrides:', overrides, ''] : []),
      'importers:',
      '  .:',
      '    devDependencies:',
      '      lit:',
      '        specifier: ^3.0.0',
      `        version: ${rootLit}`,
      ...rootExtra,
      ...importers,
      '',
      'packages:',
      ...Object.keys(snapshots).flatMap((key) => [`  ${key}:`, `    resolution: {integrity: sha512-${key}}`, '']),
      'snapshots:',
      ...Object.entries(snapshots).flatMap(([key, lines]) => [`  ${key}:${lines.length ? '' : ' {}'}`, ...lines, '']),
    ].join('\n')
  const newComponent = [
    '  packages/components/new:',
    '    dependencies:',
    "      '@c2n/core':",
    '        specifier: workspace:*',
    '        version: link:../../core',
  ]
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock(), lock({ snapshots: { 'lit@3.0.0': [], 'd3-geo@3.1.0': [] }, importers: newComponent })), false)
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock(), lock({ snapshots: { 'lit@3.1.0': [] } })), true)
  // An upgrade can add the new version beside the old one, which another package still uses: the importer moved.
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock(), lock({ snapshots: { 'lit@3.0.0': [], 'lit@3.1.0': [] }, rootLit: '3.1.0' })), true)
  // A new component's package added to an existing importer (apps/ui, the umbrella) is bookkeeping.
  const newLink = ["      '@c2n/new':", '        specifier: workspace:*', '        version: link:packages/components/new']
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock(), lock({ rootExtra: newLink, importers: newComponent })), false)
  // A dependency an importer had is gone.
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock({ rootExtra: newLink }), lock()), true)
  assert.equal(
    rootManifestImpact('pnpm-lock.yaml', lock(), lock({ snapshots: { 'lit@3.0.0': ['    dependencies:', "      '@lit/reactive-element': 2.1.0"] } })),
    true,
  )
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock({ snapshots: { 'lit@3.0.0': [], 'old@1.0.0': [] } }), lock()), true)
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock(), lock({ overrides: '  lit: 3.0.0' })), true)
  assert.equal(rootManifestImpact('pnpm-lock.yaml', lock(), '{'), true)

  const core = (exports, extra) => JSON.stringify({ name: '@c2n/core', exports, ...extra })
  const domHelper = { './dom-helper.js': { types: './dist/dom-helper.d.ts', default: './dist/dom-helper.js' } }
  const panZoom = { './pan-zoom.js': { types: './dist/pan-zoom.d.ts', default: './dist/pan-zoom.js' } }
  assert.equal(rootManifestImpact('packages/core/package.json', core(domHelper), core({ ...domHelper, ...panZoom })), false)
  assert.equal(rootManifestImpact('packages/core/package.json', core({ ...domHelper, ...panZoom }), core(domHelper)), true)
  assert.equal(rootManifestImpact('packages/core/package.json', core(domHelper), core(domHelper, { dependencies: { lit: '3' } })), true)
})

test('shardCount gives Firefox and WebKit smaller shards than Chromium, and keeps a small run in one', () => {
  for (const browser of ['chromium', 'firefox', 'webkit']) {
    assert.equal(shardCount(0, browser), 1)
    assert.equal(shardCount(3, browser), 1)
  }
  assert.equal(shardCount(15), 1)
  assert.equal(shardCount(16), 2)
  assert.equal(shardCount(202), 4)
  assert.equal(shardCount(8, 'firefox'), 1)
  assert.equal(shardCount(9, 'firefox'), 2)
  assert.equal(shardCount(202, 'firefox'), 6)
  assert.equal(shardCount(202, 'webkit'), 6)
  assert.throws(() => shardCount(20, 'Firefox'), /No sharding for browser "Firefox"/)
})

test('shardMatrix lists one job per browser and shard, within 20 jobs on a full run', () => {
  assert.deepEqual(shardMatrix(2), [
    { browser: 'chromium', shard: 1, total: 1 },
    { browser: 'firefox', shard: 1, total: 1 },
    { browser: 'webkit', shard: 1, total: 1 },
  ])
  const full = shardMatrix(202)
  assert.equal(full.length, 16)
  const shards = (browser) => full.filter((job) => job.browser === browser).map((job) => `${job.shard}/${job.total}`)
  assert.deepEqual(shards('chromium'), ['1/4', '2/4', '3/4', '4/4'])
  assert.deepEqual(shards('firefox'), ['1/6', '2/6', '3/6', '4/6', '5/6', '6/6'])
  assert.deepEqual(shards('webkit'), ['1/6', '2/6', '3/6', '4/6', '5/6', '6/6'])
})

test('buildImportGraph reads package names, @c2n specifiers and core imports from the source tree', () => {
  const root = mkdtempSync(join(tmpdir(), 'c2n-graph-'))
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
  try {
    write('packages/components/select/package.json', JSON.stringify({ name: '@c2n/select' }))
    write('packages/components/select/src/select.ts', "import { redispatchEvent } from '@c2n/core/dom-helper.js'\nimport '@c2n/list'\n")
    write('packages/components/select/src/select.scss', "@use '@c2n/sass/css-variable' as css;\n")
    write('packages/components/select/test/scenarios.html', '<script type="module">import \'@c2n/button\'</script>')
    // Generated declarations and build output are not sources.
    write('packages/components/select/vue.d.ts', "import type { EventMapOf } from '@c2n/core/event-helper.js'\n")
    write('packages/components/select/dist/select.js', "import '@c2n/core/lit-helper.js'\n")
    write('packages/icons/symbols/package.json', JSON.stringify({ name: '@c2n/symbols' }))
    write('packages/icons/symbols/src/symbol.ts', "import { customElement } from '@c2n/core/element-helper.js'\n")
    write('packages/core/src/dom-helper.ts', 'export const x = 1\n')
    write('packages/core/src/contexts/field.ts', "import { x } from '../dom-helper.js'\nimport { y } from './pager.ts'\n")

    const graph = buildImportGraph(root)
    const select = graph.packages.find((entry) => entry.name === '@c2n/select')
    assert.equal(select.directory, 'packages/components/select')
    assert.deepEqual([...select.specifiers].sort(), ['@c2n/button', '@c2n/core/dom-helper.js', '@c2n/list', '@c2n/sass/css-variable'])
    assert.deepEqual(graph.packages.find((entry) => entry.name === '@c2n/symbols').specifiers, ['@c2n/core/element-helper.js'])
    assert.deepEqual(graph.iconPackages, { symbols: '@c2n/symbols' })
    assert.deepEqual(graph.coreImports, { 'contexts/field': ['dom-helper', 'contexts/pager'], 'dom-helper': [] })

    const suites = findComponentTestDirectories(root)
    assert.deepEqual(suites, ['packages/components/select/test'])
    assert.deepEqual(selectComponentTestDirectories(['packages/core/src/dom-helper.ts'], suites, { graph }), ['packages/components/select/test'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
