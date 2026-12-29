import * as charts from 'echarts/charts'

/**
 * New in ECharts 6, `undefined` on ECharts 5. Without the `in`, webpack fails the build on ECharts 5. With it, esbuild and
 * some versions of Vite keep every chart, so nothing else belongs in this module: only a page with a chord chart pays.
 */
export const chord = 'ChordChart' in charts ? charts.ChordChart : undefined
