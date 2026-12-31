import { defineMessages } from '@c2n/core/localize.js'

const chartEn = {
  /** Default message for a failed request. */
  loadFailed: 'Could not load chart',
  /** Shown when the chart has no data and `empty-message` is not set. */
  noData: 'No data',
  /** Shown while `loading` is set, as the `loading` slot's default content. */
  loading: 'Loading…',
  /** Names the one series of a plain list of numbers. */
  value: 'Value',
  /** Names a series given as a column, without a name of its own. */
  seriesNumber: (number: number) => `Series ${number}`,
  /** Names the bars of rows without a date, on a time axis. A short text leaves room to the dates beside it. */
  noDate: 'No date',
  /** Names the bars of rows without their `x-field`, on an axis of numbers. */
  notSet: 'Not set',
  annotations: 'Annotations',
  annotationAt: (label: string, at: string) => `${label}, ${at}`,
  annotationRange: (label: string, from: string, to: string) => `${label}, ${from} to ${to}`,
  chart: 'Chart',
  lineChart: 'Line chart',
  areaChart: 'Area chart',
  barChart: 'Bar chart',
  /** Names a bar chart that has lines or areas over its bars. */
  comboChart: 'Bar and line chart',
  sparkline: 'Sparkline',
  pieChart: 'Pie chart',
  scatterChart: 'Scatter chart',
  bubbleChart: 'Bubble chart',
  radarChart: 'Radar chart',
  gaugeChart: 'Gauge',
  candlestickChart: 'Candlestick chart',
  butterflyChart: 'Butterfly chart',
  pyramidChart: 'Pyramid chart',
  radialBarChart: 'Radial bar chart',
  points: (count: number) => (count === 1 ? '1 data point' : `${count} data points`),
  summary: (kind: string, series: string, points: string) => `${kind} of ${series}, ${points}`,
  summaryNoSeries: (kind: string, points: string) => `${kind}, ${points}`,
  item: 'Item',
  truncated: (caption: string, shown: number, total: number) => `${caption}. The table lists the first ${shown} of ${total} rows.`,
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetView: 'Reset view',
  /** Header of the region column of `c2-map-chart`'s data table. */
  mapRegion: 'Region',
  /** Accessible name of the map's colour ramp: its title, then the lowest and the highest value. */
  mapScaleRange: (title: string, min: string, max: string) => `${title}: ${min} to ${max}`,
  /** Accessible name of the map's classes: its title, then the values the classes break at. */
  mapScaleSteps: (title: string, breaks: string) => `${title}: classes broken at ${breaks}`,
  /** Default legend name of `c2-candlestick-chart`'s series. */
  price: 'Price',
}

/** A key of the shared chart messages that names a chart type, read into the generated summary. */
export type ChartKindMessage =
  | 'chart'
  | 'lineChart'
  | 'areaChart'
  | 'barChart'
  | 'comboChart'
  | 'sparkline'
  | 'pieChart'
  | 'scatterChart'
  | 'bubbleChart'
  | 'radarChart'
  | 'gaugeChart'
  | 'candlestickChart'
  | 'butterflyChart'
  | 'pyramidChart'
  | 'radialBarChart'

/** The interface text every chart shares, in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const chartMessages = defineMessages('chart', chartEn)
