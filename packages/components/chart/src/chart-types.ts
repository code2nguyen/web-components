/**
 * Public data and configuration types shared by every `c2-*-chart` element.
 *
 * The split this file encodes is the point of the whole package: a {@link ChartSeriesConfig} describes
 * *presentation* (what a series looks like and which field it reads), while {@link ChartInput} and
 * {@link ChartDataSource} carry *data*. Nothing in the data path knows about colours, and nothing in the
 * presentation path knows about buffers, so a source can be reused unchanged across chart types.
 */

/** A row is any plain object; values are read by `field`, which may be a dotted path (`stats.cpu`). */
export type ChartRow = Record<string, unknown>

/**
 * One column per axis: `[xs, ys1, ys2, …]`. This is the shape uPlot draws natively, so handing it in
 * costs no conversion at all.
 */
export type ChartColumnarInput = ArrayLike<number>[]

/**
 * Everything a chart accepts as `data`:
 *
 * - `number[]` — one series against its own index, the convenient shape for a sparkline. `null` is a gap.
 * - {@link ChartRow}`[]` — row objects read through `x-field` and each series' `field`.
 * - {@link ChartColumnarInput} — already columnar.
 * - {@link ChartFrame} — already normalised, handed straight through.
 */
export type ChartInput = (number | null)[] | ChartRow[] | ChartColumnarInput | ChartFrame

/**
 * A column of y values. Dense numeric data is a `Float64Array` (the fast path: appending is O(1) and no
 * engine has to convert it). A column that contains holes falls back to a plain array, because both
 * engines detect a gap with `== null` and `NaN` inside a typed array would silently poison the scale
 * range instead.
 */
export type ChartColumn = Float64Array | (number | null)[]

/**
 * The normalised form every chart works with internally, produced once per input by `ChartFrameBuilder`.
 *
 * The buffers are deliberately longer than `length`: appending a realtime point writes into the spare
 * capacity and bumps {@link revision} instead of reallocating, which is what makes a streaming tick cost
 * nothing but the engine redraw.
 */
export interface ChartFrame {
  /** X values, ascending. A time chart stores epoch **milliseconds**. */
  x: ChartColumn
  /** One column per series, each at least `length` long. */
  columns: ChartColumn[]
  /** How many entries of `x` and each column are valid. */
  length: number
  /** Allocated capacity of the buffers; `length` grows into it. */
  capacity: number
  /** Bumped on every in-place mutation, so every derived projection cache invalidates at once. */
  revision: number
  /** Category labels, when the x axis is categorical (`x-type="category"`, pie, gauge). */
  labels?: string[]
  /** Whether every x was given as a day or a month without an hour, such as "2026-01-05": these are midnights in UTC, and are written so. */
  days?: boolean
  /**
   * The rows that hold no x, by index, on a chart that gives such a row a place of its own: what they hold instead, a word
   * among numbers, or an empty text. Their `x` is that place, and no date or number of the data.
   */
  unplaced?: string[]
  /**
   * Per-row measures that are not series, keyed by field — the bubble chart's size. Each column is aligned
   * with `x` and grows, shifts and trims with it.
   */
  extras?: Record<string, ChartColumn>
}

/** Marks a value as a `ChartFrame` without an `instanceof` check surviving a bundler boundary. */
export function isChartFrame(value: unknown): value is ChartFrame {
  return typeof value === 'object' && value !== null && 'columns' in value && 'length' in value && 'revision' in value
}

/** The mark of one series of a bar, line or area chart. */
export type ChartSeriesType = 'bar' | 'line' | 'area'

/**
 * One series: which field it reads and how it is drawn. Everything here is presentation except `field`,
 * which is the single point where a series touches the data.
 */
