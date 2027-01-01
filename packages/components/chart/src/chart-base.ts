import { observeDataState, type DataStateChangeDetail } from '@c2n/core/data-helper.js'
import {
  LitElement,
  html,
  isServer,
  nothing,
  render,
  unsafeCSS,
  type CSSResultGroup,
  type PropertyDeclaration,
  type PropertyValues,
  type TemplateResult,
} from 'lit'
import { query, state } from 'lit/decorators.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import styles from './chart.scss?inline'
import { ChartFrameBuilder, columnValue, type NormalizeContext } from './chart-data.js'
import { firstEntry, humanize, inferFields } from './chart-fields.js'
import { isChartFrame } from './chart-types.js'
import { ChartThemeController, PROBE_COLORS, type ChartTheme } from './chart-theme.js'
import type { ChartAdapter, ChartBuildContext, ChartEngineName } from './chart-adapter.js'
import { AreaSelect } from './chart-area-select.js'
import { SERIES_CHANGE_EVENT, SERIES_TAG, type ChartSeries } from './chart-series.js'
import type { ChartEngine } from './chart-engine.js'
import { chartEngine } from './engines/engine-choice.js'
import { chartMessages, type ChartKindMessage } from './messages.js'
import type {
  ChartAnnotation,
  ChartAnnotationEventDetail,
  ChartArea,
  ChartDataSource,
  ChartFrame,
  ChartInput,
  ChartPointEventDetail,
  ChartPointsSelectEventDetail,
  ChartRangeEventDetail,
  ChartSeriesConfig,
  ChartSeriesToggleEventDetail,
  ChartTooltipContext,
  ChartTooltipEntry,
} from './chart-types.js'
import { near, saysTheSame, TooltipPlace, zoomOf } from './chart-tooltip-place.js'
import { parentOf } from './parent-of.js'
import { dateTimeFormat, numberFormat } from './chart-format.js'
import type { ChartTooltipPresenter } from './chart-link.js'

/** Properties that only ever move data. A change limited to these takes the fast path. */
const DATA_KEYS: ReadonlySet<string> = new Set(['data', 'revision'])

/** Reactive properties through which the application hands over data, those of the depth chart included. */
const SUPPLIED_KEYS = ['data', 'revision', 'bids', 'asks']

/**
 * Reactive properties that change only this component's own DOM and never the engine's options.
 *
 * The hover state is the important one. Without it, moving the pointer counts as a presentation change and
 * rebuilds the engine options — and under uPlot `setOptions` destroys and reconstructs the instance, which
 * resets the cursor mid-hover, makes the tooltip impossible to show, and throws away the chart on every
 * mouse move. The legend and the state messages are likewise ours to draw, not the engine's.
 */
const VIEW_ONLY_KEYS: ReadonlySet<string> = new Set([
  'hoverContext',
  // Applied through `adapter.setSeriesVisibility`, which does not rebuild anything.
  'hiddenSeries',
  'engineFailed',
  'sourceState',
  'loading',
  'error',
  'emptyMessage',
  'tooltip',
  'tooltipPlacement',
  'areaSelectTrigger',
  // Changing the legend's position resizes the plot box; the ResizeObserver tells the engine.
  'legend',
  'maxPoints',
  'lazyRender',
  'renderTooltip',
  'renderLegendItem',
  'hasLinkedLegend',
  'hasLinkedTooltip',
  'dataSource',
  // Drawn in this component's own overlay, positioned from the engine's scale: never part of the engine options.
  'annotations',
])

/** One row of the legend. `series` and `index` are what a custom `renderLegendItem` is handed. */
export interface ChartLegendItem {
  label: string
  color: string
  /** Whether the entry's series (or slice, or set) is drawn at all. */
  visible: boolean
  /** What `highlighted` names this entry by: the series field, a pie's slice label, an overlap chart's set key. */
  key: string
  /** The entry's pressed state under the chart's `legend-action`: shown in `toggle` mode, highlighted in `highlight` mode. */
  pressed: boolean
  /** Whether the entry is drawn faded: hidden in `toggle` mode, another entry highlighted in `highlight` mode. */
  dimmed: boolean
  /** Runs the chart's `legend-action` for this entry: hides or shows it, or highlights it or clears the highlight. */
  toggle: () => void
  series: ChartSeriesConfig
  index: number
  /**
   * Called with `true` while the entry is hovered or focused and `false` when it is left, for a chart that can
   * emphasise the entry's mark (the overlap chart lights up the set's circle). Absent on most charts.
   */
  highlight?: (active: boolean) => void
}

/** Detail emitted whenever the component-owned legend model changes. */
export interface ChartLegendChangeEventDetail {
  items: ChartLegendItem[]
}

/** Where a range annotation ends, or `undefined` for a single marker: `x2` may arrive as `null` from JSON. */
function annotationEnd(annotation: ChartAnnotation): number | undefined {
  const end = annotation.x2
  return typeof end === 'number' && Number.isFinite(end) && end !== annotation.x ? end : undefined
}

/** Pixels a resize must exceed before the engine is told; a canvas resize is a full redraw. */
const RESIZE_EPSILON = 1
/** How many rows of data the hidden table lists; the rest are counted, so a 10k-point series does not become a 10k-row table. */
const ACCESSIBLE_ROW_LIMIT = 100
/**
 * How often a live feed refreshes the hidden data table, in milliseconds. Nobody reads it at frame rate, and
 * rebuilding up to {@link ACCESSIBLE_ROW_LIMIT} rows per frame would cost more than the chart itself.
 */
const ACCESSIBLE_REFRESH_MS = 1000

let warnedCollapsedPlot = false

/** How long after the end of a press, in milliseconds, its click may still come: Safari waits 350 for a double tap. */
const CLICK_WAIT = 450

/**
 * Warns once per page when a laid-out chart has a plot area of zero size, which leaves the canvas undrawn without an
 * error. A host that is itself 0×0 (inside `display: none`, a closed tab) is skipped: that chart draws once shown.
 */
function warnIfPlotCollapsed(host: HTMLElement): void {
  if (warnedCollapsedPlot) return
  const box = host.getBoundingClientRect()
  if (box.width === 0 || box.height === 0) return
  warnedCollapsedPlot = true
  console.warn(
    `<${host.localName}> has a ${Math.round(box.width)}×${Math.round(box.height)}px box but no room for its plot, so nothing is drawn. ` +
      `The host is a flex column whose plot grows into its height: size it with --c2-chart--height and do not override its display.`,
  )
}

/** Events fired by every chart, keyed for `addEventListener`. */
export interface ChartEventMap {
  'data-state-change': CustomEvent<DataStateChangeDetail>
  'chart-ready': CustomEvent<{ engine: ChartEngineName }>
  'chart-error': CustomEvent<{ error: unknown }>
  'point-click': CustomEvent<ChartPointEventDetail>
  'point-hover': CustomEvent<ChartPointEventDetail | null>
  'tooltip-change': CustomEvent<ChartTooltipContext | null>
  'legend-change': CustomEvent<ChartLegendChangeEventDetail>
  'points-select': CustomEvent<ChartPointsSelectEventDetail>
  'range-change': CustomEvent<ChartRangeEventDetail>
  'series-toggle': CustomEvent<ChartSeriesToggleEventDetail>
  'series-highlight': CustomEvent<ChartSeriesHighlightEventDetail>
  'annotation-click': CustomEvent<ChartAnnotationEventDetail>
}

/** Detail of `series-highlight`. */
export interface ChartSeriesHighlightEventDetail {
  /** Key of the highlighted series, slice or set, or `null` when the highlight was cleared. */
  key: string | null
}

export interface ChartBase {
  addEventListener: TypedAddEventListener<ChartBase, ChartEventMap>
  removeEventListener: TypedRemoveEventListener<ChartBase, ChartEventMap>
}

/** Locale tag → its canonical form, or '' for a malformed one: shared by every chart on the page. */
const CANONICAL_LOCALES = new Map<string, string>()

