import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const dist = resolve(fileURLToPath(new URL('../dist', import.meta.url)))
const base = '/web-components/'
// Initial-load budgets for the cold mobile profile. Leave headroom for component growth and viewport timing.
const budgets = {
  '': { requests: 95, compressed: 320_000 },
  'components/button/': { requests: 80, compressed: 250_000 },
  'components/button/gallery/': { requests: 105, compressed: 350_000 },
  'components/': { requests: 90, compressed: 320_000 },
}
const check = process.argv.includes('--check')
const routes = Object.keys(budgets)
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
}
const assets = new Map()
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (!path.startsWith(base)) throw new Error('Invalid path')
    let file = resolve(dist, decodeURIComponent(path.slice(base.length)))
    if (file !== dist && !file.startsWith(dist + sep)) throw new Error('Invalid path')
    if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html')
    let asset = assets.get(file)
    if (!asset) {
      const content = await readFile(file)
      const type = types[extname(file)] ?? 'application/octet-stream'
      const compress = /text\/|javascript|json|svg/.test(type)
      asset = { content: compress ? gzipSync(content) : content, type, compress }
      assets.set(file, asset)
    }
    res.writeHead(200, { 'Content-Type': asset.type, ...(asset.compress ? { 'Content-Encoding': 'gzip' } : {}), 'Cache-Control': 'no-store' })
    res.end(asset.content)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', resolve)
})
const origin = `http://127.0.0.1:${server.address().port}${base}`
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  for (const route of routes) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1, hasTouch: true })
    const page = await context.newPage()
    const scriptFailures = []
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('response', (response) => {
      if (response.status() >= 400 && new URL(response.url()).pathname.endsWith('.js') && response.url().startsWith(origin)) scriptFailures.push(response.url())
    })
    page.on('requestfailed', (request) => {
      if (new URL(request.url()).pathname.endsWith('.js') && request.url().startsWith(origin)) scriptFailures.push(request.url())
    })
    await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 40,
      downloadThroughput: (10 * 1024 * 1024) / 8,
      uploadThroughput: (5 * 1024 * 1024) / 8,
    })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const response = await page.goto(origin + route, { waitUntil: 'load', timeout: 120000 })
    if (!response?.ok()) throw new Error(`Could not load benchmark route /${route}: ${response?.status() ?? 'no response'}`)
    await page.waitForFunction(() => {
      const header = document.querySelector('c2-header')
      return header?.matches(':defined') && !header.hasAttribute('defer-hydration')
    })
    await page.waitForLoadState('networkidle', { timeout: 120000 })
    const result = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource')
      const scripts = resources.filter((entry) => new URL(entry.name).pathname.endsWith('.js'))
      const navigation = performance.getEntriesByType('navigation')[0]
      return {
        resources: resources.length,
        jsRequests: scripts.length,
        jsCompressed: scripts.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        jsDecoded: scripts.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
        htmlBytes: navigation.decodedBodySize,
        contentfulPaintMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
        loadMs: Math.round(navigation.loadEventEnd),
        lastScriptMs: Math.round(Math.max(0, ...scripts.map((entry) => entry.responseEnd))),
      }
    })
    if (check) {
      const budget = budgets[route]
      if (pageErrors.length) {
        console.error(`Page errors at /${route}: ${pageErrors.join(', ')}`)
        process.exitCode = 1
      }
      if (scriptFailures.length) {
        console.error(`Initial JavaScript failed to load at /${route}: ${scriptFailures.join(', ')}`)
        process.exitCode = 1
      }
      if (result.jsRequests > budget.requests || result.jsCompressed > budget.compressed) {
        console.error(
          `Initial JavaScript budget exceeded at /${route}: ${result.jsRequests} requests, ${result.jsCompressed} compressed bytes (budget ${budget.requests}, ${budget.compressed})`,
        )
        process.exitCode = 1
      }
    }
    console.log(JSON.stringify({ route: '/' + route, ...result }))
    await context.close()
  }
} finally {
  await browser?.close()
  server.close()
}
