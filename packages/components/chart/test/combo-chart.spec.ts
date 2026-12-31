import type { Locator, Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './fixture'

type Bar = { start: number; end: number; low: number; high: number }
type Chart = HTMLElement & {
  adapter: { pixelAt(x: number, y: number): { x: number; y: number } | null }
  setSeriesVisible(index: number, visible: boolean): void
}

/** The runs of blue and red columns (or rows) and the pixels of green, in CSS pixels of the plot's host. */
async function paint(chart: Locator, along: 'x' | 'y' = 'x') {
  return chart.evaluate((element, axis) => {
    const canvas = element.shadowRoot!.querySelector('canvas')!
    const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    const ratio = devicePixelRatio
    const read = (match: (r: number, g: number, b: number, a: number) => boolean) => {
      const hits = new Map<number, [number, number]>()
      for (let y = 0; y < height; y += 1)
        for (let x = 0; x < width; x += 1) {
          const at = (y * width + x) * 4
          if (!match(data[at], data[at + 1], data[at + 2], data[at + 3])) continue
          const [key, across] = axis === 'x' ? [x, y] : [y, x]
          const hit = hits.get(key)
          hits.set(key, hit ? [Math.min(hit[0], across), Math.max(hit[1], across)] : [across, across])
        }
      const runs: { start: number; end: number; low: number; high: number }[] = []
      for (const key of [...hits.keys()].sort((a, b) => a - b)) {
        const [low, high] = hits.get(key)!
        const last = runs[runs.length - 1]
        if (last && key / ratio - last.end <= 6) {
          last.end = key / ratio
          last.low = Math.min(last.low, low / ratio)
          last.high = Math.max(last.high, high / ratio)
        } else runs.push({ start: key / ratio, end: key / ratio, low: low / ratio, high: high / ratio })
      }
      return runs
    }
    return {
      blue: read((r, g, b, a) => a > 200 && r < 40 && g < 40 && b > 215),
      red: read((r, g, b, a) => a > 200 && r > 215 && g < 40 && b < 40),
      green: read((r, g, b, a) => a > 200 && r < 40 && g > 215 && b < 40),
      height: height / ratio,
    }
  }, along)
}

const centre = (bar: Bar) => (bar.start + bar.end) / 2

async function listen(chart: Locator) {
  await chart.evaluate((element) => {
    const seen: number[] = []
    Object.assign(window, { hovered: seen })
    element.addEventListener('point-hover', (event) => {
      const { detail } = event as CustomEvent<{ seriesIndex: number } | null>
      if (detail) seen.push(detail.seriesIndex)
    })
  })
}

/** The series the chart reports with the pointer at a place of its canvas. */
async function hoverAt(page: Page, chart: Locator, x: number, y: number) {
  const box = await chart.evaluate((element) => {
    const { left, top } = element.shadowRoot!.querySelector('canvas')!.getBoundingClientRect()
    return { left, top }
  })
  await page.mouse.move(box.left + x, box.top + y)
  return page.evaluate(() => (window as unknown as { hovered: number[] }).hovered.at(-1))
}

test('a line crosses the bars at the middle of each band, and the bars keep the whole band', async ({ page, scenario }) => {
  await scenario('combo')
  const chart = page.locator('c2-bar-chart')
  const { blue, green } = await paint(chart)
  expect(blue).toHaveLength(3)
  // One line from the first band to the last.
  expect(green).toHaveLength(1)
  expect(Math.abs(green[0].start - centre(blue[0]))).toBeLessThan(6)
  expect(Math.abs(green[0].end - centre(blue[2]))).toBeLessThan(6)
  // One bar series beside a line is a series on its own: 0.6 of the band, with no slot left for the line.
  const band = centre(blue[1]) - centre(blue[0])
  expect((blue[1].end - blue[1].start) / band).toBeGreaterThan(0.55)
})

test('several rows of one date add up to one bar, and a line over it takes the last of them', async ({ page, scenario }) => {
  await scenario('combo')
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate(async (element) => {
    const bars = element as HTMLElement & { data: unknown; xField: string; labelField: string; xType: string; updateComplete: Promise<unknown> }
    Object.assign(bars, { labelField: '', xField: 'at', xType: 'time' })
    bars.data = [
      { at: '2026-01-05', small: 10, over: 40 },
      { at: '2026-01-05', small: 12, over: 40 },
      { at: '2026-01-06', small: 9, over: 60 },
      { at: '2026-01-06', small: 5 },
    ]
    await bars.updateComplete
  })
  /** The place of a value, and of the highest and the lowest pixel of the blue bars and of the green series. */
  const drawn = async (value: number) => {
    const { blue, green } = await paint(chart)
    const at = await chart.evaluate((element, y) => (element as unknown as Chart).adapter.pixelAt(Date.parse('2026-01-05'), y)!.y, value)
    return { at, blue, green }
  }
  const near = (one: number, other: number) => Math.abs(one - other) < 4
  // The line runs from 40 to 60, over bars of 22 and 14.
  await expect.poll(async () => near((await drawn(40)).green[0]?.high, (await drawn(40)).at)).toBe(true)
  await expect.poll(async () => near((await drawn(60)).green[0]?.low, (await drawn(60)).at)).toBe(true)
  await expect.poll(async () => near((await drawn(22)).blue[0]?.low, (await drawn(22)).at)).toBe(true)
  await chart.evaluate((element) => {
    ;(element as unknown as { appendPoint(x: number, values: number[]): void }).appendPoint(Date.parse('2026-01-06'), [1, 50])
  })
  await expect.poll(async () => near((await drawn(50)).green[0]?.low, (await drawn(50)).at)).toBe(true)
  // As a series of bars its values are amounts again: 80 on the first date.
  await chart
    .locator('c2-chart-series')
    .last()
    .evaluate((element) => element.removeAttribute('type'))
  await expect.poll(async () => near((await drawn(80)).green[0]?.low, (await drawn(80)).at)).toBe(true)
})

test('a line crosses the bar of each name, where a date has several', async ({ page, scenario }) => {
  await scenario('combo')
  const chart = page.locator('c2-bar-chart')
  await chart.evaluate((element) => {
    Object.assign(element, {
      labelField: 'name',
      xField: 'at',
      xType: 'time',
      data: [
        { at: '2026-01-05', name: 'Acme', small: 10, over: 40 },
        { at: '2026-01-05', name: 'Globex', small: 12, over: 45 },
        { at: '2026-01-05', name: 'Globex', small: 3, over: 50 },
        { at: '2026-01-06', name: 'Acme', small: 9, over: 60 },
      ],
    })
  })
  /** The name and the value of a series at each bar, as an event tells them. */
  const told = (series: number) =>
    chart.evaluate((element, series) => {
      const subject = element as unknown as { pointAt(index: number, series: number): { label?: string; y: number | null } | undefined }
      return [0, 1, 2].map((index) => [subject.pointAt(index, series)?.label, subject.pointAt(index, series)?.y])
    }, series)
  // The two rows of Globex add up to one bar, and the line takes the last of them.
  await expect
    .poll(() => told(0))
    .toEqual([
      ['Acme', 10],
      ['Globex', 15],
      ['Acme', 9],
    ])
  expect(await told(1)).toEqual([
    ['Acme', 40],
    ['Globex', 50],
    ['Acme', 60],
  ])
  await expect.poll(async () => (await paint(chart)).blue.length).toBe(3)
  const { blue, green } = await paint(chart)
  expect(green).toHaveLength(1)
  expect(Math.abs(green[0].start - centre(blue[0]))).toBeLessThan(6)
  expect(Math.abs(green[0].end - centre(blue[2]))).toBeLessThan(6)
  // As a series of bars its values are amounts: the bars stay with their names.
  await chart
    .locator('c2-chart-series')
    .last()
    .evaluate((element) => element.removeAttribute('type'))
  await expect
    .poll(() => told(1))
    .toEqual([
      ['Acme', 40],
      ['Globex', 95],
      ['Acme', 60],
    ])
})

test('grouped bars share the band between them, without the line', async ({ page, scenario }) => {
  await scenario('combo-grouped')
  const { blue, red } = await paint(page.locator('c2-bar-chart'))
  const band = centre(red[0]) - centre(blue[0])
  const step = centre(blue[1]) - centre(blue[0])
  // Two slots of the group's 0.6, not three.
  expect(band / step).toBeCloseTo(0.3, 1)
})

test('a line on the right axis has a scale of its own, which fits its values', async ({ page, scenario }) => {
  await scenario('combo-right')
  const { green, height } = await paint(page.locator('c2-bar-chart'))
  // 0.52 to 0.58 against bars of 20: from zero it would be a flat line.
  expect(green[0].high - green[0].low).toBeGreaterThan(height * 0.4)
})

test('the right axis has bounds of its own, and takes those of both axes without them', async ({ page, scenario }) => {
  await scenario('combo-right')
  const chart = page.locator('c2-bar-chart')
  const ranges = (attributes: Record<string, string>) =>
    chart.evaluate(async (element, given) => {
      const subject = element as unknown as {
        updateComplete: Promise<unknown>
        buildContext(): unknown
        buildOptions(context: unknown): { scales: Record<string, { range: unknown }> }
      }
      for (const name of ['y-min', 'y-max', 'y2-min', 'y2-max']) element.removeAttribute(name)
      for (const [name, value] of Object.entries(given)) element.setAttribute(name, value)
      await subject.updateComplete
      const { y, y2 } = subject.buildOptions(subject.buildContext()).scales
      return [y.range, y2.range]
    }, attributes)
  expect(await ranges({ 'y-min': '0', 'y-max': '200', 'y2-max': '1' })).toEqual([
    [0, 200],
    [0, 1],
  ])
  expect(await ranges({ 'y-min': '0', 'y-max': '200' })).toEqual([
    [0, 200],
    [0, 200],
  ])
  // The left axis keeps its own way: from zero, by itself.
  expect((await ranges({ 'y2-min': '0.4', 'y2-max': '0.6' }))[1]).toEqual([0.4, 0.6])
})

test('a line takes no place in a stack, and the axis reaches it', async ({ page, scenario }) => {
  await scenario('combo-stacked')
  const chart = page.locator('c2-bar-chart')
  const { blue, red, green } = await paint(chart)
  // Q3: 15 and 70 stacked are 85, the line is at 160 and still in the plot.
  expect(green[0].low).toBeGreaterThan(0)
  expect(green[0].low).toBeLessThan(red[2].low)
  const zero = blue[2].high
  expect((zero - green[0].low) / (zero - red[2].low)).toBeCloseTo(160 / 85, 0)
})

test('the bars of a percent stack still make up 100 with a line over them', async ({ page, scenario }) => {
  await scenario('combo-percent')
  const { red, blue } = await paint(page.locator('c2-bar-chart'))
  const tops = red.map((bar) => bar.low)
  // The line crosses the bars, so a top may be under it by its width.
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(5)
  expect(blue).toHaveLength(3)
})

test('an area over the bars is filled, and lets them show through', async ({ page, scenario }) => {
  await scenario('combo-area')
  const chart = page.locator('c2-bar-chart')
  const tinted = await chart.evaluate((element) => {
    const canvas = element.shadowRoot!.querySelector('canvas')!
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let fill = 0
    let bar = 0
    for (let at = 0; at < data.length; at += 4) {
      const [r, g, b, a] = [data[at], data[at + 1], data[at + 2], data[at + 3]]
      if (a > 25 && a < 60 && g > 215 && r < 40) fill += 1
      if (a > 200 && b > 180 && g > 25 && g < 60) bar += 1
    }
    return { fill, bar }
  })
  expect(tinted.fill).toBeGreaterThan(500)
  expect(tinted.bar).toBeGreaterThan(200)
})

test('the pointer takes the line near it and the bar elsewhere', async ({ page, scenario }) => {
  await scenario('combo-grouped')
  const chart = page.locator('c2-bar-chart')
  await listen(chart)
  const { blue, red } = await paint(chart)
  const { x, y } = await chart.evaluate((element) => (element as unknown as Chart).adapter.pixelAt(1, 100)!)
  await expect.poll(() => hoverAt(page, chart, x, y + 2)).toBe(2)
  await expect.poll(() => hoverAt(page, chart, centre(blue[1]), blue[1].high - 3)).toBe(0)
  await expect.poll(() => hoverAt(page, chart, centre(red[1]), red[1].high - 3)).toBe(1)
})

test('a line over horizontal bars runs down the plot, and only the bars have value labels', async ({ page, scenario }) => {
  await page.addInitScript(() => {
    const drawn: string[] = []
    Object.assign(window, { drawn })
    const { fillText } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.fillText = function (text: string, x: number, y: number) {
      drawn.push(text)
      return fillText.call(this, text, x, y)
    }
  })
  await scenario('combo-horizontal')
  const { blue, green } = await paint(page.locator('c2-bar-chart'), 'y')
  expect(blue).toHaveLength(3)
  expect(green[0].end - green[0].start).toBeGreaterThan(centre(blue[2]) - centre(blue[0]) - 12)
  // A formatter tells the labels from the ticks of the axis.
  await page.locator('c2-bar-chart').evaluate((element) => Object.assign(element, { formatLabel: (value: number) => `${value} sold` }))
  const labels = () => page.evaluate(() => [...new Set((window as unknown as { drawn: string[] }).drawn.filter((text) => text.endsWith('sold')))])
  await expect.poll(labels).toEqual(['20 sold', '25 sold', '15 sold'])
})

test('hiding the line fits the axis to the bars again', async ({ page, scenario }) => {
  await scenario('combo-stacked')
  const chart = page.locator('c2-bar-chart')
  const before = await paint(chart)
  await chart.evaluate((element) => (element as unknown as Chart).setSeriesVisible(2, false))
  await expect.poll(async () => (await paint(chart)).green.length).toBe(0)
  await expect.poll(async () => (await paint(chart)).red[2].low).toBeLessThan(before.red[2].low - 10)
})

test('the type of a series can change after the first draw', async ({ page, scenario }) => {
  await scenario('combo')
  const chart = page.locator('c2-bar-chart')
  await chart.locator('c2-chart-series[type]').evaluate((element) => element.setAttribute('type', 'bar'))
  await expect.poll(async () => (await paint(chart)).green.length).toBe(3)
})

test('a line chart fills one series, and an area chart leaves one without a fill', async ({ page, scenario }) => {
  /** How many pixels are a light tint of blue and of red. */
  const tints = (chart: Locator) =>
    chart.evaluate((element) => {
      const canvas = element.shadowRoot!.querySelector('canvas')!
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const count = { blue: 0, red: 0 }
      for (let at = 0; at < data.length; at += 4) {
        if (data[at + 3] < 25 || data[at + 3] > 60) continue
        if (data[at + 2] > 215 && data[at] < 40) count.blue += 1
        if (data[at] > 215 && data[at + 2] < 40) count.red += 1
      }
      return count
    })
  for (const [name, tag] of [
    ['mixed-lines', 'c2-line-chart'],
    ['mixed-areas', 'c2-area-chart'],
  ]) {
    await scenario(name)
    const { blue, red } = await tints(page.locator(tag))
    expect(blue).toBeGreaterThan(2000)
    expect(red).toBeLessThan(blue / 10)
  }
})

test('says what it is, and has no accessibility violation', async ({ page, scenario }) => {
  await scenario('combo-right')
  await expect(page.getByRole('img', { name: /^Bar and line chart of Small, Rate/ })).toHaveCount(1)
  await expect(page.locator('c2-bar-chart').getByRole('columnheader', { name: 'Rate' })).toHaveCount(1)
  const { violations } = await new AxeBuilder({ page }).include('c2-bar-chart').analyze()
  expect(violations).toEqual([])
})

test('a line is outlined in the colour of the surface where it crosses the bars', async ({ page, scenario }) => {
  await scenario('combo-stacked')
  const chart = page.locator('c2-bar-chart')
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--c2-chart__surface--color', 'rgb(255, 255, 0)')
    window.dispatchEvent(new CustomEvent('c2n-theme-change'))
  })
  // Pixels of the outline in each column of the plot, on average.
  const outlined = () =>
    chart.evaluate((element) => {
      const canvas = element.shadowRoot!.querySelector('canvas')!
      const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let yellow = 0
      for (let at = 0; at < width * height * 4; at += 4) if (data[at] > 215 && data[at + 1] > 215 && data[at + 2] < 40) yellow += 1
      return yellow / width
    })
  await expect.poll(outlined).toBeGreaterThan(1)
  await chart.evaluate((element: Chart) => element.setSeriesVisible(2, false))
  await expect.poll(outlined).toBe(0)
})
