import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { drawsSymbol, PointCloudChartBase } from './point-cloud-chart-base.js'
import type { ChartEventMap } from './chart-base.js'
import type { ChartBuildContext } from './chart-adapter.js'
import type { EchartsFeature } from './engines/echarts-loader.js'
import type { ChartFrame } from './chart-types.js'
import './chart-series.js'
import type { ChartKindMessage } from './messages.js'

export interface ScatterChart {
  addEventListener: TypedAddEventListener<ScatterChart, ChartEventMap>
  removeEventListener: TypedRemoveEventListener<ScatterChart, ChartEventMap>
}

/**
 * A scatter plot drawn by ECharts. `x-field` supplies the shared horizontal value and every series supplies
 * one vertical measure, so several populations can be compared on the same axes.
 *
 * ```html
 * <c2-scatter-chart x-field="risk" data='[{ "risk": 12, "return": 8.4 }]'>
 *   <c2-chart-series field="return" label="Portfolio"></c2-chart-series>
 * </c2-scatter-chart>
 * ```
 *
 * @tag c2-scatter-chart
 *
 * @slotcomponent c2-chart-series
 * @accepts default c2-chart-series closed
 *
 * @cssproperty {pixel} [--c2-chart__grid--width=1px] - Width of the grid lines.
 * @cssproperty {opacity} [--c2-chart__series__dimmed--opacity=0.25] - Opacity the other series (or slices) keep while one is highlighted.
 */
@customElement('c2-scatter-chart')
export class ScatterChart extends PointCloudChartBase {
  protected override get chartKind(): ChartKindMessage {
    return 'scatterChart'
  }

  protected override readonly features: readonly EchartsFeature[] = ['scatter', 'custom', 'grid']

  /** Diameter of each point in CSS pixels. */
  @property({ type: Number, attribute: 'symbol-size' }) symbolSize = 10

  /** Shape used for points. */
  @property({ type: String }) symbol: 'circle' | 'rect' | 'roundRect' | 'triangle' | 'diamond' | 'pin' | 'arrow' = 'circle'

  /**
   * Draws with ECharts' large-point path, one shape for all points with a coarser hover. Rarely needed: from 2,000
   * points on, the chart already draws them in one pass, without the entrance animation, and this opts out of it.
   */
  @property({ type: Boolean }) large = false

  /** Point count at which the large rendering path takes effect. */
  @property({ type: Number, attribute: 'large-threshold' }) largeThreshold = 2000

  constructor() {
    super()
    this.tooltip = 'item'
  }

  /**
   * `large` asks for ECharts' own fast path, a pin or an arrow is a shape only ECharts draws,
   * and a category axis collects its categories from every point.
   */
  protected override cloudAllowed(): boolean {
    return super.cloudAllowed() && !this.large && this.xType !== 'category' && drawsSymbol(this.symbol)
  }

  protected override get drawsAnnotations(): boolean {
    return true
  }

  /** A scatter plot looks for relationships, so both value axes fit the data instead of starting at zero. */
  protected override coordinateSystem(context: ChartBuildContext): Record<string, unknown> {
    const system = super.coordinateSystem(context) as { xAxis: Record<string, unknown>; yAxis: Record<string, unknown> }
    return { ...system, xAxis: { ...system.xAxis, scale: true }, yAxis: { ...system.yAxis, scale: true } }
  }

  #names?: { frame: ChartFrame; key: string }

  /**
   * The names on a category axis, as they came with the data. A point of `appendPoint` has none, and one that `max-points`
   * drops takes its name along: the axis stays as it is then, since every point stands at its x and not at its row.
   */
  protected override optionsKey(): string | undefined {
    const { frame } = this
    if (this.xType !== 'category' || !frame) return super.optionsKey()
    if (this.#names?.frame !== frame) this.#names = { frame, key: JSON.stringify(frame.labels) ?? '' }
    return this.#names.key
  }

  protected override seriesOption(index: number, context: ChartBuildContext): Record<string, unknown> {
    return {
      type: 'scatter',
      symbol: this.symbol,
      symbolSize: this.symbolSize,
      large: this.large,
      largeThreshold: this.largeThreshold,
      itemStyle: { color: this.colorOf(context.series[index] ?? { field: '' }, index, context.theme) },
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-scatter-chart': ScatterChart
  }
}
