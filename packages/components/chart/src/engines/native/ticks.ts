/**
 * Where the ticks of a number scale stand. Apart from `scale.ts`, since the bar chart needs it on either engine, and would
 * bring the rest of that file with it.
 */

/** Drops the float noise a multiplication leaves behind (`0.1 * 3`), without moving the value. */
export function clean(value: number, digits = 12): number {
  return Number.isFinite(value) && value !== 0 ? Number(value.toPrecision(digits)) : value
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
