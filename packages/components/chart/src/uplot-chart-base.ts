import { getFieldValue } from '@c2n/core/data-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import type uPlot from 'uplot'
import type { AlignedData, Axis, Options, Series } from 'uplot'
import { ChartBase } from './chart-base.js'
import type { ChartAdapter, ChartBuildContext } from './chart-adapter.js'
import { CLICK_SLIP, createUplotAdapter, type UplotHitMode } from './engines/uplot-adapter.js'
import type { ChartFrame, ChartSeriesConfig } from './chart-types.js'
import { isGap } from './chart-fields.js'
import { dateTimeFormat, numberFormat } from './chart-format.js'
import type { OverlaySeries } from './engines/uplot-paths.js'

const DAY = 86_400_000
const YEAR = 365 * DAY

/**
 * True for a number that reads as a year. Quantities that are all in these four centuries are rare; in a wider range they are
 * not, and would lose their separator.
 */
const isYear = (value: number): boolean => Number.isInteger(value) && value >= 1700 && value <= 2100

/** uPlot scale key for the secondary y axis, which `c2-chart-series[axis=right]` draws against. */
const RIGHT_SCALE = 'y2'

/** uPlot's own axis size, kept as the floor so a chart with short labels lays out as it always did. */
const MIN_AXIS_SIZE = 50

/** Line height of an axis label, as a share of its font size. uPlot draws several lines at 1.5. */
const AXIS_LINE_HEIGHT = 1.5

/**
 * The size of a value axis: wide enough for its widest tick label on a vertical axis, plus uPlot's 10px ticks,
 * 5px gap and a little room at the canvas edge. A horizontal one (a horizontal bar chart's value axis) is as high as
 * its text. `values` is `null` until uPlot has computed the splits once.
 */
function valueAxisSize(self: uPlot, values: string[] | null, axisIndex: number, font: string, fontSize: number): number {
  const side = self.axes[axisIndex]?.side
  if (side === 0 || side === 2) return textAxisSize(values, fontSize)
  if (!values?.length) return MIN_AXIS_SIZE
  const context = self.ctx
  context.save()
  context.font = font
  // A filtered tick is `null`; measuring it as the text "null" would widen the gutter for a label never drawn.
  const widest = Math.max(0, ...values.map((value) => (value == null ? 0 : context.measureText(String(value)).width)))
  context.restore()
  return Math.max(MIN_AXIS_SIZE, Math.ceil(widest) + 18)
}

/** The size of an axis whose labels stand along it: their lines of text, plus uPlot's 10px ticks and 5px gap. Its default of 50px left a hole above the legend. */
function textAxisSize(values: string[] | null, fontSize: number): number {
  const lines = Math.max(1, ...(values ?? []).map((value) => (value == null ? 1 : String(value).split('\n').length)))
  return Math.ceil(lines * fontSize * AXIS_LINE_HEIGHT) + 16
}

/**
 * The per-series drawing options a concrete uPlot chart contributes. `overlay` marks a line or an area over the bars of a
 * bar chart: both engines keep the key on their series, where what combines the bars reads it.
 */
export type UplotSeriesStyle = Omit<Series, 'label' | 'show'> & OverlaySeries

/**
 * The uPlot half of the hierarchy: the cartesian presentation shared by the line, area, bar and sparkline
 * charts, and the option object built from it. A concrete chart supplies only {@link seriesStyle}, which
 * is what makes a new uPlot chart type roughly ten lines.
 *
 * Defines no tag and is never registered.
 *
 * @cssproperty {color} [--c2-chart__axis-line--color=#e4e4e7] - Colour of the tick marks uPlot draws along each axis at the plot edges.
 * @cssproperty {pixel} [--c2-chart__grid--width=1px] - Width of the grid lines.
 * @cssproperty {opacity} [--c2-chart__series__dimmed--opacity=0.25] - Opacity the other series (or slices) keep while one is highlighted.
 */
export abstract class UplotChartBase extends ChartBase {
  protected override get drawsEverySeries(): boolean {
    return true
  }

  protected override readonly engineName = 'uplot' as const

