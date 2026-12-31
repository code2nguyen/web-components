/**
 * The cartesian plot: x values shared by every series, one or more value axes, a canvas and a cursor.
 *
 * It takes the options uPlot takes and exposes the members of its instance the charts read, so the line, area, bar,
 * histogram, depth and sparkline charts and their adapter run on either engine unchanged. What they do not use is not
 * here: no legend, time scales, log scales, bands, cursor sync or plugins.
 *
 * A change only marks what it made stale (`#stale`). One microtask later the plot ranges, lays out and paints once,
 * however many changes there were; {@link CartesianPlot.batch} does it at once.
 */
import { bars, linear, pointPath, spline, stepped, type PathBuilder, type SeriesPaths } from './paths.js'
import { closestIndex, findStep, rangeNum, type RangeConfig, type RangePart } from './scale.js'
import { ticks } from './ticks.js'

/** The height of a line of an axis label, in font sizes: the charts reserve this much room for each. */
const AXIS_LINE_HEIGHT = 1.5

type Range = [min: number | null, max: number | null]
type RangeFunction = (plot: CartesianPlot, min: number | null, max: number | null, key: string) => Range
type Column = ArrayLike<number | null | undefined>
export type PlotData = readonly [xs: ArrayLike<number>, ...columns: Column[]]

export interface PlotScale {
  key: string
  min: number | null
  max: number | null
  /** `0` runs across, `1` runs up. */
  ori: 0 | 1
  /** `-1` reverses it. */
  dir: 1 | -1
  range: RangeFunction
}

type Paint = string | (() => string)

const colorOf = (paint: Paint | undefined): string | undefined => (typeof paint === 'function' ? paint() : paint)

interface LineStyle {
  show?: boolean
  stroke?: string
  width?: number
  size?: number
}

/** `side` is where the axis stands: `0` top, `1` right, `2` bottom, `3` left. */
export interface PlotAxisOptions {
  show?: boolean
  scale?: string
  side?: 0 | 1 | 2 | 3
  stroke?: string
  font?: string
  size?: number | ((plot: CartesianPlot, values: string[] | null, axisIndex: number, cycle: number) => number)
  space?: number
  gap?: number
  incrs?: readonly number[]
  splits?: (plot: CartesianPlot, axisIndex: number, min: number, max: number, step: number, space: number) => number[]
  values?: (plot: CartesianPlot, splits: number[], axisIndex: number, space: number, step: number) => (string | null)[]
  ticks?: LineStyle
  grid?: LineStyle
}

interface PlotAxis extends PlotAxisOptions {
  scale: string
  side: 0 | 1 | 2 | 3
  element?: HTMLElement
  /** Whether its scale has a range, so there is something to write. */
  live: boolean
  room: number
  position: number
  splits_: number[]
  labels: (string | null)[]
  spaced: boolean
}

export interface PlotSeriesOptions {
  label?: string
  show?: boolean
  scale?: string
  /** A colour, or what is asked for it at every paint. */
  stroke?: Paint
  fill?: Paint
  width?: number
  paths?: PathBuilder
  spanGaps?: boolean
  alpha?: number
  points?: { show?: boolean; size?: number; fill?: string }
}

interface PlotSeries extends PlotSeriesOptions {
  show: boolean
  scale: string
  width: number
  built?: SeriesPaths | null
  dot?: HTMLElement
}

type Hook = (plot: CartesianPlot) => void
type SeriesHook = (plot: CartesianPlot, index: number) => void

/** The room of one side, asked for at each layout with the sides (top, right, bottom, left) that have an axis. */
type PaddingRoom = (self: unknown, side: number, sidesWithAxes: boolean[]) => number

export interface PlotOptions {
  width: number
  height: number
  scales?: Record<string, { ori?: 0 | 1; dir?: 1 | -1; range?: RangeFunction | Range } | undefined>
  axes?: PlotAxisOptions[]
  series: PlotSeriesOptions[]
  /** Extra room at the top, right, bottom and left. `null` leaves a side to the plot. */
  padding?: (number | PaddingRoom | null | undefined)[]
  cursor?: { show?: boolean; x?: boolean; y?: boolean; points?: { show?: boolean }; drag?: { x?: boolean; y?: boolean; setScale?: boolean; dist?: number } }
  hooks?: Partial<Record<'setCursor' | 'setSelect' | 'drawAxes' | 'draw', Hook[]>> & { drawSeries?: SeriesHook[] }
}

