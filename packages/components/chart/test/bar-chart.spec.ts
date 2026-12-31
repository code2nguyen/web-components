import type { Locator, Page } from '@playwright/test'
import { test, expect, reportMouseMoves } from './fixture'

/** Canvas-pixel bounding box of one colour, and the box of each separate column (vertical) or row (horizontal) of it. */
interface Paint {
  count: number
  left: number
  right: number
  top: number
  bottom: number
  /** One `[start, end]` run per bar along the category axis, in canvas pixels. */
  runs: { start: number; end: number; low: number; high: number }[]
}

/**
 * Reads where the pure blue (first series) and pure red (second series) bars were painted. Bars are opaque and
 * the scenario turns the entry animation off, so the canvas is final once the chart reports ready.
 */
async function paint(chart: Locator, along: 'x' | 'y'): Promise<{ blue: Paint; red: Paint; dpr: number }> {
  return chart.evaluate((element, axis) => {
    const canvas = element.shadowRoot?.querySelector('canvas') as HTMLCanvasElement
    const context = canvas.getContext('2d')!
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
    const measure = (match: (r: number, g: number, b: number) => boolean) => {
      const box = { count: 0, left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
      const hits = new Map<number, { low: number; high: number }>()
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const offset = (y * width + x) * 4
          if (!match(data[offset], data[offset + 1], data[offset + 2])) continue
          box.count += 1
          box.left = Math.min(box.left, x)
          box.right = Math.max(box.right, x)
          box.top = Math.min(box.top, y)
          box.bottom = Math.max(box.bottom, y)
          const key = axis === 'x' ? x : y
          const across = axis === 'x' ? y : x
          const hit = hits.get(key)
          if (hit) {
            hit.low = Math.min(hit.low, across)
            hit.high = Math.max(hit.high, across)
          } else hits.set(key, { low: across, high: across })
        }
      }
      // Consecutive lines along the category axis belong to the same bar.
      const runs: Paint['runs'] = []
      for (const key of [...hits.keys()].sort((a, b) => a - b)) {
        const hit = hits.get(key)!
        const last = runs[runs.length - 1]
        if (last && key === last.end + 1) {
          last.end = key
          last.low = Math.min(last.low, hit.low)
          last.high = Math.max(last.high, hit.high)
        } else runs.push({ start: key, end: key, low: hit.low, high: hit.high })
      }
      return { ...box, runs }
    }
    return {
      blue: measure((r, g, b) => r < 40 && g < 40 && b > 215),
      red: measure((r, g, b) => r > 215 && g < 40 && b < 40),
      dpr: devicePixelRatio,
    }
  }, along)
}

async function ready(chart: Locator) {
  await expect(chart).toHaveState('ready')
}

test('stacks series into one bar per band, the second starting where the first ends', async ({ page, scenario }) => {
  await scenario('stacked-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)

  const { blue, red } = await paint(chart, 'x')
  expect(blue.runs).toHaveLength(3)
  expect(red.runs).toHaveLength(3)
  for (let band = 0; band < 3; band += 1) {
    // Same column, not side by side.
    expect(Math.abs(red.runs[band].start - blue.runs[band].start)).toBeLessThanOrEqual(1)
    expect(Math.abs(red.runs[band].end - blue.runs[band].end)).toBeLessThanOrEqual(1)
    // Red sits on top of blue: its bottom edge is blue's top edge (screen y grows downwards).
    expect(Math.abs(red.runs[band].high + 1 - blue.runs[band].low)).toBeLessThanOrEqual(2)
  }
  // The scale covers the whole stack: Q2's 25 + 90 is the tallest bar and still fits in the plot.
  expect(red.top).toBeGreaterThan(0)
})

test('re-stacks the remaining series when one is hidden', async ({ page, scenario }) => {
  await scenario('stacked-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)
  const before = await paint(chart, 'x')

  await chart.evaluate((element) => (element as unknown as { setSeriesVisible(index: number, visible: boolean): void }).setSeriesVisible(0, false))
  await expect.poll(async () => (await paint(chart, 'x')).blue.count).toBe(0)
  const after = await paint(chart, 'x')

  // With the bottom series gone, the top one drops onto the baseline the bottom one used to stand on.
  expect(Math.abs(after.red.bottom - before.blue.bottom)).toBeLessThanOrEqual(2)
})

test('percent stacking makes every band the same height', async ({ page, scenario }) => {
  await scenario('percent-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)

  const { blue, red } = await paint(chart, 'x')
  expect(red.runs).toHaveLength(3)
  const tops = red.runs.map((run) => run.low)
  const bottoms = blue.runs.map((run) => run.high)
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1)
  expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThanOrEqual(1)
  // Q1 is 20 / 100, Q2 25 / 115: the blue shares differ even though the bars are equal.
  const heights = blue.runs.map((run) => run.high - run.low)
  expect(heights[0]).not.toBe(heights[1])
})

test('horizontal bars run rightwards from the left, first category at the top', async ({ page, scenario }) => {
  await scenario('horizontal-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)

  const { blue, red } = await paint(chart, 'y')
  expect(blue.runs).toHaveLength(3)
  for (let band = 0; band < 3; band += 1) {
    // Each band is a row: blue starts at the baseline, red continues from where blue ends.
    expect(Math.abs(red.runs[band].start - blue.runs[band].start)).toBeLessThanOrEqual(1)
    expect(Math.abs(red.runs[band].low - (blue.runs[band].high + 1))).toBeLessThanOrEqual(2)
    expect(blue.runs[band].high - blue.runs[band].low).toBeGreaterThan(blue.runs[band].end - blue.runs[band].start)
  }
  // The value axis starts at zero, so a bar's length is proportional to its total: Q1 is 100, Q3 is 85. A scale
  // auto-ranged like an x axis would start mid-way and exaggerate the difference.
  const baseline = blue.runs[0].low
  const ratio = (red.runs[2].high - baseline) / (red.runs[0].high - baseline)
  expect(ratio).toBeGreaterThan(0.82)
  expect(ratio).toBeLessThan(0.88)

  // Q3 (15 + 70) is the shortest, Q2 (25 + 90) the longest; Q1 comes first, at the top.
  const lengths = red.runs.map((run) => run.high)
  expect(lengths[1]).toBeGreaterThan(lengths[0])
  expect(lengths[0]).toBeGreaterThan(lengths[2])
})

test('horizontal grouped bars sit one above the other within a band', async ({ page, scenario }) => {
  await scenario('horizontal-grouped-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)

  const { blue, red } = await paint(chart, 'y')
  expect(blue.runs).toHaveLength(3)
  expect(red.runs).toHaveLength(3)
  for (let band = 0; band < 3; band += 1) {
    expect(red.runs[band].start).toBeGreaterThan(blue.runs[band].end)
    expect(Math.abs(red.runs[band].low - blue.runs[band].low)).toBeLessThanOrEqual(1)
  }
})

test('the hover reports the stacked segment under the pointer', async ({ page, scenario }) => {
  await scenario('stacked-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)
  const { blue, red, dpr } = await paint(chart, 'x')

  await chart.evaluate((element) => {
    ;(window as unknown as { hovered: number[] }).hovered = []
    element.addEventListener('point-hover', (event) => {
      const detail = (event as CustomEvent<{ seriesIndex: number } | null>).detail
      if (detail) (window as unknown as { hovered: number[] }).hovered.push(detail.seriesIndex)
    })
  })
  const canvas = await chart.evaluate((element) => {
    const rect = element.shadowRoot!.querySelector('canvas')!.getBoundingClientRect()
    return { left: rect.left, top: rect.top }
  })
  const at = async (run: Paint['runs'][number]) => {
    await page.mouse.move(canvas.left + (run.start + run.end) / 2 / dpr, canvas.top + (run.low + run.high) / 2 / dpr)
    return page.evaluate(() => {
      const hovered = (window as unknown as { hovered: number[] }).hovered
      return hovered[hovered.length - 1]
    })
  }

  await expect.poll(() => at(red.runs[1])).toBe(1)
  await expect.poll(() => at(blue.runs[1])).toBe(0)
})

test('value labels print each bar value, inside a stacked segment and past a grouped bar', async ({ page, scenario }) => {
  // The labels are canvas text, so the only way to read them is to watch what the chart asks the canvas to draw.
  await page.addInitScript(() => {
    const drawn: string[] = []
    ;(window as unknown as { drawn: string[] }).drawn = drawn
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text: string, x: number, y: number, maxWidth?: number) {
      drawn.push(text)
      return maxWidth === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, maxWidth)
    }
  })

  await scenario('labelled-bars')
  await ready(page.locator('c2-bar-chart'))
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { drawn: string[] }).drawn))
    .toEqual(expect.arrayContaining(['20', '25', '15', '80', '90', '70']))

  await scenario('labelled-stacked-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)
  await expect.poll(() => page.evaluate(() => (window as unknown as { drawn: string[] }).drawn)).toEqual(expect.arrayContaining(['80', '90', '70']))

  // A formatter replaces the text, and is handed the series' own value rather than the stacked total.
  await chart.evaluate((element) => {
    ;(window as unknown as { drawn: string[] }).drawn.length = 0
    ;(element as unknown as { formatLabel: (value: number) => string }).formatLabel = (value) => `${value} pts`
  })
  await expect.poll(() => page.evaluate(() => (window as unknown as { drawn: string[] }).drawn)).toEqual(expect.arrayContaining(['90 pts']))
})

test('names every band on the category axis', async ({ page, scenario }) => {
  await scenario('stacked-bars')
  const chart = page.locator('c2-bar-chart')
  await ready(chart)
  // The tick labels are canvas text: watch what the chart hands uPlot for them.
  const labels = await chart.evaluate(async (element) => {
    const chartEl = element as unknown as { formatAxisX(value: number): string; barWidth: number; updateComplete: Promise<boolean> }
    const seen: unknown[] = []
    const original = chartEl.formatAxisX.bind(chartEl)
    chartEl.formatAxisX = (value) => {
      const label = original(value)
      seen.push(label)
      return label
    }
    chartEl.barWidth = 0.5
    await chartEl.updateComplete
    await new Promise((resolve) => setTimeout(resolve, 300))
    return seen
  })
  expect(labels).toEqual(expect.arrayContaining(['Q1', 'Q2', 'Q3']))
  expect(labels).not.toContain('')
})

for (const [name, orientation] of [
  ['labelled-bars', 'vertical'],
  ['stacked-bars', 'vertical'],
  ['horizontal-grouped-bars', 'horizontal'],
] as const)
  test(`a single band stands whole in the middle of the plot: ${name}`, async ({ page, scenario }) => {
    await scenario(name)
    const chart = page.locator('c2-bar-chart')
    await ready(chart)
    // Down to one row by new data, as a filter does it: the chart is not built again.
    await chart.evaluate((element) => {
      ;(element as unknown as { data: unknown }).data = [{ quarter: 'Q1', small: 60, large: 80 }]
    })
    const along = orientation === 'vertical' ? 'x' : 'y'
    await expect.poll(async () => (await paint(chart, along)).blue.runs.length).toBe(1)

    const { blue, red, dpr } = await paint(chart, along)
    const plot = await chart.evaluate((element, axis) => {
      const { style } = element.shadowRoot!.querySelector<HTMLElement>('.u-over')!
      const [start, size] = axis === 'x' ? [style.left, style.width] : [style.top, style.height]
      return { start: parseFloat(start), size: parseFloat(size) }
    }, along)
    const start = Math.min(blue.runs[0].start, red.runs[0].start) / dpr
    const end = (Math.max(blue.runs[0].end, red.runs[0].end) + 1) / dpr
    expect(Math.abs((start + end) / 2 - (plot.start + plot.size / 2))).toBeLessThanOrEqual(2)
    // The group fills its share of the band (`bar-width`, less the gap at both ends of a group), not a hairline of it.
    expect((end - start) / plot.size).toBeGreaterThan(0.5)
    expect((end - start) / plot.size).toBeLessThan(0.62)
  })

/** Every text the last paint of a redraw writes, with where it stands across the canvas. */
const written = (page: Page) =>
  page.locator('c2-bar-chart').evaluate(async (element) => {
    let drawn: { text: string; x: number }[] = []
    const { fillText, clearRect } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.fillText = function (text, x, ...rest) {
      drawn.push({ text, x: x / devicePixelRatio })
      return fillText.call(this, text, x, ...rest)
    }
    CanvasRenderingContext2D.prototype.clearRect = function (...box) {
      drawn = []
      return clearRect.apply(this, box)
    }
    // Not a rebuild: that would range the x axis again.
    ;(element as unknown as { adapter: { resize(width: number, height: number): void } }).adapter.resize(element.clientWidth - 1, 300)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    Object.assign(CanvasRenderingContext2D.prototype, { fillText, clearRect })
    return drawn
  })

/**
 * Draws one blue bar at each of `xs`, and returns the x values the axis writes, in order. Each is written as its name: its
 * place in `xs`, or the one given.
 */
async function bandsAt(page: Page, xs: number[], attributes: Record<string, string>, names = xs.map((_, index) => `~${index}`)): Promise<number[]> {
  await page.evaluate(
    async ({ xs, attributes, names }) => {
      const main = document.querySelector('main')!
      main.innerHTML =
        '<c2-bar-chart x-field="at" legend="none" animation="none"><c2-chart-series field="small" color="#0000ff"></c2-chart-series></c2-bar-chart>'
      const chart = main.firstElementChild as HTMLElement & { data: unknown; formatAxisX(value: number): string }
      for (const [name, value] of Object.entries(attributes)) chart.setAttribute(name, value)
      chart.formatAxisX = (value) => names[xs.indexOf(value)] ?? `~at ${value}`
      chart.data = xs.map((at, index) => ({ at, small: 30 - (index % 5) * 5 }))
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    },
    { xs, attributes, names },
  )
  const texts = (await written(page)).filter(({ text }) => text.startsWith('~')).map(({ text }) => text)
  return texts.map((text) => (text.startsWith('~at ') ? Number(text.slice(4)) : xs[names.indexOf(text)])).sort((a, b) => a - b)
}

const JAN_5 = Date.UTC(2026, 0, 5)
for (const [name, x, near, attributes] of [
  ['date', JAN_5, JAN_5 + 20 * 60_000, { 'x-type': 'time' }],
  ['named date', JAN_5, JAN_5 + 20 * 60_000, { 'x-type': 'time', 'label-field': 'small' }],
  ['number', 2024, 2025, {}],
] as [string, number, number, Record<string, string>][])
  test(`a single ${name} has one tick, and keeps the marker beside it`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    expect(await bandsAt(page, [x], attributes)).toEqual([x])
    const chart = page.locator('c2-bar-chart')
    await chart.evaluate((element, x) => Object.assign(element, { annotations: [{ x, label: 'Deploy' }] }), near)
    await expect(chart.locator('.annotation-marker')).toBeVisible()
  })

