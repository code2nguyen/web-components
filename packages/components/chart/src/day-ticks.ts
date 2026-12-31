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

/** Hours of the clock on the wall, about `apart` milliseconds or more from each other: midnight is always among them. */
export function hourTicks(min: number, max: number, apart: number): number[] {
  const from = new Date(min)
  const step = stepOf([1, 2, 3, 6, 12, 24], (apart / DAY) * 24)
  const at = (hour: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate(), hour).getTime()
  const found: number[] = []
  for (let hour = 0; at(hour) <= max; hour += step) {
    if (at(hour) < min) continue
    // The hour that a change of the clock skips is the next one, and too close to the one after it, which makes way unless it is midnight.
    if (at(hour) - found[found.length - 1] < apart) {
      if (hour % 24) continue
      found.pop()
    }
    found.push(at(hour))
  }
  return found
}
