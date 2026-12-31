/**
 * The contract between a chart element and a drawing engine.
 *
 * The split between {@link ChartAdapter.setData} and {@link ChartAdapter.setOptions} is the whole reason
 * this interface exists: a realtime tick must reach the engine through `setData` and nothing else, because
 * `setOptions` is allowed to be expensive (under uPlot it destroys and rebuilds the instance).
 */
import type { ChartRangeEventDetail, ChartSeriesConfig } from './chart-types.js'
import type { ChartTheme } from './chart-theme.js'

/** The library a chart is drawn with, as `chart-ready` and the host's `engine-*` state report it. */
export type ChartEngineName = 'uplot' | 'echarts' | 'native'

/** Everything an element hands its engine layer to build options. Presentation only — never raw data. */
export interface ChartBuildContext {
  theme: ChartTheme
  /** The resolved series, in draw order. */
  series: ChartSeriesConfig[]
  /** Indices currently hidden by the legend. */
  hidden: ReadonlySet<number>
  /** Category labels, when the chart is categorical. */
  labels?: string[]
  /** Index of the series the reader highlighted from the legend, or `-1`. The others are drawn dimmed. */
  highlighted: number
  width: number
  height: number
}

/** Engine callbacks, normalised so the element never sees a uPlot hook or an ECharts action. */
export interface ChartAdapterEvents {
  /**
   * A point is hovered, or `null` when the pointer leaves the plot. `name` and `component` are set by an engine whose
   * marks are not series data: a map region reports its region name and `component: 'geo'`. `dataType` is set by a
   * series with two kinds of mark: a chord diagram's groups are `'node'` and its ribbons `'edge'`. `rowX` is where the row
   * itself is, on a plot whose pointer finds the nearest one.
   */
  hover(
    detail: { index: number; seriesIndex: number; px: number; py: number; rowX?: number; name?: string; component?: string; dataType?: string } | null,
    again?: boolean,
  ): void
  click(detail: { index: number; seriesIndex: number; name?: string; component?: string; dataType?: string }): void
  /** The reader zoomed a chart whose engine keeps the zoom itself (ECharts). */
  rangeChange(detail: ChartRangeEventDetail): void
  /** The reader zoomed: the x range they drew, and the one on show since, which may be a little wider. */
  zoom(asked: ChartRangeEventDetail, shown: ChartRangeEventDetail): void
  /** The reader asked for the whole chart, with a double click. */
  zoomReset(): void
  /** The reader zoomed or panned a map. `zoom` is the engine's current zoom factor, `1` at the initial fit. */
  viewChange?(detail: { zoom: number }): void
  /** The engine drew a frame: new data, a resize, a zoom. Whatever is laid over the plot follows it from here. */
  draw?(): void
}

/** Where x values land on a cartesian plot, in CSS pixels from the top-left of the engine's container. */
export interface ChartXGeometry {
  /** The plotting box inside the axes. */
  plot: { left: number; top: number; width: number; height: number }
  /** Whether the x axis runs along the bottom. `false` when a horizontal bar chart lays its categories down the side. */
  horizontal: boolean
  /** Each requested value's offset along the x axis from the plot box's own edge, or `null` when it cannot be placed. */
  offsets: (number | null)[]
}

/** A rectangle in CSS pixels from the top-left of the engine's container. */
export interface ChartPixelBox {
  left: number
  right: number
  top: number
  bottom: number
}

/**
 * One drawing engine, wrapped. Only {@link create} is asynchronous — by the time it resolves the engine
 * module has loaded and the instance exists, so every later call is synchronous and cheap to reason about.
 */
export interface ChartAdapter<TOptions = unknown, TData = unknown> {
  readonly engine: ChartEngineName

  /** Builds the instance. Options and data are applied together so nothing flashes on first paint. */
  create(container: HTMLElement, options: TOptions, data: TData, events: ChartAdapterEvents): Promise<void>

  /**
   * The hot path. Data only: must not re-measure or recreate the instance, nor rebuild options, except for a chart whose
   * options hold names or a scale of the rows (`optionsKey()` of `EchartsChartBase`), and only when those change. `view` is the x range the
   * reader zoomed to; without it the chart shows all of its rows. An engine without that zoom ignores it.
   */
  setData(data: TData, view?: ChartRangeEventDetail): void

  /** The x range on show, for an engine the reader can zoom. */
  xRange?(): ChartRangeEventDetail | undefined

  /**
   * Streaming append, when the engine has a cheaper path than a full `setData`. Optional: the element
   * falls back to `setData` when it is absent.
   */
  appendData?(data: TData, appended: number): void

  /** Presentation changed. Allowed to be expensive. `replace` is required when the series set shrinks. */
  setOptions(options: TOptions, mode: 'merge' | 'replace'): void

  /** Shows or hides one series without rebuilding anything. */
  setSeriesVisibility(index: number, visible: boolean): void

  /**
   * Shows or hides one datum by name, for a chart whose legend is its data rather than its series — a pie has
   * one series and many slices. Only the engines that can do it implement it.
   */
  setDatumVisibility?(name: string, visible: boolean): void

  /**
   * Repaints from the current options and data, recomputing every mark. Optional: for a chart whose marks depend on
   * which series are shown (a stacked bar chart), which a visibility toggle alone would leave stale.
   */
  redraw?(): void

  resize(width: number, height: number): void

  /** Runs an engine action, such as ECharts' `geoRoam` for a map's zoom buttons. Only ECharts implements it. */
  dispatchAction?(payload: Record<string, unknown>): void

  /**
   * The plot box and the offsets of `values` along the x axis, or `null` when the engine has no x axis to measure
   * against. What annotations are positioned from, so they sit exactly where the engine draws that x.
   */
  xGeometry?(values: readonly number[]): ChartXGeometry | null

  /** Drops the engine's own hover: the pointer is taken for something else, though it is still over the plot. */
  leave?(): void

  /** Which value axis `valueAt` and `pixelAt` read, on a chart that may have two. */
  valueAxis?(): string | undefined

  /** Applies an update the engine keeps for its next frame, so that what is read next is of the current rows. */
  flush?(): void

  /** The axis values at a pixel of the plot, `y` on the left axis, or `null` without a pair of axes. */
  valueAt?(px: number, py: number): { x: number; y: number } | null

  /** The reverse of {@link valueAt}, for the start of a range, or its `end`: on some charts an x has several marks. */
  pixelAt?(x: number, y: number, end?: boolean): { x: number; y: number } | null

  /** The visible data inside a rectangle of the plot, by their engine indexes: a point by its centre, a bar or a candle by any part of it. */
  itemsWithin?(box: ChartPixelBox): { index: number; seriesIndex: number }[]

  /** Converts a value in a coordinate system (a map's `[lon, lat]`) to a pixel inside the plot. */
  convertToPixel?(finder: Record<string, unknown>, value: number[]): [number, number] | null

  /**
   * Where the engine drew one datum of a series, in CSS pixels inside the plot, or `null` when it has not laid it out.
   * For a chart whose layout the engine decides, such as a sankey ordering the nodes in a column. `width` and `height`
   * are there when the datum is a box, as a treemap's tiles are.
   */
  itemLayout?(seriesIndex: number, dataIndex: number): { x: number; y: number; width?: number; height?: number } | null

  destroy(): void
}
