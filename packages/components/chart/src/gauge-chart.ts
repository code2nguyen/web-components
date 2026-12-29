import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { EchartsChartBase } from './echarts-chart-base.js'
import type { ChartEventMap } from './chart-base.js'
import type { ChartAdapter, ChartBuildContext } from './chart-adapter.js'
import type { EchartsFeature } from './engines/echarts-loader.js'
import './chart-series.js'
import type { ChartKindMessage } from './messages.js'
import { columnValue } from './chart-data.js'
import { numberFormat } from './chart-format.js'
import type { GaugeLayout } from './gauge-layout.js'

export interface GaugeChart {
  addEventListener: TypedAddEventListener<GaugeChart, ChartEventMap>
  removeEventListener: TypedRemoveEventListener<GaugeChart, ChartEventMap>
}

const VALUE_WEIGHT = 650

/** Pixels the ring is thick, whatever the size of the gauge. */
const RING_WIDTH = 12

/** Where the texts go. Nothing is drawn before the engine is in, so it loads along with it. */
let layoutModule: typeof import('./gauge-layout.js')

/**
 * A radial gauge drawn by ECharts. Use one row and one series for a current value; `label-field` names it.
 *
 * ```html
 * <c2-gauge-chart label-field="metric" min="0" max="100" value-suffix="%" data='[{ "metric": "Target", "value": 78 }]'>
 *   <c2-chart-series field="value" label="Attainment"></c2-chart-series>
 * </c2-gauge-chart>
 * ```
 *
 * @tag c2-gauge-chart
 *
 * @slotcomponent c2-chart-series
 * @accepts default c2-chart-series closed
 *
 * @cssproperty {opacity} [--c2-chart__series__dimmed--opacity=0.25] - Opacity the other series (or slices) keep while one is highlighted.
 */
@customElement('c2-gauge-chart')
export class GaugeChart extends EchartsChartBase {
  protected override get chartKind(): ChartKindMessage {
    return 'gaugeChart'
  }

  protected override readonly features: readonly EchartsFeature[] = ['gauge']

  /** Lowest value on the gauge scale. */
  @property({ type: Number }) min = 0

  /** Highest value on the gauge scale. */
  @property({ type: Number }) max = 100

  /** Angle where the arc starts, in degrees counter-clockwise from three o'clock. */
  @property({ type: Number, attribute: 'start-angle' }) startAngle = 225

  /** Angle where the arc ends, in degrees counter-clockwise from three o'clock. */
  @property({ type: Number, attribute: 'end-angle' }) endAngle = -45

  /** Number of labelled divisions around the arc. A gauge without room for all the labels keeps the lowest and the highest, at the ends of the ring. */
  @property({ type: Number, attribute: 'split-number' }) splitNumber = 5

  /** Maximum number of decimal places shown in the current value. */
  @property({ type: Number }) precision = 0

  /** Text appended to the current value and scale labels, such as `%`. */
  @property({ type: String, attribute: 'value-suffix' }) valueSuffix = ''

  /** Whether to draw the filled progress arc up to the current value. */
  @property({ type: String }) progress: 'show' | 'none' = 'show'

  /** Whether to mark the current value on the ring. Only drawn with `progress="none"`: otherwise the end of the arc is the mark. */
  @property({ type: String }) pointer: 'show' | 'none' = 'show'

  /** Whether to draw the small axis ticks and division lines around the arc. A gauge without room for all its labels leaves them out. */
  @property({ type: String }) marks: 'show' | 'none' = 'show'

  constructor() {
    super()
    this.tooltip = 'item'
    this.legend = 'none'
  }

  /** The texts and the mark are placed in pixels, and a resize does not rebuild the options: they are pushed here. */
  protected override async createAdapter(): Promise<ChartAdapter> {
    const [adapter, module] = await Promise.all([super.createAdapter(), import('./gauge-layout.js')])
    layoutModule = module
    return {
      ...adapter,
      resize: (width, height) => {
        // Before the engine resizes, which draws at once: after it, the texts would be drawn once in their old places.
        if (width > 0 && height > 0) {
          const layout = this.#layout({ ...this.buildContext(), width, height })
          adapter.setOptions({ series: this.resolvedSeries.map(() => layout) }, 'merge')
        }
        adapter.resize(width, height)
      },
    }
  }

  /** The names under the value, and a value wider than the scale: they decide which labels have room. */
  protected override optionsKey(): string {
    return JSON.stringify([this.#names(), this.#valuesPastScale()])
  }

  /** The values outside the scale, as wide as they are written. Every digit is a 0, so a live value changes the layout only with its length. */
  #valuesPastScale(): string[] {
    const { frame } = this
    if (!frame) return []
    const format = this.#formatValue()
    const [low, high] = [Math.min(this.min, this.max), Math.max(this.min, this.max)]
    const texts = new Set<string>()
    for (const column of frame.columns) {
      for (let row = 0; row < frame.length; row += 1) {
        const value = columnValue(column, row)
        if (value !== null && (value < low || value > high)) texts.add(format(value).replace(/\d/g, '0'))
      }
    }
    return [...texts]
  }

  #names(): string[] {
    return Array.from(this.frame?.labels ?? [], (label) => String(label ?? ''))
  }