  /**
   * Which grid lines are drawn. A string rather than a boolean because a boolean attribute reads as `true`
   * whenever it is present — `grid="false"` in markup would turn the grid *on*, and there would be no way to
   * turn it off from HTML at all. `y` (the default) draws the horizontal lines, matching `axes`' shape.
   */
  @property({ type: String }) grid: 'both' | 'x' | 'y' | 'none' = 'y'

  /** Which axes are drawn. */
  @property({ type: String }) axes: 'both' | 'x' | 'y' | 'none' = 'both'

  /** Lower bound of the y scale. Auto-ranged when unset. */
  @property({ type: Number, attribute: 'y-min' }) yMin?: number

  /** Upper bound of the y scale. Auto-ranged when unset. */
  @property({ type: Number, attribute: 'y-max' }) yMax?: number

  /** Lower bound of the right axis, for the series of `axis="right"`. `y-min` when unset. */
  @property({ type: Number, attribute: 'y2-min' }) y2Min?: number

  /** Upper bound of the right axis, for the series of `axis="right"`: `100` for a percentage. `y-max` when unset. */
  @property({ type: Number, attribute: 'y2-max' }) y2Max?: number

  /**
   * Lets the user zoom the x scale with a drag along it. A double click shows everything again, and so do new rows. With
   * `area-select` a drag selects instead.
   */
  @property({ type: Boolean }) zoom = false

  /** The cursor crosshair. */
  @property({ type: String }) cursor: 'x' | 'none' = 'x'

  protected override get drawsAnnotations(): boolean {
    return true
  }

  /** How one series of this chart type is drawn. The only thing a concrete uPlot chart must supply. */
  protected abstract seriesStyle(series: ChartSeriesConfig, index: number, context: ChartBuildContext): UplotSeriesStyle

  /** Last chance to adjust the finished option object; the sparkline strips its chrome here. */
  protected decorateOptions(options: Options, _context: ChartBuildContext): Options {
    return options
  }

  /** How the cursor picks a series: the nearest line, or (area charts) the fill it is inside. */
  protected readonly hitMode: UplotHitMode = 'nearest'

  protected override get zooms(): boolean {
    return this.zoom && this.cursor !== 'none'
  }

  protected override createAdapter(): Promise<ChartAdapter> {
    return createUplotAdapter(this.drawsWith, this.hitMode) as unknown as Promise<ChartAdapter>
  }

  protected override projectData(frame: ChartFrame): unknown {
    return this.frameBuilder.uplotView(frame) as unknown as AlignedData
  }

