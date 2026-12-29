/**
 * Thousands of points drawn as one shape per series.
 *
 * ECharts builds, styles and sorts several objects for every scatter point, and repaints all of them when one is
 * hovered. Past a few thousand points that is most of the time an update takes. Here ECharts keeps what it is good at
 * (the axes, the layout, the legend state) and sees two rows per series, the corners of its data, while a custom shape
 * paints every point in one loop, finds the one under the pointer, and draws the hovered one on a layer of its own.
 *
 * The input is the options and data the chart builds for a `scatter` series, so a chart describes its points once.
 */
import type * as echarts from 'echarts/core'
import type { ChartAdapter, ChartAdapterEvents, ChartPixelBox } from '../chart-adapter.js'
import type { EchartsOptions } from './echarts-adapter.js'
import type { EchartsCore } from './echarts-loader.js'

/** One datum as the chart projects it: x, y, then whatever its `symbolSize` and label callbacks read. */
type Point = readonly (number | null)[]

interface PointStyle {
  color?: string
  opacity?: number
  borderColor?: string
  borderWidth?: number
}

/** The part of a scatter series' option this draws. */
interface ScatterOption {
  name?: string
  z?: number
  symbol?: string
  symbolSize?: number | ((value: Point) => number)
  itemStyle?: PointStyle
  emphasis?: { scale?: boolean; itemStyle?: PointStyle }
  label?: { show?: boolean; color?: string; fontSize?: number; opacity?: number; formatter?: (params: { value: Point }) => string }
}

/** One series laid out in pixels: `x`, `y` and diameter by data index, `NaN` where there is nothing to draw. */
interface Layout {
  /** Whether the topmost point at a pixel is one of this series'. */
  contains(px: number, py: number): boolean
  series: ScatterOption
  x: Float64Array
  y: Float64Array
  size: Float64Array
  labels?: string[]
  font: string
  /** Half the width of each label in pixels, measured when the pointer first asks. */
  labelReach?: Float64Array
}

/** What one element draws: a series' points, or its labels, which ECharts sorts above the points of every series. */
interface CloudShape {
  layout?: Layout
  part?: 'labels'
  /** Set to draw that point alone, in its hovered look. */
  only?: number
  /** A new value on every layout, so the element repaints even when its other fields are the same. */
  version: number
}

interface CloudElement {
  shape: CloudShape
  path?: { getContext(): CanvasRenderingContext2D | null }
}

/** What the cloud needs of ECharts: its core, and the drawing layer under it. */
export type CloudCore = EchartsCore & Pick<typeof echarts, 'graphic' | 'helper'>

/** ECharts' own defaults for a scatter series. */
const DEFAULT_OPACITY = 0.8
const HOVER_SCALE = 1.1
const SHAPE = 'c2-point-cloud'
const TAU = Math.PI * 2
/** How far from a point's edge a finger may land, in pixels: ECharts searches a 44 pixel square around it too. */
const TOUCH_REACH = 22

/** The symbols other than a circle, as outlines around the origin, one pixel across: the same shapes ECharts draws. */
const OUTLINES: Record<string, string> = {
  rect: 'M-.5-.5h1v1h-1z',
  roundRect: 'M-.25-.5h.5a.25 .25 0 0 1 .25 .25v.5a.25 .25 0 0 1-.25 .25h-.5a.25 .25 0 0 1-.25-.25v-.5a.25 .25 0 0 1 .25-.25z',
  triangle: 'M0-.5L.5 .5h-1z',
  diamond: 'M0-.5L.5 0 0 .5-.5 0z',
}

/** True for a symbol this can draw; the others (`pin`, `arrow`) stay with ECharts. */
export function drawsSymbol(symbol: string): boolean {
  return symbol === 'circle' || symbol in OUTLINES
}

let pathOf: Map<string, Path2D> | undefined

/** `symbol` at `size` pixels, centred on the origin. A chart uses one size per symbol, so few are ever made. */
function outline(symbol: string, size: number): Path2D {
  pathOf ??= new Map()
  const key = `${symbol}|${size}`
  let path = pathOf.get(key)
  if (!path) {
    if (pathOf.size > 200) pathOf.clear()
    path = new Path2D()
    path.addPath(new Path2D(OUTLINES[symbol]), new DOMMatrix().scale(size))
    pathOf.set(key, path)
  }
  return path
}

