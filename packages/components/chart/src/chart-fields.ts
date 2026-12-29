/** How the charts tell what their rows hold. Not a package entry: these are internal. */
import type { ChartRow } from './chart-types.js'

/** Nothing was given: `null` or `undefined`. */
export const isGap = (value: unknown): value is null | undefined => value === null || value === undefined

/** The first entry there is, which tells the shape of the data: a list may start with a gap. `undefined` when all are gaps. */
export function firstEntry(rows: readonly unknown[]): unknown {
  return isGap(rows[0]) ? rows.find((entry) => !isGap(entry)) : rows[0]
}

/**
 * The fields of the first row that has a number, except the `reserved` ones: plotting the x field as a series is the bug
 * this guards against. With `every`, a field empty in that row counts when its first value further down is a number.
 */
export function inferFields(
  rows: readonly unknown[],
  reserved: readonly unknown[],
  every = false,
  isMeasure = (value: unknown): boolean => typeof value === 'number',
): string[] {
  const entries = rows as readonly (ChartRow | null | undefined)[]
  const fields = (row: ChartRow | null | undefined) => Object.keys(row ?? {}).filter((key) => !reserved.includes(key))
  const row = entries.find((entry) => fields(entry).some((key) => isMeasure(entry![key])))
  const value = (key: string) => (every && isGap(row![key]) ? entries.find((entry) => !isGap(entry?.[key]))?.[key] : row![key])
  return fields(row).filter((key) => isMeasure(value(key)))
}

/** `stats.cpu` -> `Cpu`, `unit_price` -> `Unit price`: a readable label for an inferred field. */
export function humanize(field: string): string {
  const last = field.split('.').pop() ?? field
  const spaced = last.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}
