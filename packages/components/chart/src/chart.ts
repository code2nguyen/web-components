/**
 * The package barrel: registers every chart tag and re-exports the public API.
 *
 * Importing a single chart (`@c2n/components/chart/line-chart`) registers only that tag and pulls in only that
 * engine; this entry exists for an application that wants them all.
 */
import './line-chart.js'
import './area-chart.js'
import './bar-chart.js'
import './sparkline.js'
import './pie-chart.js'
import './gauge-chart.js'
import './radar-chart.js'
import './radial-bar-chart.js'
import './bullet-chart.js'
import './boxplot-chart.js'
import './sunburst-chart.js'
import './pyramid-chart.js'
import './butterfly-chart.js'
import './scatter-chart.js'
import './bubble-chart.js'
import './candlestick-chart.js'
import './overlap-chart.js'
import './map-chart.js'
import './map-layer.js'
import './heatmap-chart.js'
import './chord-chart.js'
import './depth-chart.js'
import './sankey-chart.js'
import './treemap-chart.js'
import './waterfall-chart.js'
import './histogram-chart.js'
import './chart-series.js'
import './chart-legend.js'
import './chart-tooltip.js'

export { ChartBase, type ChartEventMap, type ChartLegendChangeEventDetail, type ChartLegendItem, type ChartSeriesHighlightEventDetail } from './chart-base.js'
export { UplotChartBase, type UplotSeriesStyle } from './uplot-chart-base.js'
export { EchartsChartBase } from './echarts-chart-base.js'
export { LineChart } from './line-chart.js'
export { AreaChart } from './area-chart.js'
export { BarChart } from './bar-chart.js'
export { Sparkline } from './sparkline.js'
export { PieChart } from './pie-chart.js'
export { GaugeChart } from './gauge-chart.js'
export { RadarChart } from './radar-chart.js'
export { RadialBarChart } from './radial-bar-chart.js'
export { BulletChart, type BulletBand, type BulletBetter, type BulletRow, type BulletTooltipContext } from './bullet-chart.js'
export {
  BoxplotChart,
  type BoxplotBox,
  type BoxplotModel,
  type BoxplotOrientation,
  type BoxplotReferenceLine,
  type BoxplotTooltipContext,
  type BoxplotWhiskers,
  type BoxSummary,
} from './boxplot-chart.js'
export { SunburstChart, type SunburstChartEventMap, type SunburstNode, type SunburstTooltipContext, type SunburstZoomEventDetail } from './sunburst-chart.js'
export { PyramidChart } from './pyramid-chart.js'
export { ButterflyChart } from './butterfly-chart.js'
export type { PyramidSizing, PyramidSort } from './pyramid-layout.js'
export { ScatterChart } from './scatter-chart.js'
export { BubbleChart } from './bubble-chart.js'
export { CandlestickChart } from './candlestick-chart.js'
export { OverlapChart, type OverlapChartEventMap, type OverlapSelectionChangeEventDetail } from './overlap-chart.js'
export {
  OVERLAP_MAX_SETS,
  fitOverlap,
  overlapRegions,
  regionPath,
  solveOverlap,
  type OverlapCircle,
  type OverlapLayoutMode,
  type OverlapRegion,
  type OverlapRow,
} from './overlap-layout.js'
export {
  MapChart,
  geodesic,
  type MapChartEventMap,
  type MapGeometryInput,
  type MapName,
  type MapRegion,
  type MapSelectionChangeEventDetail,
  type MapUnmatchedRowsEventDetail,
  type MapViewChangeEventDetail,
} from './map-chart.js'
export { MapLayer, MAP_LAYER_CHANGE_EVENT, type MapLayerConfig } from './map-layer.js'
export { createMapScale, mixColors, type MapScale, type MapScaleOptions } from './map-scale.js'
export {
  HeatmapChart,
  type HeatmapAggregate,
  type HeatmapBin,
  type HeatmapCellDetail,
  type HeatmapChartEventMap,
  type HeatmapLayout,
  type HeatmapOrder,
  type HeatmapScaleFilterChangeEventDetail,
  type HeatmapScaleRange,
  type HeatmapTooltipContext,
  type HeatmapTotalDetail,
} from './heatmap-chart.js'
export { tenorDays } from './heatmap-layout.js'
export {
  ChordChart,
  buildChordModel,
  type ChordChartEventMap,
  type ChordGroupDetail,
  type ChordLayout,
  type ChordModelOptions,
  type ChordRibbonDetail,
  type ChordTooltipContext,
} from './chord-chart.js'
export { DepthChart, type DepthChartEventMap, type DepthTooltipContext } from './depth-chart.js'
export {
  buildDepthBook,
  depthAt,
  depthReadout,
  depthSeries,
  depthWindow,
  mirrorReadout,
  type DepthBook,
  type DepthLevel,
  type DepthLevelInput,
  type DepthPoint,
  type DepthReadout,
  type DepthSeries,
  type DepthSide,
} from './depth-model.js'
export {
  SankeyChart,
  buildSankeyModel,
  type SankeyChartEventMap,
  type SankeyEmphasis,
  type SankeyLinkDetail,
  type SankeyModel,
  type SankeyModelOptions,
  type SankeyNodeAlign,
  type SankeyNodeConfig,
  type SankeyNodeDetail,
  type SankeyTooltipContext,
} from './sankey-chart.js'
export { TreemapChart, buildTreemap, type TreemapModelOptions, type TreemapNode, type TreemapTooltipContext, type TreemapTreeNode } from './treemap-chart.js'
export {
  WaterfallChart,
  buildWaterfallSteps,
  type WaterfallRowInput,
  type WaterfallStep,
  type WaterfallStepKind,
  type WaterfallTooltipContext,
} from './waterfall-chart.js'
export {
  HistogramChart,
  binHistogram,
  histogramPercentile,
  type HistogramBin,
  type HistogramBinOptions,
  type HistogramModel,
  type HistogramOverlay,
  type HistogramTooltipContext,
} from './histogram-chart.js'
export type { MapFeature, MapFeatureProperties, MapProjection, MapSource } from './maps/map-source.js'
export { ChartSeries, SERIES_CHANGE_EVENT } from './chart-series.js'
export { ChartLegend } from './chart-legend.js'
export { ChartTooltip } from './chart-tooltip.js'
export { ChartFrameBuilder, columnValue, type NormalizeContext } from './chart-data.js'
export { ChartThemeController, PALETTE_SIZE, PROBE_COLORS, type ChartTheme } from './chart-theme.js'
export type { ChartAdapter, ChartAdapterEvents, ChartBuildContext, ChartXGeometry } from './chart-adapter.js'
export type {
  ChartAnnotation,
  ChartAnnotationEventDetail,
  ChartAnnotationTone,
  ChartColumn,
  ChartColumnarInput,
  ChartDataSource,
  ChartFrame,
  ChartInput,
  ChartArea,
  ChartPointEventDetail,
  ChartPointsSelectEventDetail,
  ChartRangeEventDetail,
  ChartReferenceLine,
  ChartRow,
  ChartSeriesConfig,
  ChartSeriesType,
  ChartSeriesToggleEventDetail,
  ChartTooltipContext,
  ChartTooltipEntry,
  ChartWindowRequest,
  ChartWindowResult,
} from './chart-types.js'
export { isChartFrame } from './chart-types.js'
