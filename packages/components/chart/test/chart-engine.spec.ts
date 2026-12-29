import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

type Chart = HTMLElement & { data: unknown }

/** Adds a chart to the page and waits for it to draw. `engine` is chosen the way an application does it. */
const add = (page: Page, engine: 'native' | 'default', tag: string, attributes: Record<string, string>, data: unknown) =>
  page.evaluate(
    async ([engine, tag, attributes, data]) => {
      const { setChartEngine } = (await import('/packages/components/chart/src/chart-engine.ts' as string)) as typeof import('../src/chart-engine')
      setChartEngine(engine)
      const chart = document.createElement(tag) as Chart
      for (const [name, value] of Object.entries({ animation: 'none', ...attributes })) chart.setAttribute(name, value)
      chart.data = data
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')!.append(chart)
      await ready
      return ['uplot', 'echarts', 'native'].filter((name) => chart.matches(`:state(engine-${name})`))
    },
    [engine, tag, attributes, data] as const,
  )

const ROWS = [
  { name: 'a', value: 3 },
  { name: 'b', value: 5 },
]

test('the built-in engine draws both families of charts without loading uPlot or ECharts', async ({ page, scenario }) => {
  await scenario('empty')
  const loaded: string[] = []
  page.on('request', (request) => {
    if (/\/(deps|node_modules)\/.*(uplot|echarts|zrender)/i.test(request.url())) loaded.push(request.url())
  })
  expect(await add(page, 'native', 'c2-line-chart', { 'label-field': 'name' }, ROWS)).toEqual(['native'])
  expect(await add(page, 'native', 'c2-pie-chart', { 'label-field': 'name' }, ROWS)).toEqual(['native'])
  expect(loaded).toEqual([])
})

test('a chart keeps the engine it started with, and engines share a page', async ({ page, scenario }) => {
  await scenario('empty')
  expect(await add(page, 'default', 'c2-line-chart', { 'label-field': 'name' }, ROWS)).toEqual(['uplot'])
  expect(await add(page, 'native', 'c2-line-chart', { 'label-field': 'name' }, ROWS)).toEqual(['native'])
  expect(await add(page, 'default', 'c2-pie-chart', { 'label-field': 'name' }, ROWS)).toEqual(['echarts'])
  await page
    .locator('c2-line-chart')
    .first()
    .evaluate((chart, rows) => Object.assign(chart, { data: rows }), [...ROWS, { name: 'c', value: 1 }])
  await expect(page.locator('c2-line-chart').first()).toHaveState('engine-uplot')
})

test('`engine` chooses for one chart, over the choice made for the page', async ({ page, scenario }) => {
  await scenario('empty')
  const bars = { 'label-field': 'name' }
  expect(await add(page, 'default', 'c2-bar-chart', { ...bars, engine: 'native' }, ROWS)).toEqual(['native'])
  expect(await add(page, 'native', 'c2-bar-chart', { ...bars, engine: 'default' }, ROWS)).toEqual(['uplot'])
  expect(await add(page, 'native', 'c2-pie-chart', { ...bars, engine: 'default' }, ROWS)).toEqual(['echarts'])
  expect(await add(page, 'default', 'c2-pie-chart', { ...bars, engine: 'native' }, ROWS)).toEqual(['native'])
  // Neither value: the page's choice.
  expect(await add(page, 'default', 'c2-pie-chart', { ...bars, engine: 'fast' }, ROWS)).toEqual(['echarts'])
})

test('two charts on different engines each keep their own when their options are built again', async ({ page, scenario }) => {
  await scenario('empty')
  const failed: string[] = []
  page.on('pageerror', (error) => failed.push(error.message))
  for (const engine of ['native', 'default']) await add(page, 'default', 'c2-bar-chart', { 'label-field': 'name', engine }, ROWS)
  const painted = () =>
    page.locator('c2-bar-chart').evaluateAll(async (charts) => {
      for (const chart of charts) await (chart as unknown as { updateComplete: Promise<unknown> }).updateComplete
      for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
      return charts.map((chart) => {
        const canvas = chart.shadowRoot!.querySelector<HTMLCanvasElement>('.plot canvas')!
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        // How much of the picture is a saturated colour: the bars.
        let bars = 0
        for (let at = 0; at < data.length; at += 4)
          if (data[at + 3] > 200 && Math.max(data[at], data[at + 1], data[at + 2]) - Math.min(data[at], data[at + 1], data[at + 2]) > 60) bars += 1
        return bars / (data.length / 4)
      })
    })
  const [native, uplot] = await painted()
  expect(native).toBeGreaterThan(0.1)
  expect(Math.abs(native - uplot)).toBeLessThan(0.02)
  // Narrower bars: both charts ask for a new path builder, each from its own engine.
  await page.locator('c2-bar-chart').evaluateAll((charts) => charts.forEach((chart) => Object.assign(chart, { barWidth: 0.3 })))
  const [narrow, narrowUplot] = await painted()
  expect(narrow).toBeLessThan(native * 0.7)
  expect(Math.abs(narrow - narrowUplot)).toBeLessThan(0.02)
  expect(failed).toEqual([])
})

