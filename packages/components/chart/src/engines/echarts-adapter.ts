/**
 * ECharts behind the {@link ChartAdapter} contract.
 *
 * The split the interface asks for maps cleanly here: `setOption` with `notMerge: false` merges, so
 * `setData` can send a *series-data-only* option object and ECharts skips normalising everything else.
 * `lazyUpdate` coalesces bursts into the next frame, and `silent` stops a programmatic update firing the
 * event storm a user interaction would.
 */
import type { ECharts, EChartsCoreOption } from 'echarts/core'
import { loadECharts, type EchartsFeature } from './echarts-loader.js'
import type { ChartAdapter, ChartAdapterEvents } from '../chart-adapter.js'

/** The option shape the element builds; `series` is the only part `setData` replaces. */
export interface EchartsOptions extends EChartsCoreOption {
  series?: Record<string, unknown>[]
}

/** Half a candle's width, as a share of its category. */
const CANDLE_REACH = 0.3

/** The slice of ECharts' internal model `xGeometry` and `itemLayout` read: the first grid's rectangle and a series' laid-out data. */
interface GridOwner {
  getComponent?(
    type: string,
    index: number,
  ): { option?: Record<string, unknown>; coordinateSystem?: { getRect?(): { x: number; y: number; width: number; height: number } } } | undefined
  getSeriesByIndex?(index: number):
    | {
        getData?(): {
          get?(dimension: string, index: number): unknown
          mapDimension?(name: string): string | undefined
          getItemLayout?(index: number): { x?: number; y?: number; width?: number; height?: number } | null | undefined
        }
      }
    | undefined
}

/**
 * `lazy` (the default) coalesces updates into the next frame. A chart whose updates are rare and follow the pointer
 * (a hover highlight) passes `false`: ECharts swaps its data at once but redraws only on that frame, and a pointer
 * event in between reaches an element whose data is gone, which throws and leaves the instance refusing updates.
 */
