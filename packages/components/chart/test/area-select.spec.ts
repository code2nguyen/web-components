import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

interface Area {
  x: number
  x2: number
  y: number
  y2: number
}
interface Selection {
  points: [index: number, seriesIndex: number][]
  area: Area | null
}

type ChartElement = HTMLElement & { selectArea(area: Area | null): void; updateComplete: Promise<boolean> }

const TWO = [
  { x: 0, a: 10, b: 40 },
  { x: 1, a: 20, b: 30 },
  { x: 2, a: 30, b: 20 },
  { x: 3, a: 40, b: 10 },
]

async function mount(page: Page, tag: string, props: Record<string, unknown>): Promise<void> {
  await page.evaluate(
    async ([tag, props]) => {
      const chart = document.createElement(tag)
      Object.assign(chart, { id: 'pick', animation: 'none', areaSelect: true, ...props })
      chart.style.cssText = 'display:flex;width:600px;height:360px'
      const scope = window as unknown as { selections: unknown[]; others?: string[] }
      scope.selections = []
      chart.addEventListener('points-select', (event) => {
        const { points, area } = (event as CustomEvent).detail
        scope.selections.push({ points: points.map((point: { index: number; seriesIndex: number }) => [point.index, point.seriesIndex]), area })
      })
      for (const type of ['point-click', 'series-highlight', 'range-change']) chart.addEventListener(type, () => scope.others?.push(type))
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')?.replaceChildren(chart)
      await ready
      for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
      // uPlot reports the window it first draws as a range change.
      scope.others = []
    },
    [tag, props] as const,
  )
}

/** The page pixel of a pair of axis values. */
const at = (page: Page, x: number, y: number): Promise<[number, number]> =>
  page.locator('#pick').evaluate(
    (element, [x, y]) => {
      const chart = element as unknown as { adapter: { pixelAt(x: number, y: number): { x: number; y: number } } }
      const box = ((element.shadowRoot as ShadowRoot).querySelector('.plot') as HTMLElement).getBoundingClientRect()
      const pixel = chart.adapter.pixelAt(x, y)
      return [box.left + pixel.x, box.top + pixel.y] as [number, number]
    },
    [x, y] as const,
  )

async function drag(page: Page, from: [number, number], to: [number, number], release = true): Promise<void> {
  await page.mouse.move(...(await at(page, ...from)))
  await page.mouse.down()
  await page.mouse.move(...(await at(page, ...to)), { steps: 4 })
  if (release) await page.mouse.up()
}

const selections = (page: Page): Promise<Selection[]> => page.evaluate(() => (window as unknown as { selections: Selection[] }).selections.splice(0))
const others = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { others: string[] }).others.splice(0))

const YEARS = [2019, 2020, 2021, 2022, 2023].map((year, index) => ({ year, v: index * 10 }))