  get #splits(): number {
    return this.min === this.max ? 1 : Math.max(1, Math.trunc(this.splitNumber) || 1)
  }

  /** The top of the scale the engine draws. An empty one, a quota of 0 say, gets a length, or the engine would fill half of it. */
  get #top(): number {
    return this.min === this.max ? this.min + 1 : this.max
  }

  #formatValue(): (value: number) => string {
    const precision = Math.max(0, Math.min(20, Math.trunc(this.precision)))
    const number = numberFormat(this.intlLocale, { maximumFractionDigits: precision, minimumFractionDigits: precision })
    return (value) => `${number.format(value)}${this.valueSuffix}`
  }

  /** The part of the series that depends on the size of the plot. */
  #layout(
    context: ChartBuildContext,
  ): Omit<GaugeLayout, 'labels' | 'closed' | 'marks' | 'endPaddings'> & { axisTick: { show: boolean }; splitLine: { show: boolean } } {
    const { theme } = context
    const format = this.#formatValue()
    const splits = this.#splits
    // A label is one line: what `value-suffix` puts on a second one follows the number.
    const label = (value: number): string => format(value).replace(/\s*\n\s*/g, ' ')
    const written = Array.from({ length: splits + 1 }, (_, index) => label(this.min + ((this.max - this.min) * index) / splits))
    const { labels, closed, marks, axisLabel, endPaddings, ...rest } = layoutModule.gaugeLayout({
      width: context.width,
      height: context.height,
      ringWidth: RING_WIDTH,
      startAngle: this.startAngle,
      endAngle: this.endAngle,
      labels: written,
      values: [format(this.min), format(this.max), ...this.#valuesPastScale()],
      names: this.#names(),
      marks: this.marks === 'show',
      fontFamily: theme.fontFamily === 'inherit' ? 'sans-serif' : theme.fontFamily,
      labelSize: theme.axisFontSize,
      nameSize: theme.fontSize,
      valueSize: Math.max(20, theme.fontSize * 1.8),
      valueWeight: VALUE_WEIGHT,
    })
    const near = (value: number, end: number) => Math.abs(value - end) <= Math.abs(this.#top - this.min) * 1e-9
    const formatter = (value: number): string => {
      const end = near(value, this.min) ? 'lowest' : near(value, this.#top) ? 'highest' : ''
      if (end === 'highest' && closed) return ''
      const text = label(end === 'highest' ? this.max : value)
      if (labels === 'scale') return text
      // `{lowest|…}` is how ECharts names the style of a text, so a brace of the text itself would end it.
      return end ? `{${end}|${text.replace(/[{}]/g, '')}}` : ''
    }
    const style = { color: theme.axisColor, fontSize: theme.axisFontSize }
    const rich = { lowest: { ...style, padding: endPaddings[0] }, highest: { ...style, padding: endPaddings[1] } }
    return { ...rest, axisLabel: { ...axisLabel, rich, formatter }, axisTick: { show: marks }, splitLine: { show: marks } }
  }

  protected override coordinateSystem(): Record<string, unknown> {
    return {}
  }

  protected override dataShape(): 'named' {
    return 'named'
  }

  protected override seriesOption(index: number, context: ChartBuildContext): Record<string, unknown> {
    const color = this.colorOf(context.series[index] ?? { field: '' }, index, context.theme)
    const { axisLabel, axisTick, splitLine, pointer, title, detail } = this.#layout(context)
    return {
      type: 'gauge',
      min: this.min,
      max: this.#top,
      startAngle: this.startAngle,
      endAngle: this.endAngle,
      splitNumber: this.#splits,
      progress: { show: this.progress === 'show', width: RING_WIDTH, roundCap: true, itemStyle: { color } },
      // A mark on the ring rather than a needle from the centre, which would cover the value and the labels of the scale.
      pointer: {
        show: this.pointer === 'show' && this.progress === 'none',
        icon: 'roundRect',
        keepAspect: false,
        ...pointer,
        width: 8,
        itemStyle: { color, borderColor: context.theme.surface, borderWidth: 2 },
      },
      axisLine: { lineStyle: { width: RING_WIDTH, color: [[1, context.theme.gridColor]] } },
      axisTick: { ...axisTick, lineStyle: { color: context.theme.axisColor } },
      splitLine: { ...splitLine, lineStyle: { color: context.theme.axisColor } },
      axisLabel: { color: context.theme.axisColor, fontSize: context.theme.axisFontSize, ...axisLabel },
      title: { color: context.theme.mutedColor, fontSize: context.theme.fontSize, ...title },
      detail: { color: context.theme.color, fontWeight: VALUE_WEIGHT, formatter: this.#formatValue(), ...detail },
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-gauge-chart': GaugeChart
  }
}
