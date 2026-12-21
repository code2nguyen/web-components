import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { chromium } from 'playwright'
import { beginRenderingTrace } from './trace.mjs'

export const viewport = { width: 1080, height: 600 }

async function pageMetrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics')
  return Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
}

async function processes(cdp) {
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
  return new Map(processInfo.map(({ id, cpuTime }) => [id, cpuTime]))
}

function processCpu(before, after) {
  let seconds = 0
  for (const [id, end] of after) {
    if (before.has(id)) seconds += Math.max(0, end - before.get(id))
  }
  return seconds * 1000
}

// RSS includes shared mappings multiple times. It is an estimate of the browser process group's resident footprint.
function rssBytes(pids) {
  if (!['darwin', 'linux'].includes(process.platform) || !pids.size) return null
  try {
    const output = execFileSync('ps', ['-o', 'rss=', '-p', [...pids.keys()].join(',')], { encoding: 'utf8' })
    const values = output.trim().split(/\s+/).filter(Boolean).map(Number)
    return values.length && values.every(Number.isFinite) ? values.reduce((sum, value) => sum + value, 0) * 1024 : null
  } catch {
    return null
  }
}

async function memorySnapshot(pageCdp, browserCdp) {
  await pageCdp.send('HeapProfiler.collectGarbage')
  const metrics = await pageMetrics(pageCdp)
  const dom = await pageCdp.send('Memory.getDOMCounters')
  return { heapBytes: metrics.JSHeapUsedSize, rssBytes: rssBytes(await processes(browserCdp)), ...dom }
}

function taskDelta(before, after, key) {
  return Math.max(0, ((after[key] ?? 0) - (before[key] ?? 0)) * 1000)
}

async function runStep(page, step) {
  let timer
  try {
    return await Promise.race([
      page.evaluate((name) => window.benchmark.run(name), step),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Benchmark step ${step} exceeded 60 seconds`)), 60_000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function collectSample(origin, implementation, scenario, steps, memoryStages, traceSteps = [], cpuRate = 1) {
  // Each sample has an independent browser, renderer, cache and heap. No competitor is loaded in the same process.
  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'reduce', colorScheme: 'light' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.setDefaultTimeout(30_000)
    const pageCdp = await context.newCDPSession(page)
    const browserCdp = await browser.newBrowserCDPSession()
    await pageCdp.send('Performance.enable')
    await pageCdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate })
    const navStart = performance.now()
    await page.goto(`${origin}/${implementation.entry}`, { waitUntil: 'load' })
    await page.waitForFunction(() => !!window.benchmark)
    const startupMs = performance.now() - navStart
    await page.evaluate((id) => window.benchmark.prepare(id), scenario.id)
    const baseline = await memorySnapshot(pageCdp, browserCdp)
    const results = {}
    const memory = { baseline }
    for (const step of steps) {
      const finishTrace = traceSteps.includes(step) ? await beginRenderingTrace(browserCdp) : undefined
      const before = await pageMetrics(pageCdp)
      const cpuBefore = await processes(browserCdp)
      const result = await runStep(page, step)
      const after = await pageMetrics(pageCdp)
      const cpuAfter = await processes(browserCdp)
      const trace = finishTrace ? await finishTrace() : undefined
      // DOM inspection is implementation-dependent. Keep it outside the operation's CPU and trace boundaries.
      const state = await page.evaluate(() => window.benchmark.inspect())
      results[step] = {
        ...result,
        ...state,
        processCpuMs: processCpu(cpuBefore, cpuAfter),
        taskMs: taskDelta(before, after, 'TaskDuration'),
        scriptMs: taskDelta(before, after, 'ScriptDuration'),
        layoutMs: taskDelta(before, after, 'LayoutDuration'),
        styleMs: taskDelta(before, after, 'RecalcStyleDuration'),
        heapBytes: after.JSHeapUsedSize,
        ...(trace ? { trace } : {}),
      }
      if (memoryStages.includes(step)) memory[step] = await memorySnapshot(pageCdp, browserCdp)
    }
    if (errors.length) throw new Error(errors.join('\n'))
    return { startupMs, browser: browser.version(), steps: results, memory }
  } finally {
    await browser.close()
  }
}