const CASES: { name: string; tag: string; props: Record<string, unknown>; from: [number, number]; to: [number, number]; expected: [number, number][] }[] = [
  {
    name: 'a scatter chart',
    tag: 'c2-scatter-chart',
    props: { xField: 'x', data: TWO },
    from: [0.5, 15],
    to: [2.5, 25],
    expected: [
      [1, 0],
      [2, 1],
    ],
  },
  {
    name: 'a line chart, dragged backwards',
    tag: 'c2-line-chart',
    props: { xField: 'x', data: TWO },
    from: [2.5, 35],
    to: [1.5, 15],
    expected: [
      [2, 0],
      [2, 1],
    ],
  },
  {
    // The rectangle crosses the middle of the bars, far from the value at their end.
    name: 'a bar chart, by any part of a bar',
    tag: 'c2-bar-chart',
    props: { xField: 'x', data: TWO },
    from: [0.6, 2],
    to: [1.4, 5],
    expected: [
      [1, 0],
      [1, 1],
    ],
  },
  {
    name: 'one bar of a group',
    tag: 'c2-bar-chart',
    props: { xField: 'x', data: TWO },
    from: [2.05, 2],
    to: [2.4, 5],
    expected: [[2, 1]],
  },
  {
    // Row 0 stacks a from 0 to 10 and b from 10 to 50.
    name: 'a segment of a stacked bar',
    tag: 'c2-bar-chart',
    props: { xField: 'x', data: TWO, stack: 'normal' },
    from: [-0.2, 20],
    to: [0.2, 25],
    expected: [[0, 1]],
  },
  {
    name: 'a horizontal bar chart',
    tag: 'c2-bar-chart',
    props: { xField: 'x', data: TWO, orientation: 'horizontal' },
    from: [2.6, 32],
    to: [3.4, 38],
    expected: [[3, 0]],
  },
  {
    // Drawn largest first: the engine's own order is the reverse of the rows'.
    name: 'a bubble chart, by row',
    tag: 'c2-bubble-chart',
    props: {
      xField: 'x',
      yField: 'y',
      sizeField: 'size',
      data: [
        { x: 1, y: 10, size: 1 },
        { x: 2, y: 20, size: 5 },
        { x: 3, y: 30, size: 9 },
      ],
    },
    from: [0.5, 5],
    to: [1.5, 15],
    expected: [[0, 0]],
  },
  {
    name: 'a candlestick chart, by any part of a candle',
    tag: 'c2-candlestick-chart',
    props: {
      data: [
        { open: 10, close: 20, low: 5, high: 25 },
        { open: 30, close: 40, low: 28, high: 45 },
        { open: 12, close: 18, low: 6, high: 22 },
      ],
    },
    from: [0.6, 27],
    to: [2.4, 41],
    expected: [[1, 0]],
  },
  {
    // Two categories along, not two years.
    name: 'a scatter chart on a category axis',
    tag: 'c2-scatter-chart',
    props: { xField: 'year', xType: 'category', data: YEARS },
    from: [0.5, 5],
    to: [2.5, 25],
    expected: [
      [1, 0],
      [2, 0],
    ],
  },
  {
    // The gap only separates the bars of a group.
    name: 'a bar on its own, by its very edge',
    tag: 'c2-bar-chart',
    props: { xField: 'x', data: TWO, series: [{ field: 'a' }], barGap: 0.5 },
    from: [0.65, 2],
    to: [0.75, 8],
    expected: [[1, 0]],
  },
]

for (const { name, tag, props, from, to, expected } of CASES) {
  test(`dragging a rectangle selects the points of ${name}`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, props)
    await drag(page, from, to)
    const [selection, ...rest] = await selections(page)
    expect(rest).toEqual([])
    expect(selection.points).toEqual(expected)
    // A drag is not a click on whatever it ends on.
    expect(await others(page)).toEqual([])
    await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  })
}

test('dragging a rectangle selects the points of a dense scatter chart', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', { xField: 'x', data: Array.from({ length: 2500 }, (_, index) => ({ x: index, a: index })) })
  await drag(page, [1000, 0], [1200, 2400])
  const [{ points, area }, ...rest] = await selections(page)
  expect(rest).toEqual([])
  // A pixel is several rows wide, and Firefox and WebKit place the pointer on whole ones: the rows are those of the area reported.
  const { x, x2 } = area as Area
  expect(Math.abs(x - 1000)).toBeLessThan(10)
  expect(Math.abs(x2 - 1200)).toBeLessThan(10)
  const rows = points.map(([index]) => index)
  expect(rows).toEqual(Array.from({ length: rows.length }, (_, step) => rows[0] + step))
  // A point a hair outside, a hundredth of a pixel, counts as on the bound.
  for (const [end, bound] of [
    [rows[0] - x, 'first'],
    [x2 - rows[rows.length - 1], 'last'],
  ] as const) {
    expect(end, bound).toBeGreaterThan(-0.1)
    expect(end, bound).toBeLessThan(1)
  }
  expect(await others(page)).toEqual([])
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
})

