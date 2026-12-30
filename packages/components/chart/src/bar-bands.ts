/**
 * The rows of a bar chart as its bands. An engine wants one row per x, in order: it takes the distance between two rows for
 * the width of a band, and finds rows by halving. Rows may also come one per value, date after date or series after series.
 */
import { columnValue } from './chart-data.js'
import type { ChartFrame } from './chart-types.js'

export interface BarBands {
  /** `[xs, ys…]`, one row per band. */
  view: unknown[]
  /** The row of the frame that holds a series' value in a band, or the band's first one when none does. */
  rowOf(seriesIndex: number, band: number): number
}

/**
 * The bands of rows that share an x or are out of order, or `undefined` when an engine can read them as they are. Two values
 * of one series at one x make no band: which to draw, or their sum, is the app's to say. Such rows stay as they are, and so
 * do columns with a hole in their x.
 */
export function barBands(frame: ChartFrame): BarBands | undefined {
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
  for (const column of columns) {
    const values: (number | null)[] = []
    const from: number[] = []
    for (const rows of bands) {
      const held = rows.filter((row) => columnValue(column, row) !== null)
      if (held.length > 1) return undefined
      from.push(held[0] ?? rows[0])
      values.push(held.length ? columnValue(column, held[0]) : null)
    }
    ys.push(values)
    rowsBySeries.push(from)
  }
  return { view: [xs, ...ys], rowOf: (seriesIndex, band) => rowsBySeries[seriesIndex]?.[band] ?? bands[band]?.[0] ?? band }
}