/** Drags across a part of the plot, given as shares of its width. */
async function drag(page: Page, from: number, to: number) {
  await reportMouseMoves(page)
  const box = (await page.locator('main .u-over').boundingBox())!
  const at = (share: number) => [box.x + box.width * share, box.y + box.height / 2] as const
  await page.mouse.move(...at(from))
  await page.mouse.down()
  await page.mouse.move(...at((from + to) / 2), { steps: 4 })
  await page.mouse.move(...at(to), { steps: 4 })
  await page.mouse.up()
}

/** The x values at both ends of the plot. */
const shown = (page: Page) =>
  page.locator('c2-bar-chart').evaluate((element) => (element as unknown as { adapter: { xRange(): { min: number; max: number } } }).adapter.xRange())

test('a single bar stays on show under a drag, which is no zoom to tell of', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await bandsAt(page, [2024], { zoom: '' })
  const before = await shown(page)
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element) => element.addEventListener('range-change', () => element.setAttribute('data-zoomed', '')))
  await drag(page, 0.65, 0.78)
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await shown(page)).toEqual(before)
  await expect(chart).not.toHaveAttribute('data-zoomed')
  expect((await paint(chart, 'x')).blue.runs).toHaveLength(1)
})

test('a zoom goes in when the bars are less than one apart', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await bandsAt(page, [0.1, 0.2, 0.3, 0.4, 0.5], { zoom: '' })
  const before = await shown(page)
  await drag(page, 0.4, 0.6)
  await expect
    .poll(async () => {
      const { min, max } = await shown(page)
      return max - min
    })
    .toBeLessThan((before.max - before.min) * 0.5)
})

test('each date is written once when the rows are listed one series after another', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const month = Array.from({ length: 30 }, (_, index) => JAN_5 + index * 86_400_000)
  await bandsAt(
    page,
    [...month, ...month.slice(1)],
    { 'x-type': 'time' },
    [...month, ...month.slice(1)].map((at) => `~Jan ${(at - JAN_5) / 86_400_000}`),
  )
  const dates = (await written(page)).filter(({ text }) => text.startsWith('~')).map(({ x }) => x)
  expect(dates.length).toBeGreaterThan(1)
  dates.sort((a, b) => a - b)
  // No date stands on its neighbour.
  for (let index = 1; index < dates.length; index += 1) expect(dates[index] - dates[index - 1]).toBeGreaterThan(24)
})

test('months that do not all fit are named at a constant step, however long each is', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const months = Array.from({ length: 12 }, (_, index) => Date.UTC(2026, index, 1))
  const names = months.map((_, index) => `~${index} month`)
  for (let width = 300; width <= 1000; width += 20) {
    const dates = await bandsAt(page, months, { 'x-type': 'time', style: `width: ${width}px` }, names)
    const places = dates.map((date) => months.indexOf(date))
    const step = places[1] - places[0]
    expect(places, `${width}px`).toEqual(months.map((_, index) => index).filter((index) => index % step === 0))
  }
})

test('weeks named by their month skip as many months each time', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  // Months of four and five weeks in turn.
  const weeks = Array.from({ length: 63 }, (_, index) => JAN_5 + index * 7 * 86_400_000)
  const month = (index: number) => Math.floor(index / 9) * 2 + (index % 9 < 4 ? 0 : 1)
  const names = weeks.map((_, index) => `~month ${String(month(index)).padStart(2, '0')}`)
  for (let width = 500; width <= 1000; width += 50) {
    const months = (await bandsAt(page, weeks, { 'x-type': 'time', style: `width: ${width}px` }, names)).map((week) => month(weeks.indexOf(week)))
    const step = months[1] - months[0]
    expect(months, `${width}px`).toEqual(Array.from({ length: 14 }, (_, index) => index).filter((index) => index % step === 0))
  }
})

test('the hours of a day write it once', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const hours = Array.from({ length: 48 }, (_, index) => JAN_5 + index * 3_600_000)
  const days = hours.map((_, index) => (index < 24 ? '~Jan 5' : '~Jan 6'))
  expect(await bandsAt(page, hours, { 'x-type': 'time' }, days)).toEqual([hours[0], hours[24]])
})

test('a day of hours that has only its end gives its room to the next', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  // From 23:00, so the first day has a bar and the others 24.
  const hours = Array.from({ length: 97 }, (_, index) => JAN_5 + (23 + index) * 3_600_000)
  const days = hours.map((_, index) => `~January the ${5 + Math.floor((23 + index) / 24)}`)
  expect(await bandsAt(page, hours, { 'x-type': 'time' }, days)).toEqual([hours[1], hours[25], hours[49], hours[73]])
})

test('two dates close together do not thin out the others', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const dates = [0, 10, 20, 21, 31, 41].map((day) => JAN_5 + day * 86_400_000)
  const names = dates.map((_, index) => `~date ${index}`)
  expect(await bandsAt(page, dates, { 'x-type': 'time' }, names)).toEqual(dates.filter((_, index) => index !== 3))
})

test('a histogram of one bin tells the range drawn over it', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await page.evaluate(async () => {
    await import(/* @vite-ignore */ `/packages/components/chart/src/${'histogram-chart'}.ts`)
    const main = document.querySelector('main')!
    main.innerHTML = '<c2-histogram-chart zoom legend="none" animation="none" bin-width="100"></c2-histogram-chart>'
    const chart = main.firstElementChild as HTMLElement & { data: unknown }
    chart.addEventListener('range-change', () => chart.setAttribute('data-told', ''))
    chart.data = [0, 30, 60, 90]
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
  })
  await drag(page, 0.2, 0.5)
  await expect(page.locator('c2-histogram-chart')).toHaveAttribute('data-told')
})

const DAYS = [5, 6, 7].map((day) => Date.UTC(2026, 0, day))

/** Draws `data` in a new chart of three series over dates, and returns the painted canvas. */
const painted = (page: Page, data: Record<string, number>[], attributes: Record<string, string>) =>
  page.evaluate(
    async ({ data, attributes }) => {
      const main = document.querySelector('main')!
      main.innerHTML = '<c2-bar-chart x-field="at" x-type="time" legend="none" animation="none" value-labels></c2-bar-chart>'
      const chart = main.firstElementChild as HTMLElement & { data: unknown; series: unknown }
      for (const [name, value] of Object.entries(attributes)) chart.setAttribute(name, value)
      chart.series = ['a', 'b', 'c'].map((field) => ({ field }))
      chart.data = data
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return chart.shadowRoot!.querySelector('canvas')!.toDataURL()
    },
    { data, attributes },
  )

/** One row per date, and the same values as a row for each: date after date, and series after series. */
function layouts(wide: Record<string, number>[]) {
  const long = wide.flatMap(({ at, ...values }) => Object.entries(values).map(([field, value]) => ({ at, [field]: value }) as Record<string, number>))
  return { byDate: long, bySeries: ['a', 'b', 'c'].flatMap((field) => long.filter((row) => field in row)) }
}

// Series after series, neither the first nor the last row has an end of the axis.
const THREE_DATES: Record<string, number>[] = [
  { at: Date.UTC(2026, 0, 5), b: 18, c: 26 },
  { at: Date.UTC(2026, 0, 6), a: 13, b: -21, c: 29 },
  { at: Date.UTC(2026, 0, 7), a: 16, b: 20 },
]

for (const [name, attributes] of [
  ['side by side', {}],
  ['stacked', { stack: 'normal' }],
  ['in percent', { stack: 'percent' }],
  ['side by side, lying down', { orientation: 'horizontal' }],
  ['stacked, lying down', { stack: 'normal', orientation: 'horizontal' }],
] as [string, Record<string, string>][])
  test(`a row for each value draws the bars of a row for each date: ${name}`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    for (const wide of [THREE_DATES, THREE_DATES.slice(1, 2)]) {
      const expected = await painted(page, wide, attributes)
      const { byDate, bySeries } = layouts(wide)
      // Not `toBe`: a failure would print two pictures as text.
      expect((await painted(page, byDate, attributes)) === expected, `${wide.length} dates, by date`).toBe(true)
      expect((await painted(page, bySeries, attributes)) === expected, `${wide.length} dates, by series`).toBe(true)
    }
  })

for (const stack of ['none', 'normal'])
  test(`the pointer reads each value from its own row, stack ${stack}`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    const { bySeries } = layouts(THREE_DATES)
    await painted(page, bySeries, { stack })
    const chart = page.locator('c2-bar-chart')
    await chart.evaluate((element) => {
      const told = { points: [] as unknown[], tooltip: [] as unknown[] }
      Object.assign(window, { told })
      element.addEventListener('point-click', (event) => {
        const { index, seriesIndex, y } = (event as CustomEvent<{ index: number; seriesIndex: number; y: number }>).detail
        told.points.push({ index, seriesIndex, y })
      })
      element.addEventListener('tooltip-change', (event) => {
        const detail = (event as CustomEvent<{ entries: { value: number }[] } | null>).detail
        if (detail) told.tooltip = detail.entries.map(({ value }) => value)
      })
    })
    // In the first of three bands: the bar in the middle of its group, or the segment in the middle of its stack.
    const over = (await chart.locator('.u-over').boundingBox())!
    await page.mouse.click(over.x + over.width / 6, over.y + over.height / 2)
    const told = await page.evaluate(() => (window as unknown as { told: { points: unknown[]; tooltip: unknown[] } }).told)
    // The first two rows are the dates of the series before it.
    expect(told.points).toEqual([{ index: 2, seriesIndex: 1, y: 18 }])
    expect(told.tooltip).toEqual([null, 18, 26])
  })