for (const tag of ['c2-scatter-chart', 'c2-line-chart']) {
  test(`${tag}: a click clears the selection, and Escape abandons a rectangle being drawn`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, { xField: 'x', data: TWO })
    const rectangle = page.locator('#pick').locator('.selection')

    await drag(page, [0.5, 15], [1.5, 25], false)
    await expect(rectangle).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(rectangle).toBeHidden()
    await page.mouse.up()
    expect(await selections(page)).toEqual([])

    await drag(page, [0.5, 15], [1.5, 25])
    expect(await selections(page)).toHaveLength(1)
    await page.mouse.click(...(await at(page, 0.5, 12)))
    expect(await selections(page)).toEqual([{ points: [], area: null }])
    await expect(rectangle).toBeHidden()
  })

  test(`${tag}: the rectangle stays on its data through a resize and new rows`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, { xField: 'x', data: TWO })
    await page.locator('#pick').evaluate((element) => (element as ChartElement).selectArea({ x: 2, x2: 1, y: 30, y2: 20 }))
    expect((await selections(page))[0].area).toEqual({ x: 1, x2: 2, y: 20, y2: 30 })

    const onData = async () => {
      const box = await page.locator('#pick').locator('.selection').boundingBox()
      const [[left, top], [right, bottom]] = [await at(page, 1, 30), await at(page, 2, 20)]
      return box !== null && [box.x - left, box.y - top, box.x + box.width - right, box.y + box.height - bottom].every((gap) => Math.abs(gap) < 1.5)
    }
    await expect.poll(onData).toBe(true)
    await page.locator('#pick').evaluate((element) => (element.style.width = '400px'))
    await expect.poll(onData).toBe(true)
    await page.locator('#pick').evaluate((element, data) => Object.assign(element, { data }), [...TWO, { x: 9, a: 90, b: 0 }])
    await expect.poll(async () => (await at(page, 9, 90))[0] > 0 && (await onData())).toBe(true)
  })

  test(`${tag}: without area-select a drag selects nothing, and clicks still highlight`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, { xField: 'x', data: TWO, areaSelect: false })
    await drag(page, [0.5, 15], [2.5, 25])
    expect(await selections(page)).toEqual([])
    await page.mouse.click(...(await at(page, 1, 20)))
    // The highlight rebuilds uPlot, which reports its window again.
    expect((await others(page)).filter((type) => type !== 'range-change')).toEqual(['point-click', 'series-highlight'])
  })
}

test('a hidden series is left out, and area-select takes the drag from zoom', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO, zoom: true })
  await page.locator('#pick').evaluate((element) => (element as unknown as { setSeriesVisible(index: number, on: boolean): void }).setSeriesVisible(1, false))
  await drag(page, [1.5, 15], [2.5, 35])
  expect((await selections(page))[0].points).toEqual([[2, 0]])
  expect(await others(page)).toEqual([])
})

test('a selected chart still highlights the point a plain click lands on', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', { xField: 'x', data: TWO })
  await drag(page, [0.5, 15], [2.5, 25])
  await page.mouse.move(...(await at(page, 0.5, 38)))
  await page.mouse.click(...(await at(page, 1, 20)))
  expect(await others(page)).toEqual(['point-click', 'series-highlight'])
})

test('a rectangle beside a lone candle does not select it', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-candlestick-chart', { data: [{ open: 10, close: 20, low: 5, high: 25 }] })
  await drag(page, [-0.48, 8], [-0.4, 22])
  const [selection] = await selections(page)
  expect(selection.points).toEqual([])
  expect(selection.area?.x).toBeCloseTo(-0.48, 1)
  await drag(page, [-0.1, 8], [0.1, 22])
  expect((await selections(page)).at(-1)?.points).toEqual([[0, 0]])
})

test('the rectangle comes back with a chart moved in the page', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO, lazyRender: true })
  await drag(page, [0.5, 15], [1.5, 25])
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  await page.locator('#pick').evaluate(async (element) => {
    const ready = new Promise((resolve) => element.addEventListener('chart-ready', resolve, { once: true }))
    const box = document.createElement('section')
    document.querySelector('main')?.append(box)
    box.append(element)
    await ready
  })
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
})

test('the rectangle follows the pointer when the page scrolls under it', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO })
  await page.evaluate(() => (document.body.style.paddingBottom = '2000px'))
  await drag(page, [0.5, 35], [1.5, 30], false)
  await page.evaluate(() => window.scrollBy(0, 60))
  const [x, y] = await at(page, 2.5, 15)
  await page.mouse.move(x, y)
  await page.mouse.up()
  const [selection] = await selections(page)
  expect(selection.area?.y).toBeCloseTo(15, 0)
  expect(selection.area?.x2).toBeCloseTo(2.5, 1)
})

test('a drag that ends without a click leaves the next button press alone', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO, annotations: [{ x: 2, label: 'Deploy' }] })
  const [[x, y], [x2, y2]] = [await at(page, 0.5, 15), await at(page, 1.5, 25)]
  const pressed = await page.locator('#pick').evaluate(
    (element, [x, y, x2, y2]) => {
      const root = element.shadowRoot as ShadowRoot
      const plot = root.querySelector('.plot') as HTMLElement
      // A touch, as a browser sends one: no click follows. A synthetic pointer cannot be captured.
      plot.setPointerCapture = () => undefined
      const send = (type: string, clientX: number, clientY: number) =>
        plot.dispatchEvent(new PointerEvent(type, { clientX, clientY, pointerId: 9, isPrimary: true, pointerType: 'touch', bubbles: true, composed: true }))
      send('pointerdown', x, y)
      send('pointermove', x2, y2)
      send('pointerup', x2, y2)
      let count = 0
      element.addEventListener('annotation-click', () => (count += 1))
      ;(root.querySelector('.annotation-marker') as HTMLButtonElement).click()
      return count
    },
    [x, y, x2, y2] as const,
  )
  expect(await selections(page)).toHaveLength(1)
  expect(pressed).toBe(1)
})

