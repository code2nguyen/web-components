import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import type uPlot from 'uplot'
import type { Options } from 'uplot'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { UplotChartBase, type UplotSeriesStyle } from './uplot-chart-base.js'
import { onlyX, withAlpha } from './engines/uplot-paths.js'
import { ticks } from './engines/native/ticks.js'
import { clockTicks, DAY, dayTicks, YEAR } from './day-ticks.js'
import { dateTimeFormat } from './chart-format.js'
import { lineStyle } from './line-style.js'
import type { ChartEventMap } from './chart-base.js'
import type { ChartBuildContext } from './chart-adapter.js'
import type { ChartReferenceLine, ChartSeriesConfig, ChartTooltipContext } from './chart-types.js'
import './chart-series.js'
import type { ChartKindMessage } from './messages.js'

/** The least room between two words of the axis, in pixels. */
const GAP = 12
/** How the axis writes times that are whole minutes (as `axisDates` does), whole seconds, or shorter. */
const TIMES: [least: number, options: Intl.DateTimeFormatOptions & { fractionalSecondDigits?: 3 }][] = [
  [60_000, { hour: 'numeric', minute: '2-digit' }],
  [1000, { hour: 'numeric', minute: '2-digit', second: '2-digit' }],
  [1, { minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }],
]

/** The code of `reference-lines`, loaded once, the first time a chart has some. */
let referenceLinesModule: typeof import('./reference-lines.js') | undefined
let referenceLinesLoad: Promise<unknown> | undefined

export interface LineChart {
  addEventListener: TypedAddEventListener<LineChart, ChartEventMap>
  removeEventListener: TypedRemoveEventListener<LineChart, ChartEventMap>
}

/**
 * A line chart over a time or numeric x axis, drawn on canvas by uPlot.
 *
 * Series are declared as `c2-chart-series` children — the same authoring shape as `c2-table`'s columns —
 * or through the `series` property. With neither, one line is drawn per numeric key of the first row that has one.
 *
 * ```html
 * <c2-line-chart x-type="time" x-field="t" legend="bottom" data='[{ "t": 1704067200000, "cpu": 12 }]'>
 *   <c2-chart-series field="cpu" label="CPU"></c2-chart-series>
 * </c2-line-chart>
 * ```
 *
 * Realtime feeds should call `appendPoint()` rather than reassigning `data`: it writes into the frame's
 * spare capacity and redraws without a Lit update.
 *
 * `reference-lines` draws horizontal rules and bands behind the series (a target, control limits, sigma zones), and
 * a series with `points="only"` draws markers without a line, which flags a few points of another. Together with the
 * functions of `@c2n/chart/spc.js` they make a control chart.
 *
 * @tag c2-line-chart
 *
 * @slotcomponent c2-chart-series
 * @accepts default c2-chart-series closed
 *
 * @cssproperty {pixel} [--c2-chart__line--width=2px] - Stroke width of a line series.
 * @cssproperty {pixel} [--c2-chart__point--radius=2.5px] - Radius of a data point marker.
 * @cssproperty {opacity} [--c2-chart__area--opacity=0.15] - Opacity of the fill under a series of `type="area"`.
 */
@customElement('c2-line-chart')
export class LineChart extends UplotChartBase {
  protected override get chartKind(): ChartKindMessage {
    return 'lineChart'
  }

  /** Interpolation between points. */
  @property({ type: String }) curve: 'linear' | 'smooth' | 'step' = 'linear'

  /** When point markers are drawn. `auto` lets uPlot show them once points are far enough apart. */
  @property({ type: String }) points: 'auto' | 'always' | 'none' = 'auto'

  /**
   * Horizontal rules at a y value, or bands between `value` and `value2`, each `{ value, value2?, label?, tone? }`, drawn
   * behind the series in the annotation tones and read out in the chart's accessible name. The y scale stretches to
   * show them unless `y-min`/`y-max` fix it. A band's fill uses `--c2-chart__annotation-range--opacity`, a rule the
   * `--c2-chart__annotation-line--*` width and style.
   */
  @property({ converter: jsonPropertyConverter, attribute: 'reference-lines' }) referenceLines?: ChartReferenceLine[]

  protected override seriesStyle(series: ChartSeriesConfig, index: number, context: ChartBuildContext): UplotSeriesStyle {
    const color = this.colorOf(series, index, context.theme)
    const style = lineStyle(this.drawsWith, series, color, context.theme, { curve: this.curve, points: series.points ?? this.points })
    return this.fills(series) ? { ...style, fill: withAlpha(color, this.areaOpacity) } : style
  }

  /** Whether the region under a series is filled. */
  protected fills(series: ChartSeriesConfig): boolean {
    return series.type === 'area'
  }

  /** How much time the axis shows, as of the last draw: a zoom may show an hour of a month. */
  #shown?: number

  protected override xSpan(): number {
    return this.#shown ?? super.xSpan()
  }