  protected override buildOptions(context: ChartBuildContext): unknown {
    const { theme, series, width, height } = context
    const showX = this.axes === 'both' || this.axes === 'x'
    const showY = this.axes === 'both' || this.axes === 'y'
    // A series drawn against `axis="right"` needs a scale of its own, or it would share the left one and the
    // whole point of a second axis — two quantities at different magnitudes — would be lost.
    const hasRight = series.some((item) => item.axis === 'right')

    // `scale` and `side` are spread in only for the right-hand axis: uPlot fills its per-index defaults with
    // `assign`, which copies an explicit `undefined` straight over them — the x axis would lose its side and
    // stop being drawn at the bottom.
    // The tick marks along each axis are the rules uPlot draws at the plot edges; their colour has its own variable,
    // resolved through a scratch probe because the shared probe block carries only the variables every chart reads.
    const axisLineColor = this.themeController.resolveColor('var(--c2-chart__axis-line--color, #e4e4e7)', theme.gridColor)
    const font = `${theme.axisFontSize}px ${theme.fontFamily === 'inherit' ? 'system-ui, sans-serif' : theme.fontFamily}`
    const axis = (show: boolean, isX: boolean, scale?: string): Axis => ({
      ...(scale ? { scale, side: 1 as const } : {}),
      show,
      stroke: theme.axisColor,
      font,
      // uPlot's fixed 50px gutter cuts the leading digits off a wide value axis (`150,000` drew as `0,000`).
      size: (self: uPlot, values: string[] | null, axisIndex: number) =>
        isX ? textAxisSize(values, theme.axisFontSize) : valueAxisSize(self, values, axisIndex, font, theme.axisFontSize),
      ticks: { show, stroke: axisLineColor, width: 1 },
      // Only the left axis contributes grid lines; a second set from the right one would not line up with it.
      grid:
        scale === RIGHT_SCALE
          ? { show: false }
          : {
              show: isX ? this.grid === 'x' || this.grid === 'both' : this.grid === 'y' || this.grid === 'both',
              stroke: theme.gridColor,
              width: theme.gridWidth,
            },
      values: isX
        ? (_self: unknown, splits: number[]) => {
            // Between two years there is a tick and no year: 2023, 2024 and not 2023.5. A zoom may show nothing else.
            const whole = this.countsYears && splits.some(Number.isInteger)
            return splits.map((value) => {
              const text = this.formatAxisX(value)
              // The name of a row there stays.
              return whole && !Number.isInteger(value) && text === this.formatNumberX(value, 2) ? '' : text
            })
          }
        : (_self: unknown, splits: number[]) => splits.map((value) => this.formatValue(value)),
    })

    const options: Options = {
      width: Math.max(1, Math.floor(width)),
      height: Math.max(1, Math.floor(height)),
      // We render our own legend in the light of the shadow DOM; uPlot's is DOM inside the plot.
      legend: { show: false },
      // uPlot takes a click that moved by a pixel for a drag, and stops it: the adapter tells the two apart (`CLICK_SLIP`).
      cursor:
        this.cursor === 'none'
          ? { show: false }
          : {
              show: true,
              x: true,
              y: false,
              drag: { x: this.zoom && !this.areaSelect, y: false, setScale: this.zoom, dist: CLICK_SLIP + 1, click: () => undefined },
            },
      scales: {
        x: {
          // uPlot's own time scale works in seconds. We keep epoch milliseconds in the frame and format
          // ticks ourselves, so nothing has to be converted per revision and the labels match ECharts.
          time: false,
        },
        y: { range: this.yRange() },
        ...(hasRight ? { [RIGHT_SCALE]: { range: this.yRange(this.y2Bounds) } } : {}),
      },
      axes: [axis(showX, true), axis(showY, false), ...(hasRight ? [axis(showY, false, RIGHT_SCALE)] : [])],
      series: [
        {},
        ...series.map((item, index) => {
          const style = this.seriesStyle(item, index, context)
          return {
            label: item.label ?? item.field,
            show: !context.hidden.has(index),
            // Spread in only for the right-hand axis, as for the axes above: an explicit `undefined` is copied over uPlot's
            // default, and a series left without the `y` scale key cannot be mapped to a pixel, so the cursor could
            // never tell which series it is nearest (it always reported the first).
            ...(item.axis === 'right' ? { scale: RIGHT_SCALE } : {}),
            ...style,
            // A highlighted series comes forward with a heavier line, and the others fade back.
            ...this.highlightStyle(style, index, context),
          }
        }),
      ],
    }

    return this.decorateOptions(options, context)
  }

  /** The highlight on top of a series' own style: a heavier stroke for the highlighted one, fading for the rest. */
  protected highlightStyle(style: UplotSeriesStyle, index: number, context: ChartBuildContext): UplotSeriesStyle {
    if (context.highlighted < 0) return {}
    if (index !== context.highlighted) return { alpha: context.theme.dimmedOpacity }
    return style.stroke ? { width: (style.width ?? context.theme.lineWidth) + 1 } : {}
  }

  /** Opacity of the fill under an area, `--c2-chart__area--opacity`. */
  protected get areaOpacity(): number {
    const raw = parseFloat(getComputedStyle(this).getPropertyValue('--c2-chart__area--opacity'))
    return Number.isFinite(raw) ? raw : 0.15
  }

  /** The bounds that are set. One removed from markup reads as `null`: auto, like `undefined`. */
  protected get yBounds(): { low?: number; high?: number } {
    return { low: this.yMin ?? undefined, high: this.yMax ?? undefined }
  }

  /** The bounds of the right axis: its own, then those of both. */
  protected get y2Bounds(): { low?: number; high?: number } {
    const { low, high } = this.yBounds
    return { low: this.y2Min ?? low, high: this.y2Max ?? high }
  }

