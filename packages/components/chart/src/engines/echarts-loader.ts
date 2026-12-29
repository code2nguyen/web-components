/**
 * Lazy, tree-shaken access to ECharts.
 *
 * ECharts is large, so a page only loads the group of pieces its charts are in: one with a gauge never loads the sankey
 * code. Every specifier below is **static** — a computed `import(name)` would defeat the bundler's module graph and pull
 * the whole library back in.
 */
import type * as echarts from 'echarts/core'

/** A registerable ECharts module, keyed by the chart type or component that needs it. */
export type EchartsFeature =
  | 'custom'
  | 'chord'
  | 'sankey'
  | 'treemap'
  | 'sunburst'
  | 'pie'
  | 'gauge'
  | 'radar'
  | 'scatter'
  | 'candlestick'
  | 'bar'
  | 'line'
  | 'lines'
  | 'grid'
  | 'polar'
  | 'geo'
  | 'legend'
  | 'tooltip'
  | 'dataZoom'
  | 'markLine'

type Piece = Parameters<typeof echarts.use>[0]

/**
 * The modules of `./echarts/` read pieces off a static `import * as charts`. `import('echarts/charts').then((m) => m.PieChart)`
 * looks shorter and is not the same: a bundler cannot see which names are read off a dynamic import, keeps them all, and
 * every page with one chart downloads the whole of ECharts. Nor is `export { PieChart } from 'echarts/charts'`: `echarts` is
 * an optional peer, and a name that is not there fails the Vite build of an application that did not install it.
 *
 * They hold groups rather than one piece each. The pieces share a great deal of code, which a bundler splits by who uses
 * it: with a module per piece a scatter chart was 55 files, and on a fast connection slower to appear than with all of
 * ECharts in 10.
 */
const core = () => import('./echarts/core.js')
const cartesian = () => import('./echarts/cartesian.js')
const round = () => import('./echarts/round.js')
const tree = () => import('./echarts/tree.js')
const map = () => import('./echarts/map.js')
const extra = () => import('./echarts/extra.js')

const LOADERS: Record<EchartsFeature | 'canvas' | 'svg', () => Promise<Piece>> = {
  custom: () => cartesian().then((m) => m.custom),
  scatter: () => cartesian().then((m) => m.scatter),
  candlestick: () => cartesian().then((m) => m.candlestick),
  bar: () => cartesian().then((m) => m.bar),
  grid: () => cartesian().then((m) => m.grid),
  polar: () => cartesian().then((m) => m.polar),
  markLine: () => cartesian().then((m) => m.markLine),
  pie: () => round().then((m) => m.pie),
  gauge: () => round().then((m) => m.gauge),
  radar: () => round().then((m) => m.radar),
  treemap: () => tree().then((m) => m.treemap),
  sunburst: () => tree().then((m) => m.sunburst),
  chord: () => import('./echarts/chord.js').then(({ chord }) => chord ?? Promise.reject(new Error('c2-chord-chart needs ECharts 6'))),
  sankey: () => import('./echarts/sankey.js').then((m) => m.sankey),
  geo: () => map().then((m) => [m.geo, m.scatter]),
  lines: () => map().then((m) => m.lines),
  line: () => extra().then((m) => m.line),
  dataZoom: () => extra().then((m) => m.dataZoom),
  tooltip: () => extra().then((m) => m.tooltip),
  legend: () => core().then((m) => m.legend),
  canvas: () => core().then((m) => m.canvas),
  svg: () => import('./echarts/svg.js').then((m) => m.svg),
}

/** The drawing layer of ECharts, for the points a chart paints itself. */
export const loadDrawing = cartesian

/** The part of `echarts/core` the charts use. Reading another member of it here needs a name in `echarts/core.ts`. */
export type EchartsCore = Pick<typeof echarts, 'getInstanceByDom' | 'init' | 'registerMap' | 'use'>

let corePending: Promise<EchartsCore> | undefined
/** Registrations already applied, so a second chart of the same type registers nothing. */
const registered = new Set<string>()
/** Registrations in flight, so two charts mounting together do not both load the same chunk. */
const inflight = new Map<string, Promise<void>>()

/**
 * Loads the core of ECharts, registers `features` and the chosen renderer, and returns the core.
 * Registration is idempotent and deduped, so calling this per element is cheap after the first.
 */
export async function loadECharts(features: readonly EchartsFeature[], renderer: 'canvas' | 'svg'): Promise<EchartsCore> {
  // The pieces are asked for together with the core, not after it.
  const loading = (corePending ??= core().then((m) => {
    m.use(m.labelLayout)
    return m
  }))
  // The map brings the points drawn on it along: the other module they are in is for charts with axes.
  const wanted = features.includes('geo') ? features.filter((feature) => feature !== 'scatter') : features
  // `renderer` is an attribute anyone can type: what is not `svg` is a canvas.
  const keys = [...wanted, renderer === 'svg' ? 'svg' : 'canvas'] as const
  await Promise.all(
    keys.map((key) => {
      if (registered.has(key)) return undefined
      let task = inflight.get(key)
      if (!task) {
        task = Promise.all([loading, LOADERS[key]()])
          .then(([{ use }, piece]) => {
            use(piece)
            registered.add(key)
          })
          .finally(() => inflight.delete(key))
        inflight.set(key, task)
      }
      return task
    }),
  )

  return loading
}
