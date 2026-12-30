/**
 * The rows of a bar chart as it reads them. A bar has a place of its own, so a row without a date or a number gets one that no
 * other row stands on, and keeps it when points come. Apart from the reader of every chart, which would ship it with each.
 */
import { getFieldValue } from '@c2n/core/data-helper.js'
import { ChartFrameBuilder, placeGaps, type ReadRows } from './chart-data.js'
import type { ChartFrame } from './chart-types.js'

/**
 * Puts the rows without a position past the last of the others, where those of one name share a place, as the rows of a date
 * do. Rows in order keep the ones between two others where they are, and a word beside the lowest one, such as "Under 18"
 * before 18.
 */
function placeNamed(values: (number | null)[], gaps: number[], nameOf: (row: number) => string, only: number): void {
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
  const staying = new Set(gaps.filter(stays))
  const moved = gaps.filter((gap) => !staying.has(gap))
  // First, while only the rows that hold an x have one to stand beside. Neighbours of one name share a place too.
  const repeats = (row: number) => staying.has(row) && staying.has(row - 1) && nameOf(row) === nameOf(row - 1)
  const own = [...values.keys()].filter((row) => !repeats(row))
  const placed = own.map((row) => values[row])
  placeGaps(
    placed,
    [...own.keys()].filter((index) => staying.has(own[index])),
    only,
  )
  own.forEach((row, index) => (values[row] = placed[index]))
  for (const row of staying) if (repeats(row)) values[row] = values[row - 1]
  const places = new Map<string, number>()
  for (const gap of moved) {
    const name = nameOf(gap)
    const place = places.get(name) ?? places.size + 1
    places.set(name, place)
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

/** Leaves only these rows of a frame, which are in order. */
function keepRows(frame: ChartFrame, rows: number[]): void {
  const { labels, unplaced } = frame
  for (const column of [frame.x, ...frame.columns, ...Object.values(frame.extras ?? {})]) rows.forEach((row, at) => (column[at] = column[row] as number))
  if (labels) frame.labels = rows.filter((row) => row < labels.length).map((row) => labels[row])
  if (unplaced) {
    delete frame.unplaced
    // Its holes are the rows with a place of their own.
    rows.forEach((row, at) => {
      if (unplaced[row] !== undefined) (frame.unplaced ??= [])[at] = unplaced[row]
    })
  }
  frame.length = rows.length
}

/** True when the first row is the oldest of so many that go by their x, and the only one of its date, the point that comes included. */
function goesAlone(frame: ChartFrame, inOrder: number, x: number): boolean {
  const first = Number(frame.x[0])
  for (let row = 1; row < frame.length; row += 1) {
    const at = Number(frame.x[row])
    if (at === first || (row < inOrder && at < first)) return false
  }
  return x !== first && !(frame.length < inOrder && x < first)
}

export class BarFrameBuilder extends ChartFrameBuilder {
  /** Among the numbers of the bands a word has no place either, nor has an invalid `Date`. */
  protected override isMissing(_x: unknown, at: number | null): boolean {
    return at === null || Number.isNaN(at)
  }

  protected override placeRows(xs: (number | null)[], gaps: number[], { rows, labels, context }: ReadRows): string[] | undefined {
    const unplaced: string[] = []
    for (const gap of gaps) {
      xs[gap] = null
      const x = getFieldValue(rows[gap], context.xField)
      unplaced[gap] = typeof x === 'string' ? x.trim() : ''
    }
    placeNamed(xs, gaps, (row) => labels[row] || unplaced[row], context.bandStep ?? 1)
    // Rows of words alone are categories, by their index.
    return gaps.length < xs.length ? unplaced : undefined
  }

  /** How many rows of a frame were given, and not appended: the first ones. */
  readonly #given = new WeakMap<ChartFrame, number>()

  /** The dates of a frame that had several names when rows went. */
  readonly #several = new WeakMap<ChartFrame, Set<number>>()

  /** Whether x is a date. A number that is lower than the others may be a count that starts again, a date only comes late. */
  dated = false

  override push(frame: ChartFrame, x: number, values: readonly (number | null)[], maxPoints: number): void {
    if (frame.unplaced) makeWay(frame, x)
    const given = this.#given.get(frame) ?? frame.length
    this.#given.set(frame, given)
    const full = maxPoints > 0 && frame.length >= maxPoints
    if (!full) return super.push(frame, x, values, 0)
    // As in most live charts, at each point.
    if (!frame.unplaced && frame.length === maxPoints && goesAlone(frame, this.dated ? maxPoints + 1 : given, x)) {
      this.#given.set(frame, Math.max(0, given - 1))
      return super.push(frame, x, values, maxPoints)
    }

    super.push(frame, x, values, 0)
    // A date goes with all its rows, wherever they are: what is left of them would be drawn as their sum.
    const counts = new Map<number, number>()
    const dates = new Set<number>()
    let [newestGiven, known] = [-Infinity, 0]
    for (let row = 0; row < frame.length; row += 1) {
      const at = Number(frame.x[row])
      counts.set(at, (counts.get(at) ?? 0) + 1)
      if (row < given) known = counts.size
      if (frame.unplaced?.[row] !== undefined) continue
      dates.add(at)
      if (row < given) newestGiven = Math.max(newestGiven, at)
    }
    // The oldest of the rows that were given, in any order, then those without a date, and then the points: as they came, for a
    // count may start again, or by their date.
    const order = [...counts.keys()]
    const ageOf = (at: number) => (dates.has(at) ? at : newestGiven)
    const byAge = order.slice(0, this.dated ? undefined : known)
    // Nothing is left of two ages without an end, as of two that are one.
    byAge.sort((a, b) => ageOf(a) - ageOf(b) || Number(dates.has(b)) - Number(dates.has(a)))
    const gone = new Set<number>()
    let left = frame.length
    for (const at of new Set([...byAge, ...order])) {
      if (left <= maxPoints) break
      // One date always stays: the rows without a date have their place by it.
      if (dates.size === 1 && dates.has(at)) continue
      gone.add(at)
      left -= counts.get(at) as number
      // A number that comes round again, such as an hour, starts its bar again.
      if (at === x && !this.dated) left += 1
      else dates.delete(at)
    }
    const again = this.dated ? -1 : frame.length - 1
    const rows = [...Array(frame.length).keys()].filter((row) => row === again || !gone.has(Number(frame.x[row])))
    // A date with more rows than that keeps its last ones.
    const kept = rows.slice(-maxPoints)
    const { labels, x: xs } = frame
    // A bar whose first rows went keeps its name, which was on one of them: points come without. Of several, none is known to be
    // its own.
    const several = this.#several.get(frame) ?? new Set()
    this.#several.set(frame, several)
    for (const heir of labels ? [kept[0], kept[kept.length - 1]] : []) {
      const names = new Set(labels?.filter((label, row) => label && xs[row] === xs[heir]))
      if (names.size > 1) several.add(Number(xs[heir]))
      if (labels && names.size === 1 && !several.has(Number(xs[heir]))) [labels[heir]] = names
    }
    keepRows(frame, kept)
    this.#given.set(frame, kept.filter((row) => row < given).length)
  }
}
