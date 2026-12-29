import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

/**
 * Past two thousand points the scatter and the bubble chart paint their points themselves. These hold the painted
 * points to what ECharts' own do: the same datum under the pointer, the same events, the same legend.
 */

interface Row {
  x: number
  y: number
  y2: number | null
  size: number
  group: string
  name: string
}

type ChartElement = HTMLElement & { updateComplete: Promise<boolean>; highlighted: string | null }

/** A dense block of points on the left, and one point alone in each right-hand corner to aim at. */
function rows(count: number): Row[] {
  const block = Array.from({ length: count - 2 }, (_, index) => ({
    x: (index % 50) / 2,
    y: Math.floor(index / 50) % 100,
    y2: null,
    size: 1,
    group: 'a',
    name: '',
  }))
  return [...block, { x: 100, y: 100, y2: null, size: 50, group: 'a', name: 'top' }, { x: 100, y: 0, y2: 50, size: 50, group: 'b', name: 'bottom' }]
}

async function mount(page: Page, tag: 'c2-scatter-chart' | 'c2-bubble-chart', count: number): Promise<void> {
  await page.evaluate(
    async ([tag, data]) => {
      const chart = document.createElement(tag as string) as ChartElement
      const series =
        tag === 'c2-scatter-chart'
          ? { series: [{ field: 'y' }, { field: 'y2' }] }
          : { yField: 'y', sizeField: 'size', seriesField: 'group', labelField: 'name' }
      Object.assign(chart, { id: 'cloud', data, xField: 'x', animation: 'none', ...series })
      chart.style.cssText = 'display:flex;width:800px;height:400px'
      const log = ((window as unknown as { cloudLog: unknown[] }).cloudLog = [] as unknown[])
      for (const type of ['point-hover', 'point-click', 'series-highlight'])
        chart.addEventListener(type, (event) => {
          const detail = (event as CustomEvent).detail
          log.push([type, detail && 'index' in detail ? [detail.index, detail.seriesIndex, detail.x, detail.y] : detail])
        })
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')?.replaceChildren(chart)
      await ready
    },
    [tag, rows(count)] as const,
  )
  await settled(page)
}

/** ECharts draws on the frame after an update; two more leave nothing pending. */
const settled = (page: Page) =>
  page.evaluate(async () => {
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
  })

const log = (page: Page) =>
  page.evaluate(() => {
    const entries = (window as unknown as { cloudLog: unknown[] }).cloudLog
    return entries.splice(0)
  })

/** Where a value is drawn, in page pixels, from the engine's own axes. */
async function at(page: Page, x: number, y: number): Promise<[number, number]> {
  return page.locator('#cloud').evaluate(
    (element, [x, y]) => {
      const chart = element as unknown as { adapter: { convertToPixel(finder: object, value: number[]): [number, number] } }
      const box = ((element.shadowRoot as ShadowRoot).querySelector('.plot') as HTMLElement).getBoundingClientRect()
      const [px, py] = chart.adapter.convertToPixel({ gridIndex: 0 }, [x, y])
      return [box.left + px, box.top + py] as [number, number]
    },
    [x, y] as const,
  )
}

/** How many symbols the page draws while `run` happens. */
async function arcs(page: Page, run: () => Promise<void>): Promise<number> {
  await page.evaluate(() => {
    const scope = window as unknown as { arcs: number; arcOf?: CanvasRenderingContext2D['arc'] }
    scope.arcs = 0
    if (scope.arcOf) return
    const original = (scope.arcOf = CanvasRenderingContext2D.prototype.arc)
    CanvasRenderingContext2D.prototype.arc = function (...args) {
      scope.arcs += 1
      return original.apply(this, args)
    }
  })
  await run()
  await settled(page)
  return page.evaluate(() => (window as unknown as { arcs: number }).arcs)
}