/**
 * Shared behaviour of every `c2-*-chart`: the chrome and its slots, the resize observer, theme
 * resolution, data normalisation, and the routing that keeps a realtime update off the expensive path.
 * It defines no tag and is never registered — the concrete charts extend it.
 *
 * **Why the data and presentation inputs are separate.** `data` and `revision` are the only properties on
 * the data path; everything else is presentation. A change limited to the data path is pushed straight
 * into the engine from `shouldUpdate`, which returns `false`, so Lit never renders or commits and the
 * canvas container is not touched. Anything else rebuilds the engine options, which is allowed to be
 * expensive. That is what makes a streaming tick cost one engine redraw and nothing more.
 *
 * **Sizing.** A canvas has no intrinsic size, so the host is sized by `--c2-chart--height` (320px by
 * default) rather than by its content. Set the height with `--c2-chart--height` (or a `height` rule, or a
 * flex parent), and leave the host's `display` alone: it is a flex column whose plot area grows into the
 * height left after the legend, so `display: block` collapses the plot area to nothing and the chart draws
 * an empty box. A console warning says so once per page.
 *
 * **States.** The host never carries an attribute the author did not write. Once the engine has drawn, it matches the
 * custom states `:state(ready)` and `:state(engine-uplot)`, `:state(engine-echarts)` or `:state(engine-native)` (`c2-line-chart:state(ready)` in
 * page CSS or a test selector); both clear again when the chart is disconnected.
 *
 * **Mark variables.** The variables documented here apply to every chart. Those that style one kind of mark —
 * `--c2-chart__line--width`, `--c2-chart__point--radius`, `--c2-chart__area--opacity`,
 * `--c2-chart__bar--border-radius`, `--c2-chart__grid--width` and `--c2-chart__series__dimmed--opacity` — are
 * documented on the chart types that draw that mark, and only there.
 *
 * @slot default - The series definitions: `c2-chart-series` elements. They render nothing themselves.
 * @slot legend - Replaces the built-in legend. The built-in one is still what `legend` positions.
 * @slot tooltip - Replaces the built-in tooltip body. The hovered point is available through the `renderTooltip` property when a function is easier than markup.
 * @slot actions - Controls beside the legend, for a range picker or an export button. Like the legend, they take their room from the height of the chart. Without a legend above or below the plot, they have a row of their own above it; on a bullet chart always, and on a sparkline they stand at the end of the line.
 * @slot empty - Replaces the built-in "no data" message.
 * @slot loading - Replaces the built-in message shown while `loading` is set.
 * @slot error - Replaces the built-in message shown when `error` is set.
 *
 * @slotcomponent c2-chart-series
 * @accepts default c2-chart-series closed
 *
 * @event {CustomEvent<DataStateChangeDetail>} data-state-change - After a transition, read `detail.previous` and `detail.state`. Does not bubble or fire on first render.
 * @event {CustomEvent<{ engine: 'uplot' | 'echarts' | 'native' }>} chart-ready - Fired after the engine has loaded and drawn for the first time. `detail.engine` names it. The host also matches `:state(ready)` from then on, which is what a test should wait on.
 * @event {CustomEvent<{ error: unknown }>} chart-error - Fired when a data request fails or the engine cannot load or draw. `detail.error` is the underlying failure.
 * @event {CustomEvent<ChartPointEventDetail>} point-click - Fired when a datum is clicked; the chart then highlights the clicked series (a second click on it clears the highlight). Cancelable: `preventDefault()` keeps the highlight as it is. Does not bubble: several components fire point events, so a listener belongs on the element itself.
 * @event {CustomEvent<ChartPointEventDetail | null>} point-hover - Fired as the pointer moves between data points, and with a `null` detail when it leaves the plot or, after a tap, on a tap outside it. Does not bubble.
 * @event {CustomEvent<ChartTooltipContext | null>} tooltip-change - Fired with the complete tooltip model as the pointer moves, and with `null` when the pointer leaves the plot or, after a tap, on a tap outside it. Used by `c2-chart-tooltip`.
 * @event {CustomEvent<ChartLegendChangeEventDetail>} legend-change - Fired when legend entries or visibility change. Used by `c2-chart-legend`.
 * @event {CustomEvent<ChartPointsSelectEventDetail>} points-select - Fired when the reader has drawn a rectangle over the plot of a chart with `area-select`, or cleared it by clicking the plot, and by `selectArea()`. `detail.points` holds the points inside, as `point-click` describes one, and `detail.area` the rectangle in axis values, or `null` once cleared. New rows do not fire it: the rectangle stays on its values, and `selectArea(detail.area)` reports what is inside it now. Does not bubble.
 * @event {CustomEvent<ChartRangeEventDetail>} range-change - Fired by a chart with `zoom`, once when the user zooms with a drag across the plot, and once when the zoom ends: with a double click, with new rows, or because `zoom` is turned off. `detail.min` and `detail.max` are the new x bounds; a histogram keeps all of its bins on show and reports the range that was drawn. Does not bubble.
 * @event {CustomEvent<ChartSeriesToggleEventDetail>} series-toggle - Fired when a series is hidden or shown, from the legend with `legend-action="toggle"` or through `setSeriesVisible`. Does not bubble.
 * @event {CustomEvent<ChartAnnotationEventDetail>} annotation-click - Fired when an annotation's marker is clicked, or activated from the keyboard. `detail.annotation` is the entry and `detail.index` its position in `annotations`. Does not bubble.
 * @event {CustomEvent<ChartSeriesHighlightEventDetail>} series-highlight - Fired when the reader highlights a series, from the legend or by clicking it in the plot, or clears the highlight. `detail.key` names it, or is `null`. Does not bubble.
 *
 * @csspart frame - The outer flex column holding the legend and the plot area.
 * @csspart plot-area - The positioned box the engine draws into.
 * @csspart plot - The engine's container element. Carries no Lit bindings, so the canvas survives every update.
 * @csspart overlay - The non-interactive layer above the canvas that holds the tooltip, the marks laid over the plot and a map's zoom buttons.
 * @csspart tooltip - Component-owned bubble containing the `tooltip` slot and its generated fallback content.
 * @csspart actions - The container for the `actions` slot.
 * @csspart annotations - The layer holding the annotations, above the plot and below the tooltip.
 * @csspart annotation - One annotation: the box from `x` to `x2`, or a zero-width box at `x`.
 * @csspart annotation-range - The shaded fill of a range annotation.
 * @csspart annotation-line - The rule drawn at an annotation's `x`.
 * @csspart annotation-marker - The focusable button at the top of an annotation's rule.
 * @csspart selection - The rectangle drawn with `area-select`.
 * @csspart state - Shared message layer containing the `empty`, `loading`, or `error` slot and its fallback state.
 * @csspart legend - Component-owned container wrapping the `legend` slot and generated legend fallback. With a linked `c2-chart-legend` it holds only what the chart adds to its legend (a colour or size key), or is absent.
 * @csspart legend-item - One legend entry, a toggle button.
 * @csspart legend-marker - The colour swatch inside a legend entry.
 *
 * @cssproperty {length} [--c2-chart--width=100%] - Width of the host. The plot is absolutely positioned and has no intrinsic width, so a chart used as a flex item would otherwise collapse to its legend.
 * @cssproperty {pixel} [--c2-chart--height=320px] - Height of the host. A canvas has no intrinsic size, so this is what gives the chart a box.
 * @cssproperty {color} [--c2-chart--background=#ffffff] - Background of the chart surface.
 * @cssproperty {color} [--c2-chart--color=#18181b] - Primary text colour.
 * @cssproperty {font-family} [--c2-chart--font-family=inherit] - Font family used for the chart chrome and the labels the engine draws.
 * @cssproperty {font-size} [--c2-chart--font-size=12px] - Base font size.
 * @cssproperty {padding} [--c2-chart--padding=12px] - Padding around the whole chart.
 *
 * @cssproperty {border} [--c2-chart--border-top=1px solid #e4e4e7] - Top border.
 * @cssproperty {border} [--c2-chart--border-right=1px solid #e4e4e7] - Right border.
 * @cssproperty {border} [--c2-chart--border-bottom=1px solid #e4e4e7] - Bottom border.
 * @cssproperty {border} [--c2-chart--border-left=1px solid #e4e4e7] - Left border.
 * @cssproperty {border-radius} [--c2-chart--border-top-left-radius=8px] - Top-left corner radius.
 * @cssproperty {border-radius} [--c2-chart--border-top-right-radius=8px] - Top-right corner radius.
 * @cssproperty {border-radius} [--c2-chart--border-bottom-left-radius=8px] - Bottom-left corner radius.
 * @cssproperty {border-radius} [--c2-chart--border-bottom-right-radius=8px] - Bottom-right corner radius.
 *
 * @cssproperty {color} [--c2-chart__series-1--color=#0265dc] - Colour of the first series.
 * @cssproperty {color} [--c2-chart__series-2--color=#ea580c] - Colour of the second series.
 * @cssproperty {color} [--c2-chart__series-3--color=#0f766e] - Colour of the third series.
 * @cssproperty {color} [--c2-chart__series-4--color=#db2777] - Colour of the fourth series.
 * @cssproperty {color} [--c2-chart__series-5--color=#a16207] - Colour of the fifth series.
 * @cssproperty {color} [--c2-chart__series-6--color=#7c3aed] - Colour of the sixth series.
 * @cssproperty {color} [--c2-chart__series-7--color=#0891b2] - Colour of the seventh series.
 * @cssproperty {color} [--c2-chart__series-8--color=#52525b] - Colour of the eighth series. Series beyond the eighth reuse the palette from the start.
 *
 * @cssproperty {color} [--c2-chart__axis--color=#71717a] - Colour of the axis lines and tick labels.
 * @cssproperty {font-size} [--c2-chart__axis--font-size=12px] - Font size of the tick labels.
 * @cssproperty {color} [--c2-chart__grid--color=#e4e4e7] - Colour of the grid lines.
 * @cssproperty {color} [--c2-chart__crosshair--color=#a1a1aa] - Colour of the cursor crosshair.
 * @cssproperty {pixel} [--c2-chart__crosshair--width=1px] - Width of the cursor crosshair.
 *
 * @cssproperty {color} [--c2-chart__surface--color=#ffffff] - Surface colour handed to the engine, for marker borders and label backdrops.
 * @cssproperty {color} [--c2-chart__muted--color=#71717a] - Secondary text colour.
 * @cssproperty {color} [--c2-chart__positive--color=#16a34a] - Colour for a rising value, used by the candlestick chart and as the sparkline's positive tone.
 * @cssproperty {color} [--c2-chart__negative--color=#dc2626] - Colour for a falling value, used by the candlestick chart and as the sparkline's negative tone.
 *
 * @cssproperty {pixel} [--c2-chart__legend--gap=12px] - Gap between legend entries.
 * @cssproperty {padding} [--c2-chart__legend--padding=8px 0 0] - Padding around the legend.
 * @cssproperty {color} [--c2-chart__legend--color=#71717a] - Legend text colour.
 * @cssproperty {font-size} [--c2-chart__legend--font-size=12px] - Legend font size.
 * @cssproperty {opacity} [--c2-chart__legend__disabled--opacity=0.38] - Opacity of the legend entries that are not highlighted while one is, or, with `legend-action="toggle"`, of an entry whose series is hidden.
 * @cssproperty {pixel} [--c2-chart__legend-marker--size=10px] - Size of the legend colour swatch.
 * @cssproperty {border-radius} [--c2-chart__legend-marker--border-radius=999px] - Corner radius of the legend colour swatch.
 *
 * @cssproperty {color} [--c2-chart__tooltip--background-color=#18181b] - Tooltip background.
 * @cssproperty {color} [--c2-chart__tooltip--color=#fafafa] - Tooltip text colour.
 * @cssproperty {font-size} [--c2-chart__tooltip--font-size=12px] - Tooltip font size.
 * @cssproperty {padding} [--c2-chart__tooltip--padding=8px 10px] - Tooltip padding.
 * @cssproperty {border-radius} [--c2-chart__tooltip--border-radius=6px] - Tooltip corner radius.
 * @cssproperty {box-shadow} [--c2-chart__tooltip--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)] - Tooltip shadow.
 * @cssproperty {pixel} [--c2-chart__tooltip--gap=6px] - Gap between tooltip rows.
 *
 * @cssproperty {color} [--c2-chart__annotation--color=#71717a] - Colour of a `neutral` annotation (the default tone).
 * @cssproperty {color} [--c2-chart__annotation__info--color=#0265dc] - Colour of an `info` annotation.
 * @cssproperty {color} [--c2-chart__annotation__success--color=#16a34a] - Colour of a `success` annotation.
 * @cssproperty {color} [--c2-chart__annotation__warning--color=#d97706] - Colour of a `warning` annotation.
 * @cssproperty {color} [--c2-chart__annotation__danger--color=#dc2626] - Colour of a `danger` annotation.
 * @cssproperty {opacity} [--c2-chart__annotation-range--opacity=0.12] - Opacity of the shaded fill of a range annotation.
 * @cssproperty {pixel} [--c2-chart__annotation-line--border-width=1px] - Width of an annotation's rule.
 * @cssproperty {border-style} [--c2-chart__annotation-line--border-style=dashed] - Style of an annotation's rule.
 * @cssproperty {pixel} [--c2-chart__annotation-marker--size=10px] - Diameter of an annotation's marker.
 * @cssproperty {color} [--c2-chart__annotation-marker--border-color=#ffffff] - Ring drawn around a marker, so it stands out from the bars or lines behind it.
 * @cssproperty {outline} [--c2-chart__annotation-marker__focus--outline=2px solid #0265dc] - Focus ring of a marker.
 *
 * @cssproperty {color} [--c2-chart__selection--border-color=#0265dc] - Colour of the outline of the rectangle drawn with `area-select`, and of the lines that show where it will start once a finger has rested.
 * @cssproperty {opacity} [--c2-chart__selection__outside--opacity=0.6] - How far the plot outside that rectangle fades into the surface colour, from 0 to 1.
 * @cssproperty {color} [--c2-chart__state--color=#71717a] - Colour of the empty, loading and error text.
 * @cssproperty {font-size} [--c2-chart__state--font-size=14px] - Font size of the empty, loading and error text.
 *
 * @attr {string} aria-label - The chart's accessible name, read by a screen reader on the plot before its data table. Without it the chart describes itself from its type, series and size.
 */
export abstract class ChartBase extends LitElement {
  constructor() {
    super()
    observeDataState(this)
  }

  /** Primary data status. Read after updateComplete. Errors take precedence over loading and empty results. */
  get dataState(): 'loading' | 'empty' | 'error' | 'ready' {
    if (this.stateError) return 'error'
    if (this.loading || this.sourceState === 'loading') return 'loading'
    return this.frame?.length || this.rendersWithoutData ? 'ready' : 'empty'
  }

  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** Whether the first render hydrates server-rendered markup (a declarative shadow root was there on construction). */
  #hydrating = !isServer && this.shadowRoot !== null

  // State is exposed as custom states, never as host attributes: an attribute written on the host after the engine
  // loads is one the server never rendered, which a hydrating framework reports as a mismatch.
  protected readonly internals = this.attachInternals()

  @query('.plot') protected plotElement!: HTMLElement | null
  @query('.tooltip') private tooltipElement!: HTMLElement | null

  // ---------------------------------------------------------------- data ---

  /**
   * The data to plot. Row objects, a bare `number[]`, columnar `[xs, ys…]`, or an already-normalised
   * frame. Compared by identity: replace the array, or bump `revision` after mutating it in place.
   */
  @property({ converter: jsonPropertyConverter }) data?: ChartInput

  /** Bump after mutating `data` in place. The cheap escape hatch for a large buffer you own. */
  @property({ type: Number }) revision = 0

  /** Lazy or streaming source used instead of `data`. If a window fails to load, `data` you set replaces the error. Property only. */
  @property({ attribute: false }) dataSource?: ChartDataSource

  // -------------------------------------------------------- presentation ---

  /** Series definitions, as an alternative to `c2-chart-series` children. Children win when both are set. */
  @property({ converter: jsonPropertyConverter }) series?: ChartSeriesConfig[]

  /** Row field holding the x value; may be a dotted path. Defaults to the row index. */
  @property({ type: String, attribute: 'x-field' }) xField = ''

  /**
   * Row field holding each row's label: the slice names of a pie, the category axis of a bar chart, and the x tick
   * labels of a line, area or sparkline chart (`label-field="month"`). It is written as it is, so a number has no thousands separator.
   */
  @property({ type: String, attribute: 'label-field' }) labelField = ''

  /**
   * How x values are interpreted, which decides the axis and the tooltip format. On a `time` axis, days given without an hour
   * (`"2026-01-05"`) are those days in every time zone; an x with an hour, a number or a `Date` is written in the reader's.
   */
  @property({ type: String, attribute: 'x-type' }) xType: 'time' | 'linear' | 'category' = 'linear'

  /**
   * Where the legend sits, or `none` to hide it. Shown by default: a chart with more than one series is
   * unreadable without one, and a single-series chart simply renders a one-entry legend.
   */
  @property({ type: String }) legend: 'none' | 'top' | 'bottom' | 'start' | 'end' = 'bottom'

  /**
   * What clicking a legend entry does. `highlight` (the default) emphasises the series and dims the others, and a
   * second click clears the highlight, just as a click on the series in the plot does; `toggle` hides or shows the
   * series instead. A linked `c2-chart-legend` follows the same mode.
   */
  @property({ type: String, attribute: 'legend-action' }) legendAction: 'toggle' | 'highlight' = 'highlight'

  /**
   * Key of the series drawn emphasised, the others dimmed: the series `field`, or a pie's slice label, or an overlap
   * chart's set key. Set by a legend click in `highlight` mode, and settable from the application in either mode.
   */
  @property({ type: String }) highlighted: string | null = null

  /** Whether the tooltip follows the whole x position or only the hovered datum. */
  @property({ type: String }) tooltip: 'none' | 'item' | 'axis' = 'axis'

  /**
   * Preferred side of the hovered point for the built-in tooltip: `top`, `bottom`, `start` or `end`. Another side is
   * taken where the window has no room. A linked `c2-chart-tooltip` has its own `placement`.
   */
  @property({ type: String, attribute: 'tooltip-placement' }) tooltipPlacement: 'top' | 'bottom' | 'start' | 'end' = 'top'

  /**
   * Whether the chart animates its initial draw. ECharts uses its native shape animation and uPlot uses a
   * lightweight plot reveal; with `engine="native"` the chart is simply there. Subsequent data updates stay immediate so a
   * live source does not animate every tick. Named `animation` rather than `animate` because `HTMLElement.animate()` is a method every
   * element already has, and shadowing it breaks the Web Animations API on the host.
   */
  @property({ type: String, reflect: true }) animation: 'none' | 'auto' = 'auto'

  /**
   * What draws the chart. `native` is the small engine built into this package, for a chart that need not animate: it
   * downloads neither uPlot nor ECharts, and leaves `animation` out. `default` is those two. Unset, the choice of
   * `setChartEngine()` for the page, which starts as `default`. Read once, when the chart starts. Experimental.
   */
  @property({ type: String }) engine?: ChartEngine

  /** BCP 47 locale for the axis and tooltip formatting. Defaults to the browser locale. */
  @property({ type: String }) locale?: string

  /**
   * `locale` as `Intl` takes it: an empty or malformed tag (`locale=""` from a framework binding) is the browser's
   * locale instead, since an `Intl` constructor that throws inside a formatter stops the chart from drawing.
   * @internal
   */
  protected get intlLocale(): string | undefined {
    return this.canonicalLocale(this.locale)
  }

  /**
   * A locale tag as `Intl` takes it, or `undefined` (the browser's) for an empty or malformed one. For the locale a
   * chart resolved from `lang` too (`this.msg.locale`). Worked out once per tag.
   * @internal
   */
  protected canonicalLocale(locale: string | undefined): string | undefined {
    if (!locale) return undefined
    let canonical = CANONICAL_LOCALES.get(locale)
    if (canonical === undefined) {
      try {
        canonical = Intl.getCanonicalLocales(locale)[0] ?? ''
      } catch {
        canonical = ''
      }
      CANONICAL_LOCALES.set(locale, canonical)
    }
    return canonical || undefined
  }

  /** Shows the loading state instead of the plot. */
  @property({ type: Boolean, reflect: true }) loading = false

  /** Shows an error message instead of the plot. */
  @property({ type: String }) error = ''

  /** Replaces the built-in "no data" text (the translatable `noData` message); an empty string shows none. */
  @property({ type: String, attribute: 'empty-message' }) emptyMessage?: string