test('a zoom of a row for each value shows what it does of a row for each date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const wide = Array.from({ length: 5 }, (_, index) => ({ at: DAYS[0] + index * 86_400_000, a: 10 + index, b: 18 - index, c: 26 + index }))
  const zoomed = async (data: Record<string, number>[]) => {
    await painted(page, data, { zoom: '' })
    const chart = page.locator('c2-bar-chart')
    await chart.evaluate((element) => element.addEventListener('range-change', () => element.setAttribute('data-told', '')))
    await drag(page, 0.25, 0.75)
    await expect(chart).toHaveAttribute('data-told')
    return chart.evaluate(async (element) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return element.shadowRoot!.querySelector('canvas')!.toDataURL()
    })
  }
  const expected = await zoomed(wide)
  const { byDate, bySeries } = layouts(wide)
  expect((await zoomed(byDate)) === expected, 'by date').toBe(true)
  expect((await zoomed(bySeries)) === expected, 'by series').toBe(true)
})

test('a value label is formatted with the row that holds the value', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { bySeries } = layouts(THREE_DATES)
  await painted(page, bySeries, {})
  await page.locator('c2-bar-chart').evaluate((element, rows) => {
    const formatLabel = (value: number, { field }: { field: string }, index: number) => `${rows[index][field] === value}`
    Object.assign(element, { formatLabel })
  }, bySeries)
  await expect.poll(async () => (await written(page)).filter(({ text }) => text === 'true').length).toBe(bySeries.length)
})

/** The bars alone, without the axis that names them. */
const BARS = { axes: 'y' }

test('a row without a date stands after the others, not on the bar of a date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { byDate } = layouts(THREE_DATES)
  const stacked = { ...BARS, stack: 'normal' }
  const expected = await painted(page, [...byDate, { at: Date.UTC(2026, 0, 8), a: 9 }], stacked)
  const undated: Record<string, number>[] = [byDate[0], { a: 9 }, ...byDate.slice(1)]
  expect((await painted(page, undated, stacked)) === expected).toBe(true)

  // One date tells no distance to stand at: it is a day.
  for (const one of [byDate.slice(0, 2), byDate.slice(0, 1)]) {
    const two = await painted(page, [...one, { at: Date.UTC(2026, 0, 6), a: 9 }], BARS)
    expect((await painted(page, [...one, { a: 9 }], BARS)) === two, `${one.length} dated rows`).toBe(true)
  }
})

test('rows without a date share a band, and add up as those of a date do', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { byDate } = layouts(THREE_DATES)
  for (const stack of ['none', 'normal']) {
    const expected = await painted(page, [...THREE_DATES, { a: 14, c: 4 }], { stack })
    expect((await painted(page, [...byDate, { a: 9 }, { c: 4 }, { a: 5 }], { stack })) === expected, stack).toBe(true)
    // After dates that are in order, one row each.
    expect((await painted(page, [...THREE_DATES, { a: 9 }, { c: 4 }, { a: 5 }], { stack })) === expected, `${stack}, wide`).toBe(true)
  }
})

test('a row without a date keeps its place between dates in order, newest first too', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = (dates: (number | undefined)[]) => dates.map((at, index) => ({ at, a: 10 + index })) as Record<string, number>[]
  for (const [first, middle, last] of [DAYS, [...DAYS].reverse()]) {
    const expected = await painted(page, rows([first, middle, last]), BARS)
    expect((await painted(page, rows([first, undefined, last]), BARS)) === expected).toBe(true)
  }
})

test('a word among numbers has a place of its own', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const ratings = [1, 2, 3, 4, 5].map((at) => ({ at, a: at * 3 }))
  const expected = await painted(page, [...ratings, { at: 6, a: 4 }], { ...BARS, 'x-type': 'linear' })
  const unrated = [...ratings, { at: 'Unrated', a: 4 }] as unknown as Record<string, number>[]
  expect((await painted(page, unrated, { ...BARS, 'x-type': 'linear' })) === expected).toBe(true)
})

/** The names along the x axis of a chart of `data`, in order. */
async function axisOf(page: Page, data: unknown[], attributes: Record<string, string>): Promise<string[]> {
  await page.evaluate(() => {
    const { fillText, clearRect } = CanvasRenderingContext2D.prototype
    const drawn: { text: string; x: number; y: number }[] = []
    CanvasRenderingContext2D.prototype.clearRect = function (...rect) {
      drawn.length = 0
      return clearRect.call(this, ...rect)
    }
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      const at = this.getTransform().transformPoint({ x, y })
      drawn.push({ text, x: at.x, y: at.y })
      return fillText.call(this, text, x, y, ...rest)
    }
    Object.assign(window, { drawn, restore: () => Object.assign(CanvasRenderingContext2D.prototype, { fillText, clearRect }) })
  })
  await painted(page, data as Record<string, number>[], attributes)
  return page.evaluate((horizontal) => {
    const { drawn, restore } = window as unknown as { drawn: { text: string; x: number; y: number }[]; restore(): void }
    restore()
    const edge = horizontal ? Math.min(...drawn.map(({ x }) => x)) : Math.max(...drawn.map(({ y }) => y))
    return drawn
      .filter(({ x, y }) => Math.abs((horizontal ? x : y) - edge) < 1)
      .sort((a, b) => (horizontal ? a.y - b.y : a.x - b.x))
      .map(({ text }) => text)
  }, attributes.orientation === 'horizontal')
}

test('the axis names a bar without a date, and no date that is not in the data', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { byDate } = layouts(THREE_DATES)
  const dates = ['Jan 5', 'Jan 6', 'Jan 7']
  for (const attributes of [{}, { stack: 'normal' }, { orientation: 'horizontal' }] as Record<string, string>[]) {
    expect(await axisOf(page, [...byDate, { a: 9 }], attributes)).toEqual([...dates, 'No date'])
    expect(await axisOf(page, [...THREE_DATES, { a: 9 }], attributes)).toEqual([...dates, 'No date'])
  }
  expect(await axisOf(page, [...byDate, { a: 9 }], { locale: 'fr' })).toEqual(['5 janv.', '6 janv.', '7 janv.', 'Sans date'])

  // A longer one has its room beside the last of many bars, on a chart that had none before.
  const days = Array.from({ length: 90 }, (_, day) => ({ at: Date.UTC(2026, 0, day + 1), a: 10 + (day % 9) }))
  for (const width of [375, 600]) expect((await axisOf(page, [...days, { a: 9 }], { locale: 'fr', style: `width: ${width}px` })).at(-1)).toBe('Sans date')
  await painted(page, days, { locale: 'fr', style: 'width: 375px' })
  await page.locator('c2-bar-chart').evaluate((element, data) => Object.assign(element, { data }), [...days, { a: 9 }])
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toContain('Sans date')

  // The language of the page may change under a chart that is drawn.
  await painted(page, [...byDate, { a: 9 }], {})
  await page.locator('c2-bar-chart').evaluate((element) => element.setAttribute('lang', 'fr'))
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toContain('Sans date')

  // Among many dates, some of which have no room, it is still named.
  const month = Array.from({ length: 31 }, (_, day) => ({ at: Date.UTC(2026, 0, day + 1), a: 10 + day }))
  const names = await axisOf(page, [...month, { a: 9 }], {})
  expect(names.at(-1)).toBe('No date')
  expect(names.length).toBeLessThan(31)
})

test('a bar between two years keeps its name', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const years = (between: Record<string, unknown>) => [
    { at: 2021, a: 3 },
    { a: 5, ...between },
    { at: 2022, a: 4 },
  ]
  const linear = { 'x-type': 'linear' }
  expect(await axisOf(page, years({ at: 'Unknown' }), linear)).toEqual(['2021', 'Unknown', '2022'])
  expect(await axisOf(page, years({}), linear)).toEqual(['2021', 'Not set', '2022'])
})

test('the axis writes the numbers of the bars, under them', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const at = (xs: number[]) => xs.map((x, index) => ({ at: x, a: 3 + (index % 4) }))
  const linear = { 'x-type': 'linear', style: 'width: 400px' }
  for (const attributes of [linear, { ...linear, orientation: 'horizontal' }]) {
    expect(await axisOf(page, at([1, 2, 3, 4, 5]), attributes)).toEqual(['1', '2', '3', '4', '5'])
    expect(await axisOf(page, at([18, 25, 40]), attributes)).toEqual(['18', '25', '40'])
    expect(await axisOf(page, at([25, 18, 40]), attributes)).toEqual(['18', '25', '40'])
    expect(await axisOf(page, at([0.1, 0.2, 0.3]), attributes)).toEqual(['0.1', '0.2', '0.3'])
  }

  // As many decimals as tell them apart, here and in the table.
  expect(await axisOf(page, at([0.125, 0.25, 0.375, 0.5]), linear)).toEqual(['0.125', '0.25', '0.375', '0.5'])
  await expect(page.locator('c2-bar-chart .a11y-table tbody th').first()).toHaveText('0.125')
  expect(await axisOf(page, at([0.001, 0.002, 0.003]), linear)).toEqual(['0.001', '0.002', '0.003'])
  expect(await axisOf(page, at([1.125, 2.25, 3.375]), linear)).toEqual(['1.125', '2.25', '3.375'])
  expect(await axisOf(page, at([0, 0.125, 0.225]), linear)).toEqual(['0', '0.125', '0.225'])
  expect(await axisOf(page, at([0, 0.25, 0.5, 0.125, 0.375]), { ...linear, style: 'width: 500px' })).toEqual(['0', '0.125', '0.25', '0.375', '0.5'])
  // Without an end, those that tell the bars apart.
  expect(await axisOf(page, at([1 / 3, 2 / 3, 1]), linear)).toEqual(['0.333', '0.667', '1'])
  expect(await axisOf(page, at([0.1, 0.1 + 0.2, 0.5]), linear)).toEqual(['0.1', '0.3', '0.5'])
  expect(await axisOf(page, at([0.3 - 0.1 - 0.1 - 0.1, 0.1, 0.2]), linear)).toEqual(['0', '0.1', '0.2'])
  const seconds = [1_700_000_000, 1_700_000_000.5, 1_700_000_001]
  expect(await axisOf(page, at(seconds), { ...linear, style: 'width: 700px' })).toEqual(['1,700,000,000', '1,700,000,000.5', '1,700,000,001'])
})