const AXIS_SIZE = 50
const TICK_SIZE = 10
const AXIS_GAP = 5
/** The most layout rounds: an axis' width depends on its labels, which depend on the room the other axes leave. */
const LAYOUT_ROUNDS = 3
const AUTO: RangePart = { pad: 0.1, soft: 0, mode: 3 }

/** What a scale does with the lowest and highest value it covers: a function, fixed ends, or the padded default. */
function rangeFunction(range: RangeFunction | Range | undefined, isX: boolean): RangeFunction {
  if (typeof range === 'function') return range
  if (isX) return (_plot, min, max) => [min, max]
  if (range && range[0] !== null && range[1] !== null) return () => range
  const end = (bound: number | null | undefined): RangePart => (bound == null ? AUTO : { hard: bound, soft: bound, mode: 1 })
  const config: RangeConfig = { min: end(range?.[0]), max: end(range?.[1]) }
  return (_plot, min, max) => (min === null || max === null ? [null, null] : rangeNum(min, max, config))
}

const div = (name: string, parent: HTMLElement): HTMLElement => {
  const element = document.createElement('div')
  element.className = name
  parent.append(element)
  return element
}

const place = (element: HTMLElement, box: Partial<Record<'left' | 'top' | 'width' | 'height', number>>) => {
  for (const [key, value] of Object.entries(box)) element.style.setProperty(key, `${value}px`)
}

export class CartesianPlot {
  static readonly paths = { linear, spline, stepped, bars }
  static readonly rangeNum = rangeNum

  readonly root: HTMLElement
  readonly under: HTMLElement
  readonly over: HTMLElement
  readonly ctx: CanvasRenderingContext2D
  readonly scales: Record<string, PlotScale> = {}
  readonly axes: PlotAxis[]
  readonly series: PlotSeries[]
  /** The plotting box in canvas pixels. */
  readonly bbox = { left: 0, top: 0, width: 0, height: 0 }
  readonly cursor: {
    show: boolean
    left: number
    top: number
    idx: number | null
    event: MouseEvent | null
    drag: { x: boolean; setScale: boolean; dist: number }
  }
  /** The drawn selection, in CSS pixels of the plotting box. */
  readonly select = { left: 0, top: 0, width: 0, height: 0 }
  data: PlotData
  width: number
  height: number

  readonly #canvas = document.createElement('canvas')
  readonly #wrap: HTMLElement
  readonly #padding: (number | PaddingRoom | null | undefined)[]
  readonly #hooks: NonNullable<PlotOptions['hooks']>
  readonly #listeners = new AbortController()
  #lines: { x?: HTMLElement; y?: HTMLElement } = {}
  #selection?: HTMLElement
  /** The plotting box in CSS pixels. */
  #plot = { left: 0, top: 0, width: 0, height: 0 }
  #ratio = 0
  /** The rows on show. */
  #from = 0
  #to = -1
  /** The x range asked for; `null` is every row. */
  #view: { min: number; max: number } | null = null
  #stale = { range: true, layout: true, paths: true }
  #queued = false
  #pressed: { x: number; y: number } | null = null
  #dragging = false