for (const tag of ['c2-scatter-chart', 'c2-bubble-chart'] as const) {
  test(`${tag}: a dense chart hovers, clicks and highlights the point under the pointer`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, 2400)

    await page.mouse.move(...(await at(page, 100, 100)))
    expect(await log(page)).toEqual([['point-hover', [2398, 0, 100, 100]]])
    await expect(page.locator('#cloud').locator('.tooltip')).toBeVisible()

    await page.mouse.move(...(await at(page, 60, 80)))
    expect(await log(page)).toEqual([['point-hover', null]])

    await page.mouse.click(...(await at(page, 100, 100)))
    const events = (await log(page)) as [string, unknown][]
    expect(events.map(([type]) => type)).toEqual(['point-hover', 'point-click', 'series-highlight'])

    // The highlight rebuilds the options: the pointer still finds its points afterwards.
    await settled(page)
    await page.mouse.move(...(await at(page, 60, 80)))
    await page.mouse.move(...(await at(page, 100, 100)))
    expect(await log(page)).toEqual([
      ['point-hover', null],
      ['point-hover', [2398, 0, 100, 100]],
    ])
  })

  test(`${tag}: a tooltip opened before new rows arrived still closes`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, 2400)
    await page.mouse.move(...(await at(page, 100, 100)))
    const tooltip = page.locator('#cloud').locator('.tooltip')
    await expect(tooltip).toBeVisible()
    await page.locator('#cloud').evaluate((element, data) => Object.assign(element, { data }), rows(2500))
    await settled(page)
    await page.mouse.move(...(await at(page, 60, 80)))
    await expect(tooltip).toBeHidden()
  })

  test(`${tag}: hovering a dense chart repaints the hovered point, not all of them`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, 2400)
    const target = await at(page, 100, 100)
    const drawn = await arcs(page, () => page.mouse.move(...target))
    expect(drawn).toBeGreaterThan(0)
    expect(drawn).toBeLessThan(20)
  })

  test(`${tag}: new rows may take a chart into and out of dense drawing`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, 100)
    for (const count of [2400, 60, 3000]) {
      await page.locator('#cloud').evaluate((element, data) => Object.assign(element, { data }), rows(count))
      await settled(page)
      await page.mouse.move(...(await at(page, 60, 80)))
      await log(page)
      await page.mouse.move(...(await at(page, 100, 100)))
      expect(await log(page)).toEqual([['point-hover', [count - 2, 0, 100, 100]]])
    }
  })

  test(`${tag}: a series hidden from a dense chart is neither drawn nor hovered`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, 2400)
    const [x, y] = tag === 'c2-scatter-chart' ? [100, 50] : [100, 0]
    await page.mouse.move(...(await at(page, x, y)))
    expect(await log(page)).toEqual([['point-hover', [2399, 1, x, y]]])
    await page.mouse.move(...(await at(page, 60, 80)))
    await page
      .locator('#cloud')
      .evaluate((element) => (element as unknown as { setSeriesVisible(index: number, on: boolean): void }).setSeriesVisible(1, false))
    await settled(page)
    await log(page)
    await page.mouse.move(...(await at(page, x, y)))
    expect(await log(page)).toEqual([])
  })
}

const setRows = (page: Page, data: Partial<Row>[]) => page.locator('#cloud').evaluate((element, data) => void Object.assign(element, { data }), data)

/** Whether anything is painted on the layer the hovered point has to itself. */
const markPainted = (page: Page) =>
  page.locator('#cloud').evaluate((element) => {
    const layer = [...(element.shadowRoot as ShadowRoot).querySelectorAll('canvas')].find(
      (canvas) => canvas.dataset.zrDomId?.startsWith('zr_1') || canvas.dataset.layer === 'hover',
    )
    if (!layer) return false
    const { data } = (layer.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, layer.width, layer.height)
    return data.some((value) => value > 0)
  })

test('the hovered point of a dense chart goes when fewer rows hand the drawing back', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 2400)
  await page.mouse.move(...(await at(page, 100, 100)))
  await settled(page)
  expect(await markPainted(page)).toBe(true)
  await setRows(page, rows(60))
  await settled(page)
  expect(await markPainted(page)).toBe(false)
  await log(page)
  await page.mouse.move(...(await at(page, 60, 80)))
  await expect(page.locator('#cloud').locator('.tooltip')).toBeHidden()
})