function paintPoints(ctx: CanvasRenderingContext2D, layout: Layout, only?: number): void {
  const { series, x, y, size } = layout
  const hovered = only !== undefined
  const style = hovered ? { ...series.itemStyle, ...series.emphasis?.itemStyle } : (series.itemStyle ?? {})
  const scale = hovered && series.emphasis?.scale !== false ? HOVER_SCALE : 1
  const symbol = series.symbol ?? 'circle'
  const stroked = (style.borderWidth ?? 0) > 0 && style.borderColor !== undefined

  ctx.save()
  ctx.globalAlpha = style.opacity ?? DEFAULT_OPACITY
  ctx.fillStyle = style.color ?? '#000'
  if (stroked) {
    ctx.strokeStyle = style.borderColor as string
    ctx.lineWidth = style.borderWidth as number
  }
  const end = hovered ? only + 1 : x.length
  for (let index = only ?? 0; index < end; index += 1) {
    const diameter = size[index] * scale
    if (!(diameter > 0)) continue
    if (symbol === 'circle') {
      ctx.beginPath()
      ctx.arc(x[index], y[index], diameter / 2, 0, TAU)
      ctx.fill()
      if (stroked) ctx.stroke()
    } else {
      const path = outline(symbol, diameter)
      ctx.translate(x[index], y[index])
      ctx.fill(path)
      if (stroked) ctx.stroke(path)
      ctx.translate(-x[index], -y[index])
    }
  }
  ctx.restore()
}

function paintLabels(ctx: CanvasRenderingContext2D, layout: Layout, only?: number): void {
  const { series, x, y, labels } = layout
  if (!labels) return
  ctx.save()
  ctx.globalAlpha = series.label?.opacity ?? 1
  ctx.fillStyle = series.label?.color ?? '#000'
  ctx.font = layout.font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const end = only === undefined ? x.length : only + 1
  for (let index = only ?? 0; index < end; index += 1) if (labels[index]) ctx.fillText(labels[index], x[index], y[index])
  ctx.restore()
}

/** Draws and hit-tests the points of one chart. Inactive until {@link convert} is given options to take over. */
export class PointCloud {
  /** Whether the engine's current options come from {@link convert}. */
  active = false
  #data: readonly (readonly Point[])[] = []
  #series: ScatterOption[] = []
  #layouts: (Layout | undefined)[] = []
  #hidden: () => ReadonlySet<number>
  #version = 0
  #canvas?: CanvasRenderingContext2D | null
  #clearHover: () => void = () => undefined
  /** Whether the chart was last told of a hovered point of the cloud, which new data does not take back by itself. */
  #reported = false
  /** Whether ECharts last reported a hovered point: taking over, the cloud answers for that one too. */
  #engineReported = false

  /** `hidden` says which series the legend has switched off: ECharts stops drawing those without a new layout. */
  constructor(hidden: () => ReadonlySet<number>) {
    this.#hidden = hidden
  }

  /** Hands the drawing back to ECharts: nothing of the cloud stays on the canvas. */
  release(): void {
    this.active = false
    this.#layouts = []
    this.#clearHover()
  }