test('the axis counts in round numbers when there is no room for every number', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const at = (xs: number[]) => xs.map((x, index) => ({ at: x, a: 3 + (index % 4) }))
  const linear = { 'x-type': 'linear', style: 'width: 400px' }
  const hundred = Array.from({ length: 101 }, (_, x) => x)
  // How many there are depends on the fonts of the system. A value that is missing leaves its number, since a bar could stand there.
  for (const xs of [hundred, hundred.filter((x) => x !== 40), hundred.filter((x) => x % 7 !== 3)]) {
    const names = (await axisOf(page, at(xs), linear)).map(Number)
    const step = names[1] - names[0]
    expect([10, 20, 25]).toContain(step)
    expect(names).toEqual(Array.from({ length: 100 / step + 1 }, (_, index) => index * step))
  }
  expect(await axisOf(page, at(hundred.slice(1, 31)), { ...linear, orientation: 'horizontal' })).toEqual(['5', '10', '15', '20', '25', '30'])

  // No bar could stand at the round numbers between these: every second or third one is written.
  const middles = Array.from({ length: 20 }, (_, index) => 5 + index * 10)
  const some = (await axisOf(page, at(middles), linear)).map(Number)
  expect(some.length).toBeGreaterThan(3)
  expect(some.length).toBeLessThan(middles.length)
  expect(some).toEqual(middles.filter((_, index) => index % middles.indexOf(some[1]) === 0))
  // The same ones stay named while a feed drops the oldest bars.
  await painted(page, at(middles) as Record<string, number>[], { ...linear, 'max-points': '20' })
  const before = (await written(page)).map(({ text }) => text).filter((text) => middles.includes(Number(text)) && Number(text) > 5)
  await page
    .locator('c2-bar-chart')
    .evaluate((element) => (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(205, [4, null, null]))
  // The axis is written before the values of the bars.
  await expect.poll(async () => (await written(page))[0].text).not.toBe('5')
  expect((await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(before))

  // Even numbers have no bar here, though they could.
  const odd = [1, 2, ...Array.from({ length: 15 }, (_, index) => 3 + index * 2)]
  for (const width of [300, 400, 500]) {
    const names = (await axisOf(page, at(odd), { ...linear, style: `width: ${width}px` })).map(Number)
    expect(names.filter((x) => odd.includes(x)).length * 2, `${width}px: ${names.join()}`).toBeGreaterThan(names.length)
  }
  // Bars that thin out keep names to the last one, and those at halves have none between them.
  const sparse = [1, 2, 3, 4, 5, 7, 8, ...Array.from({ length: 17 }, (_, index) => 9 + index * 2)]
  const halves = [0, ...Array.from({ length: 30 }, (_, index) => 1.5 + index)]
  for (const width of [340, 380, 420]) {
    expect(Number((await axisOf(page, at(sparse), { ...linear, style: `width: ${width}px` })).at(-1))).toBeGreaterThan(30)
    for (const name of await axisOf(page, at(halves), { ...linear, style: `width: ${width}px` })) expect(halves).toContain(Number(name))
  }
  // The first round step they share, 200, would leave out nearly all.
  const eights = Array.from({ length: 31 }, (_, index) => index * 8)
  expect((await axisOf(page, at(eights), linear)).length).toBeGreaterThan(4)
  // A bar without a number between two others is no place for half a one.
  const between = [...at(hundred.slice(1, 15)), { at: 'TBD', a: 5 }, ...at(hundred.slice(15, 31))]
  for (const width of [260, 320, 400, 520]) {
    const names = await axisOf(page, between, { ...linear, style: `width: ${width}px` })
    for (const name of names.filter((text) => text !== 'TBD' && !text.endsWith('…'))) expect(Number(name) % 1, `${width}px: ${names.join()}`).toBe(0)
  }
  // Far apart, those that have room are written, round or not.
  expect(await axisOf(page, at([3, 20, 21, 22, 40, 47]), linear)).toEqual(['3', '20', '40', '47'])

  // Quarters are wider than the whole numbers among them.
  await painted(page, at(Array.from({ length: 33 }, (_, index) => index / 4)) as Record<string, number>[], { 'x-type': 'linear', style: 'width: 600px' })
  const texts = (await written(page)).slice(0, 12).map(({ x }) => x)
  for (let index = 1; index < 6; index += 1) expect(texts[index] - texts[index - 1]).toBeGreaterThan(24)
})

test('the axis names a bar without a number by the word it has', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const ratings = [1, 2, 3, 4, 5].map((at) => ({ at, a: at * 3 }))
  expect((await axisOf(page, [...ratings, { at: 'Unrated', a: 4 }], { 'x-type': 'linear' })).at(-1)).toBe('Unrated')
  expect((await axisOf(page, [...ratings, { a: 4 }], { 'x-type': 'linear' })).at(-1)).toBe('Not set')
  // One with a label has its name.
  const named = [{ at: 1, a: 3, name: 'Poor' }, { a: 4, name: 'Skipped' }, { at: 2, a: 5, name: 'Good' }, { a: 6 }]
  expect(await axisOf(page, named, { 'x-type': 'linear', 'label-field': 'name' })).toEqual(['Poor', 'Skipped', 'Good', 'Not set'])
})

test('rows without a date share a bar only with those of their name', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const words = [
    { at: 1, a: 1 },
    { at: 1, b: 4 },
    { at: 'Unrated', a: 3 },
    { at: 'Declined', b: 6 },
    { at: 'Unrated', b: 2 },
    { at: 2, a: 5 },
  ]
  expect((await axisOf(page, words, { 'x-type': 'linear' })).slice(-2)).toEqual(['Unrated', 'Declined'])
  const labels = [
    { at: 1, a: 1, name: 'Poor' },
    { at: 1, b: 4, name: 'Poor' },
    { a: 3, name: 'Skipped' },
    { b: 6, name: 'Refused' },
    { b: 6, name: '' },
  ]
  expect(await axisOf(page, labels, { 'x-type': 'linear', 'label-field': 'name' })).toEqual(['Poor', 'Skipped', 'Refused', 'Not set'])
  await expect(page.locator('c2-bar-chart .a11y-table tbody th').last()).toHaveText('Not set')
})

test('a long word instead of a date is shortened on the axis, and leaves the dates', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const word = { at: 'Awaiting confirmation', a: 9 }
  const names = await axisOf(page, [...THREE_DATES, word], { style: 'width: 375px' })
  expect(names.slice(0, 3)).toEqual(['Jan 5', 'Jan 6', 'Jan 7'])
  expect(names[3]).toMatch(/^Await.*…$/)
  await expect(page.locator('c2-bar-chart .a11y-table tbody th').last()).toHaveText('Awaiting confirmation')
  // It has the room up to the next tick, wider than its band.
  const ratings = [1, 2, 3, 4, 5].map((at) => ({ at, a: at * 3 }))
  const rated = await axisOf(page, [...ratings, { at: 'Unrated', a: 4 }], { 'x-type': 'linear', style: 'width: 400px' })
  expect(rated.at(-1)).toBe('Unrated')
  // Two long ones share what there is, and one that has no room leaves it to the other.
  const cancelled = { at: 'Cancelled by customer', a: 5 }
  const both = await axisOf(page, [...THREE_DATES, word, cancelled], { style: 'width: 500px' })
  expect(both).toEqual(['Jan 5', 'Jan 6', 'Jan 7', expect.stringMatching(/^Await.*…$/), expect.stringMatching(/^Canc.*…$/)])
  const crowded = await axisOf(page, [...ratings, { at: 'Unrated', a: 4 }, cancelled], { 'x-type': 'linear', style: 'width: 375px' })
  expect(crowded.at(-1)).toBe('Unrated')
  // Lying down, there is room.
  const lying = await axisOf(page, [...THREE_DATES, word], { style: 'width: 375px', orientation: 'horizontal' })
  expect(lying).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'Awaiting confirmation'])
  // But not for a text that would leave none to the bars.
  const sentence = { at: 'Awaiting confirmation from the supplier, see the ticket', a: 9 }
  expect((await axisOf(page, [...THREE_DATES, sentence], { style: 'width: 375px', orientation: 'horizontal' })).at(-1)).toMatch(/^Awaiting.*…$/)
  const plot = (await page.locator('c2-bar-chart .u-over').boundingBox())!
  expect(plot.width).toBeGreaterThan(375 / 3)
})

test('dates come before the names of the bars between them', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const holes = Array.from({ length: 60 }, (_, day) => ({ at: day % 2 ? undefined : Date.UTC(2026, 0, day + 1), a: 10 + day }))
  const names = await axisOf(page, holes, { style: 'width: 600px' })
  expect(names.filter((name) => name !== 'No date').length).toBeGreaterThan(4)
})

test('rows without a date after the last one share a bar, whatever stands between the others', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const between = [{ at: DAYS[0], a: 3 }, { a: 2 }, { at: DAYS[2], a: 5 }] as Record<string, number>[]
  expect(await axisOf(page, [...between, { a: 9 }, { b: 4 }], {})).toEqual(['Jan 5', 'No date', 'Jan 7', 'No date'])
})

test('neighbours of one name between two dates, or before the lowest number, share a bar', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const [first, , last] = DAYS
  const between = (...rows: Record<string, number>[]) => painted(page, [{ at: first, a: 3 }, ...rows, { at: last, a: 5 }] as Record<string, number>[], {})
  const expected = await between({ a: 9, b: 4 })
  expect((await between({ a: 2 }, { b: 4 }, { a: 7 })) === expected).toBe(true)
  const ages = [
    { at: 'Under 18', a: 1 },
    { at: 'Under 18', a: 2 },
    { at: 18, a: 3 },
    { at: 19, a: 4 },
  ] as unknown as Record<string, number>[]
  expect(await axisOf(page, ages, { 'x-type': 'linear' })).toEqual(['Under 18', '18', '19'])
  // Two names are two bars.
  const two = [{ at: 'Child', a: 1 }, { at: 'Teen', a: 2 }, ...ages.slice(2)] as Record<string, number>[]
  expect(await axisOf(page, two, { 'x-type': 'linear' })).toEqual(['Child', 'Teen', '18', '19'])
})

test('rows without a date before the first one stand past the last', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const dates = DAYS.map((at) => ({ at, a: 1 }))
  expect(await axisOf(page, [{ a: 9 }, ...dates, { at: 'TBD', a: 4 }], {})).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'No date', 'TBD'])
  expect(await axisOf(page, [{ a: 9 }, ...[...dates].reverse(), { a: 4 }], {})).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'No date'])
})

test('a word before the first number in order stays the first bar', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const ages = [
    { at: 'Under 18', a: 3 },
    { at: '18', a: 5 },
    { at: '25', a: 7 },
  ]
  expect(await axisOf(page, ages, { 'x-type': 'category', 'label-field': 'at' })).toEqual(['Under 18', '18', '25'])
  expect((await axisOf(page, ages, { 'x-type': 'linear' }))[0]).toBe('Under 18')
  expect((await axisOf(page, [...ages].reverse(), { 'x-type': 'linear' }))[0]).toBe('Under 18')
  await page
    .locator('c2-bar-chart')
    .evaluate((element) => (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(11, [4, null, null]))
  const live = async () => (await written(page)).filter(({ text }) => /Under|25/.test(text)).sort((a, b) => a.x - b.x)
  await expect.poll(async () => (await live()).map(({ text }) => text)).toEqual(['Under 18', '25'])
  // A bar without a name before it goes to the end, and not beside it.
  expect(await axisOf(page, [{ a: 9 }, ...ages], { 'x-type': 'linear' })).toEqual(['Under 18', '18', '25', 'Not set'])
  // Beside one date, a day before it.
  expect(
    await axisOf(
      page,
      [
        { at: 'TBD', a: 3 },
        { at: DAYS[0], a: 5 },
      ],
      {},
    ),
  ).toEqual(['TBD', 'Jan 5'])
})

test('rows without a date share a bar after dates that are newest first', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const expected = await painted(page, [...THREE_DATES, { a: 9, c: 4 }], { stack: 'normal' })
  const newest = [...[...THREE_DATES].reverse(), { a: 9 }, { c: 4 }] as Record<string, number>[]
  expect((await painted(page, newest, { stack: 'normal' })) === expected).toBe(true)
})

test('a long word leaves room to the labels beside it and to the bars', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const labelled = [...['Poor', 'Fair', 'Good'].map((name, index) => ({ at: index + 1, a: 5, name })), { at: 'Awaiting confirmation from the supplier', a: 9 }]
  const attributes = { 'x-type': 'linear', 'label-field': 'name', style: 'width: 375px' }
  const shortened = ['Poor', 'Fair', 'Good', expect.stringMatching(/^Await.*…$/)]
  expect(await axisOf(page, labelled, attributes)).toEqual(shortened)
  expect(await axisOf(page, labelled, { ...attributes, orientation: 'horizontal' })).toEqual(shortened)
  expect((await page.locator('c2-bar-chart .u-over').boundingBox())!.width).toBeGreaterThan(375 / 3)
})

test('a bar without a label or a number takes no name from those beside it', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const named = Array.from({ length: 21 }, (_, index) => ({ at: index + 1, a: 5, name: String(index + 1) }))
  const names = await axisOf(page, [...named, { a: 4 }], { 'x-type': 'linear', 'label-field': 'name', style: 'width: 760px' })
  expect(names.slice(0, 20)).toEqual(named.slice(0, 20).map(({ name }) => name))
  expect(names.at(-1)).toBe('Not set')
})

test('a missing decimal is not written as the number between its neighbours', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const decimals = [0.1, 0.2, undefined, 0.4, 0.5].map((at) => ({ at, a: 5 }))
  const names = await axisOf(page, decimals, { 'x-type': 'linear', style: 'width: 800px' })
  expect(names).toContain('Not set')
  expect(names).not.toContain('0.3')
})

