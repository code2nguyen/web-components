/**
 * The rows of a bar chart as its bands. An engine wants one row per x, in order: it takes the distance between two rows for
 * the width of a band, and finds rows by halving. Rows may also come one per value, date after date or series after series.
 */
import { columnValue } from './chart-data.js'
import type { ChartFrame } from './chart-types.js'

export interface BarBands {
  /** `[xs, ys…]`, one row per band. Several values of a series in one band are added up; a line over the bars takes the last. */
  view: [number[], ...(number | null)[][]]
  /** The row of the frame that holds a series' value in a band, the first of several (the last for a line), or the band's first one when none does. */
  rowOf(seriesIndex: number, band: number): number
}

/** How many decimals a number is written with: 2 for 0.25, 7 for 1e-7. */
function decimalsOf(value: number): number {
  const [digits, power = 0] = String(value).split('e')
  return Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(power))
}

/** The sum of numbers, to the decimals they have and without the noise of an addition: 0.3 for 0.1 and 0.2. */
function total(values: number[]): number {
  if (values.length === 1) return values[0]
  const sum = values.reduce((so, value) => so + value, 0)
  const decimals = values.reduce((most, value) => Math.max(most, decimalsOf(value)), 0)
  // Nothing left of a negative sum is 0, and not -0.
  return Number(sum.toFixed(Math.min(100, decimals))) + 0
}

/**
 * The bands of rows that share an x or are out of order, or `undefined` when an engine can read them as they are. Columns
 * with a hole in their x stay as they are too, and so do values of one series under two names at one x: they are no sum. `isLine` tells the series drawn as a line over the
 * bars: a target or a rate is no amount to add up, so the last value of a date is its value.
 */
export function barBands(frame: ChartFrame, isLine: (seriesIndex: number) => boolean = () => false): BarBands | undefined {
  const { x, columns, length } = frame
  let ordered = true
  for (let row = 1; ordered && row < length; row += 1) ordered = Number(x[row]) > Number(x[row - 1])
  // As nearly all rows are.
  if (ordered) return undefined

  const rowsByX = new Map<number, number[]>()
  for (let row = 0; row < length; row += 1) {
    const at = columnValue(x, row)
    if (at === null) return undefined
    const rows = rowsByX.get(at)
    if (rows) rows.push(row)
    else rowsByX.set(at, [row])
  }

  const xs = [...rowsByX.keys()].sort((a, b) => a - b)
  const bands = xs.map((at) => rowsByX.get(at) as number[])
  const ys: (number | null)[][] = []
  const rowsBySeries: number[][] = []
  for (const [seriesIndex, column] of columns.entries()) {
    const values: (number | null)[] = []
    const from: number[] = []
    for (const rows of bands) {
      const all = rows.filter((row) => columnValue(column, row) !== null)
      const held = isLine(seriesIndex) ? all.slice(-1) : all
      if (held.length > 1 && frame.labels && new Set(held.map((row) => frame.labels?.[row]).filter(Boolean)).size > 1) return undefined
      from.push(held[0] ?? rows[0])
      values.push(held.length ? total(held.map((row) => columnValue(column, row) as number)) : null)
    }
    ys.push(values)
    rowsBySeries.push(from)
  }
  return { view: [xs, ...ys], rowOf: (seriesIndex, band) => rowsBySeries[seriesIndex]?.[band] ?? bands[band]?.[0] ?? band }
}
