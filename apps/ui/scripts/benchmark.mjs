import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const dist = resolve(fileURLToPath(new URL('../dist', import.meta.url)))
const base = '/web-components/'
// Cold-load budgets for both profiles. Counts and bytes are stable enough for CI; paint timings are diagnostics.
const budgets = {
  '': { mobile: { requests: 85, compressed: 220_000 }, desktop: { requests: 105, compressed: 270_000 }, html: 240_000, css: 130_000, fonts: 65_000 },
  'components/button/': {
    mobile: { requests: 70, compressed: 180_000 },
    desktop: { requests: 70, compressed: 180_000 },
    html: 360_000,
    css: 100_000,
    fonts: 65_000,
  },
  'components/button/gallery/': {
    mobile: { requests: 95, compressed: 200_000 },
    desktop: { requests: 95, compressed: 200_000 },
    html: 1_100_000,
    css: 110_000,
    fonts: 210_000,
  },
  'components/': { mobile: { requests: 90, compressed: 270_000 }, desktop: { requests: 110, compressed: 360_000 }, html: 520_000, css: 110_000, fonts: 65_000 },
}
const check = process.argv.includes('--check')
const navigationCheck = process.argv.includes('--navigation')
const routes = Object.keys(budgets)
const profiles = [
  { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, cpu: 4 },
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, cpu: 1 },
]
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
    res.writeHead(200, { 'Content-Type': asset.type, ...(asset.compress ? { 'Content-Encoding': 'gzip' } : {}), 'Cache-Control': 'public, max-age=600' })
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

async function openProfile(browser, profile, cacheDisabled) {
  const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, deviceScaleFactor: 1, hasTouch: profile.hasTouch })
  const page = await context.newPage()
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(5000)
    window.benchmarkPaint = { lcp: 0, blocking: 0 }
    new PerformanceObserver((list) => {
      window.benchmarkPaint.lcp = list.getEntries().at(-1)?.startTime ?? 0
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.benchmarkPaint.blocking += Math.max(0, entry.duration - 50)
    }).observe({ type: 'longtask', buffered: true })
  })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled })
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 40,
    downloadThroughput: (10 * 1024 * 1024) / 8,
    uploadThroughput: (5 * 1024 * 1024) / 8,
  })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu })
  return { context, page }
}

// Warm navigation with and without the new intent prefetch, on the same build and with the same shared assets cached.
async function benchmarkNavigation(browser, profile) {
  for (const prefetch of [false, true]) {
    const { context, page } = await openProfile(browser, profile, false)
    await page.goto(origin + 'components/button/', { waitUntil: 'networkidle' })
    const link = page.locator('.view-tabs a').filter({ hasText: 'Gallery' })
    const target = new URL(await link.getAttribute('href'), page.url()).href
    let prefetchMs = 0
    if (prefetch) {
      const start = performance.now()
      const response = page.waitForResponse((response) => response.url() === target && response.ok())
      if (profile.isMobile) await link.focus()
      else await link.hover()
      await (await response).finished()
      prefetchMs = Math.round(performance.now() - start)
    }
    // Navigate without moving the mouse, so the control does not prefetch on the way to the link.
    await Promise.all([page.waitForURL(target, { waitUntil: 'load' }), page.evaluate((url) => location.assign(url), target)])
    await page.waitForLoadState('networkidle')
    const result = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      return {
        responseStartMs: Math.round(nav.responseStart),
        loadMs: Math.round(nav.loadEventEnd),
        lcpMs: Math.round(window.benchmarkPaint.lcp),
        htmlTransfer: nav.transferSize,
      }
    })
    console.log(JSON.stringify({ profile: profile.name, navigation: 'button docs to gallery', prefetch, prefetchMs, ...result }))
    await context.close()
  }
}

let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  for (const profile of profiles) {
    for (const route of routes) {
      const { context, page } = await openProfile(browser, profile, true)
      const scriptFailures = []
      const pageErrors = []
      page.on('pageerror', (error) => pageErrors.push(error.message))
      page.on('response', (response) => {
        if (response.status() >= 400 && new URL(response.url()).pathname.endsWith('.js') && response.url().startsWith(origin))
          scriptFailures.push(response.url())
      })
      page.on('requestfailed', (request) => {
        if (new URL(request.url()).pathname.endsWith('.js') && request.url().startsWith(origin)) scriptFailures.push(request.url())
      })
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
          htmlCompressed: navigation.encodedBodySize,
          cssCompressed: resources.filter((entry) => new URL(entry.name).pathname.endsWith('.css')).reduce((sum, entry) => sum + entry.encodedBodySize, 0),
          cssDecoded: resources.filter((entry) => new URL(entry.name).pathname.endsWith('.css')).reduce((sum, entry) => sum + entry.decodedBodySize, 0),
          fontCompressed: resources.filter((entry) => new URL(entry.name).pathname.endsWith('.woff2')).reduce((sum, entry) => sum + entry.encodedBodySize, 0),
          totalCompressed: navigation.encodedBodySize + resources.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
          lcpMs: Math.round(window.benchmarkPaint.lcp),
          blockingMs: Math.round(window.benchmarkPaint.blocking),
          contentfulPaintMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0),
          loadMs: Math.round(navigation.loadEventEnd),
          lastScriptMs: Math.round(Math.max(0, ...scripts.map((entry) => entry.responseEnd))),
        }
      })
      if (check) {
        const { html, css, fonts, [profile.name]: budget } = budgets[route]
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
            `Initial JavaScript budget exceeded on ${profile.name} at /${route}: ${result.jsRequests} requests, ${result.jsCompressed} compressed bytes (budget ${budget.requests}, ${budget.compressed})`,
          )
          process.exitCode = 1
        }
        if (result.htmlBytes > html || result.cssDecoded > css || result.fontCompressed > fonts) {
          console.error(
            `Initial HTML, CSS or font budget exceeded on ${profile.name} at /${route}: ${result.htmlBytes}/${html} HTML, ${result.cssDecoded}/${css} CSS, ${result.fontCompressed}/${fonts} font bytes`,
          )
          process.exitCode = 1
        }
      }
      console.log(JSON.stringify({ profile: profile.name, route: '/' + route, ...result }))
      await context.close()
    }
    if (navigationCheck) await benchmarkNavigation(browser, profile)
  }
} finally {
  await browser?.close()
  server.close()
}
