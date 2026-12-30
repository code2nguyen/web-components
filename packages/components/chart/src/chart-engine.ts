/**
 * Which library draws the charts of a page, for those whose own `engine` does not say.
 *
 * The switch is one value on `globalThis` rather than a module variable, so it holds for every copy of this package a
 * page ends up with (two bundles, a micro-frontend). It is read when a chart starts, so set it before the first one does.
 */
export type ChartEngine = 'default' | 'native'

/**
 * Draws every chart that starts from now on with `native`, the engine built into this package, or with `default`:
 * uPlot and ECharts, which the app installs. A chart's own `engine` wins, and charts already on the page keep the engine
 * they have.
 *
 * `native` is the light choice, with no animation. It is experimental: `docs/planning/CHART-ENGINE.md` says what it does
 * and does not do.
 */
export function setChartEngine(engine: ChartEngine): void {
  ;(globalThis as Record<symbol, unknown>)[Symbol.for('c2n.chart.engine')] = engine
}