test('an axis on the right leaves no room beside it for a name', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const beside = await page.evaluate(async () => {
    await customElements.whenDefined('c2-histogram-chart')
    document.querySelector('main')!.innerHTML = '<c2-histogram-chart overlay="cumulative" animation="none" style="width: 400px"></c2-histogram-chart>'
    const chart = document.querySelector('c2-histogram-chart') as HTMLElement & { data: unknown }
    chart.data = [1, 2, 2, 3, 3, 3, 4, 4, 5]
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const [over, canvas] = ['.u-over', 'canvas'].map((part) => chart.shadowRoot!.querySelector(part)!.getBoundingClientRect())
    const axis = [...chart.shadowRoot!.querySelectorAll('.u-axis')].map((part) => part.getBoundingClientRect()).find(({ left }) => left >= over.right - 1)!
    return { room: canvas.right - over.right, axis: axis.width }
  })
  // The axis alone, as wide as its text is in the fonts of the system.
  expect(beside.axis).toBeGreaterThan(40)
  expect(Math.abs(beside.room - beside.axis)).toBeLessThanOrEqual(1)
})

test('names of bars without a date stay apart when a zoom shows only them', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const words = ['Awaiting confirmation', 'Declined by customer', 'Unrated by anyone'].map((at) => ({ at, a: 9 }))
  await painted(page, [...THREE_DATES, ...words] as unknown as Record<string, number>[], { zoom: '', style: 'width: 375px' })
  await drag(page, 0.55, 0.98)
  const texts = async () => (await written(page)).map(({ text }) => text)
  await expect.poll(texts).not.toContain('Jan 5')
  const names = (await texts()).filter((text) => /[a-z]{3}/i.test(text))
  expect(names.length).toBeGreaterThan(0)
  for (const name of names) expect(name).toMatch(/…$/)
})

test('a bar without a date changes neither what the axis writes nor how far it counts', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const hours = Array.from({ length: 24 }, (_, hour) => ({ at: Date.UTC(2026, 0, 5, hour), a: 10 + hour }))
  const names = await axisOf(page, [...hours, { a: 9 }], {})
  expect(names.at(-1)).toBe('No date')
  expect(names[0]).toMatch(/\d+:\d\d/)

  const ratings = [10, 20, 30, 40, 50].map((at) => ({ at, a: at }))
  const numbers = await axisOf(page, [...ratings, { at: 'Unrated', a: 4 }], { 'x-type': 'linear', style: 'width: 900px' })
  expect(numbers.at(-1)).toBe('Unrated')
  expect(Math.max(...numbers.slice(0, -1).map(Number))).toBeLessThanOrEqual(50)

  // What an app makes of a date that is missing.
  const invalid = await page.evaluate(() => {
    const element = document.querySelector('c2-bar-chart') as HTMLElement & { data: unknown }
    element.setAttribute('x-type', 'time')
    element.data = [
      { at: new Date(Date.UTC(2026, 0, 5)), a: 3 },
      { at: new Date(Number.NaN), a: 4 },
    ]
    return new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(element.shadowRoot!.querySelector('.a11y-table tbody tr:last-child th')?.textContent))),
    )
  })
  expect(invalid).toBe('No date')
})

test('the tooltip, the events and the table name a bar without a date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, [...layouts(THREE_DATES).byDate, { a: 9 }], { stack: 'normal' })
  const chart = page.locator('c2-bar-chart')
  await expect(chart.locator('.a11y-table tbody th').last()).toHaveText('No date')
  await expect(chart.locator('.a11y-table tbody th').first()).toContainText('Jan 5, 2026')
  const point = chart.evaluate(
    (element) => new Promise((resolve) => element.addEventListener('point-click', (event) => resolve((event as CustomEvent).detail), { once: true })),
  )
  const over = (await chart.locator('.u-over').boundingBox())!
  await page.mouse.move(over.x + over.width * 0.875, over.y + over.height * 0.7)
  await expect(chart.locator('.tooltip-title')).toHaveText('No date')
  await page.mouse.down()
  await page.mouse.up()
  expect(await point).toMatchObject({ index: 7, label: 'No date', y: 9 })
})

test('a live chart keeps a row without a date apart from the dates that come', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { byDate } = layouts(THREE_DATES)
  const next = { at: Date.UTC(2026, 0, 8), a: 4, b: 5 }
  for (const rows of [byDate, THREE_DATES]) {
    const expected = await painted(page, [...rows, { at: next.at, a: 4 }, { at: next.at, b: 5 }, { a: 9 }], {})
    await painted(page, [...rows, { a: 9 }], {})
    const live = await page.locator('c2-bar-chart').evaluate(async (element, { at, a, b }) => {
      ;(element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(at, [a, b, null])
      for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
      return element.shadowRoot!.querySelector('canvas')!.toDataURL()
    }, next)
    expect(live === expected).toBe(true)
  }

  // A date that comes late takes the place of a row that stood between two others.
  const [first, late, last] = DAYS
  await painted(page, [{ at: first, a: 3 }, { a: 9 }, { at: last, a: 5 }] as Record<string, number>[], {})
  await page
    .locator('c2-bar-chart')
    .evaluate((element, x) => (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [4, null, null]), late)
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(['Jan 5', 'Jan 6', 'Jan 7', 'No date']))

  // Two of them keep their own.
  await painted(
    page,
    [
      { at: first, a: 3 },
      { at: 'TBD', a: 9 },
      { at: 'Unrated', a: 7 },
      { at: last, a: 5 },
    ] as unknown as Record<string, number>[],
    {},
  )
  await page
    .locator('c2-bar-chart')
    .evaluate((element, x) => (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [4, null, null]), late)
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(['Jan 5', 'Jan 6', 'Jan 7', 'TBD', 'Unrated']))

  // A feed that starts with one point has its bars beside each other, not a day before the bar without a date.
  const second = (at: number) => first + at * 1000
  const seconds = await painted(page, [...[0, 1, 2, 3].map((at) => ({ at: second(at), a: 5 })), { at: second(4), a: 9 }], BARS)
  await painted(page, [{ at: first, a: 5 }, { a: 9 }] as Record<string, number>[], BARS)
  const fed = await page.locator('c2-bar-chart').evaluate(async (element, xs) => {
    for (const x of xs) (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [5, null, null])
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    return element.shadowRoot!.querySelector('canvas')!.toDataURL()
  }, [1, 2, 3].map(second))
  expect(fed === seconds).toBe(true)

  // So has one that starts with a word before it.
  const word = { at: 'TBD', a: 9 } as unknown as Record<string, number>
  const led = await painted(page, [word, ...[0, 1, 2, 3].map((at) => ({ at: second(at), a: 5 }))], BARS)
  await painted(page, [word, { at: first, a: 5 }], BARS)
  const leading = await page.locator('c2-bar-chart').evaluate(async (element, xs) => {
    for (const x of xs) (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [5, null, null])
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    return element.shadowRoot!.querySelector('canvas')!.toDataURL()
  }, [1, 2, 3].map(second))
  expect(leading === led).toBe(true)

  // Nor does one that comes beside it leave the bars as narrow as the distance to it: a month is not in the middle of two.
  const months = [0, 1, 2].map((month) => ({ at: Date.UTC(2026, month, 1), a: 5 }))
  const whole = await painted(page, [...months, { at: Date.UTC(2026, 2, 29), a: 9 }], BARS)
  await painted(page, [months[0], { a: 9 }, months[2]] as Record<string, number>[], BARS)
  const drawn = await page.locator('c2-bar-chart').evaluate(async (element, { at, a: value }) => {
    ;(element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(at, [value, null, null])
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    return element.shadowRoot!.querySelector('canvas')!.toDataURL()
  }, months[1])
  expect(drawn === whole).toBe(true)
})

test('dates in no order are all on the axis', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const shuffled = [THREE_DATES[2], THREE_DATES[0], THREE_DATES[1]]
  const expected = await painted(page, THREE_DATES, {})
  expect((await painted(page, shuffled, {})) === expected).toBe(true)
})

test('a band is named by whichever of its rows has the name', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows: Record<string, number>[] = [
    { at: DAYS[0], b: 18, name: 11 },
    { at: DAYS[0], a: 10 },
  ]
  await painted(page, rows, { 'label-field': 'name' })
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element) =>
    element.addEventListener('tooltip-change', (event) => {
      const detail = (event as CustomEvent<{ formattedX: string } | null>).detail
      if (detail) element.setAttribute('data-title', detail.formattedX)
    }),
  )
  // Over the bar of `a`, whose row has no name.
  const over = (await chart.locator('.u-over').boundingBox())!
  await page.mouse.move(over.x + over.width * 0.3, over.y + over.height * 0.9)
  await expect(chart).toHaveAttribute('data-title', '11')
})

test('a hole in a column of dates is no date in 1970', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const columns = [
    [DAYS[0], null, DAYS[1], DAYS[2]],
    [101, 102, 103, 104],
    [1, 2, 3, 4],
    [1, 2, 3, 4],
  ]
  await painted(page, columns as unknown as Record<string, number>[], {})
  const texts = await written(page)
  const at = (value: string) => texts.find(({ text }) => text === value)!.x
  // The first and the last bar have their ends of the plot, not a sliver each at the end of 56 years.
  expect(at('104') - at('101')).toBeGreaterThan(200)
})

for (const [name, attributes] of [
  ['side by side', {}],
  ['stacked', { stack: 'normal' }],
  ['in percent', { stack: 'percent' }],
  ['side by side, lying down', { orientation: 'horizontal' }],
] as [string, Record<string, string>][])
  test(`the values of a series on one date are added up: ${name}`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    const { byDate, bySeries } = layouts(THREE_DATES)
    const [first, ...others] = THREE_DATES
    const expected = await painted(page, [{ ...first, b: 1_018 }, ...others], attributes)
    const more = { at: first.at, b: 1_000 }
    // Whatever the order, and beside rows that hold every series.
    for (const rows of [
      [...byDate, more],
      [more, ...bySeries],
      [first, more, ...others],
    ])
      expect((await painted(page, rows, attributes)) === expected).toBe(true)
  })

test('the label, the tooltip and the events of a bar give the sum of its rows', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const at = DAYS[0]
  // Amounts, one refunded, with an addition that is no round number for a computer.
  const rows = [
    { at, b: 4 },
    { at, a: 0.1 },
    { at, a: 0.2 },
    { at, a: 5 },
    { at, a: -2 },
    { at: DAYS[1], a: 1 },
  ] as Record<string, number>[]
  await painted(page, rows, { stack: 'normal' })
  const chart = page.locator('c2-bar-chart')
  expect((await written(page)).map(({ text }) => text)).toContain('3.3')
  const told = chart.evaluate(
    (element) =>
      new Promise((resolve) => {
        let tooltip: unknown
        element.addEventListener('tooltip-change', (event) => {
          const { detail } = event as CustomEvent<{ entries: { value: number }[] } | null>
          if (detail) tooltip = detail.entries.map(({ value }) => value)
        })
        element.addEventListener('point-click', (event) => {
          const { index, seriesIndex, y } = (event as CustomEvent).detail
          resolve({ tooltip, point: { index, seriesIndex, y } })
        })
      }),
  )
  const over = (await chart.locator('.u-over').boundingBox())!
  await page.mouse.move(over.x + over.width / 4, over.y + over.height * 0.9)
  await page.mouse.down()
  await page.mouse.up()
  // The first of its rows.
  expect(await told).toEqual({ tooltip: [3.3, 4, null], point: { index: 1, seriesIndex: 0, y: 3.3 } })
  // The table still lists each amount.
  await expect(chart.locator('.a11y-table tbody tr')).toHaveCount(rows.length)
})

test('a point that comes for a date on show adds to its bar', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const last = THREE_DATES[2]
  const expected = await painted(page, [...THREE_DATES.slice(0, 2), { ...last, a: 20 }], {})
  await painted(page, THREE_DATES, {})
  const live = await page.locator('c2-bar-chart').evaluate(async (element, x) => {
    ;(element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [4, null, null])
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    return element.shadowRoot!.querySelector('canvas')!.toDataURL()
  }, last.at)
  expect(live === expected).toBe(true)
})