export async function createEchartsAdapter(
  features: readonly EchartsFeature[],
  renderer: 'canvas' | 'svg',
  lazy = true,
): Promise<ChartAdapter<EchartsOptions, unknown[]>> {
  const echarts = await loadECharts(features, renderer)

  let instance: ECharts | undefined
  let events: ChartAdapterEvents | undefined
  let hidden = new Set<number>()
  /** The series names by index, as the options sent them: `getOption()` would clone every datum to read one back. */
  let names: (string | undefined)[] = []

  /** The projected data last sent, and what kind of series each list is, for {@link ChartAdapter.itemsWithin}. */
  let sent: unknown[] = []
  let types: (string | undefined)[] = []

  const rememberNames = (options: EchartsOptions, replace: boolean) => {
    if (replace) [names, types] = [[], []]
    options.series?.forEach((series, index) => {
      // A label may be a number, a year say.
      if (series.name !== undefined && series.name !== null) names[index] = String(series.name)
      if (typeof series.type === 'string') types[index] = series.type
    })
  }

  const gridOwner = () => (instance as unknown as { getModel?: () => GridOwner } | undefined)?.getModel?.()

  /** One component's current option, read from the model rather than through `getOption()`, which clones the data too. */
  const componentOption = (type: 'geo' | 'dataZoom' | 'xAxis' | 'yAxis'): Record<string, unknown> | undefined => gridOwner()?.getComponent?.(type, 0)?.option

  const toPixel = (value: [number, number]): [number, number] | null => {
    const pixel = instance?.convertToPixel({ gridIndex: 0 }, value) as number[] | undefined
    return Array.isArray(pixel) && Number.isFinite(pixel[0]) && Number.isFinite(pixel[1]) ? [pixel[0], pixel[1]] : null
  }

  /** A category axis rounds to a whole category either way, so places between two are worked out from the first pair. */
  const categories = (y: number): { first: number; step: number } | null => {
    if (componentOption('xAxis')?.type !== 'category') return null
    const [first, second] = [toPixel([0, y]), toPixel([1, y])]
    if (!first) return null
    if (second && second[0] !== first[0]) return { first: first[0], step: second[0] - first[0] }
    // A single category has the plot to itself.
    const width = adapter.xGeometry?.([])?.plot.width
    return width ? { first: first[0], step: width } : null
  }

  /** Merges the projected data into whatever series the last option build produced. */
  const withData = (options: EchartsOptions, data: unknown[]): EchartsOptions => ({
    ...options,
    series: (options.series ?? []).map((series, index) => ({ ...series, data: data[index] ?? [] })),
  })

  const adapter: ChartAdapter<EchartsOptions, unknown[]> = {
    engine: 'echarts',

    async create(host, options, data, handlers) {
      events = handlers
      // ECharts documents dirty-rectangle rendering as experimental. During an animated option replacement
      // (for example when declarative series finish connecting after the host), it can leave cleared rectangles
      // where later scatter points belong until pointer emphasis happens to repaint those regions. A complete
      // canvas repaint is the correctness-first default and still keeps data updates coalesced below.
      instance = echarts.init(host, undefined, { renderer, useDirtyRect: false })
      rememberNames(options, true)
      sent = data
      instance.setOption(withData(options, data), { notMerge: true })

      instance.on('click', (params) => {
        const point = params as { dataIndex?: number; seriesIndex?: number; name?: string; componentType?: string; dataType?: string }
        events?.click({
          index: point.dataIndex ?? 0,
          seriesIndex: point.seriesIndex ?? 0,
          name: point.name,
          component: point.componentType,
          dataType: point.dataType,
        })
      })
      instance.on('mouseover', (params) => {
        const point = params as {
          dataIndex?: number
          seriesIndex?: number
          name?: string
          componentType?: string
          dataType?: string
          event?: { offsetX: number; offsetY: number }
        }
        events?.hover({
          index: point.dataIndex ?? 0,
          seriesIndex: point.seriesIndex ?? 0,
          px: point.event?.offsetX ?? 0,
          py: point.event?.offsetY ?? 0,
          name: point.name,
          component: point.componentType,
          dataType: point.dataType,
        })
      })
      // A map's wheel zoom, drag and zoom buttons all end in the `geoRoam` action, which ECharts reports as this event.
      instance.on('georoam', () => {
        const geo = componentOption('geo') as { zoom?: number } | undefined
        events?.viewChange?.({ zoom: geo?.zoom ?? 1 })
      })
      instance.on('mouseout', () => events?.hover(null))
      // `finished` follows every render that settles, including the data-only updates and a zoom.
      instance.on('finished', () => events?.draw?.())
      instance.on('dataZoom', () => {
        const zoom = componentOption('dataZoom') as { startValue?: number; endValue?: number } | undefined
        if (zoom?.startValue !== undefined && zoom.endValue !== undefined) {
          events?.rangeChange({ min: zoom.startValue, max: zoom.endValue })
        }
      })
    },

    /** Series data only: ECharts merges it without re-evaluating axes, colours or layout. */
    setData(data) {
      sent = data
      instance?.setOption({ series: data.map((series) => ({ data: series })) }, { notMerge: false, lazyUpdate: lazy, silent: true })
    },

    /**
     * `replace` is required when the series set shrinks — a merge would leave the removed series on screen
     * forever. A merge otherwise keeps the current data and zoom, which is what a theme change wants.
     */
    setOptions(options, mode) {
      rememberNames(options, mode === 'replace')
      instance?.setOption(options, { notMerge: mode === 'replace', lazyUpdate: lazy })
      // A replace drops the visibility state, so re-apply it.
      if (mode === 'replace') for (const index of hidden) adapter.setSeriesVisibility(index, false)
    },

    /**
     * Goes through the legend action, which is why `LegendComponent` is registered even though the
     * built-in legend is hidden — it is the only public way to toggle a series.
     */
    setSeriesVisibility(index, visible) {
      const next = new Set(hidden)
      if (visible) next.delete(index)
      else next.add(index)
      hidden = next

      const name = names[index]
      if (!name) return
      instance?.dispatchAction({ type: visible ? 'legendSelect' : 'legendUnSelect', name })
    },

    /** The same action: ECharts' legend selects by name, and a pie's names are its slices, not its series. */
    setDatumVisibility(name, visible) {
      instance?.dispatchAction({ type: visible ? 'legendSelect' : 'legendUnSelect', name })
    },

    resize(width, height) {
      if (width <= 0 || height <= 0) return
      instance?.resize({ width, height })
      // The canvas now shows the chart as it was, at its new size: ECharts draws the new one in the next frame only.
      instance?.getZr().flush()
    },

    dispatchAction(payload) {
      instance?.dispatchAction(payload as Parameters<ECharts['dispatchAction']>[0])
    },

    convertToPixel(finder, value) {
      const pixel = instance?.convertToPixel(finder as Parameters<ECharts['convertToPixel']>[0], value) as number[] | null | undefined
      return Array.isArray(pixel) && pixel.length >= 2 && Number.isFinite(pixel[0]) && Number.isFinite(pixel[1]) ? [pixel[0], pixel[1]] : null
    },

    xGeometry(values) {
      if (!instance) return null
      // The grid's rectangle is not part of the public API, but every cartesian chart has exactly one grid, and its
      // coordinate system has carried `getRect()` since ECharts 4. Without it there is no x axis to place against.
      const model = (instance as unknown as { getModel?: () => GridOwner }).getModel?.()
      const rect = model?.getComponent?.('grid', 0)?.coordinateSystem?.getRect?.()
      if (!rect) return null
      const owner = instance
      return {
        plot: { left: rect.x, top: rect.y, width: rect.width, height: rect.height },
        horizontal: true,
        offsets: values.map((value) => {
          const pixel = owner.convertToPixel({ xAxisIndex: 0 }, value) as unknown
          return typeof pixel === 'number' && Number.isFinite(pixel) ? pixel - rect.x : null
        }),
      }
    },

    leave() {
      // New options wait for the next frame, and ECharts throws for a mark whose series they have replaced.
      adapter.flush?.()
      // A move to nowhere. zrender's own `mouseout` keeps the element as hovered, and would not report it again.
      ;(instance?.getZr().handler as unknown as { mousemove?(event: object): void } | undefined)?.mousemove?.({ zrX: -1, zrY: -1 })
    },

    /** What the next frame would do: a lazy `setOption` is applied, and the chart laid out, there. */
    flush() {
      instance?.getZr().animation.update()
    },

    valueAt(px, py) {
      const value = instance?.convertFromPixel({ gridIndex: 0 }, [px, py]) as number[] | undefined
      if (!Array.isArray(value) || !Number.isFinite(value[0]) || !Number.isFinite(value[1])) return null
      const scale = categories(value[1])
      return { x: scale ? (px - scale.first) / scale.step : value[0], y: value[1] }
    },

    pixelAt(x, y) {
      // Zero and below are off a log axis, further than any of its values: that is the edge of the plot.
      const [offX, offY] = [x <= 0 && componentOption('xAxis')?.type === 'log', y <= 0 && componentOption('yAxis')?.type === 'log']
      const scale = categories(offY ? 1 : y)
      const pixel = toPixel([scale || offX ? (offX ? 1 : 0) : x, offY ? 1 : y])
      const plot = offX || offY ? adapter.xGeometry?.([])?.plot : undefined
      if (!pixel || ((offX || offY) && !plot)) return null
      if (plot && offX) pixel[0] = plot.left
      if (plot && offY) pixel[1] = plot.top + plot.height
      return { x: scale ? scale.first + x * scale.step : pixel[0], y: pixel[1] }
    },

    itemsWithin({ left, right, top, bottom }) {
      const from = adapter.valueAt?.(left, bottom)
      const to = adapter.valueAt?.(right, top)
      if (!from || !to) return []
      // Compared as values: both axes only ever rise, and converting two corners is cheaper than every point.
      const [x, x2, y, y2] = [Math.min(from.x, to.x), Math.max(from.x, to.x), Math.min(from.y, to.y), Math.max(from.y, to.y)]
      const onCategories = componentOption('xAxis')?.type === 'category'
      const found: { index: number; seriesIndex: number }[] = []
      sent.forEach((points, seriesIndex) => {
        if (hidden.has(seriesIndex) || !Array.isArray(points)) return
        const candles = types[seriesIndex] === 'candlestick'
        // On a category axis ECharts numbers the categories as it meets them, and the rectangle is in those numbers.
        const placed = !candles && onCategories ? gridOwner()?.getSeriesByIndex?.(seriesIndex)?.getData?.() : undefined
        const dimension = placed?.mapDimension?.('x')
        points.forEach((point: (number | null)[], index) => {
          if (candles) {
            const [, , low, high] = point
            if (low === null || high === null) return
            if (index + CANDLE_REACH >= x && index - CANDLE_REACH <= x2 && high >= y && low <= y2) found.push({ index, seriesIndex })
          } else {
            const [value, py] = point
            const px = dimension === undefined ? value : Number(placed?.get?.(dimension, index))
            if (px !== null && py !== null && px >= x && px <= x2 && py >= y && py <= y2) found.push({ index, seriesIndex })
          }
        })
      })
      return found
    },

    itemLayout(seriesIndex, dataIndex) {
      // Like the grid's rectangle, a series' laid-out data is not public API; a sankey's nodes carry `x` and `y` there.
      const model = (instance as unknown as { getModel?: () => GridOwner } | undefined)?.getModel?.()
      const layout = model?.getSeriesByIndex?.(seriesIndex)?.getData?.()?.getItemLayout?.(dataIndex)
      if (!layout || !Number.isFinite(layout.x) || !Number.isFinite(layout.y)) return null
      const box = Number.isFinite(layout.width) && Number.isFinite(layout.height) ? { width: layout.width as number, height: layout.height as number } : {}
      return { x: layout.x as number, y: layout.y as number, ...box }
    },

    /** ECharts leaks its global resize and event handlers without an explicit dispose. */
    destroy() {
      instance?.dispose()
      instance = undefined
      events = undefined
    },
  }

  return adapter
}