test('the built-in engine shows the whole chart in its first picture', async ({ page, scenario }) => {
  await scenario('empty')
  const pictures = await page.evaluate(async (rows) => {
    const chart = document.createElement('c2-pie-chart') as Chart
    for (const [name, value] of Object.entries({ engine: 'native', animation: 'auto', 'label-field': 'name' })) chart.setAttribute(name, value)
    chart.data = rows
    const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    document.querySelector('main')!.append(chart)
    await ready
    const canvas = chart.shadowRoot!.querySelector<HTMLCanvasElement>('.plot canvas')!
    await new Promise(requestAnimationFrame)
    const first = canvas.toDataURL()
    await new Promise((resolve) => setTimeout(resolve, 700))
    return {
      same: canvas.toDataURL() === first,
      blank: first === Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).toDataURL(),
    }
  }, ROWS)
  expect(pictures).toEqual({ same: true, blank: false })
})

test('a chart on the built-in engine is drawn by the time it says it is ready', async ({ page, scenario }) => {
  await scenario('empty')
  const drawn = await page.evaluate(async (rows) => {
    const found: Record<string, number> = {}
    for (const tag of ['c2-pie-chart', 'c2-treemap-chart']) {
      const chart = document.createElement(tag) as Chart
      for (const [name, value] of Object.entries({ engine: 'native', renderer: 'svg', 'label-field': 'name' })) chart.setAttribute(name, value)
      chart.data = rows
      // Read in the listener: a frame later it would be drawn either way.
      const ready = new Promise<number>((resolve) =>
        chart.addEventListener('chart-ready', () => resolve(chart.shadowRoot!.querySelectorAll('.plot svg path').length), { once: true }),
      )
      document.querySelector('main')!.append(chart)
      found[tag] = await ready
    }
    return found
  }, ROWS)
  for (const [tag, paths] of Object.entries(drawn)) expect(paths, tag).toBeGreaterThanOrEqual(ROWS.length)
})

test('a line or bar chart on the built-in engine is not revealed by an animation', async ({ page, scenario }) => {
  await scenario('empty')
  const running = await page.evaluate(async (rows) => {
    const found: Record<string, number> = {}
    for (const tag of ['c2-line-chart', 'c2-bar-chart']) {
      for (const engine of ['default', 'native']) {
        const chart = document.createElement(tag) as Chart
        for (const [name, value] of Object.entries({ engine, animation: 'auto', 'label-field': 'name' })) chart.setAttribute(name, value)
        chart.data = rows
        const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
        document.querySelector('main')!.append(chart)
        await ready
        found[`${tag} ${engine}`] = chart.shadowRoot!.querySelector('.u-under')!.getAnimations().length
      }
    }
    return found
  }, ROWS)
  expect(running).toEqual({ 'c2-line-chart default': 1, 'c2-line-chart native': 0, 'c2-bar-chart default': 1, 'c2-bar-chart native': 0 })
})

test('a hovered point is let go when its row is taken away', async ({ page, scenario }) => {
  await scenario('empty')
  await add(page, 'native', 'c2-pie-chart', { 'label-field': 'name', legend: 'none' }, ROWS)
  const chart = page.locator('c2-pie-chart')
  await chart.evaluate((element) => {
    const heard: unknown[] = ((window as unknown as { heard: unknown[] }).heard = [])
    element.addEventListener('point-hover', (event) => heard.push((event as CustomEvent<{ index: number } | null>).detail?.index ?? null))
  })
  const box = (await chart.locator('.plot canvas').boundingBox())!
  // The second slice is the larger one, on the left of the circle.
  await page.mouse.move(box.x + box.width / 2 - Math.min(box.width, box.height) * 0.3, box.y + box.height / 2)
  const heard = () => page.evaluate(() => (window as unknown as { heard: unknown[] }).heard)
  await expect.poll(heard).toEqual([1])
  await chart.evaluate((element, rows) => Object.assign(element, { data: rows }), ROWS.slice(0, 1))
  await expect.poll(heard).toEqual([1, null])
})

test('pointing at a treemap group leaves its tiles where they are', async ({ page, scenario }) => {
  await scenario('empty')
  const rows = [
    { name: 'a', group: 'One', value: 3 },
    { name: 'b', group: 'One', value: 5 },
    { name: 'c', group: 'Two', value: 4 },
  ]
  await add(page, 'native', 'c2-treemap-chart', { 'label-field': 'name', 'group-field': 'group', 'value-field': 'value' }, rows)
  const canvas = page.locator('c2-treemap-chart').locator('.plot canvas').first()
  const picture = () =>
    canvas.evaluate(async (element) => {
      for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
      return (element as HTMLCanvasElement).toDataURL()
    })
  const before = await picture()
  const box = (await canvas.boundingBox())!
  // The name of the first group, above its tiles.
  await page.mouse.move(box.x + 30, box.y + 10)
  expect(await picture()).toBe(before)
})