  /** Caps how many points a streaming chart keeps; older points fall off the front. `0` keeps everything. */
  @property({ type: Number, attribute: 'max-points' }) maxPoints = 0

  /** Defers loading the engine until the host first scrolls into view. */
  @property({ type: Boolean, attribute: 'lazy-render' }) lazyRender = false

  /**
   * Markers at an x value and shaded x ranges, drawn over the plot of a cartesian chart (line, area, bar, sparkline,
   * scatter, bubble, candlestick) and placed by the engine's own x scale, so they follow the axes, a resize and a
   * zoom. `x`/`x2` are x values: what `x-field` holds (epoch milliseconds on a time chart), else the row index. Each
   * marker is a button, reachable with Tab and named by its label and x, that fires `annotation-click`. The
   * other charts (pie, gauge, radar, pyramid, butterfly, heatmap, overlap, chord, map) ignore it.
   */
  @property({ converter: jsonPropertyConverter }) annotations?: ChartAnnotation[]

  /**
   * Lets the reader select points by dragging a rectangle over the plot of a cartesian chart (line, area, bar,
   * histogram, sparkline, scatter, bubble, candlestick), which fires `points-select`. The rectangle stays, the rest of
   * the plot faded, until a click or a tap on the plot clears it; Escape abandons one being drawn. On touch, a swipe up or down still
   * scrolls the page: hold the finger still for a moment first to draw straight up or down (lifting it there leaves everything as it was). Off by default. The other
   * charts ignore it.
   */
  @property({ type: Boolean, attribute: 'area-select' }) areaSelect = false

  /**
   * What a finger does to start the rectangle of `area-select`. `drag`: it moves, and a swipe up or down still scrolls
   * the page. `hold`: it rests on the plot for a moment, then moves; any swipe before that does what it does on a chart
   * without `area-select`. Two lines across the plot tell when the finger has rested long enough. A pen rests
   * too with `hold`; a mouse draws with a plain drag either way. A menu of your own on a long press has to be a
   * `c2-context-menu` with `hold`: one that opens beside the finger looks to the chart like a page without a menu.
   */
  @property({ type: String, attribute: 'area-select-trigger' }) areaSelectTrigger: 'drag' | 'hold' = 'drag'

  /** Renders the tooltip body from a function instead of the `tooltip` slot. Property only. */
  @property({ attribute: false }) renderTooltip?: (context: ChartTooltipContext) => unknown

  /** Renders one legend entry from a function instead of the `legend` slot. Property only. */
  @property({ attribute: false }) renderLegendItem?: (series: ChartSeriesConfig, index: number) => unknown

  // --------------------------------------------------------------- state ---

  @state() protected seriesElements: ChartSeries[] = []
  @state() protected hiddenSeries = new Set<number>()
  @state() protected hoverContext: ChartTooltipContext | null = null
  @state() private engineFailed = false
  @state() private sourceState: 'loading' | 'error' | undefined
  #renderedState?: ChartBase['dataState']
  @state() private hasLinkedLegend = false
  @state() private hasLinkedTooltip = false
  @state() protected themeRevision = 0

  protected themeController = new ChartThemeController(this, () => this.handleThemeChange())

  /** Whether the `actions` slot is filled. Unknown on the server and in the hydrating render, which must match the server's. */
  #actions: 'unknown' | 'filled' | 'empty' = 'unknown'

