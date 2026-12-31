// Where the date axis of a line or area chart has its ticks. Not a package entry: these are internal.

export const DAY = 86_400_000
export const YEAR = 365 * DAY

/** The least time from one start to the next, and how many of them may lie between two ticks. */
const UNITS: [size: number, steps: number[]][] = [
  [DAY, [1, 2, 4, 7, 14]],
  [28 * DAY, [1, 2, 3, 6]],
  [YEAR, [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]],
]

/** The smallest of `steps` that is no smaller than `wanted`, or the last. */
const stepOf = (steps: number[], wanted: number) => steps.find((step) => step >= wanted) ?? steps[steps.length - 1]

/**
 * The starts of days inside a range, about `apart` milliseconds or more from each other: of every day, of some, of weeks, months
 * or years. They are midnights in UTC with `utc`, else those of the reader. `months` leaves out what is shorter than one.
 * A range has one at least: its own start, when it holds no start of a day.
 */
export function dayTicks(min: number, max: number, apart: number, utc = false, months = false): number[] {
  const from = new Date(min)
  const [year, month, day] = utc ? [from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()] : [from.getFullYear(), from.getMonth(), from.getDate()]
  const startOf = (monthOf: number, dayOf: number) => (utc ? Date.UTC(year, monthOf, dayOf) : new Date(year, monthOf, dayOf).getTime())
  /** The start of a day, month or year, counted from the one that `min` is in. */
  const starts = [(count: number) => startOf(month, day + count), (count: number) => startOf(month + count, 1), (count: number) => startOf(count * 12, 1)]
  const every = (unit: number, first: number, step: number) => {
    const found: number[] = []
    for (let count = first; starts[unit](count) <= max; count += step) if (starts[unit](count) >= min) found.push(starts[unit](count))
    return found
  }
  const least = months ? 1 : 0
  const fitting = UNITS.findIndex(([size, steps], unit) => unit >= least && apart <= steps[steps.length - 1] * size)
  const unit = fitting < 0 ? 2 : fitting
  const [size, steps] = UNITS[unit]
  const step = stepOf(steps, apart / size)
  // By their number, and not from the start of the range: the same days are marked when it moves. Weeks start on a Monday, as
  // 5 January 1970 was.
  const number = [Date.UTC(year, month, day) / DAY - 4, year * 12 + month, year][unit]
  let found = every(unit, -(((number % step) + step) % step), step)
  // Where the range is short for its room these may all be outside: then from the first day, month or year there is.
  for (let other = unit; found.length < 2 && other >= least; other -= 1) {
    const own = every(other, starts[other](0) < min ? 1 : 0, Math.ceil(apart / UNITS[other][0]))
    if (own.length > found.length) found = own
  }
  return found.length || !(min <= max) || Number.isNaN(day) ? found : [min]
}

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
/** The round times of a clock: each but the longest is a part of an hour or of a day. */
const CLOCK = [
  ...[1, 2, 5, 10, 20, 50, 100, 200, 500],
  ...[1, 2, 5, 10, 15, 30].map((seconds) => seconds * SECOND),
  ...[1, 2, 5, 10, 15, 30].map((minutes) => minutes * MINUTE),
  ...[1, 2, 3, 6, 12, 24].map((hours) => hours * HOUR),
]

/**
 * Round times of the reader's clock inside a range, `apart` milliseconds or more from each other: 6:00 and 12:00, or 9:05 and
 * 9:10, all of them whole multiples of `least`, one of the times of `CLOCK`. Midnight is always among them, and they are counted from
 * there, not from the start of the range: a range that moves on keeps those it still holds.
 */
export function clockTicks(min: number, max: number, apart: number, least = 1): number[] {
  const span = max - min
  const round = stepOf(CLOCK, Math.max(apart, least))
  let [step, each] = [round, 1]
  // Too short for two of these at any time: every so many of a less round one, about as far apart as they have to be.
  if (round > span / 2) {
    const most = Math.min(span, Math.max(span / 2, apart * 1.25))
    const usable = CLOCK.filter((time) => time >= least && time <= round).reverse()
    const other = usable.find((time) => Math.ceil(apart / time) * time <= most)
    step = other ?? usable.find((time) => time <= span) ?? least
    each = other ? Math.ceil(apart / other) : 1
  }
  const from = new Date(min)
  const at = (day: number, hour = 0) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + day, hour).getTime()
  const found: number[] = []
  for (let day = 0; at(day) <= max; day += 1) {
    const [midnight, next] = [at(day), at(day + 1)]
    // Hours are those on the wall, on both sides of a change of the clock.
    const time = (count: number) => (step < HOUR ? midnight + count * each * step : at(day, (count * each * step) / HOUR))
    for (let count = step < HOUR ? Math.max(0, Math.ceil((min - midnight) / (each * step))) : 0; time(count) <= max && time(count) < next; count += 1) {
      if (time(count) < min) continue
      // The hour that a change skips is the next one, and may be too close to the one after it, as the last may be to midnight.
      if (time(count) - found[found.length - 1] < apart) {
        if (count) continue
        found.pop()
      }
      found.push(time(count))
    }
  }
  return found
}
