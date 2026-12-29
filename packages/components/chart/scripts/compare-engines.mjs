/**
 * Compares the built-in chart engine with uPlot and ECharts, in production builds:
 *
 * - **download**: the JavaScript a page with that one chart requests, gzipped (Lit and the element included);
 * - **time**: main-thread time per create, per new data and per pointer move, from Chrome's own `TaskDuration`.
 *
 *   node packages/components/chart/scripts/compare-engines.mjs [size] [time] [--out <file.json>]
 *
 * It builds from `src/`, so `@c2n/core` and the other packages the chart imports must have been built once.
 */
import { createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'

const { chromium } = createRequire(new URL('../../../../package.json', import.meta.url))('@playwright/test')
const chart = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const wants = (part) => !args.some((arg) => arg === 'size' || arg === 'time') || args.includes(part)
const outFile = args.includes('--out') ? args[args.indexOf('--out') + 1] : undefined
const ENGINES = ['default', 'native']

const table = (fields) => (count) => Array.from({ length: count }, (_, index) => fields(index))
const wave = (index, shift = 0) => 50 + 40 * Math.sin(index / 25 + shift) + ((index * 7919) % 13)
const rows = table((index) => ({ name: `n${index}`, group: `g${index % 6}`, x: index, a: wave(index), b: wave(index, 2), size: (index % 9) + 1 }))
const links = table((index) => ({ source: `s${index % 12}`, target: `t${(index * 5) % 17}`, value: (index % 7) + 1 }))
const cells = table((index) => ({ x: `c${index % 50}`, y: `r${Math.floor(index / 50)}`, v: wave(index) }))
const candles = table((index) => ({ x: `d${index}`, open: wave(index), close: wave(index + 1), low: wave(index) - 15, high: wave(index) + 25 }))
const boxes = table((index) => ({ name: `n${index}`, v: Array.from({ length: 30 }, (_, step) => wave(index * 31 + step)) }))
const countries = (count) => ['FRA', 'DEU', 'USA', 'BRA', 'IND', 'CHN', 'AUS', 'ZAF', 'CAN', 'JPN'].slice(0, count).map((c, index) => ({ c, v: index + 1 }))
const sets = () => [
  { sets: ['a'], size: 100 },
  { sets: ['b'], size: 80 },
  { sets: ['a', 'b'], size: 20 },
]
const by = { 'label-field': 'name' }

/** Every chart, what it is given, and the row counts it is timed at. */
const CHARTS = {
  'line-chart': [{ 'x-field': 'x' }, ['a', 'b'], rows, [1000, 50000]],
  'area-chart': [{ 'x-field': 'x' }, ['a', 'b'], rows, []],
  'bar-chart': [by, ['a', 'b'], rows, [200]],
  sparkline: [{}, [], (count) => rows(count).map((row) => row.a), [100]],
  'histogram-chart': [{}, [], (count) => rows(count).map((row) => row.a), []],
  'depth-chart': [{}, [], () => ({ bids: [[99, 5], [98, 7], [97, 2]], asks: [[101, 4], [102, 9], [103, 1]] }), []], // prettier-ignore
  'pie-chart': [by, ['a'], rows, [8]],
  'gauge-chart': [by, ['a'], () => rows(1), []],
  'radar-chart': [by, ['a', 'b'], rows, []],
  'pyramid-chart': [by, ['a'], rows, []],
  'radial-bar-chart': [by, ['a'], rows, []],
  'butterfly-chart': [by, ['a', 'b'], rows, []],
  'waterfall-chart': [by, ['a'], rows, []],
  'scatter-chart': [{ 'x-field': 'x' }, ['a', 'b'], rows, [1000, 20000]],
  'bubble-chart': [{ 'x-field': 'x', 'y-field': 'a', 'size-field': 'size' }, [], rows, []],
  'candlestick-chart': [{ 'x-field': 'x' }, [], candles, [500]],
  'boxplot-chart': [by, ['v'], boxes, []],
  'bullet-chart': [by, ['a'], rows, []],
  'heatmap-chart': [{ 'x-field': 'x', 'y-field': 'y', 'value-field': 'v' }, [], cells, [1500]],
  'treemap-chart': [{ ...by, 'group-field': 'group' }, ['a'], rows, [300]],
  'sunburst-chart': [by, ['a'], (count) => [{ name: 'A', children: rows(count) }], []],
  'sankey-chart': [{}, [], links, [80]],
  'chord-chart': [{}, [], links, [80]],
  'overlap-chart': [{}, [], sets, []],
  'map-chart': [{ 'region-field': 'c', 'value-field': 'v' }, [], countries, [10]],
}

// --------------------------------------------------------------------- build ---

const work = mkdtempSync(join(tmpdir(), 'c2n-chart-engines-'))

async function buildPage(name) {
  const entry = `
    import '${chart}src/${name}.ts'
    import '${chart}src/chart-series.ts'
    import { setChartEngine } from '${chart}src/chart-engine.ts'
    setChartEngine(new URLSearchParams(location.search).get('engine'))
    window.go = true`
  await build({
    root: chart,
    configFile: false,
    logLevel: 'error',
    base: './',
    build: { outDir: join(work, name), emptyOutDir: true, modulePreload: false, rollupOptions: { input: 'virtual:page' } },
    plugins: [
      {
        name: 'page',
        resolveId: (id) => (id === 'virtual:page' ? join(chart, 'src/__page.js') : undefined),
        load: (id) => (id === join(chart, 'src/__page.js') ? entry : undefined),
        generateBundle(_options, bundle) {
          const main = Object.values(bundle).find((chunk) => chunk.type === 'chunk' && chunk.isEntry)
          this.emitFile({
            type: 'asset',
            fileName: 'index.html',
            source: `<!doctype html><meta charset="utf-8"><style>body{margin:20px;width:900px}</style><main></main><script type="module" src="./${main.fileName}"></script>`,
          })
        },
      },
    ],
  })
}

const server = createServer((request, response) => {
  const file = join(work, decodeURIComponent(new URL(request.url, 'http://x').pathname))
  if (!file.startsWith(work) || !existsSync(file)) return response.writeHead(404).end()
  response.setHeader('content-type', file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
  createReadStream(file).pipe(response)
})

// ------------------------------------------------------------------- measure ---

/** In the page: adds a chart and resolves once it has drawn. */
const mount = ([tag, attributes, fields, data = window.sets[1]]) => {
  const element = document.createElement(tag)
  for (const [name, value] of Object.entries({ animation: 'none', legend: 'none', ...attributes })) element.setAttribute(name, value)
  for (const field of fields) {
    const series = document.createElement('c2-chart-series')
    series.setAttribute('field', field)
    element.append(series)
  }
  // An order book is two properties, not rows.
  Object.assign(element, Array.isArray(data) ? { data } : data)
  element.style.cssText = 'width:900px;height:450px'
  const ready = new Promise((resolve, reject) => {
    element.addEventListener('chart-ready', resolve, { once: true })
    setTimeout(() => reject(new Error(`${tag} never drew`)), 15000)
  })
  document.querySelector('main').replaceChildren(element)
  return ready.then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
}

async function open(browser, name, engine) {
  const page = await browser.newPage({ viewport: { width: 960, height: 520 } })
  page.on('pageerror', (error) => console.error(name, engine, error.message))
  const files = new Set()
  page.on('request', (request) => request.url().endsWith('.js') && files.add(new URL(request.url()).pathname))
  await page.goto(`http://127.0.0.1:${server.address().port}/${name}/index.html?engine=${engine}`)
  await page.waitForFunction(() => window.go)
  return { page, files }
}

const sizeOf = (files) => [...files].reduce((sum, file) => sum + gzipSync(readFileSync(join(work, file)), { level: 9 }).length, 0)

const inParallel = async (items, workers, run) => {
  const queue = [...items]
  await Promise.all(Array.from({ length: workers }, async () => { while (queue.length) await run(queue.shift()) })) // prettier-ignore
}

const results = { size: {}, time: {} }
try {
  const names = Object.keys(CHARTS).filter((name) => wants('size') || CHARTS[name][3].length > 0)
  await inParallel(names, 3, buildPage)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})

  if (wants('size')) {
    await inParallel(names, 3, async (name) => {
      const [attributes, fields, make] = CHARTS[name]
      const [before, after] = await Promise.all(
        ENGINES.map(async (engine) => {
          const { page, files } = await open(browser, name, engine)
          const bare = sizeOf(files)
          await page.evaluate(mount, [`c2-${name}`, attributes, fields, make(5)])
          await page.close()
          return { total: sizeOf(files), engine: sizeOf(files) - bare, files: files.size }
        }),
      )
      results.size[name] = { default: before, native: after }
    })
  }

  if (wants('time')) {
    // One page at a time: two would share the processor and time each other.
    for (const [name, [attributes, fields, make, counts]] of Object.entries(CHARTS))
      for (const count of counts) {
        const row = {}
        for (const engine of ENGINES) {
          const { page } = await open(browser, name, engine)
          const cdp = await page.context().newCDPSession(page)
          await cdp.send('Performance.enable')
          const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'TaskDuration').value * 1000
          const spent = async (times, act) => {
            const samples = []
            for (let round = 0; round < times; round += 1) {
              const start = await busy()
              await act(round)
              samples.push((await busy()) - start)
            }
            return samples.sort((a, b) => a - b)[Math.floor(samples.length / 2)]
          }
          const rounds = count >= 10000 ? 5 : 11
          // The rows are sent once, and are not part of what is timed.
          await page.evaluate((data) => (window.sets = [data.slice(0, -1), data]), make(count))
          const subject = [`c2-${name}`, attributes, fields]
          await page.evaluate(mount, subject)
          await page.evaluate(mount, subject)
          const create = await spent(rounds, () => page.evaluate(mount, subject))
          const update = await spent(rounds, (round) =>
            page.evaluate(async (round) => {
              document.querySelector('main').firstElementChild.data = window.sets[round % 2]
              for (let frame = 0; frame < 2; frame += 1) await new Promise(requestAnimationFrame)
            }, round),
          )
          const hover = await spent(15, async (round) => {
            await page.mouse.move(120 + round * 38, 230 + (round % 5) * 12)
            await page.evaluate(() => new Promise(requestAnimationFrame))
          })
          row[engine] = { create, update, hover }
          await page.close()
        }
        results.time[`${name} ${count}`] = row
      }
  }
  await browser.close()
} finally {
  server.close()
  rmSync(work, { recursive: true, force: true })
}

const kb = (bytes) => (bytes / 1024).toFixed(1).padStart(7)
const ms = (value) => value.toFixed(1).padStart(7)
if (wants('size')) {
  console.log('\nJavaScript downloaded by a page with one chart, kB gzipped: whole page, and what the engine adds\n')
  console.log('chart'.padEnd(20), '    old  native |  old engine  native engine | files: old  native')
  for (const [name, { default: old, native }] of Object.entries(results.size).sort(([a], [b]) => a.localeCompare(b)))
    console.log(
      name.padEnd(20),
      kb(old.total),
      kb(native.total),
      '|    ',
      kb(old.engine),
      '      ',
      kb(native.engine),
      '|     ',
      String(old.files).padStart(4),
      String(native.files).padStart(7),
    )
}
if (wants('time')) {
  console.log('\nMain-thread milliseconds, median: old → native\n')
  for (const [name, { default: old, native }] of Object.entries(results.time))
    console.log(name.padEnd(24), ...['create', 'update', 'hover'].map((part) => `${part} ${ms(old[part])} → ${ms(native[part])}  `))
}
if (outFile) writeFileSync(outFile, JSON.stringify(results, null, 2))
