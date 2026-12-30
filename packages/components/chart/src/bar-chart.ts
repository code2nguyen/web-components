import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type uPlot from 'uplot'
import type { Options, PaddingSide } from 'uplot'
import { UplotChartBase, type UplotSeriesStyle } from './uplot-chart-base.js'
import {
  bandStep,
  barPaths,
  drawCasing,
  isOverlay,
  layout,
  onlyX,
  overlayExtent,
  stackExtents,
  stackRange,
  stackedBarPaths,
  withAlpha,
  type BarStack,
} from './engines/uplot-paths.js'
import { lineStyle } from './line-style.js'
import { createUplotAdapter } from './engines/uplot-adapter.js'
import { loadedUplot } from './engines/uplot-loader.js'
import { ticks } from './engines/native/ticks.js'
import type { ChartEventMap } from './chart-base.js'
import type { ChartAdapter, ChartBuildContext } from './chart-adapter.js'
import { barBands, type BarBands } from './bar-bands.js'
import { BarFrameBuilder } from './bar-data.js'
import { columnValue, type NormalizeContext } from './chart-data.js'
import type { ChartFrame, ChartPointEventDetail, ChartSeriesConfig, ChartTooltipContext } from './chart-types.js'
import { readableOn } from './chart-contrast.js'
import './chart-series.js'
import type { ChartKindMessage } from './messages.js'

export type { BarStack } from './engines/uplot-paths.js'

/** Which way the bars run: up from a bottom baseline, or rightwards from a left one. */
export type BarOrientation = 'vertical' | 'horizontal'

/**
 * Formats one bar's value label. `value` is the series' own value, never the stacked total, and `index` the row that holds it:
 * for a bar of several rows, their sum and the first of them.
 */
export type BarLabelFormatter = (value: number, series: ChartSeriesConfig, index: number) => string

/** The decimals a number has, but for float noise, or `undefined` when there are more than `most`. */
function decimalsOf(value: number, most: number): number | undefined {
  for (let digits = 0; digits <= most; digits += 1) {
    const whole = Math.abs(value) * 10 ** digits
    if (Math.abs(whole - Math.round(whole)) <= whole * 2 ** -48) return digits
  }
  return undefined
}

export interface BarChart {
  addEventListener: TypedAddEventListener<BarChart, ChartEventMap>
  removeEventListener: TypedRemoveEventListener<BarChart, ChartEventMap>
}

/** How near a line's point the pointer takes the line rather than the bar under it, in CSS pixels. */
const LINE_REACH = 10

/** Whether a series is a line or an area over the bars. */
const drawnOver = (series: ChartSeriesConfig): boolean => series.type === 'line' || series.type === 'area'

/** Space between a bar's value end and its outside label, and the inside label's margin, in CSS pixels. */
const LABEL_OFFSET = 4

/** The room the engines leave at the right of a plot by themselves. */
const ENGINE_PADDING = 25

/** Share of a horizontal chart that a word in place of a date may take beside the bars, which an app may not have foreseen. */
const NAME_SHARE = 0.4

/**
 * A bar chart drawn by uPlot's bars path builder, for categorical or time-bucketed values. Several series are
 * drawn side by side within each band, or stacked into one bar with `stack`. `orientation="horizontal"` lays the
 * categories down the left edge, which suits long category names and rankings, and `value-labels` prints each
 * bar's value on the chart. Several values of a series at one x are added up into one bar.
 *
 * ```html
 * <c2-bar-chart label-field="team" legend="bottom" data='[{ "team": "Core", "shipped": 18 }]'>
 *   <c2-chart-series field="shipped" label="Shipped"></c2-chart-series>
 * </c2-bar-chart>
 * ```
 *
 * A series of `type="line"` or `type="area"` is drawn over the bars, which makes a combo chart: a target, last year's
 * figures, or with `axis="right"` a rate or a running total on a scale of its own. Series are painted in their order, so
 * list the lines after the bars. They take no place in a group or a stack, and `value-labels` leaves them out.
 *
 * @tag c2-bar-chart
 *
 * @slotcomponent c2-chart-series
 * @accepts default c2-chart-series closed
 *
 * @cssproperty {number} [--c2-chart__bar--border-radius=0] - Roundedness of a bar's value end, from 0 (square) to 0.5 (fully rounded).
 * @cssproperty {pixel} [--c2-chart__line--width=2px] - Stroke width of a series of `type="line"` or `type="area"`.
 * @cssproperty {pixel} [--c2-chart__point--radius=2.5px] - Radius of the point markers of such a series.
 * @cssproperty {opacity} [--c2-chart__area--opacity=0.15] - Opacity of the fill under a series of `type="area"`.
 */
@customElement('c2-bar-chart')
export class BarChart extends UplotChartBase {
  protected override get chartKind(): ChartKindMessage {
    const series = this.resolvedSeries
    return series.some(drawnOver) && !series.every(drawnOver) ? 'comboChart' : 'barChart'
  }

  /** Share of each band a bar group occupies, from 0 to 1. */
  @property({ type: Number, attribute: 'bar-width' }) barWidth = 0.6

  /** Share of the group taken by the gaps between grouped bars, from 0 to 1. Unused when stacked. */
  @property({ type: Number, attribute: 'bar-gap' }) barGap = 0.1

  /**
   * Which way the bars run. `horizontal` puts the categories on the left axis, first at the top, and the values
   * along the bottom.
   */
  @property({ type: String, reflect: true }) orientation: BarOrientation = 'vertical'

  /**
   * How several series share a band. `none` groups them side by side; `normal` stacks them into one bar, positive
   * values upwards and negative ones downwards; `percent` stacks each band's shares of its total to 100.
   */
  @property({ type: String }) stack: BarStack = 'none'