test('an area selected right after new rows counts those rows', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-scatter-chart', { xField: 'year', xType: 'category', data: YEARS.slice(0, 3) })
  await page.locator('#pick').evaluate(async (element, data) => {
    const chart = element as ChartElement
    Object.assign(chart, { data })
    await chart.updateComplete
    chart.selectArea({ x: -1, x2: 9, y: -100, y2: 100 })
  }, YEARS)
  expect((await selections(page))[0].points.map(([index]) => index)).toEqual([0, 1, 2, 3, 4])
})

test('the rectangle takes its colour and its veil from CSS variables', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO })
  await page.locator('#pick').evaluate((element) => {
    element.style.setProperty('--c2-chart__selection--border-color', 'rgb(1, 2, 3)')
    element.style.setProperty('--c2-chart__selection__outside--opacity', '0.25')
  })
  await drag(page, [0.5, 15], [1.5, 25])
  const rectangle = page.locator('#pick').locator('.selection')
  await expect(rectangle).toHaveCSS('border-top-color', 'rgb(1, 2, 3)')
  await expect(rectangle).toHaveCSS('box-shadow', /0\.25\)/)
})

for (const tag of ['c2-scatter-chart', 'c2-line-chart']) {
  test(`${tag}: points exactly on the bounds of selectArea() are inside`, async ({ page, scenario }) => {
    await scenario('default')
    const data = Array.from({ length: 41 }, (_, index) => ({ x: index, a: (index * 7) % 41 }))
    await mount(page, tag, { xField: 'x', data })
    const missed = await page.locator('#pick').evaluate((element, data) => {
      const chart = element as ChartElement
      const scope = window as unknown as { selections: Selection[] }
      return data.filter(({ x, a }) => {
        chart.selectArea({ x, x2: x, y: a, y2: a })
        return scope.selections.at(-1)?.points.length !== 1
      })
    }, data)
    expect(missed).toEqual([])
  })
}

test('an area selected right after new rows of a dense chart counts those rows', async ({ page, scenario }) => {
  await scenario('default')
  const line = (count: number, from: number) => Array.from({ length: count }, (_, index) => ({ x: index, a: from + index }))
  await mount(page, 'c2-scatter-chart', { xField: 'x', data: line(100, 0) })
  for (const [data, expected] of [
    // Into dense drawing, from one dense set to another, and back out.
    [line(2500, 0), [10, 11, 12]],
    [line(2600, -5), [15, 16, 17]],
    [line(50, 0), [10, 11, 12]],
  ] as const) {
    await page.locator('#pick').evaluate(async (element, data) => {
      const chart = element as ChartElement
      Object.assign(chart, { data })
      await chart.updateComplete
      chart.selectArea({ x: 0, x2: 40, y: 10, y2: 12 })
    }, data as never)
    expect((await selections(page)).at(-1)?.points.map(([index]) => index)).toEqual(expected)
  }
})

const AXES = TWO.map(({ x, a }) => ({ x, a, b: 1000 + a * 100 }))

test('a line chart selects on the right axis while the left series is hidden', async ({ page, scenario }) => {
  await scenario('default')
  const series = [{ field: 'a' }, { field: 'b', axis: 'right' }]
  await mount(page, 'c2-line-chart', { xField: 'x', data: AXES, series, legendAction: 'toggle' })
  const chart = page.locator('#pick')
  await drag(page, [0.5, 15], [1.5, 25])
  expect((await selections(page))[0].points).toContainEqual([1, 0])
  const entry = chart.locator('.legend button').first()
  await entry.click()
  // Its values are the left axis's, which is gone.
  await expect(chart.locator('.selection')).toBeHidden()
  await drag(page, [0.5, 2500], [1.5, 3500])
  const [selection] = await selections(page)
  expect(selection.points).toEqual([[1, 1]])
  expect(selection.area?.y).toBeGreaterThan(2000)
  await expect(chart.locator('.selection')).toBeVisible()
})