  /** The chart's scatter options with every series drawn by the cloud instead. */
  convert(options: EchartsOptions): EchartsOptions {
    if (!this.active) this.#reported = this.#engineReported
    this.#engineReported = false
    this.active = true
    this.#series = (options.series ?? []) as ScatterOption[]
    this.#layouts.length = this.#series.length
    const family = (options.textStyle as { fontFamily?: string } | undefined)?.fontFamily ?? 'sans-serif'
    return {
      ...options,
      series: this.#series.map((series, index) => ({
        type: 'custom',
        name: series.name,
        z: series.z ?? 2,
        // The element is one shape for the whole series: it neither enters nor moves as a point does.
        animation: false,
        renderItem: (params: { dataIndex: number }, api: { coord(value: number[]): number[] }) =>
          params.dataIndex === 0 ? this.#layOut(index, api, family) : null,
      })),
    }
  }

  /** Takes the points and returns what ECharts needs of them: the two corners its axes are fitted to. */
  project(data: readonly (readonly Point[])[]): (number | null)[][][] {
    this.#data = data
    // ECharts lays out no series without corners, so one that lost its last point would keep its old ones.
    this.#clearHover()
    return data.map((points, seriesIndex) => {
      let [left, right, bottom, top] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const [x, y] of points) {
        // Each axis on its own, as ECharts fits them: a row with a gap still has its place along the other.
        if (x !== null) {
          if (x < left) left = x
          if (x > right) right = x
        }
        if (y !== null) {
          if (y < bottom) bottom = y
          if (y > top) top = y
        }
      }
      if (left > right || bottom > top) this.#layouts[seriesIndex] = undefined
      if (left > right && bottom > top) return []
      const corner = (value: number) => (Number.isFinite(value) ? value : null)
      return [
        [corner(left), corner(bottom)],
        [corner(right), corner(top)],
      ]
    })
  }

  #layOut(seriesIndex: number, api: { coord(value: number[]): number[] }, family: string): unknown {
    const points = this.#data[seriesIndex] ?? []
    const series = this.#series[seriesIndex]
    const { symbolSize = 10, label } = series
    const x = new Float64Array(points.length)
    const y = new Float64Array(points.length)
    const size = new Float64Array(points.length)
    const labels =
      label?.show && label.formatter ? points.map((value) => (value[0] === null || value[1] === null ? '' : (label.formatter?.({ value }) ?? ''))) : undefined
    points.forEach((point, index) => {
      if (point[0] === null || point[1] === null) {
        size[index] = Number.NaN
        return
      }
      const pixel = api.coord([point[0], point[1]])
      x[index] = pixel[0]
      y[index] = pixel[1]
      size[index] = typeof symbolSize === 'function' ? symbolSize(point) : symbolSize
    })
    const layout: Layout = {
      contains: (px, py) => this.pick(px, py)?.seriesIndex === seriesIndex,
      series,
      x,
      y,
      size,
      labels,
      font: `${label?.fontSize ?? 12}px ${family}`,
    }
    this.#layouts[seriesIndex] = layout
    // The point under the pointer may have moved or gone.
    this.#clearHover()
    this.#version += 1
    // Its own emphasis would bring the whole series forward, and repaint every point, on each hover.
    const element = (shape: CloudShape, z2: number) => ({ type: SHAPE, z2, shape, emphasisDisabled: true })
    return {
      type: 'group',
      emphasisDisabled: true,
      children: [element({ layout, version: this.#version }, 0), ...(labels ? [element({ layout, part: 'labels', version: this.#version }, 10)] : [])],
    }
  }

  /** The topmost point at a pixel of the plot, or `null`. */
  pick(px: number, py: number): { seriesIndex: number; index: number } | null {
    // Topmost first, as they were painted: a highlighted series above the others, labels included.
    const levels = new Map<number, number[]>()
    this.#series.forEach(({ z = 2 }, index) => levels.set(z, [index, ...(levels.get(z) ?? [])]))
    for (const z of [...levels.keys()].sort((a, b) => b - a)) {
      const hit = this.#pickAmong(levels.get(z) ?? [], px, py)
      if (hit) return hit
    }
    return null
  }

  /** The topmost point among series of one level, given the last one first. */
  #pickAmong(order: number[], px: number, py: number): { seriesIndex: number; index: number } | null {
    const hidden = this.#hidden()
    // Labels are above every point, and pointing at one means the point it names.
    for (const seriesIndex of order) {
      const layout = this.#layouts[seriesIndex]
      if (!layout?.labels || hidden.has(seriesIndex)) continue
      const { x, y, labels, series } = layout
      const reach = (layout.labelReach ??= this.#measure(layout))
      const half = (series.label?.fontSize ?? 12) / 2
      for (let index = x.length - 1; index >= 0; index -= 1)
        if (labels[index] && Math.abs(py - y[index]) <= half && Math.abs(px - x[index]) <= reach[index]) return { seriesIndex, index }
    }
    for (const seriesIndex of order) {
      const layout = this.#layouts[seriesIndex]
      if (!layout || hidden.has(seriesIndex)) continue
      const { x, y, size } = layout
      const symbol = layout.series.symbol ?? 'circle'
      for (let index = x.length - 1; index >= 0; index -= 1) {
        const reach = size[index] / 2
        const dx = px - x[index]
        const dy = py - y[index]
        if (!(Math.abs(dx) <= reach && Math.abs(dy) <= reach)) continue
        if (symbol === 'circle' ? dx * dx + dy * dy <= reach * reach : this.#inside(symbol, size[index], dx, dy)) return { seriesIndex, index }
      }
    }
    return null
  }

  /** What a pointer is on: a finger also takes the nearest point within its reach. */
  #aim({ offsetX: px, offsetY: py, pointerType }: PointerEvent): { seriesIndex: number; index: number } | null {
    const hit = this.pick(px, py)
    if (hit || pointerType !== 'touch') return hit
    const hidden = this.#hidden()
    let nearest: { seriesIndex: number; index: number } | null = null
    let best = TOUCH_REACH
    this.#layouts.forEach((layout, seriesIndex) => {
      if (!layout || hidden.has(seriesIndex)) return
      const { x, y, size } = layout
      for (let index = 0; index < x.length; index += 1) {
        const distance = Math.hypot(px - x[index], py - y[index]) - size[index] / 2
        if (size[index] > 0 && distance <= best) {
          best = distance
          nearest = { seriesIndex, index }
        }
      }
    })
    return nearest
  }

  #within({ left, right, top, bottom }: ChartPixelBox): { seriesIndex: number; index: number }[] {
    const hidden = this.#hidden()
    const found: { seriesIndex: number; index: number }[] = []
    this.#series.forEach((_, seriesIndex) => {
      const layout = this.#layouts[seriesIndex]
      if (!layout || hidden.has(seriesIndex)) return
      const { x, y, size } = layout
      for (let index = 0; index < x.length; index += 1)
        if (size[index] > 0 && x[index] >= left && x[index] <= right && y[index] >= top && y[index] <= bottom) found.push({ seriesIndex, index })
    })
    return found
  }

  #measure({ labels = [], font }: Layout): Float64Array {
    this.#canvas ??= document.createElement('canvas').getContext('2d')
    const ctx = this.#canvas
    if (ctx) ctx.font = font
    return Float64Array.from(labels, (label) => (label && ctx ? ctx.measureText(label).width / 2 : 0))
  }

  #inside(symbol: string, size: number, dx: number, dy: number): boolean {
    this.#canvas ??= document.createElement('canvas').getContext('2d')
    return this.#canvas?.isPointInPath(outline(symbol, size), dx, dy) ?? true
  }

  /**
   * `adapter` with the pointer events of an active cloud answered from {@link pick}: ECharts reports a series' one
   * element, not the point in it. An inactive cloud passes everything through.
   */
  attach(adapter: ChartAdapter, core: CloudCore): ChartAdapter {
    const Shape = registerCloudShape(core)
    const listeners = new AbortController()
    let report: ChartAdapterEvents | undefined

    const listen = (host: HTMLElement, events: ChartAdapterEvents) => {
      let last: { seriesIndex: number; index: number } | null = null
      const same = (at: typeof last) => at?.seriesIndex === last?.seriesIndex && at?.index === last?.index
      // On a layer of its own, so that lighting one point up repaints one point.
      let mark: { attr(props: object): void } | undefined
      const show = (at: typeof last) => {
        if (same(at)) return
        last = at
        this.#version += 1
        const shape: CloudShape = { layout: at ? this.#layouts[at.seriesIndex] : undefined, only: at?.index, version: this.#version }
        if (mark) mark.attr({ shape, ignore: !at })
        else if (at) {
          const element = new Shape({ shape, zlevel: 1 })
          mark = element as unknown as typeof mark
          core.getInstanceByDom(host)?.getZr().add(element)
        }
      }
      this.#clearHover = () => show(null)

      let pressedAt: { x: number; y: number } | null = null
      const forget = () => {
        if (this.#reported) events.hover(null)
        this.#reported = false
      }
      const move = (event: PointerEvent) => {
        if (event.type === 'pointerdown') pressedAt = { x: event.clientX, y: event.clientY }
        if (!this.active) {
          // ECharts reports its own points from here, save the one that took the place of the cloud's under a resting
          // pointer: to ECharts, that one was there all along.
          const at = this.#reported ? enginePointAt(core, host, event.offsetX, event.offsetY) : null
          if (!at) return forget()
          this.#reported = false
          return events.hover({ ...at, px: event.offsetX, py: event.offsetY })
        }
        const { offsetX: px, offsetY: py } = event
        const at = this.#aim(event)
        if (at && same(at)) return
        show(at)
        if (at) events.hover({ ...at, px, py })
        else if (this.#reported) events.hover(null)
        this.#reported = at !== null
      }
      const { signal } = listeners
      host.addEventListener('pointermove', move, { signal })
      // A tap has no move before it.
      host.addEventListener('pointerdown', move, { signal })
      host.addEventListener(
        'pointerleave',
        (event) => {
          // A finger leaves by lifting: what it tapped stays described, as it does on the other charts.
          if (event.pointerType === 'touch') return
          show(null)
          forget()
        },
        { signal },
      )
      host.addEventListener(
        'click',
        (event) => {
          // A press that moved was a drag, as ECharts and uPlot have it.
          const dragged = pressedAt !== null && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > 4
          const at = this.active && !dragged ? this.#aim(event) : null
          if (at) events.click(at)
        },
        { signal },
      )
    }

    return {
      ...adapter,
      leave: () => {
        adapter.leave?.()
        this.#clearHover()
        this.#reported = false
      },
      itemsWithin: (box) => (this.active ? this.#within(box) : (adapter.itemsWithin?.(box) ?? [])),
      create: async (host, options, data, events) => {
        await adapter.create(host, options, data, {
          ...events,
          hover: (detail) => {
            if (this.active) return
            // ECharts hears the pointer first: what it reports replaces the cloud's last word.
            this.#reported = false
            this.#engineReported = detail !== null
            events.hover(detail)
          },
          click: (detail) => {
            if (!this.active) events.click(detail)
          },
        })
        listen(host, events)
        report = events
      },
      // ECharts lays nothing out for a hidden series, so its lit-up point would stay behind on its own.
      setSeriesVisibility: (index, visible) => {
        if (this.active) {
          this.#clearHover()
          if (this.#reported) report?.hover(null)
          this.#reported = false
        }
        adapter.setSeriesVisibility(index, visible)
      },
      destroy: () => {
        listeners.abort()
        this.#clearHover = () => undefined
        adapter.destroy()
      },
    }
  }
}

/** The datum whose ECharts element is at a pixel of the plot, or `null`. */
function enginePointAt(core: CloudCore, host: HTMLElement, x: number, y: number): { seriesIndex: number; index: number } | null {
  interface Drawn {
    parent?: Drawn
    __hostTarget?: Drawn
  }
  let element = core.getInstanceByDom(host)?.getZr().handler.findHover(x, y).target as Drawn | undefined
  while (element) {
    const { seriesIndex, dataIndex } = core.helper.getECData(element as Parameters<typeof core.helper.getECData>[0])
    if (seriesIndex !== undefined && dataIndex !== undefined) return { seriesIndex, index: dataIndex }
    element = element.__hostTarget ?? element.parent
  }
  return null
}

type CloudShapeClass = new (options: object) => InstanceType<typeof echarts.graphic.Circle>

let shapeClass: CloudShapeClass | undefined

function registerCloudShape(core: CloudCore): CloudShapeClass {
  if (shapeClass) return shapeClass
  const extension = {
    shape: { version: 0 },
    buildPath: () => undefined,
    // The canvas is the one ECharts has just prepared for this element, scaled for the screen.
    afterBrush(this: CloudElement) {
      const ctx = this.path?.getContext()
      const { layout, only, part } = this.shape
      if (!ctx || !layout) return
      if (part !== 'labels') paintPoints(ctx, layout, only)
      if (part === 'labels' || only !== undefined) paintLabels(ctx, layout, only)
    },
    // Every point is somewhere in the plot: the element is never outside what has to be painted.
    getBoundingRect: () => new core.graphic.BoundingRect(-1e5, -1e5, 2e5, 2e5),
    // Asked on every pointer move, for the cursor.
    contain(this: CloudElement, px: number, py: number) {
      // Not `silent`, which would leave the hovered copy without the path `afterBrush` takes its canvas from.
      return this.shape.only === undefined && (this.shape.layout?.contains(px, py) ?? false)
    },
  }
  shapeClass = core.graphic.extendShape(extension as unknown as Parameters<typeof core.graphic.extendShape>[0]) as unknown as CloudShapeClass
  // zrender's search around a finger would ask `contain` at some 140 places on every move; `#aim` looks once.
  shapeClass.prototype.ignoreCoarsePointer = true
  core.graphic.registerShape(SHAPE, shapeClass as unknown as Parameters<typeof core.graphic.registerShape>[1])
  return shapeClass
}
