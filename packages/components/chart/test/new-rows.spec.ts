import { test, expect } from './fixture'

/** What the charts here are asked for. */
interface Subject extends HTMLElement {
  data: unknown
  updateData(rows: unknown): void
}
/** A chart fed point by point. */
interface Live extends Subject {
  appendPoint(x: number, values: number[]): void
  buildContext(): unknown
  buildOptions(context: unknown): { yAxis: { data: string[] }[] }
  adapter: { setOptions(options: unknown, mode: string): void }
}
type Row = readonly [name: string, first: number, second: number]

// A chart that shows the first rows and is given each of the next ones in turn.
const START: Row[] = [
  ['p', 30, 12],
  ['q', 20, 18],
  ['r', 25, 9],
]
const NEXT: [string, Row[]][] = [
  ['a larger value', [['p', 60, 12], ...START.slice(1)]],
  ['more rows', [['p', 60, 12], ...START.slice(1), ['s', 44, 30], ['t', 12, 21]]],
  ['other names, as many', ['v', 'w', 'x', 'y', 'z'].map((name, index) => [name, 60 - index * 9, 12 + index * 4])],
  [
    'fewer rows, much smaller',
    [
      ['p', 0.7, 0.3],
      ['q', 0.5, 0.2],
      ['r', 0.6, 0.5],
    ],
  ],
]

const named = (rows: Row[]) => rows.map(([name, first, second]) => ({ name, first, second }))
const grouped = (rows: Row[]) => named(rows).map((row, index) => ({ ...row, group: index % 2 ? 'A' : 'B' }))
const flows = (rows: Row[]) => rows.map(([target, value]) => ({ source: 'all', target, value }))
const byName = { 'label-field': 'name' }
/** By the name of the element, with what sets a second case of it apart after a space. */
const charts: Record<string, [attributes: Record<string, string>, data: (rows: Row[]) => unknown, series: string[]]> = {
  line: [byName, named, ['first', 'second']],
  area: [byName, named, ['first', 'second']],
  bar: [byName, named, ['first', 'second']],
  butterfly: [byName, named, ['first', 'second']],
  radar: [byName, named, ['first', 'second']],
  pie: [byName, named, ['first']],
  pyramid: [byName, named, ['first']],
  'radial-bar': [byName, named, ['first']],
  waterfall: [byName, named, ['first']],
  gauge: [byName, (rows) => named(rows).slice(0, 1), ['first']],
  bullet: [byName, named, ['first']],
  treemap: [{ ...byName, 'group-field': 'group' }, grouped, ['first']],
  sunburst: [
    byName,
    (rows) => [
      { name: 'A', children: named(rows) },
      { name: 'B', first: 25 },
    ],
    ['first'],
  ],
  heatmap: [{ 'x-field': 'name', 'y-field': 'group', 'value-field': 'first' }, grouped, []],
  scatter: [{ 'x-field': 'second' }, named, ['first']],
  'scatter by-name': [{ ...byName, 'x-type': 'category' }, named, ['first']],
  sparkline: [{}, (rows) => rows.map(([, value]) => value), []],
  bubble: [{ 'x-field': 'first', 'y-field': 'second', 'size-field': 'first' }, named, []],
  candlestick: [
    byName,
    (rows) => rows.map(([name, first, second]) => ({ name, open: first, close: first + second / 4, low: first * 0.9, high: first + second })),
    [],
  ],
  boxplot: [byName, (rows) => rows.map(([name, a, b]) => ({ name, first: [a, a + b, a + 2 * b, a * 0.9, a * 1.1] })), ['first']],
  histogram: [{}, (rows) => rows.flatMap(([, a, b]) => [a, b, a + b, a * 1.1]), []],
  sankey: [{}, flows, []],
  chord: [{}, flows, []],
  overlap: [
    {},
    ([a, b]) => [
      { sets: ['a'], size: a![1] },
      { sets: ['b'], size: b![1] },
      { sets: ['a', 'b'], size: b![2] / 4 },
    ],
    [],
  ],
}

