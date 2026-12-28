/**
 * uPlot behind the {@link ChartAdapter} contract.
 *
 * One constraint shapes this whole file: **uPlot has no reconfigure API**. Scales, axes, path builders and
 * series colours are read once in the constructor, and `setSeries` only toggles visibility. So
 * `setOptions` destroys and rebuilds, restoring the current x window so a zoomed chart does not jump.
 * That is affordable only because presentation changes are rare — and it is exactly why data must never
 * travel through `setOptions`.
 */
import type uPlot from 'uplot'
import type { AlignedData, Options } from 'uplot'
import { loadUplot } from './uplot-loader.js'
import type { ChartAdapter, ChartAdapterEvents, ChartPixelBox } from '../chart-adapter.js'

/**
 * How the cursor picks a series. `nearest` takes the line closest to the pointer; `band` (area charts) takes the fill
 * the pointer is inside, which is the line just above it, and falls back to the nearest when it is above every line.
 */
export type UplotHitMode = 'nearest' | 'band'

/**
 * A chart's own hit test: the series (0-based) under the cursor at row `index`, or `undefined` to keep the
 * {@link UplotHitMode} result. Bars use it, because which bar the pointer is on is a question of the bar's
 * rectangle — its slot in a group, its segment in a stack, a horizontal layout — not of the nearest value.
 */
export type UplotPick = (self: uPlot, index: number) => number | undefined

/** The box one datum's mark fills, in scale values, or `undefined` when it draws none. Without it a datum is a point. */
export type UplotMark = (self: uPlot, seriesIndex: number, index: number) => { x: [number, number]; y: [number, number] } | undefined

/** How far the pointer may move, in CSS pixels, between the press and the release of a click. Further is a drag, which zooms. */
export const CLICK_SLIP = 4

/** More than the hair of a pixel `ChartBase` widens a rectangle by, and less than twice it. */
const EDGE = 0.015