export interface ChartSeriesConfig {
  /** Key of the value in the row object; may be a dotted path such as `stats.cpu`. */
  field: string
  /** Legend and tooltip label. Falls back to the field name. */
  label?: string
  /** Explicit colour. Falls back to the palette slot for this series' index. */
  color?: string
  /** Stroke width in pixels; falls back to `--c2-chart__line--width`. */
  lineWidth?: number
  /** Draws the series against the secondary (right-hand) axis. */
  axis?: 'left' | 'right'
  /** Joins across gaps instead of breaking the line. */
  spanGaps?: boolean
  /**
   * When this series' point markers are drawn, overriding the chart's `points` (line chart only). `only` draws the
   * markers without the line, for a series that flags a few points of another, such as a control chart's violations.
   */
  points?: 'auto' | 'always' | 'none' | 'only'
  /**
   * The mark this series is drawn with, when it is not the chart's own: a `line` or an `area` over the bars of a bar
   * chart, an `area` among the lines of a line chart, a `line` among areas. `bar` needs a bar chart.
   */
  type?: ChartSeriesType
  /** Leaves the series out without removing the definition. */
  hidden?: boolean
  /** Formats a value for the tooltip and the axis. Property only — no attribute equivalent. */
  format?: (value: number) => string
}

/** What the chart asks a {@link ChartDataSource} for. */
export interface ChartWindowRequest {
  /** Inclusive x domain the chart needs. Absent on the first load. */
  xMin?: number
  xMax?: number
  /** Points the chart can usefully draw at its current width; a source may decimate to this server-side. */
  maxPoints: number
  /** Aborted when the user keeps panning and this window is no longer wanted. */
  signal: AbortSignal
}

/** What a {@link ChartDataSource} returns. */
export interface ChartWindowResult {
  data: ChartInput
  /** Full domain of the dataset, so the chart can size its x scale before it holds every point. */
  domain?: { min: number; max: number }
}

/**
 * Lazy point source — the chart's equivalent of `TableDataSource`, used instead of `data`.
 *
 * `getWindow` is the pull half (first load, zoom, pan). `subscribe` is the push half: a tick handed to
 * the listener lands straight in the frame's spare capacity and redraws without a Lit update.
 */
export interface ChartDataSource {
  getWindow(request: ChartWindowRequest): Promise<ChartWindowResult>
  subscribe?(listener: (x: number, values: readonly (number | null)[]) => void): () => void
}

/** Identifies one datum, shared by the hover and click event details. */
export interface ChartPointEventDetail {
  /** Index of the point within the series: on a chart of rows, the row that holds its value, the first of those a bar adds up. */
  index: number
  /** Index of the series the point belongs to. */
  seriesIndex: number
  /** The series definition. */
  series: ChartSeriesConfig
  /** The x value; epoch milliseconds on a time chart. For a bar of a row without one, the place it stands on, which is no date of the data: read the row at `index`. */
  x: number
  /** The y value, or `null` at a gap. A bar of several rows has their sum. */
  y: number | null
  /** The category label, when the chart is categorical, or the name of a bar without a date or a number, such as "No date". A row with a `label-field` has that name in any case. */
  label?: string
  /** The size measure, on a chart that has one (the bubble chart). */
  size?: number | null
}

/** One row of the tooltip: a series and its value at the hovered x. */
export interface ChartTooltipEntry {
  seriesIndex: number
  series: ChartSeriesConfig
  /** The value, or `null` at a gap. A bar of several rows has their sum. */
  value: number | null
  /** `value` run through the series' `format`, or the chart's number formatter. */
  formatted: string
  color: string
}

