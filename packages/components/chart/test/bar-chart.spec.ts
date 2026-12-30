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

test('a row without a date stands after the others, not on the bar of a date', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const { byDate } = layouts(THREE_DATES)
  const expected = await painted(page, [...byDate, { at: Date.UTC(2026, 0, 8), a: 9 }], { stack: 'normal' })
  const undated: Record<string, number>[] = [byDate[0], { a: 9 }, ...byDate.slice(1)]
  expect((await painted(page, undated, { stack: 'normal' })) === expected).toBe(true)

  // One date tells no distance to stand at: it is a day, and the axis still writes dates.
  for (const one of [byDate.slice(0, 2), byDate.slice(0, 1)]) {
    const two = await painted(page, [...one, { at: Date.UTC(2026, 0, 6), a: 9 }], {})
    expect((await painted(page, [...one, { a: 9 }], {})) === two, `${one.length} dated rows`).toBe(true)
  }
})

test('a row without a date keeps its place between dates in order, newest first too', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const rows = (dates: (number | undefined)[]) => dates.map((at, index) => ({ at, a: 10 + index })) as Record<string, number>[]
  for (const [first, middle, last] of [DAYS, [...DAYS].reverse()]) {
    const expected = await painted(page, rows([first, middle, last]), {})
    expect((await painted(page, rows([first, undefined, last]), {})) === expected).toBe(true)
  }
})

test('a word among numbers has a place of its own', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  const ratings = [1, 2, 3, 4, 5].map((at) => ({ at, a: at * 3 }))
  const expected = await painted(page, [...ratings, { at: 6, a: 4 }], { 'x-type': 'linear' })
  const unrated = [...ratings, { at: 'Unrated', a: 4 }] as unknown as Record<string, number>[]
  expect((await painted(page, unrated, { 'x-type': 'linear' })) === expected).toBe(true)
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

test('two values of one series on a date are both drawn', async ({ page, scenario }) => {
  await scenario('labelled-bars')
  await painted(page, [...layouts(THREE_DATES).byDate, { at: THREE_DATES[2].at, b: 7 }], {})
  const labels = (await written(page)).map(({ text }) => text)
  expect(labels).toEqual(expect.arrayContaining(['20', '7']))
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
    // A date stands under its bar; numbers keep round ticks.
    if (attributes['x-type'] === 'time') expect(ticks).toEqual(DAYS)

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
