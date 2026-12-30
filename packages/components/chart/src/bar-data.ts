/**
 * The rows of a bar chart as it reads them. A bar has a place of its own, so a row without a date or a number gets one that no
 * other row stands on, and keeps it when points come. Apart from the reader of every chart, which would ship it with each.
 */
import { getFieldValue } from '@c2n/core/data-helper.js'
import { ChartFrameBuilder, columnValue, placeGaps, type ReadRows } from './chart-data.js'
import type { ChartColumn, ChartFrame } from './chart-types.js'

/**
 * Puts the rows without a position past the last of the others, where those of one name share a place, a value of each
 * series, as the rows of a date do. Rows in order keep the ones between two others where they are, and a word beside the
 * lowest one, such as "Under 18" before 18.
 */
function placeNamed(values: (number | null)[], gaps: number[], nameOf: (row: number) => string, columns: ChartColumn[], only: number): void {
  const known = values.filter((value) => value !== null)
  const inOrder = (direction: number) => known.every((value, index) => index === 0 || (value - known[index - 1]) * direction > 0)
  if (known.length === 0) return
  const ascending = inOrder(1)
  const descending = !ascending && inOrder(-1)
  const first = values.findIndex((value) => value !== null)
  const last = values.reduce<number>((found, value, index) => (value === null ? found : index), -1)
  const stays = (gap: number) => {
    if (gap > first && gap < last) return ascending || descending
    // Beside the lowest one, whichever way the rows go.
    return nameOf(gap) !== '' && (gap < first ? ascending : descending)
  }
  known.sort((a, b) => a - b)
  const step = known.reduce((least, value, index) => (index > 0 && value > known[index - 1] ? Math.min(least, value - known[index - 1]) : least), Infinity)
  const moved = gaps.filter((gap) => !stays(gap))
  // First, while only the rows that hold an x have one to stand beside.
  placeGaps(values, gaps.filter(stays), only)
  // How many places of a name hold a value of each series, and the places by name and number.
  const taken = new Map<string, number[]>()
  const places = new Map<string, number>()
  for (const gap of moved) {
    const name = nameOf(gap)
    const counts = taken.get(name) ?? columns.map(() => 0)
    taken.set(name, counts)
    let nth = 0
    const held = [...columns.keys()].filter((column) => columnValue(columns[column], gap) !== null)
    for (const column of held) nth = Math.max(nth, counts[column])
    for (const column of held) counts[column] = nth + 1
    const place = places.get(`${nth} ${name}`) ?? places.size + 1
    places.set(`${nth} ${name}`, place)
    values[gap] = known[known.length - 1] + place * (Number.isFinite(step) ? step : only)
  }
}

/**
 * Keeps the rows without a position out of the way of the x that comes, since they would be taken for a value of it, or make
 * every bar as narrow as the distance to it. Those past the last x stay past it, a word before the first stays before it, and
 * one that stands where a late point belongs goes past them all.
 */
function makeWay(frame: ChartFrame, x: number): void {
  const { unplaced = [] } = frame
  let below = -Infinity
  let above = Infinity
  let lowest = Infinity
  let highest = -Infinity
  for (let row = 0; row < frame.length; row += 1) {
    if (unplaced[row] !== undefined) continue
    const at = Number(frame.x[row])
    if (at === x) return
    if (at < x) below = Math.max(below, at)
    else above = Math.min(above, at)
    lowest = Math.min(lowest, at)
    highest = Math.max(highest, at)
  }
  if (lowest > highest) return

  const places = new Map<number, number>()
  unplaced.forEach((_, row) => places.set(Number(frame.x[row]), 0))
  const order = [...places.keys()].sort((a, b) => a - b)
  // A single x told no distance, so that of the first point that comes is the one between all of them.
  const near = Math.min(...order.map((place) => Math.abs(place - lowest)))
  const scale = lowest === highest ? Math.abs(x - lowest) / near : 1
  const spaced = order.map((place) => lowest + (place - lowest) * scale)
  const past = spaced.filter((place) => place > highest)
  let end = Math.max(highest, x, ...past.slice(-1))
  spaced.forEach((place, index) => {
    let at = place
    if (place > highest) {
      // As far apart as the points that come.
      if (x > highest) at = x + (past.indexOf(place) + 1) * Math.min(past[0] - highest, x - highest)
    } else if (place < lowest) {
      if (x < lowest) at = place + x - lowest
    } else if (place > below && place < above) at = end += Math.min(x - below, above - x)
    places.set(order[index], at)
  })
  unplaced.forEach((_, row) => (frame.x[row] = places.get(Number(frame.x[row])) as number))
}

export class BarFrameBuilder extends ChartFrameBuilder {
  /** Among the numbers of the bands a word has no place either, nor has an invalid `Date`. */
  protected override isMissing(_x: unknown, at: number | null): boolean {
    return at === null || Number.isNaN(at)
  }

  protected override placeRows(xs: (number | null)[], gaps: number[], { rows, labels, columns, context }: ReadRows): string[] | undefined {
    const unplaced: string[] = []
    for (const gap of gaps) {
      xs[gap] = null
      const x = getFieldValue(rows[gap], context.xField)
      unplaced[gap] = typeof x === 'string' ? x.trim() : ''
    }
    placeNamed(xs, gaps, (row) => labels[row] || unplaced[row], columns, context.bandStep ?? 1)
    // Rows of words alone are categories, by their index.
    return gaps.length < xs.length ? unplaced : undefined
  }

  override push(frame: ChartFrame, x: number, values: readonly (number | null)[], maxPoints: number): void {
    if (frame.unplaced) makeWay(frame, x)
    const rows = frame.length + 1
    super.push(frame, x, values, maxPoints)
    // The oldest rows went. The holes of the rest are skipped.
    if (frame.unplaced?.splice(0, rows - frame.length) && !frame.unplaced.some(() => true)) delete frame.unplaced
  }
}