export async function createUplotAdapter(hitMode: UplotHitMode = 'nearest', pick?: UplotPick, mark?: UplotMark): Promise<ChartAdapter<Options, AlignedData>> {
  const UPlot = await loadUplot()

  let instance: uPlot | undefined
  let container: HTMLElement | undefined
  let events: ChartAdapterEvents | undefined
  let data: AlignedData = [[]] as unknown as AlignedData
  /**
   * The x range the reader dragged over to zoom, as asked for: a chart's own `range` may show a little more (a bar chart
   * adds half a band). It stays through a change of look; new rows end it.
   */
  let zoomed: { min: number; max: number } | undefined
  /** The datum under the cursor, as last reported to `hover`: what a click on the plot lands on. */
  let hovered: { index: number; seriesIndex: number } | null = null
  /** Where the press started, so the release of a drag-to-zoom is not also reported as a click. */
  let pressedAt: { x: number; y: number } | null = null

  /** Adds our hooks to whatever the element built, without the element knowing uPlot's hook shape. */
  const withHooks = (options: Options): Options => ({
    ...options,
    hooks: {
      ...options.hooks,
      setCursor: [
        (self: uPlot) => {
          const index = self.cursor.idx
          if (index === null || index === undefined) {
            hovered = null
            events?.hover(null)
            return
          }
          let nearestSeriesIndex = 0
          let nearestDistance = Number.POSITIVE_INFINITY
          let bandSeriesIndex = -1
          let bandDistance = Number.POSITIVE_INFINITY
          // `cursor.top` is in CSS pixels from the top of the plot, so the points must be too: `valToPos(…, true)`
          // would give canvas pixels, scaled by the device pixel ratio, and pick the wrong series on any HiDPI screen.
          const cursorY = self.cursor.top ?? 0
          for (let engineIndex = 1; engineIndex < self.series.length; engineIndex += 1) {
            const series = self.series[engineIndex]
            const value = data[engineIndex]?.[index]
            if (!series?.show || value === null || value === undefined || !Number.isFinite(value)) continue
            const pointY = self.valToPos(value, series.scale ?? 'y', false)
            const distance = Math.abs(pointY - cursorY)
            if (distance < nearestDistance) {
              nearestDistance = distance
              nearestSeriesIndex = engineIndex - 1
            }
            // Inside a fill means below its line (screen y grows downwards); the closest such line is the band.
            if (pointY <= cursorY && cursorY - pointY < bandDistance) {
              bandDistance = cursorY - pointY
              bandSeriesIndex = engineIndex - 1
            }
          }
          if (hitMode === 'band' && bandSeriesIndex >= 0) nearestSeriesIndex = bandSeriesIndex
          const picked = pick?.(self, index)
          if (picked !== undefined && picked >= 0) nearestSeriesIndex = picked
          const pointer = self.cursor.event
          const bounds = container?.getBoundingClientRect()
          hovered = { index, seriesIndex: nearestSeriesIndex }
          events?.hover({
            index,
            seriesIndex: nearestSeriesIndex,
            px: pointer && bounds ? pointer.clientX - bounds.left : (self.cursor.left ?? 0),
            py: pointer && bounds ? pointer.clientY - bounds.top : (self.cursor.top ?? 0),
          })
        },
      ],
      setSelect: [
        (self: uPlot) => {
          if (self !== instance || !self.cursor.drag?.setScale) return
          const { left, top, width, height } = self.select
          // `ori` 1 is a horizontal bar chart, whose x scale runs down the side.
          const [start, size] = self.scales.x.ori === 1 ? [top, height] : [left, width]
          if (size <= 0) return
          const ends = [self.posToVal(start, 'x'), self.posToVal(start + size, 'x')]
          zoomed = { min: Math.min(...ends), max: Math.max(...ends) }
          const before = { ...self.scales.x }
          // uPlot moves the scale once this hook has returned.
          queueMicrotask(() => {
            if (self !== instance || !zoomed) return
            self.batch(() => undefined)
            const { min, max } = self.scales.x
            // A histogram keeps its bins on show: what it reports is the range that was drawn over them.
            const moved = min !== before.min || max !== before.max
            events?.rangeChange(moved && typeof min === 'number' && typeof max === 'number' ? { min, max } : zoomed)
          })
        },
      ],
      // Fires after every redraw: new data, a resize, a zoom, a rebuild. Annotations re-place themselves from it. Appended
      // to the chart's own draw hooks (the bar chart prints its value labels there), never in place of them.
      draw: [...(options.hooks?.draw ?? []), () => events?.draw?.()],
    },
  })

  /**
   * uPlot has no click hook, so the overlay's own pointer events stand in for one. A click reports the datum the
   * cursor is on, the one `hover` last reported; a press that moved more than a few pixels was a drag, not a click.
   */
  const handlePress = (event: PointerEvent) => {
    pressedAt = { x: event.clientX, y: event.clientY }
  }
  const handleClick = (event: MouseEvent) => {
    const start = pressedAt
    pressedAt = null
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLIP) {
      // The end of a drag is no click for what is around the chart either, such as a card that opens a page.
      event.stopPropagation()
      return
    }
    if (hovered) events?.click(hovered)
  }

  /** Tells that the zoom is over, once the chart shows all of its rows. */
  const reportWhole = () => {
    instance?.batch(() => undefined)
    const { min, max } = instance?.scales.x ?? {}
    if (typeof min === 'number' && typeof max === 'number') events?.rangeChange({ min, max })
  }

  /**
   * Ends the zoom. A click highlights a series, which builds the chart again: the second click of a double click may have
   * done so just before, so this acts on the chart on show and not on the one the event was sent to.
   */
  const handleDoubleClick = () => {
    if (!zoomed || !instance) return
    zoomed = undefined
    instance.setData(data, true)
    reportWhole()
  }

  const build = (options: Options, next: AlignedData) => {
    if (!container) return
    instance = new UPlot(withHooks(options), next, container)
    instance.over.addEventListener('pointerdown', handlePress)
    instance.over.addEventListener('click', handleClick)
    instance.over.addEventListener('dblclick', handleDoubleClick)
  }

  /** Where uPlot put its plotting box, in our container. */
  const origin = (self: uPlot) => ({ left: parseFloat(self.over.style.left) || 0, top: parseFloat(self.over.style.top) || 0 })
  /** The left axis, or the right one while no series is shown on the left. */
  const valueScale = (self: uPlot): string => {
    const shown = self.series.slice(1).filter((series) => series.show)
    return shown.some((series) => (series.scale ?? 'y') === 'y') ? 'y' : ((shown[0] ?? self.series[1])?.scale ?? 'y')
  }

  return {
    engine: 'uplot',

    async create(host, options, initial, handlers) {
      container = host
      events = handlers
      data = initial
      build(options, initial)
    },

    /** The hot path, and the reason uPlot is here: a redraw and nothing else. */
    setData(next, sameRows = false) {
      data = next
      const ended = zoomed && !sameRows
      if (ended) zoomed = undefined
      instance?.setData(next, !zoomed)
      if (zoomed) instance?.setScale('x', { ...zoomed })
      // uPlot writes the axes again only when a scale has moved. Rows with names of their own keep the same positions, so
      // the names of the old rows would stay under the new ones.
      instance?.redraw(false, true)
      if (ended) reportWhole()
    },

    /** Destroy and rebuild, preserving the reader's zoom. See the file header for why there is no alternative. */
    setOptions(options, _mode) {
      if (!instance || !container) return
      instance.destroy()
      build(options, data)
      // A chart that no longer zooms shows all of its rows.
      if (zoomed && (!instance.cursor.show || !instance.cursor.drag?.setScale)) {
        zoomed = undefined
        reportWhole()
      }
      if (zoomed) instance.setScale('x', { ...zoomed })
    },

    setSeriesVisibility(index, visible) {
      // Series 0 is the x values, so a caller's series index is offset by one.
      instance?.setSeries(index + 1, { show: visible })
    },

    redraw() {
      // `true` rebuilds every series' paths: a stacked series' segments depend on which of the others are shown.
      instance?.redraw(true)
    },

    resize(width, height) {
      if (width > 0 && height > 0) instance?.setSize({ width, height })
    },

    xGeometry(values) {
      const scale = instance?.scales.x
      if (!instance || !scale || scale.min === undefined || scale.max === undefined) return null
      // uPlot writes the plotting box onto its overlay in CSS pixels, relative to the root it puts in our container.
      const over = instance.over
      const plot = {
        left: parseFloat(over.style.left) || 0,
        top: parseFloat(over.style.top) || 0,
        width: parseFloat(over.style.width) || over.clientWidth,
        height: parseFloat(over.style.height) || over.clientHeight,
      }
      const self = instance
      return {
        plot,
        // `ori` 1 is a horizontal bar chart: the x scale runs down the left edge.
        horizontal: scale.ori !== 1,
        offsets: values.map((value) => {
          const offset = self.valToPos(value, 'x', false)
          return Number.isFinite(offset) ? offset : null
        }),
      }
    },

    /** uPlot sets the scales of a chart it has just built in a microtask; ending a batch does it now. */
    flush() {
      instance?.batch(() => undefined)
    },

    valueAxis: () => instance && valueScale(instance),

    valueAt(px, py) {
      if (!instance) return null
      const { left, top } = origin(instance)
      // `ori` 1 is a horizontal bar chart, whose x scale runs down the side.
      const [along, across] = instance.scales.x.ori === 1 ? [py - top, px - left] : [px - left, py - top]
      const value = { x: instance.posToVal(along, 'x'), y: instance.posToVal(across, valueScale(instance)) }
      return Number.isFinite(value.x) && Number.isFinite(value.y) ? value : null
    },

    pixelAt(x, y) {
      if (!instance) return null
      const { left, top } = origin(instance)
      const along = instance.valToPos(x, 'x', false)
      const across = instance.valToPos(y, valueScale(instance), false)
      if (!Number.isFinite(along) || !Number.isFinite(across)) return null
      return instance.scales.x.ori === 1 ? { x: left + across, y: top + along } : { x: left + along, y: top + across }
    },

    itemsWithin(box: ChartPixelBox) {
      if (!instance) return []
      const self = instance
      const { left, top } = origin(self)
      const turned = self.scales.x.ori === 1
      const [low, high] = turned ? [box.top - top, box.bottom - top] : [box.left - left, box.right - left]
      const [near, far] = turned ? [box.left - left, box.right - left] : [box.top - top, box.bottom - top]
      const overlaps = (a: number, b: number, from: number, to: number) => {
        const shared = Math.min(Math.max(a, b), to) - Math.max(Math.min(a, b), from)
        // A mark with a width shares its edge with the next one, a histogram's bins always: touching it is not enough.
        return Math.abs(a - b) > 1 ? shared > EDGE : shared >= 0
      }
      const found: { index: number; seriesIndex: number }[] = []
      const xs = data[0]
      for (let engineIndex = 1; engineIndex < self.series.length; engineIndex += 1) {
        const series = self.series[engineIndex]
        if (!series?.show) continue
        const scale = series.scale ?? 'y'
        for (let index = 0; index < xs.length; index += 1) {
          const value = data[engineIndex]?.[index]
          if (value === null || value === undefined || !Number.isFinite(value)) continue
          let x: [number, number] = [xs[index], xs[index]]
          let y: [number, number] = [value, value]
          if (mark) {
            const drawn = mark(self, engineIndex - 1, index)
            if (!drawn) continue
            ;({ x, y } = drawn)
          }
          if (!overlaps(self.valToPos(x[0], 'x', false), self.valToPos(x[1], 'x', false), low, high)) continue
          if (overlaps(self.valToPos(y[0], scale, false), self.valToPos(y[1], scale, false), near, far)) found.push({ index, seriesIndex: engineIndex - 1 })
        }
      }
      return found
    },

    destroy() {
      instance?.destroy()
      instance = undefined
      container = undefined
      events = undefined
    },
  }
}