/** What the tooltip slot and `renderTooltip` are handed. */
export interface ChartTooltipContext {
  /** Index of the hovered point: on a chart of rows, the row that holds its value, the first of those a bar adds up. Read values from `entries`: another series' may be in another row. */
  index: number
  /** The hovered x value; epoch milliseconds on a time chart. For a bar of a row without one, the place it stands on. */
  x: number
  /** `x` formatted for display, or the name of the bar. */
  formattedX: string
  /** Every visible series at this x, in draw order. */
  entries: ChartTooltipEntry[]
  /** Position within the plot area, in CSS pixels. */
  px: number
  py: number
  /**
   * The box of what the tooltip tells of, in the pixels of `px` and `py`, which it is placed beside: a heatmap's cell, the
   * name of a set, a row or a box read with the keyboard, or the stretch from the pointer to the row on a line, area or
   * bar chart. Absent when the tooltip goes by `px` and `py` alone.
   */
  mark?: { x: number; y: number; width: number; height: number }
  /** The row's label (`label-field`), on a chart whose points are named rather than placed by it. */
  label?: string
  /** The hovered point's size measure, on a chart that has one (the bubble chart). */
  size?: number | null
  /** `size` formatted for display. */
  formattedSize?: string
}

/** Detail of the `range-change` event. */
export interface ChartRangeEventDetail {
  /** New lower bound of the x scale. */
  min: number
  /** New upper bound of the x scale. */
  max: number
}

/** A rectangle of a cartesian plot, in axis values. `x` ≤ `x2` and `y` ≤ `y2` in an event; either order is taken. */
export interface ChartArea {
  /**
   * The bounds along the x axis: `x-field` values (epoch milliseconds on a time chart), else row indexes. On a category
   * axis, which a candlestick chart always has, they are positions along the categories: `0` is the first one's middle.
   */
  x: number
  x2: number
  /** The bounds along the y axis, the left one when there are two. */
  y: number
  y2: number
}

/** Detail of the `points-select` event. */
export interface ChartPointsSelectEventDetail {
  /** Every visible datum inside the rectangle, by series and then by row. Empty when there is none, or no selection. */
  points: ChartPointEventDetail[]
  /** The rectangle, or `null` when the selection was cleared. */
  area: ChartArea | null
}

/** The colour family an annotation is drawn in, each with its own `--c2-chart__annotation__<tone>--color`. */
export type ChartAnnotationTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

/**
 * A marker at one x value, or a shaded x range when `x2` is set, drawn over a cartesian chart's plot.
 *
 * `x` and `x2` are x values: what the chart's `x-field` holds (epoch milliseconds on a time chart), or the row index
 * when there is no `x-field`, and always on the candlestick chart's category axis. The pair may be given in either order.
 */
export interface ChartAnnotation {
  /** Where the marker sits, or where the range starts. */
  x: number
  /** Where the range ends. A marker without it is a single vertical line. */
  x2?: number
  /** What the marker means. It is the marker's accessible name and its title, so keep it short. */
  label: string
  /** The colour family. Defaults to `neutral`. */
  tone?: ChartAnnotationTone
  /** An application key handed back in `annotation-click`. */
  id?: string
}

/**
 * A horizontal rule at a y value, or a shaded band between `value` and `value2`: a target, a threshold, a control limit
 * or a zone. Drawn behind the series by the line chart's `reference-lines`, in the annotation tones.
 */
export interface ChartReferenceLine {
  /** Where the rule sits, or where the band starts. */
  value: number
  /** Where the band ends. Without it the entry is a single rule. */
  value2?: number
  /** Drawn at the right end of a rule, and read out in the chart's accessible name. A band's label is read out only. */
  label?: string
  /** The colour family. Defaults to `neutral`. */
  tone?: ChartAnnotationTone
}

/** Detail of the `annotation-click` event. */
export interface ChartAnnotationEventDetail {
  annotation: ChartAnnotation
  /** Position of the annotation in the `annotations` array. */
  index: number
}

/** Detail of the `series-toggle` event. */
export interface ChartSeriesToggleEventDetail {
  seriesIndex: number
  series: ChartSeriesConfig
  /** Whether the series is visible after the toggle. */
  visible: boolean
  /** Indices of every series now hidden. */
  hidden: number[]
}

/** Reads a possibly dotted `field` path out of a row. Re-exported so the package keeps its own subpath. */
export { getFieldValue } from '@c2n/core/data-helper.js'