test('a sum keeps every digit of its values', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const [at, next] = DAYS
  const sums = async (...values: number[]) => {
    await painted(page, [...values.map((a) => ({ at, a })), { at: next, a: 1 }], {})
    return page.locator('c2-bar-chart').evaluate((element) => (element as unknown as { pointAt(index: number, series: number): { y: number } }).pointAt(0, 0).y)
  }
  expect(await sums(1_234_567_890_123, 1)).toBe(1_234_567_890_124)
  expect(await sums(123_456_789_012, ...new Array<number>(10).fill(0.4))).toBe(123_456_789_016)
  expect(await sums(100_000_000_000.55, 0.01)).toBe(100_000_000_000.56)
  expect(await sums(...new Array<number>(1_000).fill(0.1))).toBe(100)
  expect(await sums(0.1, 0.2, -0.3)).toBe(0)
  // Not -0, which is written with its sign.
  expect(await sums(0.3, -0.1, -0.2)).toBe(0)
  expect(await sums(1e-7, 2e-7)).toBe(3e-7)
  // More rows than a function takes arguments.
  const many = page.locator('c2-bar-chart').evaluate(async (element, at) => {
    const chart = element as HTMLElement & { data: unknown; updateComplete: Promise<unknown>; pointAt(index: number, series: number): { y: number } }
    chart.data = Array.from({ length: 150_000 }, () => ({ at, a: 1 }))
    await chart.updateComplete
    return chart.pointAt(0, 0).y
  }, at)
  expect(await many).toBe(150_000)
})

test('max-points drops the oldest date with all its rows, so no bar shows a part of its sum', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const live = async (rows: Record<string, number>[], x: number, attributes: Record<string, string> = {}) => {
    await painted(page, rows, { 'max-points': '4', ...attributes })
    return page.locator('c2-bar-chart').evaluate((element, at) => {
      const chart = element as HTMLElement & {
        appendPoint(x: number, values: (number | null)[]): void
        pointAt(i: number, s: number): { x: number; y: number }
      }
      chart.appendPoint(at, [5, null, null])
      const { x, y } = chart.pointAt(0, 0)
      return [x, y]
    }, x)
  }
  /** The x of each bar once these points came too. */
  const more = (xs: number[]) =>
    page.locator('c2-bar-chart').evaluate((element, xs) => {
      const chart = element as HTMLElement & { frame: { x: number[]; length: number }; appendPoint(x: number, values: (number | null)[]): void }
      for (const x of xs) chart.appendPoint(x, [5, null, null])
      return [...new Set(Array.from(chart.frame.x).slice(0, chart.frame.length))]
    }, xs)
  const [first, second, third] = DAYS
  const row = (at: number, a: number) => ({ at, a })
  expect(await live([row(first, 10), row(first, 20), row(second, 5), row(second, 5)], second)).toEqual([second, 15])
  // Its rows may be apart, and one may come late.
  expect(await live([row(first, 10), row(second, 5), row(first, 20), row(second, 5)], third)).toEqual([second, 10])
  expect(await live([row(first, 10), row(first, 20), row(second, 5), row(second, 5)], first)).toEqual([second, 10])
  // A point of the newest date stays with it, also when that is the first row, or the others have no date.
  expect(await live([row(third, 1), row(third, 1), row(second, 2), row(first, 3)], third)).toEqual([second, 2])
  // The oldest of the rows that were given goes first, in whatever order they came, with one row each too.
  await live([row(4, 1), row(3, 1), row(2, 1), row(1, 1)], 5)
  expect(await more([6])).toEqual([4, 3, 5, 6])
  expect(await more([7])).toEqual([4, 5, 6, 7])
  expect(await more([8, 9])).toEqual([6, 7, 8, 9])
  await live([row(3, 1), row(1, 1), row(2, 1), row(3, 1)], 4)
  expect(await more([5])).toEqual([3, 4, 5])
  expect(await live([row(first, 1), row(first, 1), row(first, 1), { a: 9 }], first)).toEqual([first, 8])
  // A late date goes itself, and not a newer one.
  expect(await live([row(second, 5), row(second, 5), row(second, 5), row(second, 5)], first)).toEqual([second, 20])
  await live([row(first - 86_400_000, 1)], second)
  expect(await more([second, first, second, third])).toEqual([second, third])
  // One row each, as before.
  expect(await live([row(first, 1), row(second, 2), row(third, 3), row(third, 4)], third)).toEqual([second, 2])
  // Many more rows than that go at once.
  const long = Array.from({ length: 20_000 }, (_, index) => row(index + 1, 1))
  expect(await live(long, 20_001)).toEqual([19_998, 1])
  expect(await live([...long].reverse(), 20_001)).toEqual([19_998, 1])
  // Rows without a date go when their turn comes, and a count that starts again takes over.
  await live([row(first, 1), { a: 9 }, { a: 9 }, { a: 9 }], second)
  expect(await more([third])).toEqual([second, third])
  // One date stays, by which they have their place: they are never taken for rows of the next one.
  await live([row(first, 1), row(second, 2), { a: 9 }, { a: 9 }], first)
  expect(await more([third])).toEqual([second, third + 86_400_000, third])
  await live([row(first, 1), row(second, 2), { a: 9 }, { a: 9 }, { a: 9 }, { a: 9 }], first)
  expect(await more([third])).toEqual([second, third])
  await live([row(101, 1), row(102, 2), row(103, 3), row(103, 4)], 1, { 'x-type': 'linear' })
  expect(await more([2, 3, 4])).toEqual([1, 2, 3, 4])
  // Without a number it keeps them all.
  await live([row(first, 1), row(second, 2)], third)
  await page.locator('c2-bar-chart').evaluate((element) => Object.assign(element, { maxPoints: undefined }))
  expect(await more([4, 5, 6])).toEqual([first, second, third, 4, 5, 6])
  // A bar keeps its name when the row that holds it goes.
  await painted(
    page,
    [
      { ...row(first, 1), name: 'Launch' },
      { ...row(second, 2), name: 'Sale' },
    ] as unknown as Record<string, number>[],
    {
      'max-points': '3',
      'label-field': 'name',
    },
  )
  expect(await more([second, second, second, second])).toEqual([second])
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toContain('Sale')
  // Hours of the day come round again: each new value takes the place of the one a day before.
  await live([row(0, 1), row(1, 2), row(2, 3), row(3, 4)], 0, { 'x-type': 'linear' })
  for (const last of [
    [1, 2, 3],
    [0, 1, 2, 3],
    [0, 1],
  ])
    await more(last)
  const values = page.locator('c2-bar-chart').evaluate((element) => {
    const { frame } = element as HTMLElement & { frame: { x: number[]; columns: number[][]; length: number } }
    return Array.from({ length: frame.length }, (_, index) => [frame.x[index], frame.columns[0][index]])
  })
  expect(await values).toEqual([2, 3, 0, 1].map((hour) => [hour, 5]))
  const hours = [0, 1, 2, 3].map((hour) => ({ ...row(hour, 1), name: `${hour}h` })) as unknown as Record<string, number>[]
  await live(hours, 0, { 'x-type': 'linear', 'label-field': 'name' })
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(['0h', '1h', '2h', '3h']))
  // The only date keeps its last rows.
  expect(await live([row(first, 1), row(first, 2), row(first, 3), row(first, 4)], first)).toEqual([first, 14])
})

for (const [name, attributes] of [
  ['', {}],
  // Where no scale changes, an engine does not tell of the pointer again.
  [', with fixed bounds', { 'y-min': '0', 'y-max': '40' }],
] as [string, Record<string, string>][])
  test(`the tooltip follows a point that comes for the bar under the pointer${name}`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    await painted(page, THREE_DATES, attributes)
    const chart = page.locator('c2-bar-chart')
    const over = (await chart.locator('.u-over').boundingBox())!
    await page.mouse.move(over.x + (over.width * 5) / 6, over.y + over.height * 0.9)
    const tooltip = chart.locator('[part~="tooltip"]')
    await expect(tooltip).toContainText('16')
    const add = (x: number) =>
      chart.evaluate((element, x) => (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [4, null, null]), x)
    await add(THREE_DATES[2].at)
    await expect(tooltip).toContainText('20')
    await add(THREE_DATES[2].at)
    await expect(tooltip).toContainText('24')
    // Another bar's point leaves it.
    await add(THREE_DATES[0].at)
    await expect(tooltip).toContainText('24')
  })

test('values under two names at one number are not added up', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const teams = (...names: string[]) =>
    names.map((team, index) => ({ at: Math.min(index + 1, 2), team, a: 10 * (index + 1) })) as unknown as Record<string, number>[]
  const first = async (rows: Record<string, number>[]) => {
    await painted(page, rows, { 'x-type': 'linear', 'label-field': 'team' })
    return page.locator('c2-bar-chart').evaluate((element) => (element as unknown as { pointAt(index: number, series: number): { y: number } }).pointAt(1, 0).y)
  }
  expect(await first(teams('Core', 'Web', 'Web'))).toBe(50)
  expect(await first(teams('Core', 'Web', 'Data'))).toBe(20)
})

test('the tooltip stays on its row when a point comes for one x under two names', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = [
    { at: 1, a: 10, team: 'Core' },
    { at: 2, a: 20, team: 'Web' },
    { at: 2, a: 30, team: 'Data' },
  ] as unknown as Record<string, number>[]
  await painted(page, rows, { 'x-type': 'linear', 'label-field': 'team', 'y-min': '0', 'y-max': '40' })
  const heard = await page.locator('c2-bar-chart').evaluate((element) => {
    const chart = element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void; handleEngineHover(detail: object): void }
    const values: number[] = []
    chart.addEventListener('point-hover', (event) => values.push((event as CustomEvent).detail?.y))
    chart.handleEngineHover({ index: 2, seriesIndex: 0, px: 10, py: 10 })
    chart.appendPoint(2, [4, null, null])
    return values
  })
  expect(heard).toEqual([30, 30])
})

// Two customers on the first and the last date, one of them on each.
const CUSTOMERS = [
  { at: DAYS[2], name: 'Initech', a: 16 },
  { at: DAYS[0], name: 'Acme', a: 10 },
  { at: DAYS[0], name: 'Globex', a: 24 },
  { at: DAYS[1], name: 'Acme', a: 13 },
  { at: DAYS[2], name: 'Acme', a: 8 },
] as unknown as Record<string, number>[]
const NAMED = { 'label-field': 'name' }

/** What a chart tells of each of its bars. */
const toldOf = (page: Page) =>
  page.locator('c2-bar-chart').evaluate((element) => {
    type Point = { x: number; y: number | null; label?: string; index: number }
    const chart = element as unknown as { pointAt(index: number, series: number): Point; projectData(frame: unknown): number[][]; frame: unknown }
    return Array.from(chart.projectData(chart.frame)[0], (_, index) => {
      const { x, y, label } = chart.pointAt(index, 0)
      return [x, label, y]
    })
  })

const append = (page: Page, x: number, value: number) =>
  page
    .locator('c2-bar-chart')
    .evaluate(
      (element, [x, value]) => (element as HTMLElement & { appendPoint(x: number, values: (number | null)[]): void }).appendPoint(x, [value, null, null]),
      [x, value],
    )

test('each name of a date has a bar of its own, over its date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, NAMED)
  expect(await toldOf(page)).toEqual([
    [DAYS[0], 'Acme', 10],
    [DAYS[0], 'Globex', 24],
    [DAYS[1], 'Acme', 13],
    [DAYS[2], 'Initech', 16],
    [DAYS[2], 'Acme', 8],
  ])
  const texts = await written(page)
  const names = texts.filter(({ text }) => ['Acme', 'Globex', 'Initech'].includes(text))
  expect(names.map(({ text }) => text)).toEqual(['Acme', 'Globex', 'Acme', 'Initech', 'Acme'])
  const dates = texts.filter(({ text }) => text.startsWith('Jan '))
  expect(dates.map(({ text }) => text)).toEqual(['Jan 5', 'Jan 6', 'Jan 7'])
  // Each in the middle of its bars, which are nearer to each other than to those of another date.
  const at = names.map(({ x }) => x)
  expect(Math.abs(dates[0].x - (at[0] + at[1]) / 2)).toBeLessThanOrEqual(1)
  expect(Math.abs(dates[1].x - at[2])).toBeLessThanOrEqual(1)
  expect(at[2] - at[1]).toBeGreaterThan((at[1] - at[0]) * 1.4)
  expect(Math.abs(at[4] - at[3] - (at[1] - at[0]))).toBeLessThanOrEqual(1)
})

