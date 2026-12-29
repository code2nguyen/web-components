/**
 * Number scales: nice ranges, tick steps and tick positions.
 *
 * Shared by both fronts of the engine (the cartesian plot and the scene), and pure: nothing here touches the DOM.
 */

/** How one end of a range is chosen. `soft` is a bound the range snaps to under `mode`; `hard` is never crossed. */
export interface RangePart {
  /** Share of the range added past the data. */
  pad?: number
  soft?: number | null
  /** When `soft` applies: `0` never, `1` always, `2` when the padded end stays inside it, `3` when the padded end crosses it. */
  mode?: 0 | 1 | 2 | 3
  hard?: number | null
}

export interface RangeConfig {
  min: RangePart
  max: RangePart
}

/** Drops the float noise a multiplication leaves behind (`0.1 * 3`), without moving the value. */
export function clean(value: number, digits = 12): number {
  return Number.isFinite(value) && value !== 0 ? Number(value.toPrecision(digits)) : value
}

/** The multiple of `step` at or below (`Math.floor`) or above (`Math.ceil`) `value`. A power of ten under 1 divides exactly, where multiplying drifts. */
function snap(value: number, step: number, round: (value: number) => number): number {
  const inverse = Math.round(1 / step)
  return step < 1 && inverse > 0 ? round(clean(value * inverse, 14)) / inverse : round(clean(value / step, 14)) * step
}

/**
 * A range padded and rounded outwards to a tenth of its own magnitude, so an axis starts and ends on short numbers and a
 * small change of the data does not move it. `extra` lets zero hold an end the padding would push across it.
 */
export function rangeNum(low: number, high: number, pad: number | RangeConfig, extra = false): [number, number] {
  const part: RangePart = typeof pad === 'number' ? { pad, soft: extra ? 0 : null, mode: extra ? 3 : 0 } : {}
  const config = typeof pad === 'number' ? { min: part, max: part } : pad
  const largest = Math.max(Math.abs(low), Math.abs(high))
  let delta = high - low
  let [padLow, padHigh] = [config.min.pad ?? 0, config.max.pad ?? 0]
  // Equal values, or a difference too small beside them to be more than float noise.
  if (delta < 1e-24 || Math.abs(Math.log10(largest) - Math.log10(delta)) > 10) {
    delta = 0
    if (low === 0 || high === 0) {
      delta = 1e-24
      if (config.min.mode === 2 && config.min.soft != null) padLow = 0
      if (config.max.mode === 2 && config.max.soft != null) padHigh = 0
    }
  }
  const span = delta || largest || 1000
  const step = 10 ** Math.floor(Math.log10(span)) / 10
  const end = (value: number, padding: number, side: RangePart, direction: 1 | -1) => {
    const room = span * (delta === 0 ? (value === 0 ? 0.1 : 1) : padding)
    const padded = snap(value + direction * room, step, direction > 0 ? Math.ceil : Math.floor)
    const { soft, mode = 0, hard } = side
    // `beyond` is how far a number lies outwards of the soft bound.
    const beyond = (number: number) => (soft == null ? 0 : (number - soft) * direction)
    const holds = soft != null && beyond(value) <= 0 && (mode === 1 || (mode === 3 && beyond(padded) >= 0) || (mode === 2 && beyond(padded) <= 0))
    const chosen = !holds ? padded : beyond(padded) > 0 ? soft : direction > 0 ? Math.max(soft, padded) : Math.min(soft, padded)
    return hard == null ? chosen : direction > 0 ? Math.min(hard, chosen) : Math.max(hard, chosen)
  }
  const [min, max] = [end(low, padLow, config.min, -1), end(high, padHigh, config.max, 1)]
  return min === 0 && max === 0 ? [0, 100] : [min, max]
}

const MULTIPLES = [1, 2, 2.5, 5]
/** Every round step from `1e-32` to `5e31`, ascending. */
const STEPS: readonly number[] = Array.from({ length: 64 }, (_, exponent) => MULTIPLES.map((multiple) => Number(`${multiple}e${exponent - 32}`))).flat()

/**
 * The smallest step whose ticks are at least `minSpace` pixels apart over `size` pixels, and the space it gives. `[0, 0]`
 * when none fits.
 */
export function findStep(min: number, max: number, size: number, minSpace: number, steps: readonly number[] = STEPS): [step: number, space: number] {
  const span = max - min
  if (!(span > 0) || !(size > 0)) return [0, 0]
  // A step finer than a double can tell apart at this magnitude would draw the same tick twice.
  const floor = Math.max(Math.abs(min), Math.abs(max)) * 1e-15
  for (const step of steps) {
    const space = (size * step) / span
    if (space >= minSpace && step > floor) return [step, space]
  }
  return [0, 0]
}

/** How many steps there are in a value, brought to a whole number by `whole` unless it is one already but for float noise. */
export function stepsIn(value: number, step: number, whole: (steps: number) => number): number {
  const [steps, near] = [value / step, Math.round(value / step)]
  return Math.abs(steps - near) <= Math.max(1e-9, Math.abs(steps) * 1e-15) ? near : whole(steps)
}

/** `index * step` without the float noise: `0.3` for three times `0.1`, and every digit of a time in milliseconds. */
export function multiple(index: number, step: number): number {
  const value = index * step
  if (Number.isInteger(step) && Number.isSafeInteger(value)) return value + 0
  // As many digits as the step can change, and a few of its own.
  const past = value ? Math.floor(Math.log10(Math.abs(value))) - Math.floor(Math.log10(step)) : 0
  return clean(value, Math.min(15, Math.max(0, past) + 12)) + 0
}

/** The multiples of `step` inside `[min, max]`. */
export function ticks(min: number, max: number, step: number): number[] {
  if (!(step > 0) || !Number.isFinite(min) || !Number.isFinite(max)) return []
  const found: number[] = []
  const last = stepsIn(max, step, Math.floor)
  for (let index = stepsIn(min, step, Math.ceil); index <= last && found.length < 1000; index += 1) found.push(multiple(index, step))
  return found
}

/** A round step that cuts `span` into about `count` parts: 1, 2, 3 or 5 times a power of ten, as wall charts have it. */
export function niceStep(span: number, count: number): number {
  const rough = span / count
  if (!(rough > 0) || !Number.isFinite(rough)) return 0
  const power = 10 ** Math.floor(Math.log10(rough))
  const share = rough / power
  return clean((share < 1.5 ? 1 : share < 2.5 ? 2 : share < 4 ? 3 : share < 7 ? 5 : 10) * power)
}

/** The index in the ascending `values` nearest to `value`, between `low` and `high`. */
export function closestIndex(value: number, values: ArrayLike<number>, low = 0, high = values.length - 1): number {
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (values[middle] < value) low = middle
    else high = middle
  }
  return value - values[low] <= values[high] - value ? low : high
}
