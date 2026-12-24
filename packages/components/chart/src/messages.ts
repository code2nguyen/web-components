import { defineMessages } from '@c2n/core/localize.js'

const en = {
  noData: 'No data',
  needsAxes: 'A heatmap grid needs x-field and y-field.',
  needsDate: 'A calendar heatmap needs date-field.',
  clearFilter: 'Clear filter',
  cells: (count: string) => `${count} cells`,
  days: (count: string) => `${count} days`,
  ofTotal: (count: string, total: string) => `${count} of ${total}`,
  range: (from: string, to: string) => `${from} to ${to}`,
  below: (value: string) => `below ${value}`,
  andAbove: (value: string) => `${value} and above`,
  total: (value: string) => `total ${value}`,
  pastScale: 'some values past the scale',
  inBand: (count: string) => `${count} in this band`,
  hintStepped: 'Hover a band to preview it, click to keep it',
  hintContinuous: 'Hover to preview a band, click to keep it, drag for a range',
  scaleLabel: (title: string) => `${title} colour scale. Arrow keys pick a band, Enter keeps it, Escape clears.`,
  bandLabel: (range: string, count: string) => `${range}, ${count}`,
  roleDescription: 'heatmap',
  rows: (count: string) => `${count} rows`,
  totalFor: (name: string) => `Total for ${name}`,
  row: 'Row',
  column: 'Column',
  date: 'Date',
  value: 'Value',
  cellAnnouncement: (name: string, value: string) => `${name}: ${value}`,
}

/** The heatmap's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const heatmapMessages = defineMessages('heatmap-chart', en)

const chordEn = {
  flow: 'Flow',
  from: 'From',
  to: 'To',
  outgoing: 'Outgoing',
  incoming: 'Incoming',
  share: 'Share of total',
  flowName: (source: string, target: string) => `${source} → ${target}`,
  summary: (groups: string) => `Chord diagram of ${groups}`,
  roleDescription: 'chord diagram',
  groupAnnouncement: (group: string, outgoing: string, incoming: string) => `${group}: outgoing ${outgoing}, incoming ${incoming}`,
}

/** The chord chart's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const chordMessages = defineMessages('chord-chart', chordEn)

const chartEn = {
  /** Default message for a failed request. */
  loadFailed: 'Could not load chart',
  /** Shown when the chart has no data and `empty-message` is not set. */
  noData: 'No data',
  /** Shown while `loading` is set, as the `loading` slot's default content. */
  loading: 'Loading…',
  annotations: 'Annotations',
  annotationAt: (label: string, at: string) => `${label}, ${at}`,
  annotationRange: (label: string, from: string, to: string) => `${label}, ${from} to ${to}`,
  chart: 'Chart',
  lineChart: 'Line chart',
  areaChart: 'Area chart',
  barChart: 'Bar chart',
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
  vennDiagram: 'Venn diagram',
  vennSummary: (sets: string) => `Venn diagram of ${sets}`,
  /** Name of the region that only one set covers, in `c2-overlap-chart`. */
  vennOnly: (set: string) => `${set} only`,
  /** Name of a region several sets cover: the set names joined. */
  vennJoined: (sets: string) => sets,
  /** Error state of a Venn diagram given too many sets. */
  vennTooMany: (max: number, count: number) => `A Venn diagram shows at most ${max} sets; this one has ${count}.`,
  /** Terms of `c2-overlap-chart`'s tooltip and of its regions table. */
  vennRegion: 'Region',
  vennMembers: 'Members',
  /** Announced for the set the keyboard is on: its name, how many members, their share of the whole. */
  vennFocusedSet: (set: string, count: string, share: string) => `${set}: ${count} members, ${share}`,
  /** Announced for the region the keyboard is on: its name, its size, its share of the whole. */
  vennFocusedRegion: (region: string, count: string, share: string) => `${region}: ${count}, ${share}`,
  vennShare: 'Share',
  vennShareOfTotal: 'Share of total',
  vennInNoOtherSet: 'In no other set',
  vennInThisRegion: 'In this region',
  vennInAllOfThese: 'In all of these',
  vennSetTotal: 'Set total',
  /** Tooltip line naming the visible sets a region is outside of, `{0}` being them as a list ("A or B"). */
  vennNotIn: (sets: string) => `Not in ${sets}`,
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

const sankeyEn = {
  flow: 'Flow',
  from: 'From',
  to: 'To',
  incoming: 'Incoming',
  outgoing: 'Outgoing',
  share: 'Share of total',
  shareOfSource: (source: string) => `Share of ${source}`,
  flowName: (source: string, target: string) => `${source} → ${target}`,
  summary: (nodes: string) => `Sankey diagram of ${nodes}`,
  roleDescription: 'sankey diagram',
  nodeAnnouncement: (node: string, incoming: string, outgoing: string) => `${node}: incoming ${incoming}, outgoing ${outgoing}`,
  cycle: (path: string) => `These flows form a loop, which a sankey diagram cannot draw: ${path}`,
}

/** The sankey chart's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const sankeyMessages = defineMessages('sankey-chart', sankeyEn)

const waterfallEn = {
  increase: 'Increase',
  decrease: 'Decrease',
  total: 'Total',
  change: 'Change',
  runningTotal: 'Running total',
  step: 'Step',
  summary: (series: string, count: string) => `Waterfall chart of ${series}, ${count} bars`,
}

/** The waterfall chart's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const waterfallMessages = defineMessages('waterfall-chart', waterfallEn)

const treemapEn = {
  name: 'Name',
  group: 'Group',
  value: 'Value',
  share: 'Share of total',
  shareOf: (group: string) => `Share of ${group}`,
  path: (parent: string, name: string) => `${parent} › ${name}`,
  summary: (series: string, count: string) => `Treemap of ${series}, ${count} tiles`,
}

/** The treemap chart's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const treemapMessages = defineMessages('treemap-chart', treemapEn)