  constructor(options: PlotOptions, data: PlotData, container: HTMLElement) {
    const { width, height, cursor = {}, hooks = {} } = options
    this.width = width
    this.height = height
    this.data = data
    this.#hooks = hooks
    this.#padding = options.padding ?? []

    for (const key of new Set(['x', 'y', ...Object.keys(options.scales ?? {})])) {
      const given = options.scales?.[key] ?? {}
      const { ori = key === 'x' ? 0 : 1, dir = 1 } = given
      this.scales[key] = { key, min: null, max: null, ori, dir, range: rangeFunction(given.range, key === 'x') }
    }
    this.series = options.series.map((item, index) => ({ ...item, show: item.show ?? true, scale: item.scale ?? (index ? 'y' : 'x'), width: item.width ?? 1 }))
    this.axes = (options.axes ?? [{}, {}]).map((axis, index) => ({
      ...axis,
      scale: axis.scale ?? (index ? 'y' : 'x'),
      side: axis.side ?? (index ? 3 : 2),
      live: false,
      room: 0,
      position: 0,
      splits_: [],
      labels: [],
      spaced: false,
    }))

    const across = this.scales.x.ori === 0
    this.root = document.createElement('div')
    this.root.className = `uplot ${across ? 'u-hz' : 'u-vt'}`
    this.#wrap = div('u-wrap', this.root)
    this.under = div('u-under', this.#wrap)
    this.#wrap.append(this.#canvas)
    this.over = div('u-over', this.#wrap)
    this.ctx = this.#canvas.getContext('2d') as CanvasRenderingContext2D
    for (const axis of this.axes) if (axis.show !== false) axis.element = div('u-axis', this.#wrap)

    const { drag } = cursor
    const show = cursor.show ?? true
    this.cursor = { show, left: -10, top: -10, idx: null, event: null, drag: { x: drag?.x ?? true, setScale: drag?.setScale ?? true, dist: drag?.dist ?? 0 } }
    if (show) this.#bindCursor(cursor.x ?? true, cursor.y ?? true, cursor.points?.show ?? true)
    container.append(this.root)
    this.#watchRatio()
    this.#queue()
  }

  // --------------------------------------------------------------- changes ---

  /** New rows. The x range goes back to all of them, unless `resetScales` is `false`. */
  setData(data: PlotData, resetScales = true): void {
    this.data = data
    if (resetScales) this.#view = null
    this.#mark('range')
  }

  setScale(key: string, range: { min: number; max: number }): void {
    if (key !== 'x') return
    this.#view = { min: range.min, max: range.max }
    this.#mark('range')
  }

  setSeries(index: number, { show }: { show?: boolean }): void {
    const series = this.series[index]
    if (!series || show === undefined || series.show === show) return
    series.show = show
    this.#mark('range')
  }

  /** Moves the cursor to a pixel of the plotting box; a negative one takes it off the plot. */
  setCursor({ left, top }: { left: number; top: number }): void {
    Object.assign(this.cursor, { left, top })
    this.#moveCursor()
  }

  setSize({ width, height }: { width: number; height: number }): void {
    this.width = width
    this.height = height
    this.#mark('layout')
  }

  /** `rebuildPaths` also ranges the value axes again: which bars make a stack changes both. */
  redraw(rebuildPaths = true, _recalcAxes = false): void {
    this.#mark(rebuildPaths ? 'range' : 'layout')
  }

  /** Runs `change`, then draws at once instead of a microtask later. */
  batch(change: (plot: CartesianPlot) => void): void {
    change(this)
    if (this.#queued) this.#commit()
  }

  destroy(): void {
    this.#queued = false
    this.#listeners.abort()
    this.root.remove()
  }

  /** `range` needs a layout and new paths, a new layout needs new paths. */
  #mark(from: 'range' | 'layout'): void {
    if (from === 'range') this.#stale.range = true
    this.#stale.layout = true
    this.#queue()
  }

  #queue(): void {
    if (this.#queued) return
    this.#queued = true
    queueMicrotask(() => this.#queued && this.#commit())
  }

  #commit(): void {
    this.#queued = false
    const stale = this.#stale
    if (stale.range) {
      this.#setRanges()
      stale.paths = true
    }
    if (stale.layout) this.#layout()
    this.#stale = { range: false, layout: false, paths: false }
    if (stale.paths) for (const series of this.series) series.built = undefined
    this.#paint()
    // The rows or the box moved under a resting pointer: what it points at has changed.
    if (this.cursor.left >= 0) this.#moveCursor(true)
  }

  /** A window dragged to another screen, or zoomed, is painted again at its density. */
  #watchRatio(): void {
    matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener(
      'change',
      () => {
        this.#watchRatio()
        this.#mark('layout')
      },
      { once: true, signal: this.#listeners.signal },
    )
  }

  // ---------------------------------------------------------------- scales ---

  /** The x range first, since a value axis covers only the rows it shows. */
  #setRanges(): void {
    const xs = this.data[0] ?? []
    const { x } = this.scales
    const count = xs.length
    ;[x.min, x.max] = [null, null]
    if (count) {
      let [min, max] = this.#view ? [this.#view.min, this.#view.max] : [xs[0], xs[count - 1]]
      if (min === max) [min, max] = rangeNum(min, max, 0.1, true)
      ;[x.min, x.max] = x.range(this, min, max, 'x')
    }
    this.#from = 0
    this.#to = count - 1
    if (x.min !== null && x.max !== null) {
      this.#from = closestIndex(x.min, xs)
      this.#to = closestIndex(x.max, xs)
      if (this.#to - this.#from > 1) {
        if (xs[this.#from] < x.min) this.#from += 1
        if (xs[this.#to] > x.max) this.#to -= 1
      }
    }
    const extents = new Map<string, [number, number]>()
    this.series.forEach((series, index) => {
      if (!index || !series.show) return
      const extent = extents.get(series.scale) ?? [Infinity, -Infinity]
      extents.set(series.scale, extent)
      const column = this.data[index] ?? []
      for (let row = this.#from; row <= this.#to; row += 1) {
        const value = column[row]
        if (value == null) continue
        if (value < extent[0]) extent[0] = value
        if (value > extent[1]) extent[1] = value
      }
    })
    for (const scale of Object.values(this.scales)) {
      if (scale === x) continue
      const [low, high] = extents.get(scale.key) ?? [Infinity, -Infinity]
      ;[scale.min, scale.max] = scale.range(this, low === Infinity ? null : low, high === -Infinity ? null : high, scale.key)
    }
  }

  /** Whether a scale's values rise with the pixels. A vertical one runs up, against them. */
  #share(value: number, scale: PlotScale): number {
    const share = (value - (scale.min as number)) / ((scale.max as number) - (scale.min as number))
    return (scale.ori === 0) === (scale.dir === 1) ? share : 1 - share
  }

  #valueAt(share: number, scale: PlotScale): number {
    const [min, max] = [scale.min as number, scale.max as number]
    return min + ((scale.ori === 0) === (scale.dir === 1) ? share : 1 - share) * (max - min)
  }

  canvasPosition(value: number, scale: PlotScale): number {
    const { left, top, width, height } = this.bbox
    return scale.ori === 0 ? left + this.#share(value, scale) * width : top + this.#share(value, scale) * height
  }

  canvasValue(pixel: number, scale: PlotScale): number {
    const { left, top, width, height } = this.bbox
    return this.#valueAt(scale.ori === 0 ? (pixel - left) / width : (pixel - top) / height, scale)
  }

  /** Where a value is: in CSS pixels inside the plotting box, or in canvas pixels. */
  valToPos(value: number, key: string, canvas = false): number {
    const scale = this.scales[key]
    if (scale.min === null) return NaN
    if (canvas) return this.canvasPosition(value, scale)
    return this.#share(value, scale) * (scale.ori === 0 ? this.#plot.width : this.#plot.height)
  }

  posToVal(pixel: number, key: string, canvas = false): number {
    const scale = this.scales[key]
    if (scale.min === null) return NaN
    if (canvas) return this.canvasValue(pixel, scale)
    return this.#valueAt(pixel / (scale.ori === 0 ? this.#plot.width : this.#plot.height), scale)
  }

  // ---------------------------------------------------------------- layout ---

  #sizeOf(axis: PlotAxis, index: number, cycle: number): number {
    const { size = AXIS_SIZE } = axis
    return Math.ceil(typeof size === 'number' ? size : size(this, axis.spaced ? (axis.labels as string[]) : null, index, cycle))
  }

  /** The room inside the axes and the padding, in CSS pixels, kept at once so that a callback can measure with it. */
  #box(): void {
    const sides = [0, 0, 0, 0]
    for (const axis of this.axes) if (axis.element && axis.live) sides[axis.side] += axis.room
    const across = sides[1] > 0 || sides[3] > 0
    const along = sides[0] > 0 || sides[2] > 0
    const beside = sides.map((size) => size > 0)
    // A label centred on the first or last tick reaches past the plot: a side with no axis of its own keeps room for half of it.
    const inset = sides.map((size, side) => {
      const padding = this.#padding[side]
      const own = typeof padding === 'function' ? padding(this, side, beside) : padding
      if (own != null) return size + own
      if (size > 0) return size
      return side % 2 === 0 ? (across ? Math.round(AXIS_SIZE / 3) : 0) : along ? Math.round(AXIS_SIZE / 2) : 0
    })
    const plot = {
      left: inset[3],
      top: inset[0],
      width: Math.max(0, this.width - inset[1] - inset[3]),
      height: Math.max(0, this.height - inset[0] - inset[2]),
    }
    this.#plot = plot
    const ratio = devicePixelRatio
    const half = (value: number) => Math.round(value * 2 * ratio) / 2
    Object.assign(this.bbox, { left: half(plot.left), top: half(plot.top), width: half(plot.width), height: half(plot.height) })
  }

  #layout(): void {
    const before = this.#plot
    this.axes.forEach((axis, index) => {
      axis.live = this.scales[axis.scale]?.min != null
      if (!axis.room) axis.room = this.#sizeOf(axis, index, 0)
    })
    this.#box()
    for (let round = 1; round <= LAYOUT_ROUNDS; round += 1) {
      let settled = true
      this.axes.forEach((axis, index) => {
        if (!axis.element || !axis.live) return
        const { min, max } = this.scales[axis.scale] as { min: number; max: number }
        const size = axis.side % 2 === 0 ? this.#plot.width : this.#plot.height
        const [step, space] = findStep(min, max, size, axis.space ?? (index ? 30 : 50), axis.incrs)
        axis.spaced = space > 0
        if (!axis.spaced) return
        axis.splits_ = axis.splits?.(this, index, min, max, step, space) ?? ticks(min, max, step)
        axis.labels = axis.values?.(this, axis.splits_, index, space, step) ?? axis.splits_.map(String)
        const room = this.#sizeOf(axis, index, round)
        if (room !== axis.room) settled = false
        axis.room = room
      })
      // The room at the sides may depend on the words.
      const { left, width } = this.#plot
      this.#box()
      if (settled && left === this.#plot.left && width === this.#plot.width) break
    }
    this.#stale.paths = true
    this.#placeElements()
    // The pointer stays over the same share of a plot that was resized under it.
    if (this.cursor.left >= 0 && before.width > 0 && before.height > 0) {
      this.cursor.left *= this.#plot.width / before.width
      this.cursor.top *= this.#plot.height / before.height
    }
  }

  #placeElements(): void {
    const plot = this.#plot
    place(this.under, plot)
    place(this.over, plot)
    place(this.#wrap, { width: this.width, height: this.height })
    // The next axis on a side starts where the one before it ends.
    const edges = [plot.top, plot.left + plot.width, plot.top + plot.height, plot.left]
    for (const axis of this.axes) {
      if (!axis.element) continue
      axis.element.classList.toggle('u-off', !axis.live)
      if (!axis.live) continue
      const { side, room } = axis
      const outwards = side === 1 || side === 2 ? 1 : -1
      axis.position = edges[side]
      edges[side] += outwards * room
      const start = Math.min(axis.position, edges[side])
      place(
        axis.element,
        side % 2 ? { left: start, top: plot.top, width: room, height: plot.height } : { left: plot.left, top: start, width: plot.width, height: room },
      )
    }
    const ratio = devicePixelRatio
    const [width, height] = [Math.round(this.width * ratio), Math.round(this.height * ratio)]
    // Setting a canvas' size clears it and drops its memory, so it is done only when it changes.
    if (this.#canvas.width !== width) this.#canvas.width = width
    if (this.#canvas.height !== height) this.#canvas.height = height
    this.#ratio = ratio
  }

  // -------------------------------------------------------------- painting ---

  #paint(): void {
    const { ctx, series } = this
    ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height)
    if (this.#plot.width > 0 && this.#plot.height > 0) {
      this.axes.forEach((axis) => axis.element && axis.live && this.#paintAxis(axis))
      this.#fire('drawAxes')
      if (this.data[0]?.length && this.scales.x.min !== null) {
        const drawn = series.map((_, index) => index).filter((index) => index && series[index].show && this.scales[series[index].scale]?.min != null)
        // All of them first: what is drawn around a series may depend on the next one.
        for (const index of drawn) this.#build(series[index], index)
        for (const index of drawn) {
          this.#paintSeries(series[index], index)
          for (const hook of this.#hooks.drawSeries ?? []) hook(this, index)
        }
      }
    }
    this.#fire('draw')
  }

  #paintAxis(axis: PlotAxis): void {
    const { ctx, bbox } = this
    const ratio = this.#ratio
    const { side } = axis
    if (!axis.spaced) return
    const flat = side % 2 === 0
    const outwards = side === 1 || side === 2 ? 1 : -1
    const base = Math.round(axis.position * ratio)
    const scale = this.scales[axis.scale]
    const offsets = axis.splits_.map((value) => Math.round(this.canvasPosition(value, scale)))
    const tick = axis.ticks?.show === false ? 0 : Math.round((axis.ticks?.size ?? TICK_SIZE) * ratio)

    if (axis.stroke) {
      ctx.fillStyle = axis.stroke
      if (axis.font) ctx.font = axis.font.replace(/([\d.]+)px/, (_, size) => `${Math.round(Number(size) * ratio)}px`)
      ctx.textAlign = flat ? 'center' : side === 3 ? 'right' : 'left'
      ctx.textBaseline = flat ? (side === 2 ? 'top' : 'bottom') : 'middle'
      const at = base + outwards * (tick + Math.round((axis.gap ?? AXIS_GAP) * ratio))
      axis.labels.forEach((label, index) => {
        if (label === null || label === '') return
        // A canvas writes a line break as a space.
        const lines = String(label).split('\n')
        const height = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '12') * AXIS_LINE_HEIGHT
        lines.forEach((line, number) => {
          const past = side === 2 ? number : number - (lines.length - 1) / (flat ? 1 : 2)
          if (flat) ctx.fillText(line, offsets[index], at + past * height)
          else ctx.fillText(line, at, offsets[index] + past * height)
        })
      })
    }
    const rules = (style: LineStyle | undefined, from: number, to: number) => {
      if (style?.show === false || !style?.stroke) return
      const width = Number(((style.width ?? 1) * ratio).toFixed(3))
      // A line of an odd width is sharp only when it is centred on half a pixel.
      const shift = (width % 2) / 2
      ctx.strokeStyle = style.stroke
      ctx.lineWidth = width
      ctx.beginPath()
      for (const offset of offsets) {
        if (flat) {
          ctx.moveTo(offset + shift, from)
          ctx.lineTo(offset + shift, to)
        } else {
          ctx.moveTo(from, offset + shift)
          ctx.lineTo(to, offset + shift)
        }
      }
      ctx.stroke()
    }
    rules(axis.ticks, base, base + outwards * tick)
    rules(axis.grid, flat ? bbox.top : bbox.left, flat ? bbox.top + bbox.height : bbox.left + bbox.width)
  }

  /** The rows on show and one more on each side, so a line runs on to the edge of a zoomed plot. */
  #outer(column: Column): [number, number] {
    let [from, to] = [Math.max(0, this.#from), Math.min(column.length - 1, this.#to)]
    const next = (index: number, step: number) => {
      let at = index + step
      while (at > 0 && at < column.length - 1 && column[at] == null) at += step
      return Math.max(0, Math.min(column.length - 1, at))
    }
    if (from > 0) from = next(from, -1)
    if (to < column.length - 1) to = next(to, 1)
    return [from, to]
  }

  #build(series: PlotSeries, index: number): void {
    const column = this.data[index]
    if (!column || series.built !== undefined) return
    const builder = series.paths ?? straight
    series.built = builder(this, index, ...this.#outer(column))
  }

  #paintSeries(series: PlotSeries, index: number): void {
    const { ctx, bbox } = this
    const ratio = this.#ratio
    if (!this.data[index]) return
    const paths = series.built
    const width = Number(((paths?.width ?? series.width) * ratio).toFixed(3))
    const shift = (width % 2) / 2

    ctx.save()
    ctx.globalAlpha = series.alpha ?? 1
    ctx.translate(shift, shift)
    ctx.save()
    ctx.beginPath()
    ctx.rect(bbox.left - width / 2, bbox.top - width / 2, bbox.width + width, bbox.height + width)
    ctx.clip()
    if (paths?.clip) ctx.clip(paths.clip)
    ctx.lineJoin = 'round'
    if (paths?.fill && series.fill) {
      ctx.fillStyle = colorOf(series.fill) as string
      ctx.fill(paths.fill)
    }
    if (paths?.stroke && series.stroke && width > 0) {
      ctx.strokeStyle = colorOf(series.stroke) as string
      ctx.lineWidth = width
      ctx.stroke(paths.stroke)
    }
    ctx.restore()
    this.#paintPoints(series, index)
    ctx.restore()
  }

  #paintPoints(series: PlotSeries, index: number): void {
    const { points = {} } = series
    if (points.show !== true) return
    const { ctx, bbox } = this
    const ratio = this.#ratio
    const size = points.size ?? 3 + 2 * Math.max(1, series.width)
    const line = Math.max(1, size * 0.2)
    const path = pointPath(this, index, this.#from, this.#to, ((size - line) / 2) * ratio)
    ctx.beginPath()
    const reach = size * ratio
    ctx.rect(bbox.left - reach, bbox.top - reach, bbox.width + reach * 2, bbox.height + reach * 2)
    ctx.clip()
    ctx.fillStyle = points.fill ?? '#fff'
    ctx.fill(path)
    if (!series.stroke) return
    ctx.strokeStyle = colorOf(series.stroke) as string
    ctx.lineWidth = line * ratio
    ctx.stroke(path)
  }

  #fire(name: Exclude<keyof NonNullable<PlotOptions['hooks']>, 'drawSeries'>): void {
    for (const hook of this.#hooks[name] ?? []) hook(this)
  }

  // ---------------------------------------------------------------- cursor ---

  #bindCursor(x: boolean, y: boolean, dots: boolean): void {
    if (x) this.#lines.x = div('u-cursor-x u-off', this.over)
    if (y) this.#lines.y = div('u-cursor-y u-off', this.over)
    this.#selection = div('u-select', this.over)
    this.series.forEach((series, index) => {
      if (!index || !dots) return
      const { points } = series
      const size = points?.size ?? 3 + 2 * Math.max(1, series.width)
      series.dot = div('u-cursor-pt u-off', this.over)
      place(series.dot, { width: size, height: size })
      series.dot.style.margin = `${-size / 2}px`
      series.dot.style.background = points?.fill ?? colorOf(series.stroke) ?? 'none'
    })
    const { signal } = this.#listeners
    this.over.addEventListener('mousemove', (event) => this.#handleMove(event), { signal })
    this.over.addEventListener('mousedown', (event) => this.#handleDown(event), { signal })
    this.over.addEventListener('mouseleave', (event) => this.#handleLeave(event), { signal })
  }

  /** The pointer inside the plotting box. Its last pixel is the edge, which a pointer cannot land on exactly. */
  #track(event: MouseEvent): void {
    const rect = this.over.getBoundingClientRect()
    const edge = (value: number, size: number) => (value <= 1 ? 0 : value >= size - 1 ? size : value)
    this.cursor.event = event
    this.cursor.left = edge(event.clientX - rect.left, this.#plot.width)
    this.cursor.top = edge(event.clientY - rect.top, this.#plot.height)
  }

  #handleMove(event: MouseEvent): void {
    // Chrome on Windows sends a move that did not move, after a press that focused the window.
    if (this.#pressed && event.movementX === 0 && event.movementY === 0) return
    if (this.#queued) this.#commit()
    this.#track(event)
    this.#drag()
    this.#moveCursor()
  }

  #handleDown(event: MouseEvent): void {
    if (event.button !== 0) return
    this.#track(event)
    this.#pressed = { x: this.cursor.left, y: this.cursor.top }
    this.#dragging = false
    document.addEventListener('mouseup', () => this.#handleUp(), { once: true, signal: this.#listeners.signal })
  }

  #handleUp(): void {
    this.#pressed = null
    if (!this.#dragging) return
    this.#dragging = false
    const across = this.scales.x.ori === 0
    const { left, top, width, height } = this.select
    const [start, size] = across ? [left, width] : [top, height]
    if (size > 0) {
      const ends = [this.posToVal(start, 'x'), this.posToVal(start + size, 'x')]
      this.#fire('setSelect')
      if (this.cursor.drag.setScale) this.setScale('x', { min: Math.min(...ends), max: Math.max(...ends) })
    }
    this.#setSelect(0, 0)
  }

  #handleLeave(event: MouseEvent): void {
    if (this.#pressed) {
      // The browser may skip the moves over the last few pixels: a drag that left by an edge reached it.
      this.#track(event)
      const clamp = (value: number, size: number) => Math.max(0, Math.min(size, value))
      this.cursor.left = clamp(this.cursor.left, this.#plot.width)
      this.cursor.top = clamp(this.cursor.top, this.#plot.height)
      this.#drag()
    }
    this.cursor.event = event
    this.cursor.left = this.cursor.top = -10
    this.#moveCursor()
  }

  #drag(): void {
    const pressed = this.#pressed
    const { drag, left, top } = this.cursor
    if (!pressed || !drag.x) return
    const [from, to] = this.scales.x.ori === 0 ? [pressed.x, left] : [pressed.y, top]
    this.#dragging = Math.abs(to - from) >= drag.dist
    this.#setSelect(Math.min(from, to), this.#dragging ? Math.abs(to - from) : 0)
  }

  /** The selection along x; across, it is as tall as the plot. */
  #setSelect(start: number, size: number): void {
    const { width, height } = this.#plot
    const across = this.scales.x.ori === 0
    Object.assign(
      this.select,
      across ? { left: start, top: 0, width: size, height: size ? height : 0 } : { left: 0, top: start, width: size ? width : 0, height: size },
    )
    if (this.#selection) place(this.#selection, this.select)
  }

  /** Puts the crosshair and the dots on the row nearest to the pointer, and reports it. */
  #moveCursor(_redrawn = false): void {
    const { cursor, series } = this
    const xs = this.data[0] ?? []
    const { x } = this.scales
    const away = cursor.left < 0 || !xs.length || x.min === null || this.#from > this.#to
    cursor.idx = away ? null : closestIndex(this.posToVal(x.ori === 0 ? cursor.left : cursor.top, 'x'), xs, this.#from, this.#to)
    const move = (element: HTMLElement | undefined, left: number, top: number) => {
      if (!element) return
      const hidden = left < 0 || top < 0 || left > this.#plot.width || top > this.#plot.height
      element.classList.toggle('u-off', hidden)
      if (!hidden) element.style.transform = `translate(${left}px, ${top}px)`
    }
    const { left, top } = cursor
    const upright = x.ori === 0
    move(upright ? this.#lines.x : this.#lines.y, Math.round(left), left < 0 ? -1 : 0)
    move(upright ? this.#lines.y : this.#lines.x, left < 0 ? -1 : 0, Math.round(top))
    series.forEach((item, index) => {
      if (!index || !item.dot) return
      const value = cursor.idx === null || !item.show ? null : this.data[index]?.[cursor.idx]
      if (value == null) return move(item.dot, -10, -10)
      const along = this.valToPos(xs[cursor.idx as number], 'x')
      const across = this.valToPos(value, item.scale)
      if (typeof item.stroke === 'function' && !item.points?.fill) item.dot.style.background = item.stroke()
      return move(item.dot, Math.round(upright ? along : across), Math.round(upright ? across : along))
    })
    this.#fire('setCursor')
  }
}

const straight = linear()