  /** Ticks at the start of the days, months or years that a date axis names, or at round times, and not at round numbers of milliseconds. */
  #dateSplits(self: uPlot, font: string, min: number, max: number, step: number, space: number): number[] {
    const days = this.frame?.days
    const span = max - min
    const only = onlyX(self)
    this.#shown = only === undefined ? span : 0
    this.#clock = undefined
    this.#widest = 0
    if (only !== undefined) return [only]
    // Rows with a name of their own have no date there.
    if (this.labelsByX()) return ticks(min, max, step)
    const widthOf = (format: Intl.DateTimeFormat) => this.#widthOf(self, font, format)
    // Two days may hold one midnight alone, so the axis has times until then, and none when the data has not.
    if (days || span >= 2 * DAY) {
      this.#widest = widthOf(this.axisDates)
      return dayTicks(min, max, (step / space) * (this.#widest + GAP), days, span >= YEAR)
    }
    this.#shown = Math.min(span, DAY - 1)
    // A chart that extends this one may write its times in its own way: then all are written so.
    const own = this.axisDates !== dateTimeFormat(this.intlLocale, TIMES[0][1])
    const formats = TIMES.map(([, options]) => (own ? this.axisDates : dateTimeFormat(this.intlLocale, options)))
    // Seconds only where there is room for them and there are few whole minutes, or maybe none, and parts of them where there are
    // few whole seconds. Told by the time and the width of the chart, and not by the ticks: a live chart moves, and keeps its own.
    const apart = (index: number) => ((widthOf(formats[index]) + GAP) * span) / Math.max(1, self.width - 75)
    // What it wrote last holds a little longer: the rows of a live chart cover some milliseconds more or less each time.
    const last = Math.abs(span - this.#span) < span / 10 ? this.#time : 0
    let time = 0
    for (; time < TIMES.length - 1; time += 1) {
      const least = TIMES[time][0] * (last > time ? 1.1 : 1)
      if (span >= least && (span >= 4 * least || apart(time + 1) > least / 2)) break
    }
    this.#time = time
    this.#span = span
    if (!own) this.#clock = formats[time]
    const midnight = !own && new Date(max).setHours(0, 0, 0, 0) >= min
    this.#widest = Math.max(widthOf(formats[time]), midnight ? widthOf(this.#dayFormat) : 0)
    return clockTicks(min, max, (step / space) * (this.#widest + GAP), TIMES[time][0])
  }

  /** The width of the widest date or time of the axis: at the ends of the plot, half of one reaches past it. */
  #widest = 0

  /** Which of `TIMES` the axis had last, and for how much time. */
  #time = 0
  #span = 0

  /** How the axis writes a time, when it has times. Midnight is the day it starts. */
  #clock?: Intl.DateTimeFormat

  protected override formatAxisX(value: number): string {
    if (!this.#clock || this.xType !== 'time') return super.formatAxisX(value)
    return (new Date(value).setHours(0, 0, 0, 0) === value ? this.#dayFormat : this.#clock).format(value)
  }

  get #dayFormat(): Intl.DateTimeFormat {
    return dateTimeFormat(this.intlLocale, { month: 'short', day: 'numeric' })
  }

  readonly #widths = new WeakMap<Intl.DateTimeFormat, { font: string; width: number }>()

  /** The width of a date or a time of the axis: that of the widest of twelve. */
  #widthOf({ ctx }: uPlot, font: string, format: Intl.DateTimeFormat): number {
    let known = this.#widths.get(format)
    if (known?.font !== font) {
      ctx.save()
      ctx.font = font
      const widths = Array.from({ length: 12 }, (_, month) => ctx.measureText(format.format(new Date(2028, month, 28, 12))).width)
      ctx.restore()
      known = { font, width: Math.max(...widths) }
      // Not in the font that stands in for one on its way.
      if (document.fonts?.status !== 'loading') this.#widths.set(format, known)
    }
    return known.width
  }

  protected override decorateOptions(options: Options, context: ChartBuildContext): Options {
    this.#shown = this.#clock = undefined
    if (this.xType === 'time') {
      const [x, ...others] = options.axes ?? []
      // Half a word of this axis has room at the sides: in the 50 pixels or more of another axis, else in the 25 that any chart has
      // there. A longer word has what it needs.
      const room = (_self: uPlot, side: number, axes: boolean[]) => {
        const half = axes[0] || axes[2] ? Math.ceil(this.#widest / 2) + 1 : 0
        return axes[side] ? Math.max(0, half - 50) : half && Math.max(25, half)
      }
      options = {
        padding: [null, room, null, room],
        ...options,
        // A chart that extends this one may have its own.
        axes: [{ splits: (self, _axis, min, max, step, space) => this.#dateSplits(self, x.font ?? '', min, max, step, space), ...x }, ...others],
      }
    }
    if (!this.referenceLines?.length) return options
    if (referenceLinesModule)
      return referenceLinesModule.decorateReferenceLines(options, context, this, this.drawsWith, (expression, fallback) =>
        this.themeController.resolveColor(expression, fallback),
      )
    // First use on the page: draw without them, then rebuild once the module is in.
    referenceLinesLoad ??= import('./reference-lines.js').then(
      (module) => (referenceLinesModule = module),
      // A failed load (a chunk gone after a deploy) is not cached: the next options rebuild of any chart tries again.
      () => (referenceLinesLoad = undefined),
    )
    void referenceLinesLoad.then(() => referenceLinesModule && this.requestUpdate('referenceLines', null))
    return options
  }

  /** A marker-only series has nothing to say at a row it does not mark, so it leaves the tooltip there. */
  protected override tooltipContextAt(detail: { index: number; seriesIndex: number; px: number; py: number }): ChartTooltipContext {
    const context = super.tooltipContextAt(detail)
    return { ...context, entries: context.entries.filter((entry) => entry.value !== null || (entry.series.points ?? this.points) !== 'only') }
  }

  protected override accessibleSummary(resolved?: ChartSeriesConfig[]): string {
    const summary = super.accessibleSummary(resolved)
    return referenceLinesModule && !this.getAttribute('aria-label')?.trim()
      ? referenceLinesModule.describeReferenceLines(summary, this, (value) => this.formatValue(value))
      : summary
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-line-chart': LineChart
  }
}
