/**
 * What a chart's layout is handed and hands back. The options are the ones the elements already build (the ECharts
 * dialect, read a small part of), so every chart draws on either engine from the same code.
 */
import type { Datum, Mark, Sector } from './scene.js'
import type { TextDefaults, TextStyle } from './text.js'
import type { Grid } from './grid.js'

/** An option object, or a part of one. */
export type Options = Record<string, unknown>

/** One series as a layout sees it. */
export interface SeriesInput {
  index: number
  name: string
  option: Options
  data: readonly unknown[]
}

export interface Stage {
  readonly width: number
  readonly height: number
  readonly options: Options
  readonly text: TextDefaults
  /** The language of the dates an axis writes. */
  readonly locale?: string
  readonly palette: readonly string[]
  /** Slices and other named datums that are switched off. */
  readonly hiddenNames: ReadonlySet<string>
  /** The cartesian grids, in the order of the options. Empty for a chart without axes. */
  readonly grids: readonly Grid[]
  /** The map under the series, when there is one. */
  readonly ground?: Ground
  push(...marks: (Mark | null | undefined)[]): void
}

/** What a layout can say once its marks are pushed. */
export interface SeriesLayout {
  /** The marks that need the rest of this layout to be readable first. */
  finish?(): void
  /** Where one datum was drawn. */
  box?(dataIndex: number): { x: number; y: number; width?: number; height?: number } | null
  /** The keys that stay lit with a datum while the rest fades. `null`: nothing fades. */
  related?(datum: Datum): Iterable<string> | null
}

/** A map the marks are drawn on, with a view the reader can move. */
export interface Ground {
  /** Draws the ground. The series after it are placed with `toPixel`. */
  layout(stage: Stage): void
  toPixel(value: readonly number[]): [number, number] | null
  /** Zooms by `zoom` around `originX`, `originY`, or moves by `dx`, `dy`. `true` when the view changed. */
  roam(payload: Options): boolean
  /** Back to the whole map. */
  reset(): void
  readonly zoom: number
  readonly roams: { zoom: boolean; pan: boolean }
}

export type SeriesModule = (series: SeriesInput, stage: Stage) => SeriesLayout | void

// -------------------------------------------------------------------- reading ---

/** The object at a path of option names, or an empty one. */
export function at(options: Options | undefined, ...path: string[]): Options {
  let found: unknown = options
  for (const key of path) found = typeof found === 'object' && found !== null ? (found as Options)[key] : undefined
  return typeof found === 'object' && found !== null ? (found as Options) : {}
}

export const num = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)

/** A length: pixels, or a share of `whole` written `40%`. */
export function length(value: unknown, whole: number, fallback = 0): number {
  if (typeof value === 'string' && value.trim().endsWith('%')) return (parseFloat(value) / 100) * whole
  const parsed = typeof value === 'string' ? parseFloat(value) : value
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : fallback
}

/** A data value as a number: `'-'`, `null` and an empty text are missing, not zero. */
export const amount = (value: unknown): number => (value === null || value === undefined || value === '' || value === '-' ? NaN : Number(value))

export const list = <T = Options>(value: unknown): T[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]) as T[]

export const radians = (degrees: number): number => (degrees * Math.PI) / 180

/** An option's item or line style as a mark's. */
export function markStyle(style: Options): Mark['style'] {
  return {
    fill: (style.color ?? style.fill) as string | undefined,
    stroke: num(style.borderWidth, 0) > 0 ? (style.borderColor as string | undefined) : undefined,
    lineWidth: style.borderWidth as number | undefined,
    lineJoin: 'round',
    opacity: style.opacity as number | undefined,
    shadowBlur: style.shadowBlur as number | undefined,
    shadowColor: style.shadowColor as string | undefined,
  }
}

/** A text style with the names an option gives its colour and halo. */
export const labelStyle = (style: Options): TextStyle => style as TextStyle

/** The centre and radii of a round chart. */
export function circleOf(option: Options, stage: Stage, radius: [unknown, unknown]): { x: number; y: number; inner: number; outer: number } {
  const [cx, cy] = list<unknown>(option.center ?? ['50%', '50%'])
  const [inner, outer] = list<unknown>(option.radius ?? radius).length > 1 ? list<unknown>(option.radius ?? radius) : [0, option.radius ?? radius[1]]
  const half = Math.min(stage.width, stage.height) / 2
  return { x: length(cx, stage.width), y: length(cy, stage.height), inner: length(inner, half), outer: length(outer, half) }
}

export const middle = (sector: Pick<Sector, 'start' | 'end'>): number => (sector.start + sector.end) / 2

/** Whether two boxes share any of their area. */
export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

export interface Box {
  x: number
  y: number
  width: number
  height: number
}