for (const [name, attributes] of [
  ['side by side', {}],
  ['stacked', { stack: 'normal' }],
  ['lying down', { orientation: 'horizontal' }],
] as [string, Record<string, string>][])
  test(`rows of one name on one date add up, in any order: ${name}`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    const at = DAYS[0]
    const other = { at: DAYS[1], name: 'Globex', a: 3 }
    const draw = (rows: Record<string, unknown>[]) => painted(page, rows as Record<string, number>[], { ...NAMED, ...attributes })
    const expected = await draw([{ at, name: 'Acme', a: 10, b: 5 }, { at, name: 'Globex', a: 7 }, other])
    const apart = [{ at, name: 'Acme', a: 4 }, { at, name: 'Globex', a: 7 }, other, { at, name: 'Acme', b: 5 }, { at, name: 'Acme', a: 6 }]
    expect((await draw(apart)) === expected).toBe(true)
  })

test('two names on a date have their own bars when their values are of two series', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = [
    { at: DAYS[0], name: 'Acme', a: 10 },
    { at: DAYS[0], name: 'Globex', b: 5 },
    { at: DAYS[1], name: 'Acme', a: 1 },
  ] as unknown as Record<string, number>[]
  await painted(page, rows, NAMED)
  expect((await toldOf(page)).map(([, label, y]) => [label, y])).toEqual([
    ['Acme', 10],
    ['Globex', null],
    ['Acme', 1],
  ])
})

test('the tooltip and the table name a bar and its date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, NAMED)
  const chart = page.locator('c2-bar-chart')
  const over = (await chart.locator('.u-over').boundingBox())!
  const globex = (await written(page)).find(({ text }) => text === 'Globex')!
  const plot = (await chart.locator('canvas').boundingBox())!
  await page.mouse.move(plot.x + globex.x, over.y + over.height * 0.9)
  await expect(chart.locator('.tooltip-title')).toHaveText('Globex, Jan 5, 2026')
  await expect(chart.locator('.a11y-table tbody th')).toHaveText([
    'Initech, Jan 7, 2026',
    'Acme, Jan 5, 2026',
    'Globex, Jan 5, 2026',
    'Acme, Jan 6, 2026',
    'Acme, Jan 7, 2026',
  ])
  // Hours are told where there are some.
  await painted(page, [...CUSTOMERS, { at: DAYS[1] + 3_600_000 * 5, a: 1 }], NAMED)
  await expect(chart.locator('.a11y-table tbody th').nth(1)).toHaveText(/^Acme, Jan 5, 2026, \d+:\d\d/)
})

test('rows without a name, and rows without a date, have theirs beside the others', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = [CUSTOMERS[1], CUSTOMERS[2], { at: DAYS[0], a: 6 }, { at: DAYS[0], a: 1 }, CUSTOMERS[3], { name: 'Acme', a: 9 }, { name: 'Hooli', a: 5 }]
  await painted(page, rows as Record<string, number>[], NAMED)
  expect((await toldOf(page)).map(([, label, y]) => [label, y])).toEqual([
    ['Acme', 10],
    ['Globex', 24],
    ['No name', 7],
    ['Acme', 13],
    ['Acme', 9],
    ['Hooli', 5],
  ])
  const texts = await written(page)
  expect(texts.map(({ text }) => text)).toEqual(expect.arrayContaining(['No name', 'Jan 5', 'Jan 6', 'No date']))
  const [first, second] = ['Acme', 'Hooli'].map((name) => texts.filter(({ text }) => text === name).pop()!.x)
  expect(Math.abs(texts.find(({ text }) => text === 'No date')!.x - (first + second) / 2)).toBeLessThanOrEqual(1)
})

test('a name takes the room its neighbours leave', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = CUSTOMERS.map((row, index) => ({ ...row, name: ['M', 'M', 'A name longer than its bar', 'M', 'M'][index] }))
  await painted(page, rows as unknown as Record<string, number>[], NAMED)
  const chart = page.locator('c2-bar-chart')
  // As wide as three bars and a half: the name does not fit one of them, but it does beside short ones.
  await chart.evaluate((element) => (element.style.width = '620px'))
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toContain('A name longer than its bar')
})

test('names are cut to their bar, and without room only the dates are written', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const long = CUSTOMERS.map((row) => ({ ...row, name: `${row.name} International Corporation` }))
  await painted(page, long as unknown as Record<string, number>[], NAMED)
  const cut = (await written(page)).filter(({ text }) => text.endsWith('…'))
  expect(cut).toHaveLength(5)
  const many = Array.from({ length: 120 }, (_, index) => ({ at: DAYS[0] + (index >> 1) * 86_400_000, name: index % 2 ? 'Globex' : 'Acme', a: 5 }))
  for (const orientation of ['vertical', 'horizontal']) {
    await painted(page, many as unknown as Record<string, number>[], { ...NAMED, orientation })
    const texts = (await written(page)).map(({ text }) => text)
    expect(texts).toContain('Jan 5')
    expect(texts.filter((text) => /Acme|Globex/.test(text))).toEqual([])
  }
})

test('dates stay dates for a zoom, an annotation and a selection, where a date has several names', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, { ...NAMED, zoom: '' })
  const chart = page.locator('c2-bar-chart')
  const heard = await chart.evaluate(async (element, [first, middle, last]) => {
    type Detail = { min: number; max: number }
    const chart = element as HTMLElement & {
      annotations: unknown
      areaSelect: boolean
      adapter: { xRange(): Detail; setData(data: unknown, view?: Detail): void; flush(): void }
      projectData(frame: unknown): unknown
      frame: unknown
      updateComplete: Promise<unknown>
      selectArea(area: unknown): void
    }
    const frames = async () => {
      await chart.updateComplete
      for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    }
    chart.annotations = [{ x: middle, label: 'Launch' }]
    await frames()
    const all = chart.adapter.xRange()
    chart.adapter.setData(chart.projectData(chart.frame), { min: middle, max: last })
    const zoomed = chart.adapter.xRange()
    chart.adapter.setData(chart.projectData(chart.frame))
    chart.areaSelect = true
    await frames()
    let points: { x: number; label: string }[] = []
    chart.addEventListener('points-select', (event) => (points = (event as CustomEvent).detail.points))
    chart.selectArea({ x: first, x2: middle, y: 0, y2: 40 })
    return {
      all: all.min < first && all.max > last,
      from: zoomed.min > first && zoomed.min <= middle,
      to: zoomed.max >= last,
      points: points.map(({ x, label }) => [x, label]),
    }
  }, DAYS)
  expect(heard).toMatchObject({ all: true, from: true, to: true })
  // All the bars of both dates, and none of the next.
  expect(heard.points).toEqual([
    [DAYS[0], 'Acme'],
    [DAYS[0], 'Globex'],
    [DAYS[1], 'Acme'],
  ])
  // The annotation stands on the bar of its date, and is named by it.
  const marker = chart.locator('.annotation-marker')
  await expect(marker).toHaveAttribute('aria-label', 'Launch, Jan 6, 2026')
  const at = (await written(page)).find(({ text }) => text === 'Jan 6')!.x
  const [box, plot] = [(await marker.boundingBox())!, (await chart.locator('canvas').boundingBox())!]
  expect(Math.abs(box.x + box.width / 2 - plot.x - at)).toBeLessThan(2)
})

test('hours of a day write it once, under all of their bars', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = DAYS.slice(0, 2).flatMap((day) => [6, 12, 18].flatMap((hour) => ['A', 'B'].map((name) => ({ at: day + hour * 3_600_000, name, a: 5 }))))
  for (const orientation of ['vertical', 'horizontal']) {
    await painted(page, rows as unknown as Record<string, number>[], { ...NAMED, orientation })
    const texts = (await written(page)).map(({ text }) => text)
    expect(texts.filter((text) => text.startsWith('Jan'))).toEqual(['Jan 5', 'Jan 6'])
    expect(texts.filter((text) => text === 'A')).toHaveLength(6)
  }
})

test('each bar without a date can be selected by the x it tells', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, [...CUSTOMERS.slice(1, 4), { name: 'Acme', a: 9 }, { name: 'Hooli', a: 5 }] as unknown as Record<string, number>[], NAMED)
  const labels = page.locator('c2-bar-chart').evaluate(async (element) => {
    type Point = { x: number; label: string }
    const chart = element as HTMLElement & {
      areaSelect: boolean
      updateComplete: Promise<unknown>
      pointAt(index: number, series: number): Point
      selectArea(area: object): void
    }
    chart.areaSelect = true
    await chart.updateComplete
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    const heard: string[][] = []
    chart.addEventListener('points-select', (event) => heard.push((event as CustomEvent).detail.points.map(({ label }: Point) => label)))
    for (const index of [3, 4]) {
      const { x } = chart.pointAt(index, 0)
      chart.selectArea({ x, x2: x, y: 0, y2: 40 })
    }
    return heard
  })
  expect(await labels).toEqual([['Acme'], ['Hooli']])
})

test('a selection of a date stays on its bars when the next has more', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, NAMED)
  const selected = page.locator('c2-bar-chart').evaluate(
    async (element, { rows, day }) => {
      type Detail = { points: { x: number; label: string }[]; area: { x: number; x2: number } }
      const chart = element as HTMLElement & { areaSelect: boolean; data: unknown; updateComplete: Promise<unknown>; selectArea(area: object): void }
      const frames = async () => {
        await chart.updateComplete
        for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
      }
      const heard: Detail[] = []
      chart.addEventListener('points-select', (event) => heard.push((event as CustomEvent).detail))
      chart.areaSelect = true
      await frames()
      chart.selectArea({ x: day, x2: day, y: 0, y2: 40 })
      chart.data = [...rows, ...['A', 'B', 'C', 'D', 'E'].map((name) => ({ at: day + 86_400_000, name, a: 20 }))]
      await frames()
      chart.selectArea(heard[0].area)
      return heard.map(({ points, area }) => [points.map(({ label }) => label), area.x === day && area.x2 === day])
    },
    { rows: CUSTOMERS, day: DAYS[0] },
  )
  expect(await selected).toEqual([
    [['Acme', 'Globex'], true],
    [['Acme', 'Globex'], true],
  ])
})

test('a zoom to some bars of a date tells a range with that date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, { ...NAMED, zoom: '' })
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element) => element.addEventListener('range-change', (event) => Object.assign(element, { heard: (event as CustomEvent).detail })))
  // Jan 6, and the first of the bars of Jan 7.
  await drag(page, 0.45, 0.82)
  const heard = () => chart.evaluate((element) => (element as HTMLElement & { heard?: { min: number; max: number } }).heard)
  await expect.poll(heard).toBeDefined()
  const { min, max } = (await heard())!
  expect(min).toBeLessThanOrEqual(DAYS[1])
  expect(max).toBeGreaterThanOrEqual(DAYS[2])
})

test('names are written on a chart whose rows had none before', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  // One without a date, so what writes names is there already.
  await painted(page, [{ at: DAYS[0], a: 1 }, { at: DAYS[1], a: 2 }, { a: 3 }], NAMED)
  await page.locator('c2-bar-chart').evaluate((element, rows) => Object.assign(element, { data: rows }), CUSTOMERS)
  await expect
    .poll(async () => (await written(page)).map(({ text }) => text))
    .toEqual(expect.arrayContaining(['Acme', 'Globex', 'Initech', 'Jan 5', 'Jan 6', 'Jan 7']))
})

test('points without a name do not get the last one left of a date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS.slice(1, 3), { ...NAMED, 'max-points': '4', zoom: '' })
  for (const value of [1, 2, 3]) await append(page, DAYS[0], value)
  expect((await toldOf(page)).map(([, label, y]) => [label, y])).toEqual([
    ['Globex', 24],
    ['No name', 6],
  ])
  for (const value of [4, 5]) await append(page, DAYS[0], value)
  expect((await toldOf(page)).map(([, label, y]) => [label, y])).toEqual([['No name', 14]])
  // A single bar is not zoomed.
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element) => element.addEventListener('range-change', () => element.setAttribute('data-zoomed', '')))
  await drag(page, 0.3, 0.7)
  await written(page)
  await expect(chart).not.toHaveAttribute('data-zoomed')
})

test('a word in place of a number has the room beside it', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const ages = [18, 25, 'Under 18, with consent'].flatMap((at) => ['M', 'F'].map((name) => ({ at, name, a: 5 })))
  await painted(page, ages as unknown as Record<string, number>[], { ...NAMED, 'x-type': 'linear', style: 'width: 640px' })
  expect((await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(['18', '25', 'Under 18, with consent']))
})