  /** A fixed y range when either bound is set, otherwise uPlot's own auto-ranging. */
  private yRange({ low, high } = this.yBounds): Options['scales'] extends undefined ? never : [number | null, number | null] | undefined {
    if (low === undefined && high === undefined) return undefined
    return [low ?? null, high ?? null]
  }

  /**
   * Axis tick labels are terser than the tooltip's. The unit comes from the span the chart covers, because a
   * fixed date format repeats itself once the engine picks sub-day increments: an hour of samples would label
   * every tick "Jan 1".
   */
  protected formatAxisX(value: number): string {
    // Rows with a `label-field` name their own ticks, as the ECharts charts' category axes do: a year, a quarter or
    // a region is a name, not a quantity to print with a separator. uPlot picks its own splits, and on a handful of rows
    // (a bar chart's bands) those land on halves; a tick between two rows has no name, so it stays blank.
    const labels = this.labelsByX()
    if (labels) return labels.get(value) ?? ''
    if (this.xType !== 'time') return this.formatNumberX(value, 2)
    return this.axisDates.format(new Date(value))
  }

  protected override formatX(value: number): string {
    return this.xType === 'time' ? super.formatX(value) : this.formatNumberX(value, 2)
  }

  /** A number along the x axis, with at most `digits` decimals. Years have no separator: 2021, and not 2,021. */
  protected formatNumberX(value: number, digits: number): string {
    const written = (options: Intl.NumberFormatOptions) => numberFormat(this.intlLocale, { maximumFractionDigits: digits, ...options }).format(value)
    // A chart that extends this one may write its values in its own way.
    const text = digits > 2 ? written({}) : this.formatValue(value)
    return this.countsYears && text === written({}) ? written({ useGrouping: false }) : text
  }

  /** The answer for a frame, and the revision it holds for. */
  readonly #years = new WeakMap<ChartFrame, { all: boolean; revision: number }>()

  /**
   * True when the numbers along the x axis are years: every one is whole and reads as one. The rows that are given tell, and
   * not the points that come later: a counter in a live chart passes through such numbers too.
   */
  protected get countsYears(): boolean {
    const { frame } = this
    if (!frame) return false
    const known = this.#years.get(frame)
    let all = known?.all ?? false
    if (known?.revision !== frame.revision) {
      const rows = Array.isArray(this.data) ? (this.data as unknown[]) : []
      // A row without an x has a place between two others, or past them.
      const missing = (row: number) => {
        const item = rows[row]
        if (frame.unplaced?.[row] !== undefined) return true
        return this.xField !== '' && typeof item === 'object' && !Array.isArray(item) && !ArrayBuffer.isView(item) && isGap(getFieldValue(item, this.xField))
      }
      const held = Array.from({ length: frame.length }, (_, row) => row).filter((row) => !missing(row))
      all = held.length > 0 && held.every((row) => isYear(Number(frame.x[row])))
      this.#years.set(frame, { all, revision: frame.revision })
    }
    return all
  }

  override appendPoint(x: number, values: readonly (number | null)[]): void {
    // Before the point is one of the rows. The first of a chart without any is what is given.
    const all = (!this.frame?.length || this.countsYears) && isYear(x)
    super.appendPoint(x, values)
    if (this.frame) this.#years.set(this.frame, { all, revision: this.frame.revision })
  }

  /**
   * How the axis writes a date, for the span of the rows: the same object until that or the language changes. A chart that writes them
   * in another time zone still has its ticks at round times of the reader's.
   */
  protected get axisDates(): Intl.DateTimeFormat {
    const span = this.xSpan()
    const options: Intl.DateTimeFormatOptions =
      span > 0 && span < DAY && !this.frame?.days
        ? { hour: 'numeric', minute: '2-digit' }
        : span < YEAR
          ? { month: 'short', day: 'numeric' }
          : { month: 'short', year: 'numeric' }
    if (this.frame?.days) options.timeZone = 'UTC'
    return dateTimeFormat(this.intlLocale, options)
  }
}
