/** How a line is drawn, for the charts made of lines and for a line over the bars of a bar chart. */
import type { ChartEngine } from './chart-engine.js'
import type { ChartTheme } from './chart-theme.js'
import type { ChartSeriesConfig } from './chart-types.js'
import { linePaths, type ChartCurve } from './engines/uplot-paths.js'
import type { UplotSeriesStyle } from './uplot-chart-base.js'

export function lineStyle(
  drawsWith: ChartEngine,
  series: ChartSeriesConfig,
  stroke: string,
  theme: ChartTheme,
  { curve, points }: { curve: ChartCurve; points: NonNullable<ChartSeriesConfig['points']> },
): UplotSeriesStyle {
  const width = series.lineWidth ?? theme.lineWidth
  if (points === 'only') {
    // Solid dots a little larger than a line's, so a flagged point reads over the line it sits on.
    return { stroke, width, paths: () => null, spanGaps: false, points: { show: true, size: theme.pointRadius * 3.2, fill: stroke } }
  }
  return {
    stroke,
    width,
    paths: linePaths(drawsWith, curve),
    spanGaps: series.spanGaps ?? false,
    points: { show: points === 'none' ? false : points === 'always' ? true : undefined, size: theme.pointRadius * 2 },
  }
}