test('a bar chart with only a right axis is selected in the values of that axis', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-bar-chart', { xField: 'x', data: AXES, series: [{ field: 'b', axis: 'right' }] })
  await page.locator('#pick').evaluate((element) => (element as ChartElement).selectArea({ x: -1, x2: 4, y: 3500, y2: 9000 }))
  expect((await selections(page))[0].points).toEqual([
    [2, 0],
    [3, 0],
  ])
})

test('bounds of zero reach the edges of log axes', async ({ page, scenario }) => {
  await scenario('default')
  const data = [1, 10, 100, 1000].map((x) => ({ x, y: x, size: 1 }))
  await mount(page, 'c2-bubble-chart', { xField: 'x', yField: 'y', sizeField: 'size', xScale: 'log', yScale: 'log', data })
  await page.locator('#pick').evaluate((element) => (element as ChartElement).selectArea({ x: 0, x2: 50, y: 0, y2: 50 }))
  expect((await selections(page))[0].points.map(([index]) => index).sort()).toEqual([0, 1])
  await expect(page.locator('#pick').locator('.selection')).toBeVisible()
})

for (const [name, tag, count] of [
  ['scatter chart', 'c2-scatter-chart', 60],
  ['dense scatter chart', 'c2-scatter-chart', 2500],
  ['line chart', 'c2-line-chart', 50],
] as const) {
  test(`a ${name} hovers nothing during a drag, and the point it ends on after it`, async ({ page, scenario }) => {
    await scenario('default')
    const data = Array.from({ length: count }, (_, index) => ({ x: index % 50, a: Math.floor(index / 50) + (index % 2) }))
    await mount(page, tag, { xField: 'x', data })
    const chart = page.locator('#pick')
    await chart.evaluate((element) => {
      const scope = window as unknown as { hovered: unknown[] }
      scope.hovered = []
      element.addEventListener('point-hover', (event) => scope.hovered.push((event as CustomEvent).detail?.index ?? null))
    })
    const hovered = () => page.evaluate(() => (window as unknown as { hovered: unknown[] }).hovered.splice(0))
    await drag(page, [30.5, 0.5], [5, 1], false)
    await hovered()
    await page.mouse.move(...(await at(page, 6, 0)))
    // Its lower half: in the dense chart the point above, drawn later, covers the upper one.
    const [x, y] = await at(page, 5, 1)
    await page.mouse.move(x, y + 3)
    expect(await hovered()).toEqual([])
    await page.mouse.up()
    await page.mouse.move(x + 1, y + 3)
    await expect(chart.locator('.tooltip')).toBeVisible()
    expect(await hovered()).toEqual([5])
  })
}

test('a press whose release the page never saw draws nothing', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO })
  const [[x, y], [x2, y2]] = [await at(page, 0.5, 15), await at(page, 1.5, 25)]
  await page.locator('#pick').evaluate(
    (element, [x, y]) => {
      const plot = (element.shadowRoot as ShadowRoot).querySelector('.plot') as HTMLElement
      plot.dispatchEvent(
        new PointerEvent('pointerdown', {
          clientX: x,
          clientY: y,
          pointerId: 1,
          isPrimary: true,
          pointerType: 'mouse',
          buttons: 1,
          bubbles: true,
          composed: true,
        }),
      )
    },
    [x, y] as const,
  )
  await page.mouse.move(x2, y2, { steps: 3 })
  await expect(page.locator('#pick').locator('.selection')).toBeHidden()
  expect(await selections(page)).toEqual([])
})

for (const tag of ['c2-scatter-chart', 'c2-line-chart']) {
  test(`${tag}: an area holds no points once the rows are gone`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, { xField: 'x', data: TWO, series: [{ field: 'a' }] })
    await drag(page, [0.5, 15], [2.5, 35])
    const [{ points, area }] = await selections(page)
    expect(points).toHaveLength(2)
    await page.locator('#pick').evaluate(async (element, area) => {
      const chart = element as ChartElement
      Object.assign(chart, { data: [] })
      await chart.updateComplete
      chart.selectArea(area)
    }, area)
    expect((await selections(page))[0].points).toEqual([])
  })
}

test('turning area-select off during a drag drops the rectangle', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO })
  await drag(page, [0.5, 15], [1.5, 25], false)
  await page.locator('#pick').evaluate((element) => {
    Object.assign(element, { areaSelect: false })
    return (element as ChartElement).updateComplete
  })
  await page.mouse.up()
  expect(await selections(page)).toEqual([])
})

