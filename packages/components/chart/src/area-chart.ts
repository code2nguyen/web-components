import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LineChart } from './line-chart.js'
import type { UplotSeriesStyle } from './uplot-chart-base.js'
import type { ChartEventMap } from './chart-base.js'
import type { ChartBuildContext } from './chart-adapter.js'
import { withAlpha } from './engines/uplot-paths.js'
import type { ChartSeriesConfig } from './chart-types.js'
import type { ChartKindMessage } from './messages.js'

export interface AreaChart {
  addEventListener: TypedAddEventListener<AreaChart, ChartEventMap>
  removeEventListener: TypedRemoveEventListener<AreaChart, ChartEventMap>
}

/**
 * A line chart with the region under each line filled — an area chart *is* a line chart plus a fill, so it
 * extends `c2-line-chart` and every one of its attributes (`curve`, `points`, `zoom`, the axis bounds)
 * means the same thing here.
 *
 * ```html
 * <c2-area-chart x-type="time" x-field="t" fill-opacity="0.2" data="[]">
 *   <c2-chart-series field="sessions" label="Sessions"></c2-chart-series>
 * </c2-area-chart>
 * ```
 *
 * A series of `type="line"` keeps its line without the fill, for a target or last year's figures over the areas.
 *
 * @tag c2-area-chart
 *
 * @slotcomponent c2-chart-series
 * @accepts default c2-chart-series closed
 *
 * @cssproperty {opacity} [--c2-chart__area--opacity=0.15] - Opacity of the fill under each line, unless `fill-opacity` is set.
 */
@customElement('c2-area-chart')
export class AreaChart extends LineChart {
  protected override get chartKind(): ChartKindMessage {
    return 'areaChart'
  }

  // A click inside a fill picks that area, not whichever line happens to be nearest.
  protected override readonly hitMode = 'band' as const

  /** Opacity of the fill under each line. Falls back to `--c2-chart__area--opacity`. */
  @property({ type: Number, attribute: 'fill-opacity' }) fillOpacity?: number

  protected override fills(series: ChartSeriesConfig): boolean {
    return series.type !== 'line'
  }

  protected override get areaOpacity(): number {
    return this.fillOpacity ?? super.areaOpacity
  }

  /** The highlighted area's fill deepens as well as its line, so the whole band comes forward. */
  protected override highlightStyle(style: UplotSeriesStyle, index: number, context: ChartBuildContext): UplotSeriesStyle {
    const base = super.highlightStyle(style, index, context)
    if (index !== context.highlighted) return base
    const series = context.series[index]
    return series && this.fills(series) ? { ...base, fill: withAlpha(this.colorOf(series, index, context.theme), Math.min(1, this.areaOpacity * 2.4)) } : base
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-area-chart': AreaChart
  }
}