  /** Reads the children rather than the slot, which moves with the legend. A slot forwarded by a wrapper counts by what is in it. */
  #readActions(): 'filled' | 'empty' {
    const filled = [...this.children]
      .filter((child) => child.slot === 'actions')
      .flatMap((child) => (child.localName === 'slot' ? (child as HTMLSlotElement).assignedNodes({ flatten: true }) : [child]))
      .some((node) => node.nodeType === Node.ELEMENT_NODE || node.textContent?.trim())
    return filled ? 'filled' : 'empty'
  }

  /** What the last render took {@link actionsBesideLegend} to be: a `legend` slot filled later can change it. */
  #besideLegend = true

  readonly #handleLegendSlotChange = (): void => {
    if (this.actionsBesideLegend !== this.#besideLegend) this.requestUpdate()
  }

  readonly #handleActionsChange = (): void => {
    if (this.#readActions() !== this.#actions) this.requestUpdate()
  }
  /** The text every chart shares: annotation names, the generated summary and data table, the map's zoom buttons. */
  protected readonly chartMsg = new LocalizeController(this, chartMessages, () => this.locale)
  /** The annotations the current template was rendered from, which `#placeAnnotations` pairs with its boxes. */
  #renderedAnnotations: ChartAnnotation[] = []
  /** Row labels by x value, for the markers' names; rebuilt only when the frame changes. */
  #xLabels?: { frame: ChartFrame; revision: number; length: number; labels: Map<number, string> }
  protected frameBuilder = new ChartFrameBuilder()
  protected frame?: ChartFrame

  protected adapter?: ChartAdapter
  /** Guards against two `createChart` runs racing while the engine chunk is in flight. */
  #creating = false
  #optionsDirty = false
  #optionsMode: 'merge' | 'replace' = 'merge'
  #dataDirty = false
  /**
   * The x range the reader zoomed to, as they drew it: a chart may show a little more (a bar chart adds half a band). It
   * stays through a change of look and a move in the page. New rows end it, and so does `zoom` turned off.
   */
  #zoom?: ChartRangeEventDetail
  /** The zoom ended, and `range-change` has not said so yet. */
  #zoomEnded = false
  #tellingZoom = false
  /** Put back in the page: what follows the chart from elsewhere is told once it is drawn. */
  #moved = false
  /** The engine has not seen these rows yet; `#dataDirty` alone hands it the same ones again, after a change of look. */
  #newRows = false
  /** The language the engine's options and data were last built in. */
  #engineLocale: string | undefined
  #appended = 0
  #measured = { width: 0, height: 0 }
  #resizeObserver?: ResizeObserver
  #intersectionObserver?: IntersectionObserver
  #visible = false
  #unsubscribe?: () => void
  #tooltipContext: ChartTooltipContext | null = null
  /** A point was reported as hovered, and its end was not. With `tooltip="none"` there is no context to tell. */
  #hovered = false
  #legendPresenters = new Set<HTMLElement>()
  #tooltipPresenters = new Set<ChartTooltipPresenter>()
  readonly #tooltipPlace = new TooltipPlace()
  #tooltipSize?: ResizeObserver
  #handleViewportChange = (event: Event): void => {
    const context = this.#tooltipContext
    if (!context) return
    if (this.hoverContext) {
      const { left, top } = this.getPlotBounds()
      const { scrollX, scrollY } = window
      const before = this.#plotAt
      // Moved in the page: a box scrolled it, or the page did and the chart stayed in the window. It stays so: where a box took
      // the bubble may be past the edge of the page, which would grow for it.
      if (!near(left + scrollX, before.left + before.scrollX) || !near(top + scrollY, before.top + before.scrollY)) this.#inPage = false
      this.#positionTooltip(this.#latest ?? this.hoverContext)
    }
    for (const presenter of this.#tooltipPresenters) presenter.follow?.(context)
    this.#scrolled = true
    this.#hoveredSince = false
    if (this.#outOfSight || this.#isAround(event.target)) this.#lookForPoint()
  }

  /** The window, or a box the chart is in. What scrolls beside the chart, or the page itself, clips nothing of it. */
  #isAround(target: EventTarget | null): boolean {
    if (target === window) return true
    for (let node: Element | null = this.plotElement ?? null; node; node = parentOf(node)) if (node === target) return true
    return false
  }

  /**
   * The page carries the chart as it scrolls, and a bubble laid out in the page along with it. In a box that scrolls, or in
   * a panel that stays in the window, the bubble is laid out in the window.
   */
  #inPage = true
  /** Where the plot was in the window when the tooltip was last placed, and how far the page had scrolled. */
  #plotAt = { left: 0, top: 0, scrollX: 0, scrollY: 0 }
  #scrollers?: AbortController
  /** Something scrolled since the tooltip was placed. */
  #scrolled = false
  /** The reader has gone to a point since. */
  #hoveredSince = false

  /** Whether the engine tells of the pointer in the pixels the plot has without a `transform` around it, and not in those of the screen. */
  protected readonly plotPixels: boolean = false
  /**
   * Where a mouse, or a tap, last was over the plot, from its corner on the screen. An engine tells of a large shape where the
   * pointer came to it, and not as it moves on over it.
   */
  #pointerAt: { x: number; y: number } | null = null
  #handlePointer = (event: MouseEvent): void => {
    this.#keyed = false
    // A finger that is down or moves may be scrolling, from anywhere on the plot.
    if (event.type !== 'click' && (event as PointerEvent).pointerType === 'touch') return
    const { left, top } = this.getPlotBounds()
    this.#pointerAt = { x: event.clientX - left, y: event.clientY - top }
  }
  /** The last thing the plot had was a key, and whether it was when the point was reached: a mouse elsewhere on the plot says nothing of that one. */
  #keyed = false
  #reachedByKey = false
  #handleKeyOnPlot = (): void => {
    this.#keyed = true
  }

  /** A key that went to a point. Any other may be scrolling the page past the chart, or go from node to node without a tooltip. */
  #handleKey = (event: KeyboardEvent): void => {
    if (!event.defaultPrevented || !this.#hoveredSince) return
    this.#placeAnew(event)
  }

  /**
   * After a scroll, a mouse that moves on, a tap or a key wants the tooltip where it can be read, and an engine does not tell
   * again of a shape that is hovered already. New rows want nothing: they leave it where it is.
   */
  #placeAnew = (event: Event): void => {
    const context = this.#latest ?? this.#tooltipContext
    if (!this.#scrolled || !context || (event.type === 'pointermove' && (event as PointerEvent).pointerType === 'touch')) return
    if (this.#reachedByKey && event.type !== 'keydown') return
    this.#scrolled = false
    // What the reader acts on has its tooltip, wherever the boxes around it are.
    this.#sight?.disconnect()
    this.#setOutOfSight(false)
    this.#tooltipPlace.clear()
    this.#positionTooltip(context)
    for (const presenter of this.#tooltipPresenters) presenter.follow?.(context, true)
  }

  /** A scroll inside a shadow root, such as an application shell's, is told to that root and not to the window. */
  #followScrollers(): void {
    if (this.#scrollers) return
    this.#scrollers = new AbortController()
    const options = { capture: true, passive: true, signal: this.#scrollers.signal }
    this.#scrolled = false
    this.plotElement?.addEventListener('pointermove', this.#placeAnew, options)
    this.plotElement?.addEventListener('click', this.#placeAnew, options)
    // Once the chart has handled it.
    this.plotElement?.addEventListener('keydown', this.#handleKey, { signal: this.#scrollers.signal })
    const roots = new Set<Node>()
    this.#inPage = true
    for (let node: Element | null = this.plotElement ?? null; node; node = parentOf(node)) {
      roots.add(node.getRootNode())
      const { position, top, bottom } = getComputedStyle(node)
      if (position === 'fixed') this.#inPage = false
      if (position !== 'sticky') continue
      // Stuck to an edge now: the page scrolls and it does not.
      const box = node.getBoundingClientRect()
      if (near(box.top, parseFloat(top)) || near(window.innerHeight - box.bottom, parseFloat(bottom))) this.#inPage = false
    }
    // modern-web-ignore: scroll-listener-visual keeps the floating tooltip on its hovered point; anchor positioning would be a rewrite
    for (const root of roots) if (root instanceof ShadowRoot) root.addEventListener('scroll', this.#handleViewportChange, options)
  }

  /** A box scrolled the point out of sight. Its tooltip, which no box clips, is hidden with it, and not closed: the hover goes on. */
  #outOfSight = false
  #sight?: IntersectionObserver

  /**
   * Asks once what part of the plot the boxes around it show: the browser knows of each that scrolls or clips. What is out
   * of the window counts as shown, since the tooltip is out of it too. A point is in sight while a place where the pointer was
   * on it is, or the mark the tooltip is beside.
   */
  #lookForPoint(): void {
    this.#sight?.disconnect()
    if (!this.#tooltipContext || !this.plotElement) return
    this.#sight = new IntersectionObserver(
      (entries, observer) => {
        observer.disconnect()
        const context = this.#tooltipContext
        if (!context) return
        const { boundingClientRect: plot, intersectionRect: seen, intersectionRatio, isIntersecting } = entries[entries.length - 1]
        const inSight = ({ x, y, width = 0, height = 0 }: { x: number; y: number; width?: number; height?: number }, scale = 1) =>
          plot.left + (x + width) * scale >= seen.left - 1 &&
          plot.left + x * scale <= seen.right + 1 &&
          plot.top + (y + height) * scale >= seen.top - 1 &&
          plot.top + y * scale <= seen.bottom + 1
        const scale = this.plotPixels ? plot.width / (this.plotElement?.offsetWidth || plot.width || 1) : 1
        const pressed = this.#told ?? context
        const seenPoint =
          inSight({ x: pressed.px, y: pressed.py }, scale) ||
          inSight(context.mark ?? { x: context.px, y: context.py }, scale) ||
          (!this.#reachedByKey && this.#pointerAt && inSight(this.#pointerAt))
        // A plot that is whole hides nothing, and may have another size than when it told of its point.
        this.#setOutOfSight(!isIntersecting || (intersectionRatio < 0.99 && !seenPoint))
      },
      // Named, or a frame of another site would be seen through the window of the page around it, without the margin.
      { root: document, rootMargin: '100000px' },
    )
    this.#sight.observe(this.plotElement)
  }

  #setOutOfSight(outOfSight: boolean): void {
    if (this.#outOfSight === outOfSight) return
    this.#outOfSight = outOfSight
    if (this.tooltipElement) this.tooltipElement.style.visibility = outOfSight ? 'hidden' : ''
    this.#moveTooltipsAside()
  }

  #moveTooltipsAside(): void {
    for (const presenter of this.#tooltipPresenters) presenter.stepAside?.(this.#outOfSight || this.#areaSelect.resting)
  }

  /** A press outside the plot that has not ended yet, and the wait for its click. */
  #outsidePress?: AbortController

  /**
   * The press outside is over and its click still to come: the hover ends with it, and rows that arrive meanwhile do not
   * bring its tooltip back.
   */
  protected hoverEnding = false

  /**
   * A tap or a click outside the plot ends the hover. A finger never leaves a plot the way a mouse does: what it tapped
   * stays described once it is lifted, and nothing else would tell the chart that the reader has moved on. A finger that
   * scrolls the page ends nothing: it may be on its way to a readout further down.
   *
   * The built-in tooltip closes with the release. The rest waits for the click: a readout in the page, such as an inline
   * `c2-chart-tooltip`, gives its room back when it closes, which would move the button under the finger away from it.
   */
  #handlePagePress = (event: PointerEvent): void => {
    if (this.hoverEnding) this.#endHover()
    // Another finger makes it a pinch, or belongs to one that is on the plot.
    this.#forgetPress()
    if (!event.isPrimary || !this.#hovered || this.#isOwnPress(event)) return
    this.#outsidePress = new AbortController()
    const { signal } = this.#outsidePress
    const options = { signal, capture: true }
    const endIn = (delay: number) => () => {
      this.hoverEnding = true
      this.#setHover(null)
      const timer = setTimeout(() => this.#endHover(), delay)
      signal.addEventListener('abort', () => clearTimeout(timer))
    }
    // Once the click has been delivered: a button of the application's own readout still finds the point it is about.
    window.addEventListener('click', endIn(0), options)
    // Safari sends no click for a tap on plain text.
    window.addEventListener('pointerup', endIn(CLICK_WAIT), options)
    // The browser took the press: for a scroll, or for the menu that already ends the hover.
    window.addEventListener('pointercancel', () => (this.hoverEnding ? this.#endHover() : this.#forgetPress()), options)
    // A menu may keep the release to itself.
    window.addEventListener('contextmenu', endIn(0), options)
    window.addEventListener(
      'pointermove',
      (move) => {
        // At once: the engine sees this move next, and it may be on a point.
        if (move.pointerType === 'mouse' && move.buttons === 0) this.#endHover()
      },
      options,
    )
  }

  #forgetPress(): void {
    this.#outsidePress?.abort()
    this.#outsidePress = undefined
    this.hoverEnding = false
  }

  /** Whether a press seen from the page is on the plot, or on a tooltip that describes a point of it, which may hold a link. */
  #isOwnPress(event: PointerEvent): boolean {
    const plot = this.plotElement
    if (!plot) return false
    const path = event.composedPath()
    if (path.includes(plot) || (this.tooltipElement && path.includes(this.tooltipElement))) return true
    for (const presenter of this.#tooltipPresenters) if (path.includes(presenter)) return true
    // In a closed shadow root the path ends at its host, and the place of the press has to tell.
    const around = this.getRootNode()
    for (let root = around; root instanceof ShadowRoot; root = root.host.getRootNode())
      if (root.host === path[0]) return this.#isOwnPlace(around as ShadowRoot, event.clientX, event.clientY)
    return false
  }

  #isOwnPlace(around: ShadowRoot, x: number, y: number): boolean {
    const inside = (this.renderRoot as ShadowRoot).elementFromPoint(x, y)
    if (this.plotElement?.contains(inside) || this.tooltipElement?.contains(inside)) return true
    const beside = around.elementFromPoint(x, y)
    if (!beside) return false
    return (this.contains(beside) && beside.closest('[slot="tooltip"]') !== null) || [...this.#tooltipPresenters].some((one) => one.contains(beside))
  }

  /** Ends the hover in the engine first, or a second tap on the same point would be no change to it. Most report the end themselves. */
  #endHover(): void {
    this.#followPresses(false)
    this.adapter?.leave?.()
    if (this.#hovered) this.handleEngineHover(null)
  }

  /** Only a chart whose engine reports a hovered point listens to the page. */
  #followPresses(on: boolean): void {
    // Captured: a press the page keeps to itself is outside the chart all the same. One that is under way stays so when new
    // rows have the engine tell of its point again.
    if (on) return window.addEventListener('pointerdown', this.#handlePagePress, true)
    this.#forgetPress()
    window.removeEventListener('pointerdown', this.#handlePagePress, true)
  }

  // ------------------------------------------------ the engine layer's job ---

  #drawsWith?: ChartEngine

  /** The engine of this chart: the one asked for now, until {@link settleEngine}. */
  protected get drawsWith(): ChartEngine {
    return this.#drawsWith ?? (this.engine === 'native' || this.engine === 'default' ? this.engine : chartEngine())
  }

  /** Keeps the engine for as long as the chart lives. Called before the first thing that is loaded or written for it. */
  protected settleEngine(): ChartEngine {
    return (this.#drawsWith = this.drawsWith)
  }

  /** Which engine this chart's options are written for. {@link drawsWith} may have another one draw them. */
  protected abstract readonly engineName: 'uplot' | 'echarts'

  /** Loads the engine and returns a fresh adapter. */
  protected abstract createAdapter(): Promise<ChartAdapter>

  /** Builds the engine options from the theme and the resolved series. Never sees raw data. */
  protected abstract buildOptions(context: ChartBuildContext): unknown

  /** Projects the normalised frame into the shape this engine consumes. */
  protected abstract projectData(frame: ChartFrame, context: ChartBuildContext): unknown

  /** Restores interaction state after an engine instance is created or replaced. */
  protected restoreVisibility(adapter: ChartAdapter): void {
    for (const index of this.hiddenSeries) adapter.setSeriesVisibility(index, false)
  }

  /**
   * A problem with the input this chart type cannot draw, shown in the error state like `error` but owned by
   * the chart rather than the author. Empty when the input is drawable.
   */
  protected validationError(): string {
    return ''
  }

  /**
   * Whether the chart has something to draw before it has data: a map draws its geometry, and a region picker may
   * never be given rows at all. Such a chart skips the empty state and creates its engine without a frame row.
   */
  protected get rendersWithoutData(): boolean {
    return false
  }

  /**
   * Whether everything the engine needs besides data has arrived. A map waits for its geometry to load; until then
   * the chart neither creates its engine nor shows the empty state.
   */
  protected get readyToDraw(): boolean {
    return true
  }

  /**
   * Whether a change must replace the engine options rather than merge them. Merging keeps keys a new option object
   * leaves out, which is wrong when a change removes them (a map's projection or extent box). A changed series list
   * always replaces.
   */
  protected replacesOptions(_changed: PropertyValues): boolean {
    return false
  }

  /**
   * Whether a property only moves data, so a change confined to such properties takes the fast path. `data` and
   * `revision` for every chart; a chart that reads its data from other properties (the depth chart's `bids` and
   * `asks`) adds them, together with {@link buildFrame}.
   */
  protected isDataKey(key: string): boolean {
    return DATA_KEYS.has(key)
  }

  /** Normalises the chart's data into a frame. A chart whose input is not `data` overrides it. */
  protected buildFrame(): ChartFrame | undefined {
    return this.frameBuilder.build(this.data, this.normalizeContext())
  }

  /** Whether this chart type has an x axis to place `annotations` against. The cartesian charts turn it on. */
  protected get drawsAnnotations(): boolean {
    return false
  }

  /** Whether a rectangle drawn over the plot selects points: on every chart with a pair of axes the engine can read back. */
  protected get selectsAreas(): boolean {
    return this.drawsAnnotations
  }

  /**
   * Whether the chart uses the shared text alternative: `role="img"` on the plot, named by the host's `aria-label` or a
   * generated summary, and a visually hidden table of the series data. A chart that describes itself (its own table,
   * a keyboard-navigable plot) turns it off.
   */
  protected get usesSharedAccessibleView(): boolean {
    return true
  }

  /** The message naming this chart type in the generated summary ("Line chart of Revenue, 12 data points"). */
  protected get chartKind(): ChartKindMessage {
    return 'chart'
  }

  /** Whether changing chart data can change the legend model. Pie charts use row labels as entries. */
  protected get legendDependsOnData(): boolean {
    return false
  }

  /**
   * Whether a change reshapes the frame, so the rows must be read again. `x-field`, `label-field` and `x-type`
   * always do, and so does the series list: definitions that arrive after `data` would otherwise leave the frame
   * holding the inferred columns. A chart with more row fields (the bubble chart's size) adds
   * its own. The builder's signature cache makes a change that reads the same fields free.
   */
  protected reshapesFrame(changed: PropertyValues): boolean {
    return changed.has('series') || changed.has('seriesElements')
  }

  // ------------------------------------------------------------ lifecycle ---

  override connectedCallback(): void {
    super.connectedCallback()
    this.addEventListener(SERIES_CHANGE_EVENT, this.#handleSeriesChange)
    if (isServer) return

    // Moved in the page: the engine is built again, the legend may have the colours of another theme, and a feed is taken up.
    if (this.hasUpdated) {
      this.#moved = true
      this.requestUpdate()
    }
    window.addEventListener('resize', this.#handleViewportChange)
    // modern-web-ignore: scroll-listener-visual keeps the floating tooltip on its hovered point; anchor positioning would be a rewrite
    window.addEventListener('scroll', this.#handleViewportChange, true)

    if (typeof ResizeObserver !== 'undefined' && !this.#resizeObserver) {
      this.#resizeObserver = new ResizeObserver((entries) => this.#handleResize(entries))
    }
    // Lit does not re-render on reconnect, so observation is re-bound here rather than in `updated`.
    if (this.plotElement) this.#resizeObserver?.observe(this.plotElement)

    if (this.lazyRender && typeof IntersectionObserver !== 'undefined') {
      if (!this.#intersectionObserver) {
        this.#intersectionObserver = new IntersectionObserver((entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return
          this.#visible = true
          this.#intersectionObserver?.disconnect()
          this.requestUpdate()
        })
      }
      this.#intersectionObserver.observe(this)
    } else {
      this.#visible = true
    }
  }

  /**
   * Client-rendered charts connect before Lit creates their plot node. Observe it after the first render as
   * well, so a chart whose initial layout is zero-sized still draws when its container becomes measurable.
   */
  protected override firstUpdated(): void {
    if (this.#hydrating) {
      this.#hydrating = false
      queueMicrotask(this.#handleActionsChange)
      // After the hydrating render matched the server's: a chart that really is misconfigured shows its error now.
      if (this.validationError()) queueMicrotask(() => this.requestUpdate())
    }
    if (this.plotElement) this.#resizeObserver?.observe(this.plotElement)
    for (const type of ['pointerdown', 'pointermove', 'click'] as const)
      this.plotElement?.addEventListener(type, this.#handlePointer, { capture: true, passive: true })
    this.plotElement?.addEventListener('keydown', this.#handleKeyOnPlot, { capture: true })
    // The canvas says nothing: the plot is one image, named in `#renderAccessibleView`. Set on the shadow node, never the host.
    if (this.usesSharedAccessibleView) this.plotElement?.setAttribute('role', 'img')
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.removeEventListener(SERIES_CHANGE_EVENT, this.#handleSeriesChange)
    this.#resizeObserver?.disconnect()
    this.#intersectionObserver?.disconnect()
    this.#tooltipSize?.disconnect()
    this.#areaSelect.cancel()
    clearTimeout(this.#accessibleViewTimer)
    this.#accessibleViewTimer = undefined
    if (!isServer) {
      window.removeEventListener('resize', this.#handleViewportChange)
      window.removeEventListener('scroll', this.#handleViewportChange, true)
      this.#followPresses(false)
    }
    this.#unsubscribe?.()
    this.#unsubscribe = undefined
    // The pointer is not over it where it comes back, and the engine that would say so is gone.
    if (this.#hovered) this.handleEngineHover(null)
    // uPlot registers its own listeners and ECharts leaks without `dispose`, so the instance goes too.
    this.adapter?.destroy()
    this.adapter = undefined
    for (const engine of ['uplot', 'echarts', 'native']) this.internals.states.delete(`engine-${engine}`)
    this.internals.states.delete('ready')
  }

  /** Data the application sets after a window failed to load replaces the error; an empty array does not. */
  #supersedeSourceError(changed: PropertyValues, frame: () => ChartFrame | undefined): void {
    if (this.sourceState !== 'error') return
    // The rows of a window that could not be drawn are the failure, not a replacement.
    if (this.#undrawable !== undefined && this.data === this.#undrawable) return
    if (!SUPPLIED_KEYS.some((key) => changed.has(key)) || !frame()?.length) return
    this.sourceState = undefined
    this.#fallback = true
  }

  /**
   * The fast path. A change confined to `data`/`revision` on a live chart is pushed into the engine here
   * and `false` is returned, so Lit skips render and commit entirely and the canvas is never touched.
   */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    this.#supersedeSourceError(changed, () => this.buildFrame())
    // A bare requestUpdate() (a language change, a new aria-label) changes no data: it renders.
    // A language change batched with data still renders: the engine's names follow it in `update`.
    if (!this.hasUpdated || !this.adapter || changed.size === 0 || this.#engineLocale !== this.chartMsg.resolve()) return true
    // Asked for in the same update as new data, it still renders.
    if (this.#fullRenderAsked) return true
    for (const key of changed.keys()) if (!this.isDataKey(key as string)) return true
    this.frame = this.buildFrame()
    this.#newRows = true
    if (this.dataState !== this.#renderedState || this.#fieldsChanged()) return true
    this.#flushData()
    return false
  }

  protected override willUpdate(changed: PropertyValues): void {
    // A language set while this update was waiting is picked up by it, and asks for no other.
    this.#fullRender = this.#fullRenderAsked || this.#engineLocale !== this.chartMsg.resolve()
    this.#fullRenderAsked = false
    // Read the declared series before the first frame is built, so a hydrated chart does not start from inferred ones.
    if (!this.hasUpdated && !isServer) this.#collectSeries(true)
    if (!isServer && !this.#hydrating) this.#actions = this.#readActions()
    // The fields that shape the frame count as data: a chart switched to another x or label field at runtime must
    // re-read its rows, which the builder's signature cache would otherwise hand back unchanged.
    if (
      changed.has('data') ||
      changed.has('revision') ||
      changed.has('xField') ||
      changed.has('labelField') ||
      changed.has('xType') ||
      this.reshapesFrame(changed)
    ) {
      // A frame read again for another set of series has only the rows of `data`: those appended since are gone.
      const positions = () => [this.frame?.length, this.frame?.x[0], this.frame?.x[this.frame.length - 1]].join()
      const before = positions()
      this.frame = this.buildFrame()
      this.#dataDirty = true
      if (['data', 'revision', 'xField', 'labelField', 'xType'].some((key) => changed.has(key)) || positions() !== before) this.#newRows = true
      // Again here: a chart that always renders new data skips the base `shouldUpdate`.
      this.#supersedeSourceError(changed, () => this.frame)
    }
    if (this.isConnected && (this.dataSource !== this.#boundSource || (this.dataSource && !this.#paused && !this.#unsubscribe))) this.#bindDataSource()

    for (const key of changed.keys()) {
      const name = key as string
      if (!this.isDataKey(name) && !VIEW_ONLY_KEYS.has(name)) {
        this.#optionsDirty = true
        break
      }
    }
    if (this.#fieldsChanged() && this.adapter) {
      this.#optionsDirty = true
      this.#optionsMode = 'replace'
    }
    this.#followFields()
    // A shrinking series set cannot be merged into ECharts: the removed series would stay on screen.
    if (changed.has('series') || changed.has('seriesElements') || this.replacesOptions(changed)) this.#optionsMode = 'replace'
  }

  protected override update(changed: PropertyValues): void {
    // Text handed to the engine (a series name, the overlap regions' names) follows a language change, which changes no
    // property. Here, not in `willUpdate`: the localize controller picks the new language between the two.
    if (this.hasUpdated && this.#engineLocale !== this.chartMsg.locale) {
      this.#renamed = true
      this.#optionsDirty = true
      this.#dataDirty = true
    }
    this.#engineLocale = this.chartMsg.locale
    super.update(changed)
  }

  /** True for a render only the pointer caused: it moves the tooltip, never the data, the options or the hidden table. */
  protected isHoverRender(changed: PropertyValues): boolean {
    return !this.#fullRender && changed.size === 1 && changed.has('hoverContext')
  }

  /** Whether this render was also asked for with no property named, as a language change does: `changed` cannot tell. */
  #fullRender = false
  #fullRenderAsked = false

  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    // Lit's own constructor asks for the first update, before there is a field to write.
    if (name === undefined && this.hasUpdated) this.#fullRenderAsked = true
    super.requestUpdate(name, oldValue, options)
  }

  /**
   * True while `updated()` pushes a render into the engine. A chart that draws its own table refreshes it from
   * `projectData` for the data path, which skips Lit; during a render `updated()` does that once for both.
   */
  protected get updatingEngine(): boolean {
    return this.#updatingEngine
  }

  #updatingEngine = false

  protected override updated(changed: PropertyValues): void {
    super.updated(changed)
    if (isServer) return
    this.#updatingEngine = true
    try {
      // Everything up to the engine's first load runs synchronously.
      void this.#sync()
    } finally {
      this.#updatingEngine = false
    }
    if (changed.has('tooltip') && this.tooltip === 'none') {
      this.#closeTooltip()
    }
    this.#syncTooltipPopover()
    this.#renderLegendEntries()
    // A hover-only render moves nothing; any other one may have new boxes or a new language for their names.
    if (!this.isHoverRender(changed)) {
      this.#placeAnnotations()
      if (!this.areaSelect) {
        this.#areaSelect.cancel()
        this.#areaSelect.area = null
      }
      this.#areaSelect.place()
    }
    // Also when no property changed: after the first appended points, or for another language.
    if (this.#fullRender || [...changed.keys()].some((key) => key !== 'hoverContext' && key !== 'annotations')) this.notifyLegendChange()
    if (!this.isHoverRender(changed)) this.#renderAccessibleView()
  }

  // ----------------------------------------------------------- public API ---

  /**
   * Replaces the data without going through the update queue. Equivalent to assigning `data`, but skips
   * Lit's scheduling — worth it in a tight loop.
   */
  updateData(next: ChartInput): void {
    this.data = next
    this.frame = this.frameBuilder.build(next, this.normalizeContext())
    this.#newRows = true
    this.#flushData()
  }

  /**
   * Appends one point across every series at a shared x. The frame grows in place, so nothing is
   * re-normalised and no Lit update is scheduled: a 10 Hz feed costs one engine redraw per tick.
   * On a chart of days (`"2026-01-05"`), `x` is one of them when it is midnight in UTC, as `Date.parse('2026-01-06')` is.
   */
  appendPoint(x: number, values: readonly (number | null)[]): void {
    if (!this.frame) {
      this.frame = this.frameBuilder.build([], this.normalizeContext())
      if (!this.frame) return
    }
    const wasEmpty = !this.frame.length
    this.frameBuilder.push(this.frame, x, values, this.maxPoints)
    if (wasEmpty && this.frame.length) this.requestUpdate()
    this.#appended += 1
    this.#newRows = true
    this.#flushData()
  }

  /** Shows or hides one series, as the legend does. */
  setSeriesVisible(index: number, visible: boolean): void {
    // New rows may be waiting for their update: `index` counts their fields.
    this.#fieldsChanged()
    this.#followFields()
    const next = new Set(this.hiddenSeries)
    if (visible) next.delete(index)
    else next.add(index)
    this.hiddenSeries = next
    this.adapter?.setSeriesVisibility(index, visible)
    this.notifyLegendChange()

    const series = this.resolvedSeries[index]
    if (!series) return
    this.dispatchEvent(
      new CustomEvent<ChartSeriesToggleEventDetail>('series-toggle', {
        detail: { seriesIndex: index, series, visible, hidden: [...next] },
      }),
    )
  }

  /** Highlights a series, slice or set by key, or clears the highlight with `null`, and fires `series-highlight`. */
  highlight(key: string | null): void {
    if (this.highlighted === key) return
    this.highlighted = key
    this.dispatchEvent(new CustomEvent<ChartSeriesHighlightEventDetail>('series-highlight', { detail: { key } }))
  }

  /**
   * Selects the points inside a rectangle given in axis values, as drawing it does, or clears the selection with
   * `null`, and fires `points-select`. For a selection made without a pointer (a form, a button, a stored view). Works
   * once the chart has drawn, and needs `area-select`. On a category axis, as a candlestick chart's, `x` is the row index.
   */
  selectArea(area: ChartArea | null): void {
    // Rows set just before this are the ones meant.
    if (this.hasUpdated && this.isUpdatePending) this.performUpdate()
    if (!this.areaSelect || !this.selectsAreas || !this.adapter) return
    if (area && ![area.x, area.x2, area.y, area.y2].every(Number.isFinite)) return
    if (!area && !this.#areaSelect.area) return
    this.#areaSelect.set(area && { x: Math.min(area.x, area.x2), x2: Math.max(area.x, area.x2), y: Math.min(area.y, area.y2), y2: Math.max(area.y, area.y2) })
  }

  #areaSelect = new AreaSelect({
    enabled: () => this.areaSelect && this.selectsAreas,
    holds: () => this.areaSelectTrigger === 'hold',
    adapter: () => this.adapter,
    plot: () => this.plotElement ?? null,
    layer: () => this.renderRoot?.querySelector<HTMLElement>('.selection-layer') ?? null,
    // Most engines have said so already.
    started: () => {
      if (this.#hovered) this.handleEngineHover(null)
    },
    rested: () => this.#moveTooltipsAside(),
    selected: (area) => this.#announceArea(area),
  })

  #announceArea(area: ChartArea | null): void {
    this.adapter?.flush?.()
    const box = area && this.#areaSelect.boxOf(area)
    // A hair wider: a point exactly on a bound is inside, whatever converting it to pixels rounds to.
    const around = box && { left: box.left - 0.01, right: box.right + 0.01, top: box.top - 0.01, bottom: box.bottom + 0.01 }
    // The engine keeps what it last drew while the chart shows its empty, loading or error state instead.
    const items = (around && this.dataState === 'ready' && this.adapter?.itemsWithin?.(around)) || []
    const points = items.flatMap((item) => this.selectedPointAt(item) ?? []).sort((a, b) => a.seriesIndex - b.seriesIndex || a.index - b.index)
    this.dispatchEvent(new CustomEvent<ChartPointsSelectEventDetail>('points-select', { detail: { points, area } }))
  }

  /** The detail of one datum the engine found inside the rectangle. A chart whose engine indexes are not its rows overrides it. */
  protected selectedPointAt(detail: { index: number; seriesIndex: number }): ChartPointEventDetail | undefined {
    return this.pointAt(detail.index, detail.seriesIndex)
  }

  /**
   * The `key`, `pressed`, `dimmed` and `toggle` of one legend entry under the current `legend-action`. Every chart's
   * `legendItems` goes through this, so a linked `c2-chart-legend` follows the mode without knowing it.
   */
  protected legendEntryState(
    key: string,
    visible: boolean,
    setVisible: (visible: boolean) => void,
  ): Pick<ChartLegendItem, 'key' | 'pressed' | 'dimmed' | 'toggle'> {
    if (this.legendAction === 'highlight') {
      const active = this.highlighted === key
      return { key, pressed: active, dimmed: this.highlighted !== null && !active, toggle: () => this.highlight(active ? null : key) }
    }
    return { key, pressed: visible, dimmed: !visible, toggle: () => setVisible(!visible) }
  }

  /** Current entries for a linked `c2-chart-legend`. */
  getLegendItems(): ChartLegendItem[] {
    return this.legendItems()
  }

  /** Current hover model for a linked `c2-chart-tooltip`. */
  getTooltipContext(): ChartTooltipContext | null {
    return this.#tooltipContext
  }

  /** Plot bounds used to place a linked floating tooltip in viewport coordinates. */
  getPlotBounds(): DOMRect {
    return (this.plotElement ?? this).getBoundingClientRect()
  }

  /**
   * Registers an external legend, which lists the series in the chart's place until it disconnects. A key the chart
   * adds to its own legend (colour key, size key) stays in the chart, at its `legend` position.
   */
  registerLegendPresenter(presenter: HTMLElement): void {
    this.#legendPresenters.add(presenter)
    this.hasLinkedLegend = this.#legendPresenters.size > 0
  }

  /** Removes an external legend registration. */
  unregisterLegendPresenter(presenter: HTMLElement): void {
    this.#legendPresenters.delete(presenter)
    this.hasLinkedLegend = this.#legendPresenters.size > 0
  }

  /** Registers an external tooltip and suppresses the built-in tooltip until it disconnects. */
  registerTooltipPresenter(presenter: ChartTooltipPresenter): void {
    this.#tooltipPresenters.add(presenter)
    this.hasLinkedTooltip = this.#tooltipPresenters.size > 0
    if (this.#outOfSight) presenter.stepAside?.(true)
  }

  /** Removes an external tooltip registration. */
  unregisterTooltipPresenter(presenter: HTMLElement): void {
    this.#tooltipPresenters.delete(presenter)
    this.hasLinkedTooltip = this.#tooltipPresenters.size > 0
  }

  /** Notifies linked legends after a subclass changes a data-shaped legend such as pie slices. */
  protected notifyLegendChange(): void {
    this.dispatchEvent(new CustomEvent<ChartLegendChangeEventDetail>('legend-change', { detail: { items: this.getLegendItems() } }))
  }

  /** The series in draw order: `c2-chart-series` children when present, otherwise the `series` property. */
  get resolvedSeries(): ChartSeriesConfig[] {
    if (this.seriesElements.length > 0) {
      return this.seriesElements.filter((element) => !element.hidden).map((element) => element.toConfig())
    }
    if (this.series && this.series.length > 0) return this.series.filter((series) => !series.hidden)
    const series = this.inferredSeries()
    this.#inferred = series.map((item) => item.field)
    return series
  }

  /**
   * The series to draw when nothing was declared: every numeric field of the first row that has one, except `x-field`
   * and `label-field`. A chart that draws every series adds the fields empty in that row whose first value is a number.
   *
   * This reads `data` rather than the normalised frame on purpose: the frame is built *from* the series list, and a
   * series named by its position would look up a field that does not exist in the rows and read every value as a gap.
   */
  protected inferredSeries(): ChartSeriesConfig[] {
    const rows: unknown = this.data
    this.#placed = true
    const named = (fields: string[]) => {
      this.#placed = false
      return fields.map((field) => ({ field, label: humanize(field) }))
    }
    const columns = (count: number) => Array.from({ length: count }, (_, index) => ({ field: `${index}`, label: this.chartMsg.t('seriesNumber', index + 1) }))
    const unnamed = (count: number) => (count === 1 ? [{ field: 'value', label: this.chartMsg.t('value') }] : columns(count))
    // Points appended to no data go on with the names of the last rows. The columns of a frame have none.
    if (!Array.isArray(rows) || rows.length === 0) {
      const count = this.frame?.length ? this.frame.columns.length : 0
      return count && !isChartFrame(rows) && this.#lendsNames && this.#known.length === count ? named(this.#known) : unnamed(count)
    }
    const first = firstEntry(rows)
    // A bare `number[]` is one series plotted against its own index. So is a list of gaps, until its values arrive.
    if (typeof first === 'number' || first === undefined) return unnamed(1)
    // Columnar input carries no names; the first column is x, so the rest are the series in order.
    if (Array.isArray(first) || ArrayBuffer.isView(first)) return columns(rows.length - 1)

    // Read for every point of a selection, and an empty field sends it down all the rows: kept until they change.
    const key = [rows.length, this.revision, this.xField, this.labelField].join()
    if (this.#fields?.rows !== rows || this.#fields.key !== key) {
      this.#fields = { rows, key, fields: inferFields(rows, [this.xField, this.labelField], this.drawsEverySeries, this.isMeasure) }
    }
    return named(this.#fields.fields)
  }

  #fields?: { rows: unknown; key: string; fields: string[] }

  /** Whether every inferred series is drawn. One that draws the first alone must not take a field that starts empty for it. */
  protected get drawsEverySeries(): boolean {
    return false
  }

  /** Whether a field holding this value is a series to infer. */
  protected isMeasure(value: unknown): boolean {
    return typeof value === 'number'
  }

  /** The colour a series draws with: its own `color`, else its palette slot. */
  protected colorOf(series: ChartSeriesConfig, index: number, theme: ChartTheme = this.themeController.theme): string {
    return series.color ?? theme.palette[index % theme.palette.length]
  }

  // ------------------------------------------------------------ internals ---

  protected normalizeContext(): NormalizeContext {
    const series = this.resolvedSeries
    return {
      xField: this.xField,
      labelField: this.labelField,
      series,
      signature: `${this.xField}|${this.labelField}|${this.xType}|${series.map((item) => item.field).join(',')}`,
    }
  }

  protected buildContext(): ChartBuildContext {
    return {
      theme: this.themeController.theme,
      series: this.resolvedSeries,
      hidden: this.hiddenSeries,
      labels: this.frame?.labels,
      highlighted: this.highlighted === null ? -1 : this.resolvedSeries.findIndex((series) => series.field === this.highlighted),
      width: this.#measured.width || this.plotElement?.clientWidth || 0,
      height: this.#measured.height || this.plotElement?.clientHeight || 0,
    }
  }

  /** True once there is something to draw and somewhere to draw it. */
  #canRender(): boolean {
    if (!this.#visible || this.stateError || this.loading || this.sourceState === 'loading' || !this.readyToDraw) return false
    if (!this.plotElement || !this.frame || (this.frame.length === 0 && !this.rendersWithoutData)) return false
    const { width, height } = this.buildContext()
    return width > 0 && height > 0
  }

  /** The language changed since the engine was last given its options. */
  #renamed = false

  /** The fields last inferred from the rows, and those the engine was last told to draw. */
  #inferred: string[] = []
  #drawn = this.#inferred

  #engineOptions(context: ChartBuildContext): unknown {
    this.#drawn = this.#inferred
    return this.buildOptions(context)
  }

  /** The fields of the last rows that had some. */
  #known: string[] = []

  /** Whether the inferred series are named by their place in the data, not by a field: now, and before. */
  #placed = false
  #wasPlaced = true

  /** Whether points appended to no data take the names of `#known`: not after another shape of data, nor from another source. */
  #lendsNames = false

  /** Fields the reader hid that the last rows did not have: hidden again when they come back. */
  #away: string[] = []

  /** What the reader hid stays on its field when the fields move, or on its place without one. */
  #followFields(): void {
    const [before, now] = [this.#known, this.#inferred]
    if (!now.length) return
    const placed = this.#placed || this.#wasPlaced
    this.#wasPlaced = this.#placed
    this.#lendsNames = !this.#placed
    if (now.join() === before.join()) return
    this.#known = now
    if (placed || !this.drawsEverySeries) {
      this.#away = []
      return
    }
    // The engine knows them by index too, and is told the new ones after its rebuild.
    for (const index of this.hiddenSeries) this.adapter?.setSeriesVisibility(index, true)
    const names = [...this.#away, ...[...this.hiddenSeries].flatMap((index) => before[index] ?? [])]
    this.#away = names.filter((name) => !now.includes(name))
    this.hiddenSeries = new Set(names.map((name) => now.indexOf(name)).filter((index) => index >= 0))
  }

  /** Whether the rows now hold other fields than the engine draws. */
  #fieldsChanged(): boolean {
    return this.resolvedSeries && this.#drawn.join() !== this.#inferred.join()
  }

  async #sync(): Promise<void> {
    if (!this.#canRender()) return
    if (!this.adapter) {
      await this.#createChart()
      return
    }
    let restore = false
    if (this.#optionsDirty) {
      // Another language may have renamed the series, and ECharts hides them by name.
      restore = this.#optionsMode === 'replace' || this.#renamed
      this.#renamed = false
      this.#optionsDirty = false
      this.adapter.setOptions(this.#engineOptions(this.buildContext()), this.#optionsMode)
      this.#optionsMode = 'merge'
      // uPlot rebuilds the instance inside `setOptions`, so the data has to go back in.
      this.#dataDirty = true
    }
    if (this.#dataDirty) this.#flushData()
    if (restore) this.restoreVisibility(this.adapter)
  }

  async #createChart(): Promise<void> {
    if (this.#creating || !this.plotElement || !this.frame) return
    this.#creating = true
    this.settleEngine()
    try {
      const adapter = await this.createAdapter()
      // The element may have been removed, or torn down, while the engine chunk was in flight.
      if (!this.isConnected || !this.plotElement) {
        adapter.destroy()
        return
      }
      const context = this.buildContext()
      await adapter.create(this.plotElement, this.#engineOptions(context), this.projectData(this.frame, context), {
        hover: (reported, again) => {
          const detail = reported && again ? this.repeatedPoint(reported) : reported
          if (this.#areaSelect.dragging) return
          // New rows have an engine tell again of the point its cursor is still on. A press on the plot ends the wait first.
          if (this.hoverEnding && detail) return
          // The rows went, say, and its cursor would find the next ones: it lets go for good.
          if (this.#outsidePress && !detail) return this.#endHover()
          this.#repeats = Boolean(detail && again && this.#knows(detail))
          // The same point with something else to say: the tooltip is written again.
          if (again && !this.#repeats) this.hoverContext = null
          this.#followPresses(detail !== null)
          this.handleEngineHover(detail)
          this.#repeats = false
        },
        click: (detail) => this.handleEngineClick(detail),
        rangeChange: (detail) => this.handleEngineRangeChange(detail),
        zoom: (asked, shown) => {
          if (!this.zooms) return
          this.#zoom = asked
          this.#zoomEnded = false
          this.handleEngineRangeChange(shown)
        },
        zoomReset: () => {
          if (!this.#zoom) return
          this.#zoom = undefined
          this.#zoomEnded = true
          this.#flushData()
        },
        viewChange: (detail) => this.handleEngineViewChange(detail),
        draw: () => {
          this.#placeAnnotations()
          this.#areaSelect.place()
        },
      })
      this.adapter = adapter
      this.#optionsDirty = false
      this.#dataDirty = false
      this.#settleZoom()
      if (this.#zoom) adapter.setData(this.projectData(this.frame, context), this.#zoom)
      this.#newRows = false
      this.restoreVisibility(adapter)
      this.internals.states.add(`engine-${adapter.engine}`)
      this.internals.states.add('ready')
      this.#placeAnnotations()
      this.#areaSelect.place()
      this.dispatchEvent(new CustomEvent('chart-ready', { detail: { engine: adapter.engine } }))
      this.#tellZoomEnd()
      if (this.#moved) this.notifyLegendChange()
      this.#moved = false
    } catch (error) {
      this.engineFailed = true
      this.dispatchEvent(new CustomEvent('chart-error', { detail: { error } }))
    } finally {
      this.#creating = false
    }
  }

  /** Ends the reader's zoom when what is about to be drawn is no longer what they zoomed. */
  #settleZoom(): void {
    if (!this.#zoom || (this.zooms && !this.#newRows)) return
    this.#zoom = undefined
    this.#zoomEnded = true
  }

  /**
   * Fires `range-change` for a zoom that ended, with the range of all the rows: once there are some, and after the update
   * that ended it, since a property set by a listener during an update would be lost.
   */
  #tellZoomEnd(): void {
    if (!this.#zoomEnded || this.#tellingZoom) return
    this.#tellingZoom = true
    queueMicrotask(() => {
      this.#tellingZoom = false
      const range = this.#zoomEnded && this.frame?.length ? this.adapter?.xRange?.() : undefined
      if (!range) return
      this.#zoomEnded = false
      this.handleEngineRangeChange(range)
    })
  }

  /** Whether the reader can zoom the x axis. */
  protected get zooms(): boolean {
    return false
  }

  #flushData(): void {
    if (!this.adapter || !this.frame) return
    this.#dataDirty = false
    this.#settleZoom()
    const projected = this.projectData(this.frame, this.buildContext())
    if (this.#appended > 0 && this.adapter.appendData) this.adapter.appendData(projected, this.#appended)
    else this.adapter.setData(projected, this.#zoom)
    this.#newRows = false
    this.#tellZoomEnd()
    this.#appended = 0
    // The data path skips Lit's update; the hidden table follows at most once a frame, so a live feed does not rebuild it per tick.
    this.#scheduleAccessibleView()
    if (this.legendDependsOnData) {
      // The data path skips Lit's update, so a legend drawn from the data (pie slices) is refreshed here.
      this.#renderLegendEntries()
      this.notifyLegendChange()
    }
  }

  #handleResize(entries: ResizeObserverEntry[]): void {
    const rect = entries[entries.length - 1]?.contentRect
    if (!rect) return
    if (rect.width === 0 || rect.height === 0) warnIfPlotCollapsed(this)
    else this.themeController.rendered()
    if (Math.abs(rect.width - this.#measured.width) < RESIZE_EPSILON && Math.abs(rect.height - this.#measured.height) < RESIZE_EPSILON) return
    this.#measured = { width: rect.width, height: rect.height }
    // Straight to the engine, never `requestUpdate()`: that would be the observe/render/layout loop.
    this.adapter?.resize(rect.width, rect.height)
    // Also what came while there was no room to draw it, as in a closed tab.
    if (!this.adapter || this.#optionsDirty) void this.#sync()
  }

  private handleThemeChange(): void {
    // A real reactive key keeps shouldUpdate() out of its data-only fast path. willUpdate() marks options dirty from
    // the same key and updated() pushes exactly one refresh into the engine.
    this.themeRevision += 1
  }

  #handleSlotChange = (): void => this.#collectSeries(true)

  #handleSeriesChange = (event: Event): void => {
    // The children's change event is internal plumbing; it must not escape the chart.
    event.stopPropagation()
    this.#collectSeries()
  }

  #collectSeries(onlyIfChanged = false): void {
    // Before the first render there is no slot yet, and after hydrating server-rendered markup its `slotchange`
    // has already fired, before Lit bound the listener. The default slot's assignment is the host's
    // unslotted element children, so read those directly until the slot can answer.
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>('slot.definitions')
    const assigned = slot ? slot.assignedElements({ flatten: true }) : Array.from(this.children).filter((element) => !element.hasAttribute('slot'))

    const found: ChartSeries[] = []
    for (const element of assigned) {
      // Matched by tag rather than `instanceof`, and searched at any depth: in the docs site every element
      // of an example is its own Astro island, so a definition arrives wrapped in one or more hosts.
      if (element.localName === SERIES_TAG) found.push(element as ChartSeries)
      else found.push(...Array.from(element.querySelectorAll<ChartSeries>(SERIES_TAG)))
    }

    // An element that has not been upgraded yet has no `toConfig`. The definition is registered by this
    // module, so upgrading is synchronous and makes the collection independent of hydration order.
    if (!isServer && typeof customElements !== 'undefined') {
      for (const element of found) customElements.upgrade(element)
    }

    // The same definitions again (the first `slotchange` after the early read) must not schedule an update. A
    // definition's own change event always does, since the elements are the same but their config is not.
    if (onlyIfChanged && found.length === this.seriesElements.length && found.every((element, index) => element === this.seriesElements[index])) return
    this.seriesElements = found
  }

  #paused = false
  /** Kept when data of the application replaces the error, so that `retry()` can still ask for the missing window. */
  #windowFailed = false
  /** The rows of a window that loaded but could not be drawn. */
  #undrawable: unknown
  /** The application set data in place of the error: another failure of the same source leaves it on show. */
  #fallback = false
  #boundSource?: ChartDataSource

  /** Requests a fresh window and replaces the live subscription. */
  refresh(): void {
    if (this.dataSource && this.isConnected) this.#bindDataSource()
  }

  /** Fetches the window again after a source failure. */
  retry(): void {
    if (this.#windowFailed) this.refresh()
  }

  /** Aborts the pending window and stops the live feed until refresh or a new source. */
  cancelLoad(): void {
    if (!this.#unsubscribe) return
    this.#paused = true
    this.#unsubscribe()
    this.#unsubscribe = undefined
    if (this.sourceState === 'loading') this.sourceState = undefined
  }

  /** The source changed, and none of its windows has loaded yet. */
  #otherSource = false

  #bindDataSource(): void {
    this.#paused = false
    this.#unsubscribe?.()
    this.#unsubscribe = undefined
    const source = this.dataSource
    if (source !== this.#boundSource) {
      this.#fallback = false
      this.#otherSource = true
    }
    this.#boundSource = source
    this.sourceState = source ? 'loading' : undefined
    this.#windowFailed = false
    this.#undrawable = undefined
    if (!source) return

    const controller = new AbortController()
    const { signal } = controller
    const current = () => !signal.aborted && source === this.dataSource
    this.#unsubscribe = () => controller.abort()
    const load = async () => {
      let loaded = false
      try {
        const result = await source.getWindow({ maxPoints: this.maxPoints || 2000, signal })
        if (!current()) return
        const { data } = result
        this.sourceState = undefined
        loaded = true
        this.#fallback = false
        // The points of another source are not named after the rows before it.
        if (this.#otherSource) {
          this.#otherSource = false
          this.#lendsNames = false
        }
        this.updateData(data)
      } catch (error) {
        if (!current()) return
        this.sourceState = this.#fallback && this.frame?.length ? undefined : 'error'
        this.#windowFailed = true
        if (loaded) this.#undrawable = this.data
        this.dispatchEvent(new CustomEvent('chart-error', { detail: { error } }))
      }
    }
    if (source.subscribe) {
      const stop = source.subscribe((x, values) => {
        if (current()) this.appendPoint(x, values)
      })
      this.#unsubscribe = () => {
        controller.abort()
        stop()
      }
    }
    void load()
  }

  /** The engine reports a new x window, from a zoom or a brush. A chart that owns its window itself overrides it. */
  protected handleEngineRangeChange(detail: ChartRangeEventDetail): void {
    this.dispatchEvent(new CustomEvent<ChartRangeEventDetail>('range-change', { detail }))
  }

  /** The engine reports a zoom or pan of the view. Only the map chart has one. */
  protected handleEngineViewChange(_detail: { zoom: number }): void {}

  /** The point to tell of after the chart was built anew: the one under the pointer, unless the keyboard is on one of its own. */
  protected repeatedPoint(detail: { index: number; seriesIndex: number; px: number; py: number }): {
    index: number
    seriesIndex: number
    px: number
    py: number
  } {
    return detail
  }

  /** What the engine last reported as hovered, and the tooltip model made of it. */
  #told: { index: number; seriesIndex: number; px: number; py: number } | null = null
  #toldContext: ChartTooltipContext | null = null
  /** The chart puts its own marks right for a point the application has heard of, and tells it nothing. */
  #repeats = false

  /**
   * Whether a point the engine tells of again, after it was built anew, says what the application has already heard. One
   * that sets new options for each `point-hover` would otherwise have the chart built again for ever.
   */
  #knows(detail: { index: number; seriesIndex: number; px: number; py: number }): boolean {
    const before = this.#toldContext
    if (!this.#hovered || !before || !this.frame || this.#told?.index !== detail.index || this.#told.seriesIndex !== detail.seriesIndex) return false
    return saysTheSame(before, this.tooltipContextAt(detail))
  }

  /** The engine reports a hovered datum, or `null` when the pointer leaves. A chart with its own events extends this. */
  protected handleEngineHover(
    detail: {
      index: number
      seriesIndex: number
      px: number
      py: number
      mark?: ChartTooltipContext['mark']
      name?: string
      component?: string
      dataType?: string
    } | null,
  ): void {
    this.#hovered = Boolean(detail && this.frame)
    if (!detail || !this.frame) {
      this.#closeTooltip()
      this.dispatchEvent(new CustomEvent<ChartPointEventDetail | null>('point-hover', { detail: null }))
      return
    }
    const context = this.tooltipContextAt(detail)
    this.#told = detail
    this.#toldContext = context
    if (!this.#repeats) {
      this.#hoveredSince = true
      this.#reachedByKey = this.#keyed
    }
    const tooltipContext = this.tooltip === 'none' ? null : context
    this.#tooltipContext = tooltipContext
    if (tooltipContext) this.#followScrollers()
    this.#setHover(this.hasLinkedTooltip ? null : tooltipContext)
    // Another point may be in sight; the same one, told of again with new rows, is where it was.
    if (this.#outOfSight) this.#lookForPoint()
    if (this.#repeats) {
      if (tooltipContext) for (const presenter of this.#tooltipPresenters) presenter.follow?.(tooltipContext)
      return
    }
    this.dispatchEvent(new CustomEvent<ChartTooltipContext | null>('tooltip-change', { detail: tooltipContext }))
    const point = this.pointAt(detail.index, detail.seriesIndex)
    if (point) this.dispatchEvent(new CustomEvent<ChartPointEventDetail>('point-hover', { detail: point }))
  }

  #closeTooltip(): void {
    this.#tooltipContext = null
    this.#pointerAt = null
    this.#sight?.disconnect()
    this.#setOutOfSight(false)
    this.#tooltipPlace.clear()
    this.#scrollers?.abort()
    this.#scrollers = undefined
    this.#setHover(null)
    this.dispatchEvent(new CustomEvent<ChartTooltipContext | null>('tooltip-change', { detail: null }))
  }

  /** What is under the pointer now. `hoverContext` is what was rendered: its position is from when the pointer came to the datum. */
  #latest: ChartTooltipContext | null = null

  /**
   * Positions the tooltip imperatively. A pointer move must not schedule a Lit update, so coordinates
   * are written straight to the node; only a change of hovered index re-renders, and only when the body is
   * actually dynamic.
   */
  #setHover(context: ChartTooltipContext | null): void {
    const previous = this.hoverContext
    this.#latest = context
    if (context) this.#positionTooltip(context)
    // Same datum, new position: the direct placement above is the whole update, so the template is left alone and
    // a 60 Hz pointer move costs no Lit work at all. Assigning the state property is what schedules a
    // render, so the early return has to skip the assignment too.
    if (
      previous &&
      context &&
      previous.index === context.index &&
      (this.tooltip !== 'item' || previous.entries[0]?.seriesIndex === context.entries[0]?.seriesIndex)
    )
      return
    this.hoverContext = context
  }

  /**
   * The built-in tooltip remains part of this shadow tree so slots, parts and inherited chart variables keep
   * working, but a manual popover promotes its box to the top layer. That escapes the plot's paint clipping
   * and any `overflow: hidden` ancestor without moving consumer-owned nodes into `document.body`.
   */
  #syncTooltipPopover(): void {
    const tooltip = this.tooltipElement
    if (!tooltip) return
    const shouldShow = Boolean(this.hoverContext && this.tooltip !== 'none' && !this.hasLinkedTooltip)
    const shown = tooltip.matches(':popover-open')
    if (shouldShow && !shown) {
      try {
        tooltip.showPopover()
      } catch {
        return
      }
      // What the application puts in the slot may come later, and be wider than the room left beside the edge of the window.
      this.#tooltipSize ??= new ResizeObserver(() => {
        if (this.hoverContext) this.#positionTooltip(this.#latest ?? this.hoverContext)
      })
      this.#tooltipSize.observe(tooltip)
    } else if (!shouldShow && shown) {
      try {
        tooltip.hidePopover()
      } catch {
        // It may already have been dismissed while the chart was disconnecting.
      }
      this.#tooltipSize?.disconnect()
      return
    }
    if (shouldShow && this.hoverContext) this.#positionTooltip(this.#latest ?? this.hoverContext)
  }

  /**
   * Places the top-layer bubble beside its datum, flipping and shifting it at the edges of the window as the datum is hovered.
   * Laid out in the page, a scroll moves both at once: one placed by a script comes a frame late and trembles.
   */
  #positionTooltip(context: ChartTooltipContext): void {
    const tooltip = this.tooltipElement
    if (!tooltip?.matches(':popover-open')) return
    const { left, top } = this.#tooltipPlace.of(this, context, tooltip.getBoundingClientRect(), this.tooltipPlacement)
    const { scrollX, scrollY } = window
    const plot = this.getPlotBounds()
    this.#plotAt = { left: plot.left, top: plot.top, scrollX, scrollY }
    tooltip.style.position = this.#inPage ? '' : 'fixed'
    const zoom = zoomOf(tooltip)
    tooltip.style.left = `${(left + (this.#inPage ? scrollX : 0)) / zoom}px`
    tooltip.style.top = `${(top + (this.#inPage ? scrollY : 0)) / zoom}px`
  }

  /** The row of the frame that holds a series' value at an index of the engine. A chart that gives the engine other rows overrides it. */
  protected rowOf(_seriesIndex: number, index: number): number {
    return index
  }

  /** The name of a row of the frame, from its `label-field`: what is written for its x. */
  protected labelOf(row: number): string | undefined {
    return this.frame?.labels?.[row]
  }

  /** The tooltip model for a hovered datum. A chart whose data is not a frame of series columns overrides it. */
  protected tooltipContextAt(detail: {
    index: number
    seriesIndex: number
    px: number
    py: number
    rowX?: number
    mark?: ChartTooltipContext['mark']
  }): ChartTooltipContext {
    const { px, py, rowX } = detail
    const frame = this.frame as ChartFrame
    const theme = this.themeController.theme
    const series = this.resolvedSeries
    const row = this.rowOf(detail.seriesIndex, detail.index)
    const x = columnValue(frame.x, row) ?? row
    const entries: ChartTooltipEntry[] = []

    series.forEach((item, index) => {
      if (this.hiddenSeries.has(index)) return
      if (this.tooltip === 'item' && index !== detail.seriesIndex) return
      const column = frame.columns[index]
      if (!column) return
      const value = columnValue(column, this.rowOf(index, detail.index))
      entries.push({
        seriesIndex: index,
        series: item,
        value,
        formatted: value === null ? '—' : (item.format?.(value) ?? this.formatValue(value)),
        color: this.colorOf(item, index, theme),
      })
    })

    return {
      index: row,
      x,
      formattedX: this.labelOf(row) ?? this.formatX(x),
      entries,
      px,
      py,
      // A tooltip at the side clears both the finger and the row it tells of.
      ...(rowX === undefined ? {} : { mark: { x: Math.min(px, rowX), y: py, width: Math.abs(px - rowX), height: 0 } }),
    }
  }

  /** The `point-hover`/`point-click` detail for a datum, or `undefined` to fire neither. */
  protected pointAt(index: number, seriesIndex: number): ChartPointEventDetail | undefined {
    const frame = this.frame
    const series = this.resolvedSeries[seriesIndex]
    if (!frame || !series) return undefined
    const row = this.rowOf(seriesIndex, index)
    return {
      index: row,
      seriesIndex,
      series,
      x: columnValue(frame.x, row) ?? row,
      y: frame.columns[seriesIndex] ? columnValue(frame.columns[seriesIndex], row) : null,
      label: this.labelOf(row),
    }
  }

  /**
   * The engine reports a clicked datum: `point-click` fires, and unless a listener cancels it the clicked series is
   * highlighted, or the highlight cleared when it already was. A chart with its own events extends this.
   */
  protected handleEngineClick(detail: { index: number; seriesIndex: number; name?: string; component?: string; dataType?: string }): void {
    const point = this.pointAt(detail.index, detail.seriesIndex)
    if (!point) return
    const event = new CustomEvent<ChartPointEventDetail>('point-click', { detail: point, cancelable: true })
    this.dispatchEvent(event)
    if (event.defaultPrevented) return
    const key = this.highlightKeyAt(detail)
    if (key !== undefined) this.highlight(this.highlighted === key ? null : key)
  }

  /**
   * What a click on this datum highlights: its series field. A chart with a single series has nothing to set apart,
   * so it returns `undefined`; a pie overrides this to name the slice.
   */
  protected highlightKeyAt(detail: { index: number; seriesIndex: number }): string | undefined {
    const series = this.resolvedSeries
    return series.length > 1 ? series[detail.seriesIndex]?.field : undefined
  }

  /** Formats an x value for the tooltip. Time charts get a date, everything else a number. */
  protected formatX(value: number): string {
    if (this.xType === 'time') {
      const { frame } = this
      const date = new Date(value)
      // An annotation may have an hour among days. So has a row without a date, by its place alone: it is written as a day.
      const isDay = frame?.days && (date.getTime() % 86_400_000 === 0 || frame.x.includes(value))
      return dateTimeFormat(this.intlLocale, { dateStyle: 'medium', ...(isDay ? { timeZone: 'UTC' } : { timeStyle: 'short' }) }).format(date)
    }
    return this.formatValue(value)
  }

  /**
   * How much time the chart currently covers, in milliseconds, or `0` when that is not a meaningful question.
   * Axis labels are chosen from it: a day of five-minute samples and a year of daily ones want different ticks.
   */
  protected xSpan(): number {
    const frame = this.frame
    if (!frame || frame.length < 2) return 0
    const first = Number(frame.x[0])
    const last = Number(frame.x[frame.length - 1])
    return Number.isFinite(first) && Number.isFinite(last) ? Math.abs(last - first) : 0
  }

  /** Formats a y value for the tooltip and the built-in labels. */
  protected formatValue(value: number): string {
    return numberFormat(this.intlLocale, { maximumFractionDigits: 2 }).format(value)
  }

  // --------------------------------------------------------------- render ---

  protected override render(): TemplateResult {
    this.#renderedState = this.dataState
    const legendBefore = this.legend === 'top' || this.legend === 'start'
    const legendAfter = this.legend === 'bottom' || this.legend === 'end'
    const legend = legendBefore || legendAfter ? this.renderLegend() : nothing
    // `start`/`end` are the inline edges: the legend sits beside the plot, not above or below it. Without
    // this the frame stays a column and they differ from `top`/`bottom` only in stacking their own entries.
    const side = this.legend === 'start' || this.legend === 'end'
    // The chart's own controls stay over the plot. They keep the part they have always had, so page CSS still moves them.
    const plotControls = this.renderActionsExtras()
    // The actions take the end of the legend's row, clear of the data; with no such row they have their own, above the plot.
    // A server cannot see the slot: until the client knows, the box is there but takes no room of its own.
    const actions = html`<div class="actions ${this.#actions === 'filled' ? 'actions--filled' : ''}" part="actions" ?hidden=${this.#actions === 'empty'}>
      <slot name="actions" @slotchange=${this.#handleActionsChange}></slot>
    </div>`
    this.#besideLegend = this.actionsBesideLegend
    const hasRow = legend !== nothing && !side && this.#besideLegend
    // Without actions the row is no box at all: the legend is laid out by the frame itself.
    const legendRow = hasRow ? html`<div class="legend-row ${this.#actions === 'empty' ? 'legend-row--bare' : ''}">${legend}${actions}</div>` : legend
    return html`
      ${hasRow ? nothing : actions}
      <div class="frame ${side ? 'frame--side' : ''}" part="frame" aria-busy=${this.#renderedState === 'loading' ? 'true' : 'false'}>
        ${legendBefore ? legendRow : nothing}
        <div
          class="plot-area ${this.areaSelect && this.selectsAreas ? 'plot-area--select' : ''} ${this.areaSelectTrigger === 'hold' ? 'plot-area--hold' : ''}"
          part="plot-area"
          @pointerdown=${this.#areaSelect.handlePointerDown}
          @touchmove=${this.areaSelect && this.selectsAreas ? this.#areaSelect.handleTouchMove : nothing}
          @click=${this.#areaSelect.handleClick}
        >
          <!-- No bindings inside: Lit never patches this node, so the engine's canvas survives updates. -->
          <div class="plot" part="plot"></div>
          <div class="overlay" part="overlay">
            ${
              this.areaSelect && this.selectsAreas
                ? html`<div class="selection-layer" hidden>
                    <div class="selection" part="selection"></div>
                    <div class="selection-start" hidden></div>
                  </div>`
                : nothing
            }
            ${this.renderAnnotations()}
            <div class="tooltip" part="tooltip" role="tooltip" popover="manual">${this.renderTooltipBody()}</div>
            ${plotControls === nothing ? nothing : html`<div class="plot-controls" part="actions">${plotControls}</div>`} ${this.renderOverlayExtras()}
          </div>
          ${this.renderState()}
        </div>
        ${legendAfter ? legendRow : nothing}
      </div>
      ${this.usesSharedAccessibleView ? html`<div class="a11y-root"></div>` : nothing}
      <div class="theme-probe" aria-hidden="true">${PROBE_COLORS.map(() => html`<i></i>`)}<span class="axis-font-probe"></span></div>
      <!-- slot-presence-policy: series definitions are data inputs, not conditional presentation regions; collection is reconciled by the chart lifecycle. -->
      <slot class="definitions" @slotchange=${this.#handleSlotChange}></slot>
    `
  }

  /** The annotation layer. Every box starts hidden; `#placeAnnotations` shows, positions and names it once the engine can say where. */
  private renderAnnotations(): TemplateResult | typeof nothing {
    const annotations = this.drawsAnnotations ? (this.annotations ?? []) : []
    this.#renderedAnnotations = annotations
    if (annotations.length === 0) return nothing
    return html`
      <div class="annotations" part="annotations" role="group" aria-label=${this.chartMsg.t('annotations')}>
        ${annotations.map(
          (annotation, index) => html`
            <div class="annotation annotation--${annotation.tone ?? 'neutral'}" part="annotation" hidden>
              ${annotationEnd(annotation) !== undefined ? html`<div class="annotation-range" part="annotation-range"></div>` : nothing}
              <div class="annotation-line" part="annotation-line"></div>
              <button
                class="annotation-marker"
                part="annotation-marker"
                type="button"
                title=${annotation.label}
                @click=${() => this.#handleAnnotationClick(annotation, index)}
              ></button>
            </div>
          `,
        )}
      </div>
    `
  }

  /**
   * The marker's accessible name: its label, then where it sits, a row's label when the x is a labelled row's (as on
   * the axis), else in the tooltip's x format.
   */
  protected annotationName(annotation: ChartAnnotation): string {
    const labels = this.labelsByX()
    const at = (value: number) => labels?.get(value) ?? this.formatX(value)
    const end = annotationEnd(annotation)
    if (end === undefined) return this.chartMsg.t('annotationAt', annotation.label, at(annotation.x))
    const [from, to] = end < annotation.x ? [end, annotation.x] : [annotation.x, end]
    return this.chartMsg.t('annotationRange', annotation.label, at(from), at(to))
  }

  /** The row labels by x value, built once per frame. `undefined` when the rows carry no labels. */
  protected labelsByX(): Map<number, string> | undefined {
    const frame = this.frame
    if (!frame?.labels) return undefined
    const cached = this.#xLabels
    if (cached && cached.frame === frame && cached.revision === frame.revision && cached.length === frame.length) return cached.labels
    const labels = new Map<number, string>()
    for (let index = 0; index < frame.length; index += 1) {
      const x = columnValue(frame.x, index)
      const label = frame.labels[index]
      if (x !== null && label !== undefined && !labels.has(x)) labels.set(x, label)
    }
    this.#xLabels = { frame, revision: frame.revision, length: frame.length, labels }
    return labels
  }

  #handleAnnotationClick(annotation: ChartAnnotation, index: number): void {
    this.dispatchEvent(new CustomEvent<ChartAnnotationEventDetail>('annotation-click', { detail: { annotation, index } }))
  }

  /**
   * Positions and names every annotation box from the engine's scale. Runs after each engine draw, so a streaming tick,
   * a resize or a zoom moves the markers with the data — and renames them, since new rows can relabel an x — and it
   * writes straight to the nodes, never scheduling an update. A box wholly outside the visible x window is hidden, and
   * a range that crosses an edge is clipped to the plot.
   */
  #placeAnnotations(): void {
    const boxes = this.renderRoot?.querySelectorAll<HTMLElement>('.annotations > .annotation')
    // The array the boxes were rendered from, not `annotations`: that may already hold the next list, not yet rendered.
    const annotations = this.#renderedAnnotations
    if (!boxes || boxes.length === 0) return
    const values = annotations.flatMap((annotation) => [annotation.x, annotationEnd(annotation) ?? annotation.x])
    const geometry = this.adapter?.xGeometry?.(values) ?? null
    boxes.forEach((box, index) => {
      const annotation = annotations[index]
      const start = geometry?.offsets[index * 2]
      const end = geometry?.offsets[index * 2 + 1]
      if (!annotation || !geometry || start === null || start === undefined || end === null || end === undefined) {
        box.hidden = true
        return
      }
      const { plot, horizontal } = geometry
      const extent = horizontal ? plot.width : plot.height
      const low = Math.min(start, end)
      const high = Math.max(start, end)
      // Half a pixel of slack keeps a marker on the very first or last x, which can land a rounding error outside.
      if (high < -0.5 || low > extent + 0.5) {
        box.hidden = true
        return
      }
      const from = Math.max(0, low)
      const size = Math.min(extent, high) - from
      box.hidden = false
      box.classList.toggle('annotation--vertical', !horizontal)
      box.querySelector<HTMLElement>('.annotation-marker')?.setAttribute('aria-label', this.annotationName(annotation))
      // The marker sits at the annotation's own `x`; a range whose `x` is outside the window keeps it at the visible edge,
      // so the shading never loses the one element that names it and can be reached from the keyboard.
      const markerAt = Math.min(extent, Math.max(0, start))
      box.style.setProperty('--_marker', `${markerAt - from}px`)
      if (horizontal) {
        box.style.left = `${plot.left + from}px`
        box.style.top = `${plot.top}px`
        box.style.width = `${size}px`
        box.style.height = `${plot.height}px`
      } else {
        box.style.left = `${plot.left}px`
        box.style.top = `${plot.top + from}px`
        box.style.width = `${plot.width}px`
        box.style.height = `${size}px`
      }
    })
  }

  /** Named slot, then the renderer property, then the built-in rows — the library's three-layer fallback. */
  private renderTooltipBody(): TemplateResult {
    const context = this.hoverContext
    return html`<slot name="tooltip">${context ? (this.renderTooltip?.(context) ?? this.defaultTooltip(context)) : nothing}</slot>`
  }

  protected defaultTooltip(context: ChartTooltipContext): TemplateResult {
    return html`
      <div class="tooltip-title">${context.formattedX}</div>
      ${context.entries.map(
        (entry) => html`
          <div class="tooltip-row">
            <span class="tooltip-marker" style="background:${entry.color}"></span>
            <span class="tooltip-label">${entry.series.label ?? entry.series.field}</span>
            <span class="tooltip-value">${entry.formatted}</span>
          </div>
        `,
      )}
    `
  }

  private get stateError(): string {
    // A server cannot see the `c2-chart-series` children, so it cannot tell a chart missing a series from one whose
    // series are declared in markup: validating there rendered "needs two series" for a correct chart, and the
    // client then failed to hydrate it. The client reads the children before its first render and validates then.
    // A client hydrating that markup renders it once as the server did, then validates (see `firstUpdated`).
    if (this.error) return this.error
    if (this.engineFailed || this.sourceState === 'error') return this.chartMsg.t('loadFailed')
    return isServer || this.#hydrating || this.sourceState === 'loading' ? '' : this.validationError()
  }

  private renderState(): TemplateResult | typeof nothing {
    const error = this.stateError
    if (error) return html`<div class="state" part="state"><slot name="error">${error}</slot></div>`
    if (this.#renderedState === 'loading') return html`<div class="state" part="state"><slot name="loading">${this.chartMsg.t('loading')}</slot></div>`
    if (this.#renderedState === 'empty') {
      return html`<div class="state" part="state"><slot name="empty">${(this.emptyMessage ?? this.chartMsg.t('noData')) || nothing}</slot></div>`
    }
    return nothing
  }

  /**
   * What the legend lists. One entry per series for every cartesian chart — but a chart whose data is one
   * dimensional overrides this: a pie has a single series and many slices, and listing "Revenue" above a
   * four-slice donut tells the reader nothing.
   */
  protected legendItems(): ChartLegendItem[] {
    const series = this.resolvedSeries
    // A highlighted series that is not in these rows fades none of them.
    const lost = this.legendAction === 'highlight' && !series.some((item) => item.field === this.highlighted)
    return series.map((item, index) => ({
      label: item.label ?? item.field,
      color: this.colorOf(item, index),
      visible: !this.hiddenSeries.has(index),
      ...this.legendEntryState(item.field, !this.hiddenSeries.has(index), (visible) => this.setSeriesVisible(index, visible)),
      ...(lost && { dimmed: false }),
      series: item,
      index,
    }))
  }

  /**
   * The legend box and its slot. The generated entries are not part of this template: they are rendered into the
   * slot, as its fallback content, after every update (`#renderLegendEntries`). A server cannot see the chart's
   * `c2-chart-series` children, so entries it rendered would name inferred series, and hydration keeps
   * server-rendered values without patching them, so the page would show them for good.
   */
  private renderLegend(): TemplateResult | typeof nothing {
    const extras = this.renderLegendExtras()
    // A linked `c2-chart-legend` lists the series in the chart's place. It cannot draw what a chart adds to its own
    // legend (the heatmap's and the map's colour key, the bubble chart's size key), so that part stays here.
    if (this.hasLinkedLegend && extras === nothing) return nothing
    return html`
      <div class="legend legend--${this.legend} ${extras === nothing ? '' : 'legend--key'}" part="legend">
        ${this.hasLinkedLegend ? nothing : html`<slot name="legend" @slotchange=${this.#handleLegendSlotChange}></slot>`} ${extras}
      </div>
    `
  }

  /** Controls of the plot itself, over its top corner, such as the map chart's zoom buttons. */
  protected renderActionsExtras(): unknown {
    return nothing
  }

  /** Whether this render can count on the children. A server cannot see them, and the hydrating render must answer as it did. */
  protected get seesChildren(): boolean {
    return !isServer && !this.#hydrating
  }

  /** Whether the actions share the row of a legend above or below the plot. A chart too small for that keeps them apart. */
  protected get actionsBesideLegend(): boolean {
    return true
  }

  /** Marks laid over the plot below the tooltip, positioned by the chart itself, such as the depth chart's markers. */
  protected renderOverlayExtras(): unknown {
    return nothing
  }

  /** Content drawn after the series entries in the built-in legend, such as the bubble chart's size key. */
  protected renderLegendExtras(): unknown {
    return nothing
  }

  #accessibleViewTimer?: ReturnType<typeof setTimeout>

  /** The data-only path (live feeds): refresh the table at most once per {@link ACCESSIBLE_REFRESH_MS}, trailing. */
  #scheduleAccessibleView(): void {
    if (!this.usesSharedAccessibleView || this.#accessibleViewTimer !== undefined || isServer) return
    this.#accessibleViewTimer = setTimeout(() => {
      this.#accessibleViewTimer = undefined
      this.#renderAccessibleView()
    }, ACCESSIBLE_REFRESH_MS)
  }

  // `aria-label` names the plot (see `accessibleSummary`), so a change to it must re-render the accessible view.
  static override get observedAttributes(): string[] {
    return [...super.observedAttributes, 'aria-label']
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    super.attributeChangedCallback(name, old, value)
    if (name === 'aria-label' && old !== value) this.requestUpdate()
  }

  /** The heading of the hidden table's first column, which names each row: the label or x field, else "Item". */
  protected get accessibleRowHeading(): string {
    return this.labelField || this.xField || this.chartMsg.t('item')
  }

  /** The plot's accessible name: the author's `aria-label` on the host, else a summary of the chart type, series and size. */
  protected accessibleSummary(resolved: ChartSeriesConfig[] = this.resolvedSeries): string {
    const authored = this.getAttribute('aria-label')?.trim()
    if (authored) return authored
    const kind = this.chartMsg.t(this.chartKind)
    const series = resolved.map((item) => item.label || item.field).join(', ')
    const points = this.chartMsg.t('points', this.frame?.length ?? 0)
    return series ? this.chartMsg.t('summary', kind, series, points) : this.chartMsg.t('summaryNoSeries', kind, points)
  }

  /**
   * Names the plot and renders the series data as a visually hidden table: rows are the x values (capped at
   * {@link ACCESSIBLE_ROW_LIMIT}, the caption saying so, so the DOM never grows with the data), columns the series.
   * Rendered into a static container after each update rather than in the template, as the legend is: a server cannot
   * see the `c2-chart-series` children.
   */
  #renderAccessibleView(): void {
    if (!this.usesSharedAccessibleView) return
    // A full render supersedes a pending live-feed refresh.
    clearTimeout(this.#accessibleViewTimer)
    this.#accessibleViewTimer = undefined
    const plot = this.plotElement
    const series = this.resolvedSeries
    const label = this.accessibleSummary(series)
    if (plot && plot.getAttribute('aria-label') !== label) plot.setAttribute('aria-label', label)
    const root = this.renderRoot?.querySelector<HTMLElement>('.a11y-root')
    if (!root) return
    const frame = this.frame
    const length = frame?.length ?? 0
    if (!frame || length === 0 || series.length === 0) {
      render(nothing, root, { host: this })
      return
    }
    const shown = Math.min(length, ACCESSIBLE_ROW_LIMIT)
    const rows = Array.from({ length: shown }, (_item, index) => index)
    const cell = (column: number, index: number) => {
      const values = frame.columns[column]
      const value = values ? columnValue(values, index) : null
      if (value === null || !Number.isFinite(value)) return '—'
      return series[column]?.format?.(value) ?? this.formatValue(value)
    }
    const rowLabel = (index: number) => {
      const label = this.labelOf(index)
      if (label !== undefined && label !== '') return label
      const x = columnValue(frame.x, index)
      return x === null ? String(index + 1) : this.formatX(x)
    }
    render(
      html`
        <table class="a11y-table">
          <caption>
            ${length > shown ? this.chartMsg.t('truncated', label, shown, length) : label}
          </caption>
          <thead>
            <tr>
              <th scope="col">${this.accessibleRowHeading}</th>
              ${series.map((item) => html`<th scope="col">${item.label || item.field}</th>`)}
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              (index) => html`
                <tr>
                  <th scope="row">${rowLabel(index)}</th>
                  ${series.map((_item, column) => html`<td>${cell(column, index)}</td>`)}
                </tr>
              `,
            )}
          </tbody>
        </table>
      `,
      root,
      { host: this },
    )
  }

  #renderLegendEntries(): void {
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>('.legend > slot[name="legend"]')
    if (!slot) return
    render(
      this.legendItems().map(
        (item) => html`
          <button
            class="legend-item ${item.dimmed ? 'legend-item--dimmed' : ''}"
            part="legend-item"
            type="button"
            aria-pressed=${item.pressed ? 'true' : 'false'}
            @click=${item.toggle}
            @pointerenter=${() => item.highlight?.(true)}
            @pointerleave=${() => item.highlight?.(false)}
            @focus=${() => item.highlight?.(true)}
            @blur=${() => item.highlight?.(false)}
          >
            ${
              this.renderLegendItem?.(item.series, item.index) ??
              html`
                <span class="legend-marker" part="legend-marker" style="background:${item.color}"></span>
                <span class="legend-label">${item.label}</span>
              `
            }
          </button>
        `,
      ),
      slot,
      { host: this },
    )
  }
}