test('a series that lost all its points in a dense chart is no longer hovered', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 2400)
  const old = await at(page, 100, 50)
  await setRows(
    page,
    rows(2400).map((row) => ({ ...row, y2: null })),
  )
  await settled(page)
  await log(page)
  await page.mouse.move(...old)
  expect(await log(page)).toEqual([])
})

test('a dense scatter chart on a category axis keeps every category', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 100)
  await page.locator('#cloud').evaluate(
    (element, data) => void Object.assign(element, { xType: 'category', data }),
    Array.from({ length: 2500 }, (_, index) => ({ x: 2019 + (index % 5), y: index % 100, y2: null })),
  )
  await settled(page)
  const categories = await page.locator('#cloud').evaluate((element) => {
    const { adapter } = element as unknown as { adapter: { xGeometry(values: number[]): { plot: { width: number }; offsets: number[] } } }
    const { plot, offsets } = adapter.xGeometry([0, 1])
    return Math.round(plot.width / (offsets[1] - offsets[0]))
  })
  expect(categories).toBe(5)
})

test('a point hovered in a dense chart is hovered again once fewer rows hand the drawing back', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 2400)
  const [x, y] = await at(page, 100, 100)
  await page.mouse.move(x, y)
  await setRows(page, rows(60))
  await settled(page)
  await log(page)
  await page.mouse.move(x + 1, y)
  await settled(page)
  expect(await log(page)).toEqual([['point-hover', [58, 0, 100, 100]]])
  await expect(page.locator('#cloud').locator('.tooltip')).toBeVisible()
  await page.mouse.move(...(await at(page, 60, 80)))
  expect(await log(page)).toEqual([['point-hover', null]])
})

test('a dense chart created as SVG keeps its points when `renderer` changes', async ({ page, scenario }) => {
  await scenario('default')
  const drawn = await page.evaluate(async (data) => {
    const chart = document.createElement('c2-scatter-chart') as ChartElement
    Object.assign(chart, { data, xField: 'x', series: [{ field: 'y' }], animation: 'none', renderer: 'svg' })
    chart.style.cssText = 'display:flex;width:800px;height:400px'
    const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    document.querySelector('main')?.replaceChildren(chart)
    await ready
    const frames = async () => {
      for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    }
    const count = () => chart.shadowRoot?.querySelectorAll('.plot svg path').length ?? 0
    await frames()
    const before = count()
    Object.assign(chart, { renderer: 'canvas' })
    await chart.updateComplete
    await frames()
    return [before, count()]
  }, rows(2400))
  expect(drawn[0]).toBeGreaterThan(2000)
  expect(drawn[1]).toBe(drawn[0])
})

test('a tap near a point of a dense chart takes it, a mouse click there does not', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 2400)
  const [x, y] = await at(page, 100, 100)
  const press = (pointerType: string, dx: number) =>
    page.locator('#cloud').evaluate(
      (element, [x, y, pointerType]) => {
        const target = (element.shadowRoot as ShadowRoot).querySelector('.plot canvas') as HTMLElement
        const init = { clientX: x, clientY: y, pointerId: 7, isPrimary: true, pointerType, bubbles: true, composed: true }
        for (const type of ['pointerdown', 'pointerup', 'click']) target.dispatchEvent(new PointerEvent(type, init))
      },
      [x + dx, y, pointerType] as const,
    )
  await press('mouse', -15)
  await press('touch', -60)
  expect((await log(page)).filter((entry) => (entry as [string])[0] === 'point-click')).toEqual([])
  await press('touch', -15)
  expect((await log(page)).filter((entry) => (entry as [string])[0] === 'point-click')).toEqual([['point-click', [2398, 0, 100, 100]]])
  await expect(page.locator('#cloud').locator('.tooltip')).toBeVisible()
})

