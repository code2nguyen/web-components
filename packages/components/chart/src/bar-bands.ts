/**
 * The rows of a bar chart as its bands. An engine wants one row per x, in order: it takes the distance between two rows for
 * the width of a band, and finds rows by halving. Rows may also come one per value, date after date or series after series.
 */
import { columnValue } from './chart-data.js'
import type { ChartFrame } from './chart-types.js'

/** The bars of one date or number that has several names, or stands beside one that does. */
export interface BarGroup {
  x: number
  /** What its rows hold instead of an x, when they have none. */
  held?: string
  /** Its first band, and the one after its last. */
  from: number
  to: number
  /** The place in the middle of its bars. */
  middle: number
}

/** The bands of a chart where a date has several names: each has its own bars, in groups. */
export interface NamedBands {
  /** The rows of each band. */
  rows: number[][]
  /** Where each band stands: they are at even distances. */
  places: number[]
  /** The name of each band, `undefined` for rows without one. */
  names: (string | undefined)[]
  groups: BarGroup[]
  /** The band a row is in, and the group of a band. */
  bandOf: number[]
  groupOf: BarGroup[]
  /** Whether every x would be a day, when it is a date. */
  days: boolean
}

export interface BarBands {
  /**
   * `[xs, ys…]`, one row per band. Several values of a series in one band are added up; a line over the bars takes the last.
   * With `named`, places instead of xs.
   */
  view: [number[], ...(number | null)[][]]
  /** The row of the frame that holds a series' value in a band, the first of several (the last for a line), or the band's first one when none does. */
  rowOf(seriesIndex: number, band: number): number
  /** The x of each band. */
  xs: number[]
  /** Set when an x has several names. */
  named?: NamedBands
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

/** Whether these rows have several names. */
export function differ(rows: number[], labels: string[]): boolean {
  let name: string | undefined
  return rows.some((row) => labels[row] && labels[row] !== (name ??= labels[row]))
}

/**
 * The bands of rows that share an x or are out of order, or `undefined` when an engine can read them as they are. Columns
 * with a hole in their x stay as they are too. Rows under several names at one x are no sum: each name has its own bars, and
 * then all bars stand at even distances. `keep` says that they do so already, and `nameBands` is what does it: `'names'`
 * is the answer as long as it is not loaded. `isLine` tells the series drawn as a line over the bars: a target or a rate is
 * no amount to add up, so the last value of a band is its value.
 */
export function barBands(
  frame: ChartFrame,
  isLine: (seriesIndex: number) => boolean = () => false,
  keep = false,
  nameBands?: (frame: ChartFrame, bands: number[][]) => NamedBands,
): BarBands | 'names' | undefined {
  const { x, columns, length, labels, unplaced } = frame
  let ordered = !keep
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

  let xs = [...rowsByX.keys()].sort((a, b) => a - b)
  let bands = xs.map((at) => rowsByX.get(at) as number[])
  let named: NamedBands | undefined
  if (labels && (keep || bands.some((rows) => unplaced?.[rows[0]] === undefined && differ(rows, labels)))) {
    if (!nameBands) return 'names'
    named = nameBands(frame, bands)
    bands = named.rows
    xs = bands.map((rows) => Number(x[rows[0]]))
  }

  const ys: (number | null)[][] = []
  const rowsBySeries: number[][] = []
  for (const [seriesIndex, column] of columns.entries()) {
    const values: (number | null)[] = []
    const from: number[] = []
    for (const rows of bands) {
      const all = rows.filter((row) => columnValue(column, row) !== null)
      const held = isLine(seriesIndex) ? all.slice(-1) : all
      from.push(held[0] ?? rows[0])
      values.push(held.length ? total(held.map((row) => columnValue(column, row) as number)) : null)
    }
    ys.push(values)
    rowsBySeries.push(from)
  }
  const rowOf = (seriesIndex: number, band: number) => rowsBySeries[seriesIndex]?.[band] ?? bands[band]?.[0] ?? band
  return { view: [named?.places ?? xs, ...ys], rowOf, xs, named }
}
