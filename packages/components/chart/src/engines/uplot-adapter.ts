/**
 * uPlot behind the {@link ChartAdapter} contract.
 *
 * One constraint shapes this whole file: **uPlot has no reconfigure API**. Scales, axes, path builders and
 * series colours are read once in the constructor, and `setSeries` only toggles visibility. So
 * `setOptions` destroys and rebuilds, and the element hands the rows back with the reader's zoom so the chart does not jump.
 * That is affordable only because presentation changes are rare — and it is exactly why data must never
 * travel through `setOptions`.
 */
import type uPlot from 'uplot'
import type { AlignedData, Options } from 'uplot'
import { isCovered } from '../chart-covered.js'
import { loadUplot } from './uplot-loader.js'
import type { ChartEngine } from '../chart-engine.js'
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

export async function createUplotAdapter(
  drawsWith: ChartEngine,
  hitMode: UplotHitMode = 'nearest',
  pick?: UplotPick,
  mark?: UplotMark,
): Promise<ChartAdapter<Options, AlignedData>> {
  const engine = drawsWith === 'native' ? 'native' : 'uplot'
  const UPlot = await loadUplot(drawsWith)

  let instance: uPlot | undefined
  let container: HTMLElement | undefined
  let events: ChartAdapterEvents | undefined
  let data: AlignedData = [[]] as unknown as AlignedData
  /** The datum under the cursor, as last reported to `hover`: what a click on the plot lands on. */
  let hovered: { index: number; seriesIndex: number } | null = null
  /** Where the cursor of the instance just replaced was in our container, until the new one has its rows: it starts off the plot. */
  let carried: { left: number; top: number } | null = null
  /** The cursor is being put back: it tells of its point again. */
  let again = false
  /** Where the mouse is in the window, or `null` when a finger or a pen was the last on the plot. */
  let mouse: { x: number; y: number } | null = null
  /** How far the mouse was from the cursor uPlot set for it, which it keeps within the size the plot has without a `transform`. */
  let off: { event?: MouseEvent; left: number; top: number } = { left: 0, top: 0 }
  let awaiting: AbortController | undefined
  const replaced = new WeakSet<uPlot>()
  /** Where the press started, so the release of a drag-to-zoom is not also reported as a click. */
  let pressedAt: { x: number; y: number } | null = null
  /** The press drew a zoom. */
  let drew = false

  /** Adds our hooks to whatever the element built, without the element knowing uPlot's hook shape. */
  const withHooks = (options: Options): Options => ({
    ...options,
    // The zoom is the element's to end. uPlot would do so by itself, without a word, for a drag right after a click too.
    cursor: { ...options.cursor, bind: { ...options.cursor?.bind, dblclick: () => null } },
    hooks: {
      ...options.hooks,
      setCursor: [
        (self: uPlot) => {
          // One that was replaced may still have a redraw to come.
          if (carried || replaced.has(self)) return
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
          const { left, top, width } = onScreen(self)
          const { event } = self.cursor
          // A release moves no cursor, and is found here when new rows come, long after.
          if (event?.type === 'mousemove' && event !== off.event) {
            const over = self.over.getBoundingClientRect()
            off = { event, left: event.clientX - over.left - (self.cursor.left ?? 0), top: event.clientY - over.top - cursorY }
          }
          // A horizontal bar chart has its rows one below the other: the pointer is at the height of its row.
          const rowX = self.scales.x.ori === 1 ? undefined : left + (self.valToPos(data[0][index] as number, 'x') * width) / (self.over.clientWidth || 1)
          hovered = { index, seriesIndex: nearestSeriesIndex }
          events?.hover(
            {
              index,
              seriesIndex: nearestSeriesIndex,
              // From the cursor, not from its event: new rows tell of it again, and the page may have scrolled since the event.
              px: left + (self.cursor.left ?? 0) + off.left,
              py: top + cursorY + off.top,
              rowX,
            },
            again,
          )
        },
      ],
      setSelect: [
        (self: uPlot) => {
          if (self !== instance || !self.cursor.drag?.setScale) return
          const { left, top, width, height } = self.select
          // `ori` 1 is a horizontal bar chart, whose x scale runs down the side.
          const [start, size] = self.scales.x.ori === 1 ? [top, height] : [left, width]
          if (size <= 0) return
          drew = true
          const ends = [self.posToVal(start, 'x'), self.posToVal(start + size, 'x')]
          const asked = { min: Math.min(...ends), max: Math.max(...ends) }
          const before = { ...self.scales.x }
          // uPlot moves the scale once this hook has returned.
          queueMicrotask(() => {
            const shown = self === instance && xRange()
            // A histogram keeps its bins on show: what it reports is the range that was drawn over them.
            if (shown) events?.zoom(asked, shown.min === before.min && shown.max === before.max ? asked : shown)
          })
        },
      ],
      // Fires after every redraw: new data, a resize, a zoom, a rebuild. Annotations re-place themselves from it. Appended
      // to the chart's own draw hooks (the bar chart prints its value labels there), never in place of them.
      draw: [...(options.hooks?.draw ?? []), () => events?.draw?.()],
    },
  })

  const handlePointer = (event: PointerEvent) => {
    mouse = event.pointerType === 'mouse' ? { x: event.clientX, y: event.clientY } : null
    // uPlot remembers where its plot is, and hears of no scroll inside a shadow root. The mouse event it listens to comes next.
    // The native engine measures its own each time.
    instance?.syncRect?.(true)
  }

  /**
   * uPlot has no click hook, so the overlay's own pointer events stand in for one. A click reports the datum the
   * cursor is on, the one `hover` last reported; a press that moved more than a few pixels was a drag, not a click.
   */
  const handlePress = (event: PointerEvent) => {
    pressedAt = { x: event.clientX, y: event.clientY }
    drew = false
  }
  const handleClick = (event: MouseEvent) => {
    const start = pressedAt
    pressedAt = null
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLIP) {
      // The end of a drag is no click for what is around the chart either, such as a card that opens a page. Without a
      // cursor (a sparkline) there is no drag here, and the press is not the chart's to judge.
      if (instance?.cursor.show) event.stopPropagation()
    } else if (hovered) events?.click(hovered)
    // A double click, unless its second press drew a zoom. Not `dblclick`: the click just made may build the chart again,
    // and Firefox sends none for a plot that is gone.
    if (event.detail === 2 && !drew) events?.zoomReset()
  }

  /** The x values at both ends of the plot, once what was asked of uPlot is done. */
  const xRange = () => {
    // uPlot sets its scales in a microtask; ending a batch does it now.
    instance?.batch(() => undefined)
    const { min, max } = instance?.scales.x ?? {}
    return typeof min === 'number' && typeof max === 'number' ? { min, max } : undefined
  }

  const build = (options: Options, next: AlignedData) => {
    if (!container) return
    off = { left: 0, top: 0 }
    instance = new UPlot(withHooks(options), next, container)
    instance.over.addEventListener('pointerdown', handlePress)
    for (const type of ['pointerdown', 'pointermove'] as const) instance.over.addEventListener(type, handlePointer)
    instance.over.addEventListener('click', handleClick)
  }

  /** Where uPlot put its plotting box, in our container. */
  const origin = (self: uPlot) => ({ left: parseFloat(self.over.style.left) || 0, top: parseFloat(self.over.style.top) || 0 })
  /** The same in pixels of the screen, which an ancestor's `transform` may scale: a pointer is measured in those, and so is the cursor. */
  const onScreen = (self: uPlot) => {
    const { left, top, width, height } = self.over.getBoundingClientRect()
    const around = container?.getBoundingClientRect()
    return { left: left - (around?.left ?? 0), top: top - (around?.top ?? 0), width, height }
  }
  /** The pointer is no longer on the plot: something is over it, or a mouse stayed where the plot was. */
  const pointerLeft = (self: uPlot): boolean => {
    const plot = self.over.getBoundingClientRect()
    // A finger is gone after a tap: what counts is the place it touched, wherever the page has it now.
    const [x, y] = mouse ? [mouse.x, mouse.y] : [plot.left + (self.cursor.left ?? 0), plot.top + (self.cursor.top ?? 0)]
    if (mouse && (x < plot.left || x > plot.right || y < plot.top || y > plot.bottom)) return true
    return isCovered(self.over, x, y)
  }

  /** The mouse never entered a plot built under it, which so tells of no leave: until it does, its moves are watched. */
  const awaitMouse = (self: uPlot) => {
    awaiting?.abort()
    const watch = (awaiting = new AbortController())
    self.over.addEventListener('pointerenter', () => watch.abort(), { signal: watch.signal })
    window.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse' || self !== instance) return watch.abort()
        // By the place, not the path: a closed shadow root around the chart leaves the plot out of it.
        handlePointer(event)
        if (!pointerLeft(self)) return
        watch.abort()
        self.setCursor({ left: -10, top: -10 })
      },
      { signal: watch.signal, capture: true },
    )
  }

  /** The left axis, or the right one while no series is shown on the left. */
  const valueScale = (self: uPlot): string => {
    const shown = self.series.slice(1).filter((series) => series.show)
    return shown.some((series) => (series.scale ?? 'y') === 'y') ? 'y' : ((shown[0] ?? self.series[1])?.scale ?? 'y')
  }

  return {
    engine,

    async create(host, options, initial, handlers) {
      container = host
      events = handlers
      data = initial
      build(options, initial)
    },

    /** The hot path, and the reason uPlot is here: a redraw and nothing else. */
    setData(next, view) {
      data = next
      instance?.setData(next, !view)
      if (view) instance?.setScale('x', { ...view })
      // uPlot writes the axes again only when a scale has moved. Rows with names of their own keep the same positions, so
      // the names of the old rows would stay under the new ones.
      instance?.redraw(false, true)
      if (!instance || !carried) return
      // The cursor finds its row by the scales, which are not set yet.
      instance.batch(() => undefined)
      // The axes may take more room than before, or less, and move the plotting box under the pointer.
      const box = onScreen(instance)
      const [left, top] = [carried.left - box.left, carried.top - box.top]
      carried = null
      if (left < 0 || top < 0 || left > box.width || top > box.height) {
        hovered = null
        events?.hover(null)
        return
      }
      again = true
      instance.setCursor({ left, top })
      again = false
      // What the click opened may be over the plot by now. The pointer never entered this one, so nothing would tell that it left.
      const self = instance
      if (mouse) awaitMouse(self)
      requestAnimationFrame(() => {
        if (self === instance && self.over.isConnected && (self.cursor.left ?? -1) >= 0 && pointerLeft(self)) self.setCursor({ left: -10, top: -10 })
      })
    },

    xRange,

    /** Destroy and rebuild: see the file header for why there is no alternative. The rows, the reader's zoom and the cursor follow with `setData`. */
    setOptions(options, _mode) {
      if (!instance || !container) return
      // The pointer has not moved: a click that highlights a series leaves the tooltip of its point.
      const { show, left = -10, top = -10 } = instance.cursor
      const box = onScreen(instance)
      // Without a cursor from now on, nothing follows the pointer.
      if (show && left >= 0 && options.cursor?.show !== false) carried = { left: box.left + left, top: box.top + top }
      const kept = off
      replaced.add(instance)
      instance.destroy()
      build(options, data)
      if (carried) off = kept
      if (options.cursor?.show !== false || !hovered) return
      hovered = null
      events?.hover(null)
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

    leave() {
      // A sparkline has no cursor to take away.
      if (instance?.cursor.show) instance.setCursor({ left: -10, top: -10 })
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
      awaiting?.abort()
      if (instance) replaced.add(instance)
      instance?.destroy()
      instance = undefined
      container = undefined
      events = undefined
    },
  }
}
