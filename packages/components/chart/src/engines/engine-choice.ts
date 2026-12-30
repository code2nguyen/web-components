/** The choice `setChartEngine()` leaves for the charts of a page. Apps read a chart's engine off `chart-ready`, not from here. */
import type { ChartEngine } from '../chart-engine.js'

/** What a chart that does not say draws with. */
export const chartEngine = (): ChartEngine => ((globalThis as Record<symbol, unknown>)[Symbol.for('c2n.chart.engine')] === 'native' ? 'native' : 'default')