  /**
   * Prints each bar's value: past the value end of a grouped bar, centred inside a stacked segment (left out when
   * the segment is too small to hold it).
   */
  @property({ type: Boolean, attribute: 'value-labels' }) valueLabels = false

  /** Formats the value labels. Defaults to the series' own `format`, then the chart's number format. Property only. */
  @property({ attribute: false }) formatLabel?: BarLabelFormatter

  /** A single band stays where it is, so a drag over it is not a zoom to tell of. */
  protected override get zooms(): boolean {
    const { frame } = this
    if (!super.zooms || !frame) return super.zooms
    for (let index = 1; index < frame.length; index += 1) if (frame.x[index] !== frame.x[0]) return true
    return false
  }

  protected override frameBuilder = new BarFrameBuilder()

  protected override normalizeContext(): NormalizeContext {
    return { ...super.normalizeContext(), bandStep: this.xType === 'time' ? 86_400_000 : 1 }
  }

  /** Which series are lines, "001": one can become a line, or a bar again, over the same rows. Read once per draw, not per bar. */
  #lines = ''

  protected override buildContext(): ChartBuildContext {
    const context = super.buildContext()
    this.#lines = context.series.map((series) => (drawnOver(series) ? 1 : 0)).join('')
    return context
  }

  #banded?: { rows: unknown[]; lines: string; bands?: BarBands }

  /** The bands of the rows on show, when they are not one row each, in order. */
  #bandsOf(frame: ChartFrame): BarBands | undefined {
    // The same array until the rows change.
    const rows = this.frameBuilder.uplotView(frame)
    const lines = this.#lines
    if (this.#banded?.rows !== rows || this.#banded.lines !== lines) this.#banded = { rows, lines, bands: barBands(frame, (index) => lines[index] === '1') }
    return this.#banded.bands
  }

  protected override projectData(frame: ChartFrame): unknown {
    return this.#bandsOf(frame)?.view ?? super.projectData(frame)
  }

  protected override rowOf(seriesIndex: number, index: number): number {
    return (this.frame && this.#bandsOf(this.frame)?.rowOf(seriesIndex, index)) ?? index
  }

  /** The value of a bar: that of its row, or the sum of several. */
  #valueAt(seriesIndex: number, index: number): number | null {
    const { frame } = this
    const column = frame?.columns[seriesIndex]
    if (!frame || !column) return null
    const bands = this.#bandsOf(frame)
    return bands ? (bands.view[seriesIndex + 1]?.[index] ?? null) : columnValue(column, index)
  }

  protected override tooltipContextAt(detail: { index: number; seriesIndex: number; px: number; py: number }): ChartTooltipContext {
    const context = super.tooltipContextAt(detail)
    for (const entry of context.entries) {
      const value = this.#valueAt(entry.seriesIndex, detail.index)
      if (value === null || value === entry.value) continue
      entry.value = value
      entry.formatted = entry.series.format?.(value) ?? this.formatValue(value)
    }
    return context
  }

  protected override pointAt(index: number, seriesIndex: number): ChartPointEventDetail | undefined {
    const point = super.pointAt(index, seriesIndex)
    return point && { ...point, y: this.#valueAt(seriesIndex, index) }
  }

  #hovered?: { detail: { index: number; seriesIndex: number; px: number; py: number }; x: number; rows: unknown[] }

  protected override handleEngineHover(detail: { index: number; seriesIndex: number; px: number; py: number } | null): void {
    const { frame } = this
    const before = this.#hovered?.rows
    const rows = frame && this.frameBuilder.uplotView(frame)
    this.#hovered = detail && frame && rows ? { detail, x: Number(frame.x[this.rowOf(detail.seriesIndex, detail.index)]), rows } : undefined
    // A point that comes may add to the bar under the pointer, whose row stays the same: the tooltip is written again.
    if (detail && rows !== before) this.hoverContext = null
    super.handleEngineHover(detail)
  }

  override appendPoint(x: number, values: readonly (number | null)[]): void {
    this.frameBuilder.dated = this.xType === 'time'
    super.appendPoint(x, values)
    const { frame } = this
    const hovered = this.#hovered
    if (!frame || hovered?.x !== x) return
    // An engine tells of the pointer again when its scales change only, and in a zoom they may not.
    const xs = this.#bandsOf(frame)?.view[0] ?? Array.from(frame.x).slice(0, frame.length)
    const index = xs[hovered.detail.index] === x ? hovered.detail.index : xs.indexOf(x)
    if (index >= 0) this.handleEngineHover({ ...hovered.detail, index })
  }

  /** A band's name may be on any of its rows. */
  protected override labelOf(row: number): string | undefined {
    const { frame } = this
    if (!frame) return undefined
    const x = Number(frame.x[row])
    return this.#unplacedAt(x) ?? super.labelOf(row) ?? (frame.labels && this.#bandsOf(frame) ? this.labelsByX()?.get(x) : undefined)
  }

  #unplaced?: { frame: ChartFrame; revision: number; names: Map<number, string>; span: number }

  /**
   * What the rows without a date or a number hold instead of it, by the place they stand on, and the span of the others. One
   * with a label has its name.
   */
  get #unplacedRows(): { names: Map<number, string>; span: number } | undefined {
    const { frame } = this
    if (!frame?.unplaced) return undefined
    if (this.#unplaced?.frame !== frame || this.#unplaced.revision !== frame.revision) {
      const names = new Map<number, string>()
      const labels = this.labelsByX()
      // An entry per such row, and none for the others.
      frame.unplaced.forEach((held, row) => {
        const x = Number(frame.x[row])
        if (!labels?.get(x)) names.set(x, held)
      })
      let [first, last] = [Infinity, -Infinity]
      for (let row = 0; row < frame.length; row += 1) {
        if (frame.unplaced[row] !== undefined) continue
        first = Math.min(first, Number(frame.x[row]))
        last = Math.max(last, Number(frame.x[row]))
      }
      this.#unplaced = { frame, revision: frame.revision, names, span: Math.max(0, last - first) }
    }
    return this.#unplaced
  }

