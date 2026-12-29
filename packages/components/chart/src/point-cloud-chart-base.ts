import { EchartsChartBase } from './echarts-chart-base.js'
import { drawsSymbol, PointCloud } from './engines/echarts-point-cloud.js'
import { loadDrawing, loadECharts } from './engines/echarts-loader.js'
import type { EchartsOptions } from './engines/echarts-adapter.js'
import type { ChartAdapter, ChartBuildContext } from './chart-adapter.js'
import type { NormalizeContext } from './chart-data.js'
import type { ChartFrame } from './chart-types.js'

/**
 * From how many points, over all series, a chart draws them itself, without the entrance animation: at about the count
 * where ECharts stops animating a series too. Below it, ECharts' own drawing is fast enough.
 */
const CLOUD_THRESHOLD = 2000

/**
 * What the scatter and the bubble chart share: past {@link CLOUD_THRESHOLD} points, a {@link PointCloud} paints them in
 * place of ECharts' object per point. A chart describes its series and projects its points the same way for both.
 *
 * Defines no tag and is never registered.
 */
export abstract class PointCloudChartBase extends EchartsChartBase {
  #cloud = new PointCloud(() => this.hiddenSeries)
  /** What the engine was created with: it keeps its renderer when `renderer` changes. */
  #renderer = this.renderer

  protected override get drawsEverySeries(): boolean {
    return true
  }

  protected override normalizeContext(): NormalizeContext {
    return { ...super.normalizeContext(), scattered: true }
  }

  /** How many points the frame may hold, before gaps are left out. */
  protected pointCount(frame: ChartFrame): number {
    return frame.length * frame.columns.length
  }

  /** One list of points per series, in draw order. */
  protected projectPoints(frame: ChartFrame, context: ChartBuildContext): unknown[][] {
    return super.projectData(frame, context) as unknown[][]
  }

  /** Whether the points are drawn by the cloud when there are enough of them. An SVG chart needs an element each. */
  protected cloudAllowed(): boolean {
    return this.#renderer === 'canvas'
  }

  #wantsCloud(): boolean {
    // The built-in engine paints any number of points itself.
    return this.drawsWith !== 'native' && this.frame !== undefined && this.cloudAllowed() && this.pointCount(this.frame) >= CLOUD_THRESHOLD
  }

  protected override async createAdapter(): Promise<ChartAdapter> {
    const renderer = (this.#renderer = this.renderer)
    if (this.drawsWith === 'native') return super.createAdapter()
    const [adapter, core, { graphic, helper }] = await Promise.all([super.createAdapter(), loadECharts([], renderer), loadDrawing()])
    return this.#cloud.attach(adapter, { ...core, graphic, helper })
  }

  protected override buildOptions(context: ChartBuildContext): unknown {
    const options = super.buildOptions(context) as EchartsOptions
    if (this.#wantsCloud()) return this.#cloud.convert(options)
    this.#cloud.release()
    return options
  }

  protected override projectData(frame: ChartFrame, context: ChartBuildContext): unknown {
    // New rows reach the engine through here alone: crossing the threshold changes the kind of series, which only a
    // rebuild can.
    if (this.adapter && this.#wantsCloud() !== this.#cloud.active) this.adapter.setOptions(this.buildOptions(context), 'replace')
    const points = this.projectPoints(frame, context)
    return this.#cloud.active ? this.#cloud.project(points as Parameters<PointCloud['project']>[0]) : points
  }
}

export { drawsSymbol }