test('a long word in place of a date leaves the dates their room', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const days = Array.from({ length: 6 }, (_, index) => DAYS[0] + index * 86_400_000)
  const rows = days.flatMap((at) => ['A', 'B'].map((name) => ({ at, name, a: 5 })))
  await painted(page, [...rows, { at: 'Awaiting confirmation from sales', name: 'A', a: 3 }] as unknown as Record<string, number>[], {
    ...NAMED,
    style: 'width: 700px',
  })
  const texts = (await written(page)).map(({ text }) => text)
  expect(texts.filter((text) => text.startsWith('Jan'))).toHaveLength(6)
  expect(texts.some((text) => /^A.+…$/.test(text))).toBe(true)
})

test('a range annotation from one date to another has all the bars of both', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, NAMED)
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element, [x, , end]) => Object.assign(element, { annotations: [{ x, x2: end, label: 'Promotion' }] }), DAYS)
  const box = chart.locator('.annotations > .annotation')
  await expect(box).toBeVisible()
  const names = (await written(page)).filter(({ text }) => /Acme|Globex|Initech/.test(text)).map(({ x }) => x)
  const [range, canvas] = [(await box.boundingBox())!, (await chart.locator('canvas').boundingBox())!]
  expect(range.x - canvas.x).toBeLessThan(names[0])
  expect(range.x + range.width - canvas.x).toBeGreaterThan(names[4])
})

test('bars without a date keep their word on a crowded axis of names', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  // Whatever the step between the dates that are written.
  for (const days of [29, 30, 31, 32]) {
    const rows = Array.from({ length: days * 2 }, (_, index) => ({ at: DAYS[0] + (index >> 1) * 86_400_000, name: index % 2 ? 'Globex' : 'Acme', a: 5 }))
    await painted(page, [...rows, { name: 'Acme', a: 3 }] as unknown as Record<string, number>[], NAMED)
    const texts = await written(page)
    expect(texts.map(({ text }) => text)).toEqual(expect.arrayContaining(['Jan 5', 'No date']))
    const [last, before] = texts.filter(({ text }) => /^(Jan|Feb|No date)/.test(text)).sort((a, b) => b.x - a.x)
    expect(last.text).toBe('No date')
    expect(last.x - before.x).toBeGreaterThan(40)
  }
})

test('several names on a single date can be zoomed, and seen whole again', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = ['Acme', 'Globex', 'Initech', 'Hooli'].map((name, index) => ({ at: DAYS[0], name, a: 5 + index }))
  await painted(page, rows as unknown as Record<string, number>[], { ...NAMED, zoom: '' })
  const all = await shown(page)
  await drag(page, 0.3, 0.7)
  await expect.poll(async () => (await shown(page)).min).toBeGreaterThan(all.min)
  await page.locator('main .u-over').dblclick()
  await expect.poll(() => shown(page)).toEqual(all)
})

test('an annotation on a bar without a date is named by it', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, [...CUSTOMERS.slice(1, 4), { name: 'Hooli', a: 5 }] as unknown as Record<string, number>[], NAMED)
  await page.locator('c2-bar-chart').evaluate((element) => {
    const chart = element as unknown as { annotations: unknown; pointAt(index: number, series: number): { x: number } }
    chart.annotations = [{ x: chart.pointAt(3, 0).x, label: 'Note' }]
  })
  await expect(page.locator('c2-bar-chart .annotation-marker')).toHaveAttribute('aria-label', 'Note, Hooli, No date')
})

test('a bar without a date is named when what makes room for its name does not load', async ({ page, scenario }) => {
  await page.route(/bar-names/, (route) => route.abort())
  await scenario('labelled-bars')
  expect(await axisOf(page, [...THREE_DATES, { a: 9 }], {})).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'No date'])
  const named = [...DAYS.map((at, index) => ({ at, a: 1, name: 'ABC'[index] })), { a: 9 }] as unknown as Record<string, number>[]
  expect(await axisOf(page, named, NAMED)).toEqual(['A', 'B', 'C', 'No date'])
})

test.describe('in New York', () => {
  test.use({ timezoneId: 'America/New_York' })
  test('midnight UTC is the evening before, and says so', async ({ page, scenario }) => {
    await scenario('labelled-bars')
    await painted(page, CUSTOMERS, NAMED)
    await expect(page.locator('c2-bar-chart .a11y-table tbody th').first()).toHaveText(/^Initech, Jan 6, 2026, 7:00\sPM$/)
  })
})

test.describe('in Paris', () => {
  test.use({ timezoneId: 'Europe/Paris' })
  test('a day written without an hour has none', async ({ page, scenario }) => {
    await scenario('labelled-bars')
    const rows = CUSTOMERS.map((row) => ({ ...row, at: new Date(row.at).toISOString().slice(0, 10) }))
    await painted(page, rows as unknown as Record<string, number>[], NAMED)
    await expect(page.locator('c2-bar-chart .a11y-table tbody th').first()).toHaveText('Initech, Jan 7, 2026')
  })
})

test('the names a chart gives are in its language, and follow it', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = [...CUSTOMERS.slice(1, 4), { at: DAYS[0], a: 6 }] as Record<string, number>[]
  await painted(page, rows, { ...NAMED, locale: 'fr' })
  expect((await toldOf(page)).map(([, label]) => label)).toEqual(['Acme', 'Globex', 'Sans nom', 'Acme'])
  const table = page.locator('c2-bar-chart .a11y-table tbody th')
  await expect(table.first()).toHaveText('Acme le 5 janv. 2026')
  await page.locator('c2-bar-chart').evaluate((element) => element.setAttribute('locale', 'en'))
  await expect(table.first()).toHaveText('Acme, Jan 5, 2026')
  expect((await toldOf(page)).map(([, label]) => label)).toContain('No name')
})

test('a chart removed while it loads its names draws them where it comes back', async ({ page, scenario }) => {
  let load = () => {}
  const asked = new Promise<void>((resolve) => (load = resolve))
  let answer = () => {}
  const wait = new Promise<void>((resolve) => (answer = resolve))
  await page.route(/bar-names/, async (route) => {
    load()
    await wait
    await route.continue()
  })
  await scenario('labelled-bars')
  await page.evaluate((rows) => {
    const main = document.querySelector('main')!
    main.innerHTML = '<c2-bar-chart x-field="at" x-type="time" label-field="name" legend="none" animation="none"></c2-bar-chart>'
    Object.assign(main.firstElementChild!, { series: [{ field: 'a' }], data: rows })
  }, CUSTOMERS)
  await asked
  const chart = await page.locator('c2-bar-chart').elementHandle()
  await chart!.evaluate((element) => element.remove())
  answer()
  await page.evaluate((element) => document.querySelector('main')!.append(element as Element), chart)
  await expect.poll(() => page.locator('c2-bar-chart').evaluate((element) => element.matches(':state(ready)'))).toBe(true)
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(['Acme', 'Globex', 'Jan 5']))
  await expect(page.locator('c2-bar-chart canvas')).toHaveCount(1)
})

test('values of several names are never added up, also when what draws their bars does not load', async ({ page, scenario }) => {
  await page.route(/bar-names/, (route) => route.abort())
  await scenario('labelled-bars')
  await page.evaluate(() => document.addEventListener('chart-error', () => (document.title += '!'), { capture: true }))
  const title = await page.title()
  await painted(page, CUSTOMERS, NAMED)
  await expect(page).toHaveTitle(`${title}!`)
  expect((await toldOf(page)).map(([, , y]) => y).sort()).toEqual(CUSTOMERS.map(({ a }) => a).sort())
  // Nor is it told again at each point.
  for (const value of [1, 2, 3]) await append(page, DAYS[1], value)
  await written(page)
  await expect(page).toHaveTitle(`${title}!`)
  // Other rows ask again.
  await page.locator('c2-bar-chart').evaluate((element, rows) => Object.assign(element, { data: rows }), CUSTOMERS.slice())
  await expect(page).toHaveTitle(`${title}!!`)
})

test('points come to the bars of a chart where a date has several names', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, CUSTOMERS, NAMED)
  // The only name of its date, one of several, and a date of its own.
  await append(page, DAYS[1], 2)
  await append(page, DAYS[0], 1)
  await append(page, DAYS[2] + 86_400_000, 4)
  expect((await toldOf(page)).map(([, label, y]) => [label, y])).toEqual([
    ['Acme', 10],
    ['Globex', 24],
    ['No name', 1],
    ['Acme', 15],
    ['Initech', 16],
    ['Acme', 8],
    ['No name', 4],
  ])
  // It does not jump back once the date with several names is gone.
  await painted(page, CUSTOMERS.slice(1, 4), { ...NAMED, 'max-points': '3' })
  await append(page, DAYS[2], 5)
  await expect.poll(async () => (await written(page)).map(({ text }) => text)).toEqual(expect.arrayContaining(['Acme', 'Jan 6', 'No name', 'Jan 7']))
})

test('a chart on show gives each name its bar when new rows have several on a date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const expected = await painted(page, CUSTOMERS, NAMED)
  await painted(page, CUSTOMERS.slice(1, 2), NAMED)
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element) => element.addEventListener('chart-ready', () => element.setAttribute('data-ready-again', '')))
  const over = (await chart.locator('.u-over').boundingBox())!
  await page.mouse.move(over.x + over.width / 2, over.y + over.height * 0.9)
  await expect(chart.locator('.tooltip-title')).toHaveText('Acme')
  await page.mouse.move(over.x + over.width / 2, over.y + over.height * 0.9 + 1)
  await chart.evaluate((element, rows) => Object.assign(element, { data: rows }), CUSTOMERS)
  // What it said is of a bar that is gone: it tells of the one under the mouse now, the third of five.
  await expect(chart.locator('.tooltip-title')).toHaveText('Acme, Jan 6, 2026')
  await expect(chart.locator('.tooltip')).toContainText('13')
  await expect.poll(() => chart.evaluate((element) => element.shadowRoot!.querySelector('canvas')?.toDataURL())).toBe(expected)
  // It is the same chart, for an app that starts its feed when it is ready.
  await expect(chart).not.toHaveAttribute('data-ready-again')
  // And back to one bar for each date.
  await chart.evaluate((element, rows) => Object.assign(element, { data: rows }), CUSTOMERS.slice(2, 4))
  await expect.poll(async () => (await written(page)).filter(({ text }) => /^[A-Z]/.test(text)).map(({ text }) => text)).toEqual(['Globex', 'Acme'])
})

test('dates that rows share are named once on a labelled axis', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { byDate } = layouts(THREE_DATES)
  await painted(
    page,
    byDate.map((row) => ({ ...row, name: new Date(row.at).getUTCDate() })),
    { 'label-field': 'name' },
  )
  const names = (await written(page)).map(({ text }) => text).filter((text) => ['5', '6', '7'].includes(text))
  expect(names).toEqual(['5', '6', '7'])
})

for (const [name, xs, attributes] of [
  ['dates', DAYS, { 'x-type': 'time' }],
  ['dates, lying down', DAYS, { 'x-type': 'time', orientation: 'horizontal' }],
  ['dates, newest first', [...DAYS].reverse(), { 'x-type': 'time' }],
  ['numbers five apart', [2000, 2005, 2010], {}],
] as [string, number[], Record<string, string>][])
  test(`the first and the last bar are whole: ${name}`, async ({ page, scenario }) => {
    await scenario('labelled-bars')
    const ticks = await bandsAt(page, xs, attributes)
    // Each under its bar.
    expect(ticks).toEqual([...xs].sort((a, b) => a - b))

    const { blue } = await paint(page.locator('c2-bar-chart'), attributes.orientation ? 'y' : 'x')
    expect(blue.runs).toHaveLength(3)
    const widths = blue.runs.map((run) => run.end - run.start)
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(2)
  })

test('dates are written under the bars only, and between them once a zoom shows the middle of none', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  expect(await bandsAt(page, DAYS, { 'x-type': 'time', zoom: '' })).toEqual(DAYS)
  // Across the right part of the middle bar, past its centre.
  await drag(page, 0.53, 0.59)
  await expect
    .poll(async () => {
      const between = (await written(page)).filter(({ text }) => text.startsWith('~at ')).map(({ text }) => Number(text.slice(4)))
      return between.length > 0 && between.every((x) => x > DAYS[1] && x < DAYS[2])
    })
    .toBe(true)
})