test('a tooltip opened below the threshold closes once more rows are drawn at once', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 60)
  const [x, y] = await at(page, 100, 100)
  await page.mouse.move(x - 5, y + 40)
  await page.mouse.move(x, y)
  await expect(page.locator('#cloud').locator('.tooltip')).toBeVisible()
  await setRows(page, rows(2400))
  await settled(page)
  await log(page)
  await page.mouse.move(...(await at(page, 60, 80)))
  expect(await log(page)).toEqual([['point-hover', null]])
  await expect(page.locator('#cloud').locator('.tooltip')).toBeHidden()
})

test('rows with a gap still stretch the other axis of a dense chart', async ({ page, scenario }) => {
  await scenario('default')
  const reaches: number[] = []
  for (const count of [1500, 2500]) {
    await mount(page, 'c2-scatter-chart', 60)
    await setRows(page, [...rows(count), { x: 400, y: null as unknown as number, y2: null, size: 1, group: 'a', name: '' }])
    await settled(page)
    reaches.push(
      await page.locator('#cloud').evaluate((element) => {
        interface Adapter {
          valueAt(x: number, y: number): { x: number }
          xGeometry(values: number[]): { plot: { left: number; top: number; width: number } }
        }
        const { adapter } = element as unknown as { adapter: Adapter }
        const { plot } = adapter.xGeometry([])
        return adapter.valueAt(plot.left + plot.width, plot.top).x
      }),
    )
  }
  expect(reaches[0]).toBeGreaterThanOrEqual(400)
  expect(reaches[1]).toBeCloseTo(reaches[0], 5)
})

test('a highlighted bubble is hovered over the label it covers', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-bubble-chart', 2400)
  const covered = rows(2400).map((row, index) => (index === 0 ? { ...row, x: 98, y: 98, size: 5, group: 'b', name: 'under' } : row))
  await setRows(page, covered)
  await page.locator('#cloud').evaluate((element) => {
    Object.assign(element, { bubbleLabels: 'all', highlighted: 'a' })
    return (element as ChartElement).updateComplete
  })
  await settled(page)
  await log(page)
  await page.mouse.move(...(await at(page, 98, 98)))
  const hovers = (await log(page)).filter((entry) => (entry as [string])[0] === 'point-hover') as [string, number[]][]
  expect(hovers.at(-1)?.[1].slice(2)).toEqual([100, 100])
})

test('hiding the only series of a dense chart takes its hovered point along', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 2400)
  await page.mouse.move(...(await at(page, 100, 100)))
  await settled(page)
  expect(await markPainted(page)).toBe(true)
  await log(page)
  await page.locator('#cloud').evaluate((element) => {
    const chart = element as unknown as { setSeriesVisible(index: number, on: boolean): void }
    chart.setSeriesVisible(1, false)
    chart.setSeriesVisible(0, false)
  })
  await settled(page)
  expect(await markPainted(page)).toBe(false)
  expect(await log(page)).toEqual([['point-hover', null]])
  await expect(page.locator('#cloud').locator('.tooltip')).toBeHidden()
})

test('a tap where a removed series had a point finds nothing there', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', 2400)
  const chart = page.locator('#cloud')
  // The one point of the second series.
  const [x, y] = await at(page, 100, 50)
  await chart.evaluate((element) => {
    Object.assign(element, { series: [{ field: 'y' }] })
    return (element as ChartElement).updateComplete
  })
  await settled(page)
  await log(page)
  await chart.evaluate(
    (element, [x, y]) => {
      const target = (element.shadowRoot as ShadowRoot).querySelector('.plot canvas') as HTMLElement
      target.dispatchEvent(
        new PointerEvent('pointerdown', { clientX: x, clientY: y, pointerId: 7, isPrimary: true, pointerType: 'touch', bubbles: true, composed: true }),
      )
    },
    [x, y] as const,
  )
  expect(await log(page)).toEqual([])
  expect(await markPainted(page)).toBe(false)
})