for (const [name, [attributes, make, series]] of Object.entries(charts))
  test(`${name}: new rows are drawn as a new chart draws them`, async ({ page, scenario }) => {
    await scenario('family')
    const result = await page.evaluate(
      async ({ tag, attributes, series, start, next }) => {
        // The page of the scenarios does not load every chart.
        await import(/* @vite-ignore */ `/packages/components/chart/src/${tag.slice(3)}.ts`)
        const main = document.querySelector('main')!
        main.replaceChildren()
        const frames = async (count: number) => {
          for (let frame = 0; frame < count; frame++) await new Promise(requestAnimationFrame)
        }
        const build = async (data: unknown) => {
          const chart = document.createElement(tag) as Subject
          for (const [name, value] of Object.entries({ animation: 'none', ...attributes })) chart.setAttribute(name, value)
          for (const field of series) {
            const child = document.createElement('c2-chart-series')
            child.setAttribute('field', field)
            chart.append(child)
          }
          chart.data = data
          const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
          main.append(chart)
          await ready
          return chart
        }
        const pixels = (chart: Element) =>
          [...chart.shadowRoot!.querySelectorAll('canvas')].map((canvas) => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height))
        /** How many pixels are clearly not the same. */
        const compare = (chart: Element, other: Element) => {
          const [ours, theirs] = [pixels(chart), pixels(other)]
          if (!ours.length || ours.length !== theirs.length) return -1
          let count = 0
          for (const [index, { data, width, height }] of ours.entries()) {
            const wanted = theirs[index]!
            if (width !== wanted.width || height !== wanted.height) return -2
            for (let at = 0; at < data.length; at += 4)
              if (Math.abs(data[at]! - wanted.data[at]!) + Math.abs(data[at + 1]! - wanted.data[at + 1]!) + Math.abs(data[at + 2]! - wanted.data[at + 2]!) > 90)
                count++
          }
          return count
        }
        const differences: Record<string, number> = {}
        for (const way of ['data', 'updateData'] as const) {
          const chart = await build(start)
          await frames(4)
          for (const [change, data] of next) {
            if (way === 'data') chart.data = data
            else chart.updateData(data)
            const fresh = await build(data)
            // ECharts draws in a frame of its own, and a treemap fits its names once it is laid out.
            let difference = 0
            for (let tries = 0; tries < 20; tries++) {
              await frames(4)
              difference = compare(chart, fresh)
              if (difference >= 0 && difference < 60) break
            }
            if (difference < 0 || difference >= 60) differences[`${way}: ${change}`] = difference
            fresh.remove()
          }
          chart.remove()
        }
        return differences
      },
      {
        tag: name === 'sparkline' ? 'c2-sparkline' : `c2-${name.split(' ')[0]}-chart`,
        attributes,
        series,
        start: make(START),
        next: NEXT.map(([change, rows]) => [change, make(rows)] as const),
      },
    )
    expect(result, 'pixels that differ from a new chart').toEqual({})
  })

test('points added one by one leave the names of a scatter chart where they are', async ({ page, scenario }) => {
  await scenario('family')
  const sent = await page.evaluate(async () => {
    const chart = document.createElement('c2-scatter-chart') as unknown as Live
    const rows = (names: string[]) => names.map((name, index) => ({ name, first: 10 + index * 10 }))
    Object.assign(chart, { animation: 'none', xType: 'category', labelField: 'name', maxPoints: 3, series: [{ field: 'first' }] })
    chart.data = rows(['a', 'b', 'c'])
    document.querySelector('main')!.append(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    let count = 0
    const { setOptions } = chart.adapter
    chart.adapter.setOptions = (...all) => {
      count += 1
      setOptions(...all)
    }
    for (const x of [3, 4, 5]) chart.appendPoint(x, [20])
    const added = count
    // Rows that come with names bring them along again.
    chart.data = rows(['d', 'e', 'f'])
    await new Promise((resolve) => setTimeout(resolve))
    return [added, count]
  })
  expect(sent).toEqual([0, 1])
})

test('a live butterfly chart keeps its bars on show, each beside its own name', async ({ page, scenario }) => {
  await scenario('family')
  const seen = await page.evaluate(async () => {
    const chart = document.createElement('c2-butterfly-chart') as unknown as Live
    Object.assign(chart, { animation: 'none', labelField: 'name', maxPoints: 3, series: [{ field: 'first' }, { field: 'second' }] })
    chart.data = ['a', 'b', 'c'].map((name) => ({ name, first: 30, second: 20 }))
    document.querySelector('main')!.append(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    /** The share of the plot that is a bar, in percent. */
    const bars = () => {
      const canvas = chart.shadowRoot!.querySelector('canvas')!
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let at = 0; at < data.length; at += 4)
        if (Math.max(data[at]!, data[at + 1]!, data[at + 2]!) - Math.min(data[at]!, data[at + 1]!, data[at + 2]!) > 60) count++
      return Math.round((400 * count) / data.length)
    }
    const drawn = () => new Promise((resolve) => setTimeout(resolve, 300))
    await drawn()
    const before = bars()
    const names: string[][] = []
    const shares: number[] = []
    for (const x of [3, 4, 5]) {
      chart.appendPoint(x, [30, 20])
      await drawn()
      names.push(chart.buildOptions(chart.buildContext()).yAxis[0]!.data)
      shares.push(bars() - before)
    }
    return { names, shares }
  })
  expect(seen).toEqual({
    names: [
      ['b', 'c', ''],
      ['c', '', ''],
      ['', '', ''],
    ],
    shares: [0, 0, 0],
  })
})

test('a candlestick chart writes its dates once x-type says they are dates', async ({ page, scenario }) => {
  await scenario('family')
  const labels = await page.evaluate(async () => {
    const chart = document.createElement('c2-candlestick-chart') as unknown as HTMLElement & {
      data: unknown
      xType: string
      locale: string
      updateComplete: Promise<boolean>
      buildContext(): unknown
      buildOptions(context: unknown): { xAxis: { data: string[] } }
    }
    chart.locale = 'en'
    const column = (...values: number[]) => new Float64Array(values)
    // Rows an application packed itself are drawn from as they are.
    chart.data = { x: column(1.735e12, 1.7351e12), columns: [column(1, 2), column(2, 3), column(0, 1), column(3, 4)], length: 2, capacity: 2, revision: 0 }
    document.querySelector('main')!.append(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    const names = () => chart.buildOptions(chart.buildContext()).xAxis.data[0]
    const before = names()
    chart.xType = 'time'
    await chart.updateComplete
    return [before, names()]
  })
  expect(labels[0]).toBe('1,735,000,000,000')
  expect(labels[1]).toContain('2024')
})
