/**
 * Lazy access to uPlot, or to the built-in plot that stands in for it (`engine="native"`).
 *
 * The library is never imported by an element file, only from inside this function — so importing
 * `c2-line-chart` pulls in no engine, nothing runs at module scope, and the module is safe to evaluate
 * during SSR. `uplot` is a peer dependency and stays external at build time.
 */
import type uPlot from 'uplot'
import type { ChartEngine } from '../chart-engine.js'

const pending = new Map<ChartEngine, Promise<typeof uPlot>>()
const loaded = new Map<ChartEngine, typeof uPlot>()

/**
 * Loads the engine once per page. Ten sparklines mounting at the same time share one request and one module
 * evaluation, because every caller awaits the same promise.
 */
export function loadUplot(engine: ChartEngine): Promise<typeof uPlot> {
  let load = pending.get(engine)
  if (!load) {
    // The built-in plot has the members of uPlot the charts use, and not the rest: hence the cast.
    load =
      engine === 'native'
        ? import('./native/cartesian.js').then((module) => module.CartesianPlot as unknown as typeof uPlot)
        : import('uplot').then((module) => module.default)
    load = load.then((module) => {
      loaded.set(engine, module)
      return module
    })
    pending.set(engine, load)
  }
  return load
}

/**
 * The module, for callers that cannot await it — the path builders, which are read while an option object
 * is being built. `undefined` until the load resolves; every chart builds its options from inside an
 * adapter that already awaited {@link loadUplot}, so by then this is set.
 */
export function loadedUplot(engine: ChartEngine): typeof uPlot | undefined {
  return loaded.get(engine)
}