for (const tag of ['c2-scatter-chart', 'c2-line-chart']) {
  test(`${tag}: selectArea() counts rows set in the same breath`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, { xField: 'x', data: TWO, series: [{ field: 'a' }] })
    await page.locator('#pick').evaluate((element) => {
      const chart = element as ChartElement
      Object.assign(chart, { data: Array.from({ length: 8 }, (_, x) => ({ x, a: 20 })) })
      chart.selectArea({ x: 1, x2: 6, y: 15, y2: 25 })
    })
    expect((await selections(page))[0].points.map(([index]) => index)).toEqual([1, 2, 3, 4, 5, 6])
  })
}

for (const tag of ['c2-scatter-chart', 'c2-line-chart', 'c2-bar-chart']) {
  test(`${tag}: selectArea() works right after a change that rebuilds the chart`, async ({ page, scenario }) => {
    await scenario('default')
    await mount(page, tag, { xField: 'x', data: TWO, series: [{ field: 'a' }], areaSelect: false })
    await page.locator('#pick').evaluate((element) => {
      const chart = element as ChartElement
      Object.assign(chart, { areaSelect: true, highlighted: 'a' })
      chart.selectArea({ x: 0.9, x2: 2.1, y: 15, y2: 35 })
    })
    expect((await selections(page))[0].points).toEqual([
      [1, 0],
      [2, 0],
    ])
    await expect(page.locator('#pick').locator('.selection')).toBeVisible()
  })
}

test('the edges of a histogram bin select that bin alone', async ({ page, scenario }) => {
  await scenario('default')
  const data = [1, 2, 3, 11, 12, 13, 14, 21, 22].map((value) => ({ value }))
  await mount(page, 'c2-histogram-chart', { series: [{ field: 'value' }], binWidth: 10, data })
  const bins = await page.locator('#pick').evaluate((element) => {
    const chart = element as ChartElement & { bins: { from: number; to: number }[] }
    for (const { from, to } of chart.bins) chart.selectArea({ x: from, x2: to, y: 0, y2: 100 })
    return chart.bins.length
  })
  expect(bins).toBeGreaterThan(2)
  expect((await selections(page)).map(({ points }) => points.length)).toEqual(Array(bins).fill(1))
})

test('a bar of zero is not selected, whatever touches the baseline', async ({ page, scenario }) => {
  await scenario('default')
  const data = [10, 0, 20].map((a, x) => ({ x, a, b: 0 }))
  for (const stack of ['none', 'normal']) {
    await mount(page, 'c2-bar-chart', { xField: 'x', data, series: [{ field: 'a' }, { field: 'b' }], stack })
    await page.locator('#pick').evaluate((element) => (element as ChartElement).selectArea({ x: -1, x2: 3, y: -5, y2: 50 }))
    expect((await selections(page))[0].points).toEqual([
      [0, 0],
      [2, 0],
    ])
  }
})

test('the rectangle is under the pointer in a scaled chart, whose parent keeps the release to itself', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO })
  const chart = page.locator('#pick')
  await chart.evaluate((element) => {
    const main = document.querySelector('main') as HTMLElement
    main.style.cssText = 'transform: scale(0.5); transform-origin: 0 0'
    main.addEventListener('pointerup', (event) => event.stopPropagation())
    const root = element.shadowRoot as ShadowRoot
    const { adapter } = element as unknown as { adapter: { pixelAt(x: number, y: number): { x: number; y: number } } }
    Object.assign(window, {
      place: (x: number, y: number) => {
        const box = (root.querySelector('.plot') as HTMLElement).getBoundingClientRect()
        const pixel = adapter.pixelAt(x, y)
        return [box.left + pixel.x / 2, box.top + pixel.y / 2]
      },
    })
  })
  const place = (x: number, y: number) =>
    page.evaluate(([x, y]) => (window as unknown as { place(x: number, y: number): [number, number] }).place(x, y), [x, y] as const)
  await page.mouse.move(...(await place(1.5, 15)))
  await page.mouse.down()
  await page.mouse.move(...(await place(2.5, 35)), { steps: 4 })
  await page.mouse.up()
  const [{ points, area }] = await selections(page)
  expect(points).toEqual([
    [2, 0],
    [2, 1],
  ])
  expect(area?.x2).toBeCloseTo(2.5, 1)
})

test('a pinch over the chart still zooms the page', async ({ page, scenario }) => {
  await scenario('default')
  await mount(page, 'c2-line-chart', { xField: 'x', data: TWO })
  await expect(page.locator('#pick').locator('.plot')).toHaveCSS('touch-action', 'pan-y pinch-zoom')
})