  /** The name of the bars at an x that is only a place: the axis would write a date that is not in the data. */
  #unplacedAt(x: number): string | undefined {
    const held = this.#unplacedRows?.names.get(x)
    return held === undefined ? undefined : held || this.chartMsg.t(this.xType === 'time' ? 'noDate' : 'notSet')
  }

  protected override formatAxisX(value: number): string {
    const name = this.#unplacedAt(value)
    if (name !== undefined) return this.#shortened.get(value) ?? name
    return this.xType === 'time' || this.frame?.labels ? super.formatAxisX(value) : this.#writeNumber(value)
  }

  protected override formatX(value: number): string {
    return this.xType === 'time' ? super.formatX(value) : this.#writeNumber(value)
  }

  #numberBand?: { rows: unknown; band: number }

  /** The smallest distance between two numbers of the data: a bar without one stands between two others, or past them. */
  get #band(): number {
    const { frame } = this
    if (!frame) return 1
    const rows = this.frameBuilder.uplotView(frame)
    if (this.#numberBand?.rows !== rows) {
      const xs: number[] = []
      for (let row = 0; row < frame.length; row += 1) if (frame.unplaced?.[row] === undefined) xs.push(Number(frame.x[row]))
      xs.sort((a, b) => a - b)
      let band = Infinity
      for (let index = 1; index < xs.length; index += 1) if (xs[index] > xs[index - 1]) band = Math.min(band, xs[index] - xs[index - 1])
      this.#numberBand = { rows, band: Number.isFinite(band) ? band : 1 }
    }
    return this.#numberBand.band
  }

  /** A number of the data as it is, since 0.125 is no 0.13. One with no end of decimals has those that tell the bars apart. */
  #writeNumber(value: number): string {
    const apart = Math.min(15, Math.max(2, 2 - Math.floor(Math.log10(this.#band))))
    const digits = decimalsOf(value, apart + 3) ?? apart
    // What a subtraction leaves of a zero is not written as "-0".
    return this.formatNumberX(Number(value.toFixed(digits)) || 0, digits)
  }

  protected override xSpan(): number {
    const placed = this.#unplacedRows
    if (placed) return placed.span
    const xs = this.frame && this.#bandsOf(this.frame)?.view[0]
    return xs ? xs[xs.length - 1] - xs[0] : super.xSpan()
  }

  protected override createAdapter(): Promise<ChartAdapter> {
    return createUplotAdapter(
      this.drawsWith,
      this.hitMode,
      (self, index) => this.#pick(self, index),
      (self, seriesIndex, index) => this.#mark(self, seriesIndex, index),
    ) as unknown as Promise<ChartAdapter>
  }

  /** A stacked bar's segments depend on which series are shown, so a toggle has to repaint all of them. */
  override setSeriesVisible(index: number, visible: boolean): void {
    super.setSeriesVisible(index, visible)
    if (this.stack !== 'none') this.adapter?.redraw?.()
  }

  protected override seriesStyle(series: ChartSeriesConfig, index: number, context: ChartBuildContext): UplotSeriesStyle {
    const color = this.colorOf(series, index, context.theme)
    if (drawnOver(series)) {
      const style = lineStyle(this.drawsWith, series, color, context.theme, { curve: 'linear', points: series.points ?? 'auto' })
      return { ...style, ...(series.type === 'area' ? { fill: withAlpha(color, this.areaOpacity) } : {}), overlay: true }
    }
    const bars = context.series.filter((item) => !drawnOver(item))
    return {
      stroke: color,
      fill: color,
      width: 0,
      // The builder places this series within the group, so it has to know how many there are.
      paths:
        this.stack === 'none'
          ? barPaths(this.drawsWith, this.barWidth, this.barGap, bars.indexOf(series), bars.length, context.theme.barRadius)
          : stackedBarPaths(this.drawsWith, this.barWidth, this.stack, context.theme.barRadius),
      // A bar already marks its value; a dot on top of it is uPlot's line default showing through.
      points: { show: false },
    }
  }

  /** A band chart reads its x as discrete slots, so the scale is padded by half a band at each end. */
  protected override decorateOptions(options: Options, context: ChartBuildContext): Options {
    const horizontal = this.orientation === 'horizontal'
    const stacked = this.stack !== 'none'
    const scales = { ...options.scales }
    this.#shortened.clear()
    const axes = [...(options.axes ?? [])]

    scales.x = {
      ...scales.x,
      time: false,
      range: (self, min, max) => {
        const only = onlyX(self)
        if (only !== undefined) {
          // The engine widens a lone x, and not evenly: its band is centred, and stays there, since a zoom could only lose it.
          // The room beside a date or a number is as wide as the engine's, for a marker near it; a named row without an x is
          // number 0, and has no neighbours.
          const [low, high] = loadedUplot(this.drawsWith)?.rangeNum(only, only, 0.1, true) ?? [min, max]
          const room = only === 0 && this.frame?.labels ? 0.5 : Math.max(only - (low ?? only), (high ?? only) - only)
          return [only - room, only + room]
        }
        // Half a band beside the first and the last bar: half a day for daily dates. A zoom ends about where it was drawn.
        const xs = self.data[0] as unknown as number[]
        const half = bandStep(self) / 2
        const room = (end: number) => (end === xs[0] || end === xs[xs.length - 1] ? half : Math.min(0.5, half))
        // Rows may be newest first, and only uPlot puts the ends in order.
        const [low, high] = min <= max ? [min, max] : [max, min]
        return [low - room(low), high + room(high)]
      },
      // Down the left edge, first category at the top, the way a ranked list reads.
      ...(horizontal ? { ori: 1 as const, dir: -1 as const } : {}),
    }
    if (horizontal) {
      scales.y = { ...scales.y, ori: 0 as const }
      if (scales.y2) scales.y2 = { ...scales.y2, ori: 0 as const }
    }

    // uPlot auto-ranges a scale on the raw values, which for a stack is the height of one segment, not the bar.
    // A bar's length is its value, so a value axis always reaches zero, which uPlot does only when the values come near it.
    // An explicit `y-min` or `y-max` wins, each for its own end.
    const { yBounds, y2Bounds } = this
    type Bounds = typeof yBounds
    const ends = (bounds: Bounds, autoLow: number, autoHigh: number): [number, number] => {
      const low = bounds.low ?? autoLow
      const high = bounds.high ?? autoHigh
      if (low < high) return [low, high]
      // Every value is past the one bound that is set: the axis keeps its direction, and the bound.
      return bounds.low === undefined ? [high - (Math.abs(high) || 1), high] : [low, low + (Math.abs(low) || 1)]
    }
    const fromZero = (bounds: Bounds, low: number, high: number): [number, number] => {
      const nice = loadedUplot(this.drawsWith)?.rangeNum(low, high, 0.1, true) ?? [low, high]
      return ends(bounds, Math.min(0, nice[0] ?? low), Math.max(0, nice[1] ?? high))
    }
    // Lines alone on an axis need no zero: it fits them, as a line chart's does. An area stands on it, like a bar.
    const reachesZero = (right: boolean) =>
      !context.series.some((item) => (item.axis === 'right') === right) ||
      context.series.some((item) => (item.axis === 'right') === right && item.type !== 'line')
    if ((yBounds.low === undefined || yBounds.high === undefined) && reachesZero(false)) {
      scales.y = {
        ...scales.y,
        range: (self, min, max) => {
          // With every series hidden, a bound alone does not make a scale.
          if ((min === null || max === null) && (yBounds.low !== undefined || yBounds.high !== undefined)) return [null, null]
          const [low, high] = stacked ? stackRange(self, this.stack) : [Math.min(0, min ?? 0), Math.max(0, max ?? 0)]
          // A stack is as high as its segments together; a line over it may be higher.
          const over = stacked ? overlayExtent(self, 'y') : [0, 0]
          if (this.stack === 'percent') return ends(yBounds, Math.min(low < 0 ? -100 : 0, over[0]), Math.max(high > 0 || low >= 0 ? 100 : 0, over[1]))
          return fromZero(yBounds, Math.min(low, over[0]), Math.max(high, over[1]))
        },
      }
    }
    if ((y2Bounds.low === undefined || y2Bounds.high === undefined) && reachesZero(true)) {
      // With none of its series shown, the right axis has no range and goes with them.
      if (scales.y2)
        scales.y2 = {
          ...scales.y2,
          range: (_self, min, max) => (min === null || max === null ? [null, null] : fromZero(y2Bounds, Math.min(0, min), Math.max(0, max))),
        }
    }

    // One tick per named band. uPlot spaces ticks by pixels and would label every other band once they are narrow;
    // only when even the labels would collide does it thin out, to every second or third band.
    // Dates and numbers stand under their bars too, and a single band has its one tick.
    if (axes[0]) {
      axes[0] = {
        ...axes[0],
        splits: this.frame?.labels
          ? (self, _axis, min, max) => this.#withUnplaced(self, min, max, context, () => this.#categorySplits(self, context))
          : (self, _axis, min, max, step) => {
              const only = onlyX(self)
              if (only !== undefined) return [only]
              return this.#withUnplaced(self, min, max, context, (bars) =>
                this.xType === 'time' ? this.#dateSplits(self, bars, min, max, step, context) : this.#numberSplits(self, bars, min, max, step, context),
              )
            },
      }
    }

    if (horizontal) {
      // `side` 3 is the left edge and 2 the bottom; a right-hand series' axis goes to the top.
      if (axes[0]) axes[0] = { ...axes[0], side: 3, size: (self, values) => this.#categoryAxisSize(self, values, context) }
      if (axes[1]) axes[1] = { ...axes[1], side: 2 }
      if (axes[2]) axes[2] = { ...axes[2], side: 0 }
    }
    if (this.stack === 'percent' && axes[1]) {
      axes[1] = { ...axes[1], values: (_self: unknown, splits: number[]) => splits.map((value) => `${this.formatValue(value)}%`) }
    }

    // Asked again at each layout, since rows without a date may come later.
    const right = horizontal ? null : this.#nameRoom

    return {
      ...options,
      scales,
      axes,
      // An outside label sits past the tallest bar, so the plot gives up that much room on the value end.
      padding: this.valueLabels && !stacked ? this.#labelPadding(context, right) : [null, right, null, null],
      // A bar chart's cursor belongs on the band, not between two points, and uPlot's hover points stand in the middle of the
      // band, where a group has no bar of that series.
      cursor: { ...options.cursor, x: true, y: false, points: { show: false } },
      hooks: {
        ...options.hooks,
        drawSeries: [...(options.hooks?.drawSeries ?? []), (self: uPlot, index: number) => drawCasing(self, index, context.theme.surface)],
        draw: [...(options.hooks?.draw ?? []), (self: uPlot) => this.#drawLabels(self, context)],
      },
    }
  }

  /** The series whose bar the cursor is on: its slot in a group, or the segment it is inside in a stack. */
  #pick(self: uPlot, index: number): number | undefined {
    const horizontal = this.orientation === 'horizontal'
    const along = (horizontal ? self.cursor.top : self.cursor.left) ?? 0
    const across = (horizontal ? self.cursor.left : self.cursor.top) ?? 0
    const xs = self.data[0] as unknown as number[]
    const bars: number[] = []

    let nearest = LINE_REACH
    let line: number | undefined
    for (let seriesIndex = 1; seriesIndex < self.series.length; seriesIndex += 1) {
      if (!isOverlay(self, seriesIndex)) {
        bars.push(seriesIndex - 1)
        continue
      }
      const value = self.data[seriesIndex]?.[index]
      if (self.series[seriesIndex].show === false || value === null || value === undefined) continue
      const distance = Math.hypot(self.valToPos(xs[index], 'x') - along, self.valToPos(value, self.series[seriesIndex].scale ?? 'y') - across)
      if (distance > nearest) continue
      nearest = distance
      line = seriesIndex - 1
    }
    if (line !== undefined) return line

    if (this.stack !== 'none') {
      const value = self.posToVal(across, 'y')
      const { y0, y1 } = stackExtents(self, this.stack)
      for (let seriesIndex = 1; seriesIndex < y1.length; seriesIndex += 1) {
        const start = y0[seriesIndex]?.[index]
        const end = y1[seriesIndex]?.[index]
        if (start === null || start === undefined || end === null || end === undefined) continue
        if (value >= Math.min(start, end) && value <= Math.max(start, end)) return seriesIndex - 1
      }
      return undefined
    }

    const count = bars.length
    if (self.series.length < 3 || !count) return undefined
    const band = bandStep(self) * this.barWidth
    const offset = self.posToVal(along, 'x') - (xs[index] - band / 2)
    if (offset < 0 || offset > band) return undefined
    const slot = Math.min(count - 1, Math.floor(offset / (band / count)))
    return self.series[bars[slot] + 1]?.show === false ? undefined : bars[slot]
  }

  /** The rectangle of one bar, in scale values: its slot in a group, or its segment in a stack. A line has its point. */
  #mark(self: uPlot, seriesIndex: number, index: number): { x: [number, number]; y: [number, number] } | undefined {
    const xs = self.data[0] as unknown as number[]
    if (isOverlay(self, seriesIndex + 1)) {
      const at = self.data[seriesIndex + 1][index]
      return typeof at === 'number' ? { x: [xs[index], xs[index]], y: [at, at] } : undefined
    }
    if (this.stack !== 'none') {
      const { y0, y1 } = stackExtents(self, this.stack)
      const start = y0[seriesIndex + 1]?.[index]
      const end = y1[seriesIndex + 1]?.[index]
      if (start === null || start === undefined || end === null || end === undefined || start === end) return undefined
      const half = (bandStep(self) * this.barWidth) / 2
      return { x: [xs[index] - half, xs[index] + half], y: [start, end] }
    }
    const value = self.data[seriesIndex + 1][index]
    // A bar of nothing is not there to be touched.
    if (!value) return undefined
    const bars = self.series.map((_, index) => index).filter((index) => index > 0 && !isOverlay(self, index))
    const slots = Math.max(1, bars.length)
    const slot = (bandStep(self) * this.barWidth) / slots
    // The gap is between the bars of a group: a series on its own fills the band.
    const width = slots > 1 ? slot * (1 - this.barGap) : slot
    const left = xs[index] - (slot * slots) / 2 + slot * bars.indexOf(seriesIndex + 1) + (slot - width) / 2
    return { x: [left, left + width], y: [0, value] }
  }

  #categorySplits(self: uPlot, context: ChartBuildContext): number[] {
    // A plain array: the column is a Float64Array, and uPlot maps the splits to labels with the array's own `map`,
    // which on a typed array coerces every label string back to a number (NaN).
    const xs = Array.from((self.data[0] as unknown as ArrayLike<number>) ?? [])
    if (xs.length < 2) return xs
    const band = Math.abs(self.valToPos(xs[1], 'x') - self.valToPos(xs[0], 'x'))
    let need = context.theme.axisFontSize * 1.6
    if (this.orientation !== 'horizontal') {
      // Vertical bands sit side by side, so the widest name has to fit across one.
      const ctx = self.ctx
      ctx.save()
      ctx.font = this.#font(context, context.theme.axisFontSize)
      need = this.#widestLabel(ctx) / devicePixelRatio + 8
      ctx.restore()
    }
    const step = band > 0 ? Math.max(1, Math.ceil(need / band)) : 1
    const unplaced = this.#unplacedRows?.names
    return xs.filter((x, index) => index % step === 0 && !unplaced?.has(x))
  }

  /** The names of bars that are at no date or number, where the axis has no room for all of it. */
  readonly #shortened = new Map<number, string>()

  /** Keeps the start of the name at `x` that fits in `room`, with an ellipsis, cut between two characters. */
  #shorten(x: number, room: number, width: (text: string) => number): void {
    const text = this.#unplacedAt(x) ?? ''
    if (width(text) <= room) return
    const letters = [...text].slice(0, 100)
    const cut = () => `${letters.join('').trimEnd()}…`
    while (letters.length > 1 && width(cut()) > room) letters.pop()
    this.#shortened.set(x, cut())
  }

  /** Measures text in the axis font, which it sets, and the least a name may take: its band, or the chart's own name for it. */
  #nameWidths(self: uPlot, context: ChartBuildContext): { width: (text: string) => number; least: number } {
    self.ctx.font = this.#font(context, context.theme.axisFontSize)
    const widths = new Map<string, number>()
    const width = (text: string) => {
      const known = widths.get(text) ?? self.ctx.measureText(text).width / devicePixelRatio
      widths.set(text, known)
      return known
    }
    const x = Number(self.data[0][0])
    const band = Math.abs(self.valToPos(x + bandStep(self), 'x') - self.valToPos(x, 'x'))
    return { width, least: Math.max(band - 8, width(this.chartMsg.t(this.xType === 'time' ? 'noDate' : 'notSet'))) }
  }

  /** The ticks of the dates or the numbers, and one for every bar that is at none: without its name it would be taken for the next. */
  #withUnplaced(self: uPlot, min: number, max: number, context: ChartBuildContext, ticksOf: (bars: number[]) => number[]): number[] {
    // Each x once and in order, whatever the order of the rows.
    const bars = [...new Set(self.data[0] as unknown as number[])].filter((x) => x >= min && x <= max).sort((a, b) => a - b)
    const names = this.#unplacedRows?.names
    this.#shortened.clear()
    const named = names ? bars.filter((x) => names.has(x)) : []
    if (named.length === 0) return ticksOf(bars)
    const placed = bars.filter((x) => !names?.has(x))
    const [low, high] = [placed[0], placed[placed.length - 1]]
    // No number is written at such a place, which may be a rounding error away from it.
    const near = bandStep(self) / 1000
    const others = (placed.length ? ticksOf(placed) : []).filter((x) => !named.some((at) => Math.abs(at - x) < near))

    const horizontal = this.orientation === 'horizontal'
    const position = (x: number) => self.valToPos(x, 'x')
    self.ctx.save()
    const { width, least } = this.#nameWidths(self, context)
    const nameOf = (x: number) => this.#unplacedAt(x) ?? ''
    /** What a tick takes at the least: a name can be shortened, a date cannot. */
    const shortest = (x: number) => (names?.has(x) ? Math.min(least, width(nameOf(x))) : width(this.formatAxisX(x)))
    const clear = (x: number, other: number | undefined) =>
      other === undefined ||
      Math.abs(position(x) - position(other)) >= (horizontal ? context.theme.axisFontSize * 1.6 : (shortest(x) + shortest(other)) / 2 + 8)
    /** Adds the ticks that touch neither those that are kept already nor each other. */
    const add = (kept: number[], more: number[]) => {
      let after = 0
      let last: number | undefined
      const added = more.filter((x) => {
        while (kept[after] < x) after += 1
        if (!clear(x, kept[after - 1]) || !clear(x, kept[after]) || !clear(x, last)) return false
        last = x
        return true
      })
      return [...kept, ...added].sort((a, b) => a - b)
    }
    // A bar past the others would be taken for the next date, so its name comes first. One between two dates makes way for them.
    const outside = (x: number) => !(x >= low && x <= high)
    const kept = add(
      add(add([], named.filter(outside)), others),
      named.filter((x) => !outside(x)),
    )

    // A word may be of any length. It gets the width of its band, or what the chart's own names take, and the room there is up
    // to the next tick, but not past the edge. Lying down, the names may take a part of the chart.
    const left = self.bbox.left / devicePixelRatio
    kept.forEach((x, index) => {
      if (!names?.has(x)) return
      let room = self.width * NAME_SHARE
      if (!horizontal) {
        let free = Infinity
        for (const next of [kept[index - 1], kept[index + 1]]) {
          if (next === undefined) continue
          const distance = Math.abs(position(next) - position(x))
          // Two long names share the room between them, and a short one leaves the other the rest.
          const taken = names.has(next) ? Math.max(shortest(next), Math.min(width(nameOf(next)), distance - 8)) : shortest(next)
          free = Math.min(free, 2 * distance - taken - 16)
        }
        const at = left + position(x)
        room = Math.min(Math.max(shortest(x), free), 2 * Math.min(at, self.width - at))
      }
      this.#shorten(x, room, width)
    })
    self.ctx.restore()
    return kept
  }

  /**
   * A date under its own bar: uPlot's round steps are of milliseconds, so its ticks stand between the bars. Bars that would
   * write the same text, as the hours of a day do, share the tick of the first, and what does not fit is thinned out. Between
   * the bars only when a zoom shows the middle of none.
   */
  #dateSplits(self: uPlot, bars: number[], min: number, max: number, step: number, context: ChartBuildContext): number[] {
    const written = this.#barTexts(bars)
    const texts: string[] = []
    const dates = (bars.length ? bars : ticks(min, max, step)).filter((x) => {
      const text = written.get(x) ?? this.formatAxisX(x)
      return text !== texts[texts.length - 1] && texts.push(text)
    })
    let need = context.theme.axisFontSize * 1.6
    if (this.orientation !== 'horizontal') {
      const ctx = self.ctx
      ctx.save()
      ctx.font = this.#font(context, context.theme.axisFontSize)
      // Dates in one format are about as wide as each other: a few of them tell, however many there are.
      const every = Math.max(1, Math.floor(texts.length / 8))
      need = Math.max(0, ...texts.filter((_, index) => index % every === 0).map((text) => ctx.measureText(text).width)) / devicePixelRatio + 8
      ctx.restore()
    }
    const position = (x: number) => self.valToPos(x, 'x')
    const gaps = dates.slice(1).map((x, index) => Math.abs(position(x) - position(dates[index])))
    // The first day of hours, or month of weeks, may be only its end: its name makes way for the next, which has more bars.
    if (dates.length < bars.length && gaps[0] < need && gaps[0] * 1.3 < (gaps[1] ?? Infinity)) {
      dates.shift()
      gaps.shift()
    }
    return this.#thinned(dates, need, position)
  }

  /** The ticks that have room for `need` pixels, at a constant step where they are at about one distance. */
  #thinned(at: number[], need: number, position: (x: number) => number): number[] {
    let narrowest = Infinity
    let widest = 0
    for (let index = 1; index < at.length; index += 1) {
      const gap = Math.abs(position(at[index]) - position(at[index - 1]))
      narrowest = Math.min(narrowest, gap)
      widest = Math.max(widest, gap)
    }
    if (narrowest >= need) return at
    // Months are not all as long, of days or of four and five weeks.
    if (widest <= narrowest * 1.3) {
      const nth = Math.ceil(need / narrowest)
      return at.filter((_, index) => index % nth === 0)
    }
    let last = -Infinity
    return at.filter((x) => {
      if (Math.abs(position(x) - last) < need) return false
      last = position(x)
      return true
    })
  }

  /**
   * A number under its own bar: the engine's round steps stand between the bars, at values that are not in the data. Without
   * room for all, they are counted in round steps, 0, 10, 20 and not 0, 7, 14, where bars can stand at those. Between the
   * bars only when a zoom shows the middle of none.
   */
  #numberSplits(self: uPlot, bars: number[], min: number, max: number, step: number, context: ChartBuildContext): number[] {
    if (bars.length === 0) return ticks(min, max, step)
    const position = (x: number) => self.valToPos(x, 'x')
    let need = context.theme.axisFontSize * 1.6
    if (this.orientation !== 'horizontal') {
      let longest = ''
      for (const text of this.#barTexts(bars).values()) if (text.length > longest.length) longest = text
      self.ctx.save()
      self.ctx.font = this.#font(context, context.theme.axisFontSize)
      // The other numbers of that length may have wider digits.
      need = self.ctx.measureText(longest.replace(/\d/g, '0')).width / devicePixelRatio + 8
      self.ctx.restore()
    }
    const thinned = this.#thinned(bars, need, position)
    if (thinned.length === bars.length) return bars

    // A round number may miss its bar: it is a place where one could stand, when most of the places and of those have theirs.
    const [first, last] = [bars[0], bars[bars.length - 1]]
    const band = this.#band
    if ((last - first) / band + 1 > bars.length * 2) return thinned
    const placeOf = (x: number) => (x - first) / band
    const placed = (x: number) => Math.abs(placeOf(x) - Math.round(placeOf(x))) < 0.001
    if (!bars.every(placed)) return thinned
    const taken = new Set(bars.map((x) => Math.round(placeOf(x))))
    const least = (need * (last - first)) / Math.abs(position(last) - position(first))
    const size = 10 ** Math.floor(Math.log10(least))
    for (const times of [1, 2, 2.5, 5, 10, 20, 25]) {
      // A step that is much wider than it has to be leaves out more than every nth bar does.
      if (size * times < least || size * times > least * 3) continue
      const round = ticks(first, last, size * times)
      if (round.length > 1 && round.every(placed) && round.filter((x) => taken.has(Math.round(placeOf(x)))).length * 2 > round.length) return round
    }
    // Every nth place, counted from zero and not from the first bar: that one goes when points come, and all would change.
    const nth = Math.ceil(least / band)
    const counted = bars.filter((x) => Math.floor(x / band + 0.001) % nth === 0)
    // Unless too many of those miss their bar.
    return counted.length * 4 >= thinned.length * 3 ? counted : thinned
  }

  #texts?: { format: unknown; byX: Map<number, string> }

  /** The text of each bar's date or number, kept from one draw to the next: a live chart of thousands of bars adds a few at a time. */
  #barTexts(bars: number[]): Map<number, string> {
    const format = this.xType === 'time' ? this.axisDates : `${this.#band}|${this.countsYears}|${this.intlLocale}`
    const known = this.#texts?.format === format ? this.#texts.byX : undefined
    const byX = new Map(bars.map((x) => [x, known?.get(x) ?? this.formatAxisX(x)]))
    this.#texts = { format, byX }
    return byX
  }

  #widest?: { frame: unknown; revision: number; font: string; width: number }

  /** The widest category name in canvas pixels, in the context's font. uPlot asks on every draw; the names rarely change. */
  #widestLabel(ctx: CanvasRenderingContext2D): number {
    const { frame } = this
    const cached = this.#widest
    if (cached && cached.frame === frame && cached.revision === frame?.revision && cached.font === ctx.font) return cached.width
    let width = 0
    for (const label of frame?.labels ?? []) if (label !== undefined) width = Math.max(width, ctx.measureText(label).width)
    // Until the page's fonts are in, a width is a fallback font's: measure again next time.
    if (document.fonts?.status !== 'loading') this.#widest = { frame, revision: frame?.revision ?? 0, font: ctx.font, width }
    return width
  }

  /** Room on the left for the longest category name, measured with the axis font, plus the tick and a gap. */
  #categoryAxisSize(self: uPlot, values: string[] | null, context: ChartBuildContext): number {
    if (!values?.length) return 50
    const context2d = self.ctx
    context2d.save()
    context2d.font = this.#font(context, context.theme.axisFontSize)
    const widest = Math.max(...values.map((value) => context2d.measureText(String(value)).width))
    context2d.restore()
    // The font is scaled to canvas pixels, the axis size is CSS pixels.
    return Math.ceil(widest / devicePixelRatio) + 18
  }

  /** uPlot's `padding` with the value end widened for outside labels; `null` keeps uPlot's own for that side. */
  #labelPadding(context: ChartBuildContext, right: PaddingSide | null): Options['padding'] {
    const size = context.theme.fontSize
    if (this.orientation !== 'horizontal') return [size + LABEL_OFFSET * 2, right, null, null]
    // Text width is not known until the canvas exists, so the widest label is estimated from its length.
    const frame = this.frame
    let longest = 0
    if (frame) {
      const bars = this.#bandsOf(frame)?.view[0].length ?? frame.length
      context.series.forEach((series, seriesIndex) => {
        if (drawnOver(series)) return
        for (let index = 0; index < bars; index += 1) {
          const value = this.#valueAt(seriesIndex, index)
          if (value !== null && Number.isFinite(value)) longest = Math.max(longest, this.#labelText(value, series, this.rowOf(seriesIndex, index)).length)
        }
      })
    }
    return [null, Math.ceil(longest * size * 0.62) + LABEL_OFFSET * 2, null, null]
  }

  /** The room at the right of a vertical chart, where the chart's own name of a last bar without a date needs more than the engine leaves. */
  readonly #nameRoom = (_self: uPlot, _side: number, [top, right, bottom]: boolean[]): number => {
    // The engine leaves none beside an axis on the right, or without one along the bars.
    if (right || !(top || bottom)) return 0
    if (![...(this.#unplacedRows?.names.values() ?? [])].includes('')) return ENGINE_PADDING
    // Half of it stands past the middle of the bar. Its width is estimated, as that of the value labels.
    const name = this.chartMsg.t(this.xType === 'time' ? 'noDate' : 'notSet')
    return Math.max(ENGINE_PADDING, Math.ceil((name.length * this.themeController.theme.axisFontSize * 0.62) / 2))
  }

  #labelText(value: number, series: ChartSeriesConfig, index: number): string {
    return this.formatLabel?.(value, series, index) ?? series.format?.(value) ?? this.formatValue(value)
  }

  #font(context: ChartBuildContext, size: number): string {
    const family = context.theme.fontFamily === 'inherit' ? 'system-ui, sans-serif' : context.theme.fontFamily
    return `${size * devicePixelRatio}px ${family}`
  }

  /** Prints the value labels on the canvas, after uPlot has drawn the bars. */
  #drawLabels(self: uPlot, context: ChartBuildContext): void {
    if (!this.valueLabels) return
    const horizontal = this.orientation === 'horizontal'
    const stacked = this.stack !== 'none'
    const ratio = devicePixelRatio
    const ctx = self.ctx
    const xs = self.data[0] as unknown as number[]
    const bars = self.series.map((_, index) => index).filter((index) => index > 0 && !isOverlay(self, index))
    const count = bars.length
    const group = layout(self, this.barWidth, this.barGap, Math.max(1, count))
    const band = bandStep(self) * this.barWidth
    // A bar's thickness in canvas pixels, which decides whether an inside label fits across it.
    const thickness = Math.abs(self.valToPos(band / (stacked ? 1 : Math.max(1, count)), 'x', true) - self.valToPos(0, 'x', true))
    const extents = stacked ? stackExtents(self, this.stack) : undefined
    const offset = LABEL_OFFSET * ratio
    const fontSize = context.theme.fontSize * ratio

    ctx.save()
    ctx.font = this.#font(context, context.theme.fontSize)
    for (const [slot, seriesIndex] of bars.entries()) {
      const engineSeries = self.series[seriesIndex]
      const series = context.series[seriesIndex - 1]
      if (!series || engineSeries?.show === false) continue
      const scale = engineSeries?.scale ?? 'y'
      const column = self.data[seriesIndex] as unknown as (number | null | undefined)[]
      const lefts = stacked || count < 2 ? undefined : group.left(slot)

      for (let index = 0; index < xs.length; index += 1) {
        const value = column[index]
        if (value === null || value === undefined || !Number.isFinite(value)) continue
        const centre = self.valToPos(lefts ? lefts[index] + group.barWidth / 2 : xs[index], 'x', true)

        if (extents) {
          const start = extents.y0[seriesIndex]?.[index]
          const end = extents.y1[seriesIndex]?.[index]
          if (start === null || start === undefined || end === null || end === undefined) continue
          const from = self.valToPos(start, scale, true)
          const to = self.valToPos(end, scale, true)
          const length = Math.abs(to - from)
          // The height is known without the text, and a dense stack fails on it: leave before formatting and measuring.
          if ((horizontal ? thickness : length) < fontSize + offset) continue
          const text = this.#labelText(value, series, this.rowOf(seriesIndex - 1, index))
          const width = ctx.measureText(text).width
          // Along the bar the segment has to hold the text; across it, the bar has to be thicker than the text.
          if ((horizontal ? length : thickness) < width + offset * 2) continue
          ctx.fillStyle = readableOn(this.colorOf(series, seriesIndex - 1, context.theme))
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          const middle = (from + to) / 2
          if (horizontal) ctx.fillText(text, middle, centre)
          else ctx.fillText(text, centre, middle)
          continue
        }

        const end = self.valToPos(value, scale, true)
        const text = this.#labelText(value, series, this.rowOf(seriesIndex - 1, index))
        const negative = value < 0
        ctx.fillStyle = context.theme.color
        if (horizontal) {
          ctx.textAlign = negative ? 'right' : 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(text, end + (negative ? -offset : offset), centre)
        } else {
          ctx.textAlign = 'center'
          ctx.textBaseline = negative ? 'top' : 'bottom'
          ctx.fillText(text, centre, end + (negative ? offset : -offset))
        }
      }
    }
    ctx.restore()
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-bar-chart': BarChart
  }
}
