/**
 * The marks a chart is made of, and how they are painted and pointed at.
 *
 * A chart's layout turns its data into a flat list of {@link Mark}s in plot pixels; the scene keeps that list and does the
 * two things every chart needs from it: paint it, on a canvas or as SVG, and say which mark is under a point. Nothing here
 * knows what a chart is.
 */

/** How a mark is painted. Lengths are pixels, colours CSS colours. */
export interface MarkStyle {
  /** A colour, a canvas pattern source, a gradient between two points, or `none`. */
  fill?: string | Pattern | Gradient
  stroke?: string
  lineWidth?: number
  lineDash?: readonly number[]
  lineCap?: CanvasLineCap
  lineJoin?: CanvasLineJoin
  opacity?: number
  fillOpacity?: number
  strokeOpacity?: number
  shadowBlur?: number
  shadowColor?: string
}

/** A tile repeated over the shape: the texture of an estimate or a projection. */
export interface Pattern {
  image: HTMLCanvasElement
  repeat?: string
}

export interface Gradient {
  from: [x: number, y: number]
  to: [x: number, y: number]
  stops: readonly [at: number, color: string][]
}

/** One run of characters in one font, already measured and placed. */
export interface TextRun {
  text: string
  x: number
  /** The middle of the line, or the line it stands on with `baseline`. */
  y: number
  baseline?: boolean
  font: string
  fill: string
}

/** What a mark stands for: the row, node or link the chart reports when the pointer is on it. */
export interface Datum {
  seriesIndex: number
  dataIndex: number
  name?: string
  /** The kind of thing it belongs to: `series`, `markLine` or `geo`. */
  component: string
  dataType?: string
}

/** A view the mark is drawn through: `pixel = value * scale + offset`. Strokes keep their width whatever the scale. */
export interface View {
  scale: number
  x: number
  y: number
}

export interface Mark {
  /** SVG path data; `circle` and `rect` are the shapes cheap enough to draw without one. */
  path?: string
  circle?: readonly [x: number, y: number, radius: number]
  rect?: readonly [x: number, y: number, width: number, height: number]
  text?: readonly TextRun[]
  /** Turns the mark (a slanted label) around a point, in radians, clockwise. */
  turn?: { angle: number; x: number; y: number }
  view?: View
  /** Applied to the path before anything else: a transform written in an SVG drawing. */
  matrix?: DOMMatrix
  /** Left, top, right, bottom of a long path, in its own coordinates: a point outside it is not tested any further. */
  box?: readonly [number, number, number, number]
  /** Cuts the mark to a box. Marks sharing one object are cut together. */
  clip?: readonly [x: number, y: number, width: number, height: number]
  style: MarkStyle
  /** Added while the mark's datum is pointed at; `null` leaves the mark as it is. Unset lifts the fill a little. */
  hover?: MarkStyle | null
  /** Its path while it is lit, for a shape that grows. */
  hoverPath?: string
  /** Added while something unrelated is pointed at. */
  dim?: MarkStyle
  z?: number
  z2?: number
  datum?: Datum
  /** Not something the pointer meets, whatever its datum. */
  silent?: boolean
  cursor?: string
  /** Keeps its place in the picture when it is lit: something drawn after it belongs on top. */
  fixed?: boolean
}

/** Which datums are lit and which are faded back, by {@link datumKey}. */
export interface Focus {
  lit: ReadonlySet<string>
  /** The keys that stay as they are; the rest fades. `null`: nothing fades. */
  kept: ReadonlySet<string> | null
}

export const datumKey = (datum: Datum): string => `${datum.component}|${datum.seriesIndex}|${datum.dataType ?? ''}|${datum.dataIndex}`

/** Two decimals: a hundredth of a pixel is not seen, and the path data stays short. */
export const round = (value: number): number => Math.round(value * 100) / 100

// --------------------------------------------------------------------- colour ---

let probe: CanvasRenderingContext2D | null | undefined
const parsed = new Map<string, readonly [number, number, number, number]>()

/** A shared context, for measuring and for reading colours. `null` where there is no canvas. */
export function probeContext(): CanvasRenderingContext2D | null {
  if (probe === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    probe = canvas.getContext('2d', { willReadFrequently: true })
  }
  return probe
}

/** Any CSS colour as red, green, blue (0 to 255) and alpha (0 to 1), read back from the canvas, which knows them all. */
export function rgba(color: string): readonly [number, number, number, number] {
  let found = parsed.get(color)
  if (found) return found
  const context = probeContext()
  if (!context) return [0, 0, 0, 1]
  context.clearRect(0, 0, 1, 1)
  context.fillStyle = '#000'
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
  found = [red, green, blue, alpha / 255]
  if (parsed.size > 500) parsed.clear()
  parsed.set(color, found)
  return found
}

/** A tenth brighter: what a mark with no hover style of its own turns to. */
function lift(color: string): string {
  const [red, green, blue, alpha] = rgba(color)
  if (alpha === 0) return color
  const up = (channel: number) => Math.min(255, Math.round(channel * 1.1))
  return `rgba(${up(red)}, ${up(green)}, ${up(blue)}, ${round(alpha)})`
}

// ------------------------------------------------------------------- geometry ---

const TURN = Math.PI * 2

/** A rectangle with rounded corners: one radius, or top left, top right, bottom right, bottom left. */
export function rectPath(x: number, y: number, width: number, height: number, radius: number | readonly number[] = 0): string {
  if (width < 0) [x, width] = [x + width, -width]
  if (height < 0) [y, height] = [y + height, -height]
  const limit = Math.min(width, height) / 2
  const [a, b, c, d] = (typeof radius === 'number' ? [radius, radius, radius, radius] : radius).map((value) => Math.max(0, Math.min(value, limit)))
  const [right, bottom] = [x + width, y + height]
  const spot = (px: number, py: number) => `${round(px)} ${round(py)}`
  const corner = (size: number, px: number, py: number) => (size > 0 ? `A${round(size)} ${round(size)} 0 0 1 ${spot(px, py)}` : '')
  return (
    `M${spot(x + a, y)}L${spot(right - b, y)}${corner(b, right, y + b)}L${spot(right, bottom - c)}${corner(c, right - c, bottom)}` +
    `L${spot(x + d, bottom)}${corner(d, x, bottom - d)}L${spot(x, y + a)}${corner(a, x + a, y)}Z`
  )
}

export const circlePath = (x: number, y: number, radius: number): string =>
  `M${round(x + radius)} ${round(y)}A${round(radius)} ${round(radius)} 0 1 1 ${round(x - radius)} ${round(y)}A${round(radius)} ${round(radius)} 0 1 1 ${round(x + radius)} ${round(y)}Z`

/** Straight lines through `points`. */
export const linePath = (points: readonly (readonly number[])[], close = false): string =>
  points.length === 0 ? '' : `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}${close ? 'Z' : ''}`

const polar = (x: number, y: number, radius: number, angle: number) => `${round(x + radius * Math.cos(angle))} ${round(y + radius * Math.sin(angle))}`

/** The arc command from where the pen is to `to`, on a circle around `x`, `y`. */
export function arcTo(x: number, y: number, radius: number, from: number, to: number): string {
  const sweep = to > from ? 1 : 0
  const size = round(radius)
  // Half a turn at a time: an arc longer than that is ambiguous, and a whole turn draws nothing.
  const steps = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI * 0.999)))
  let path = ''
  for (let step = 1; step <= steps; step += 1) path += `A${size} ${size} 0 0 ${sweep} ${polar(x, y, radius, from + ((to - from) * step) / steps)}`
  return path
}

export interface Sector {
  x: number
  y: number
  inner: number
  outer: number
  start: number
  end: number
  /** Corner radius, in pixels. */
  corner?: number
  /** Half circles for ends, reaching past `start` and `end`. */
  round?: boolean
}

/** A slice of a ring. Angles are radians, clockwise from three o'clock. */
export function sectorPath({ x, y, inner, outer, start, end, corner = 0, round: capped }: Sector): string {
  if (outer <= 0 || !Number.isFinite(start) || !Number.isFinite(end)) return ''
  const span = end - start
  if (!capped && Math.abs(span) >= TURN - 1e-6) return circlePath(x, y, outer) + (inner > 0 ? hole(x, y, inner) : '')
  if (capped) {
    const cap = round((outer - inner) / 2)
    const sweep = span >= 0 ? 1 : 0
    return (
      `M${polar(x, y, outer, start)}${arcTo(x, y, outer, start, end)}A${cap} ${cap} 0 0 ${sweep} ${polar(x, y, inner, end)}` +
      `${arcTo(x, y, inner, end, start)}A${cap} ${cap} 0 0 ${sweep} ${polar(x, y, outer, start)}Z`
    )
  }
  // Two corners fit on each edge, or they shrink.
  const size = Math.min(corner, (outer - inner) / 2, (Math.abs(span) * outer) / (2 + Math.abs(span)))
  if (size > 0.5) return roundedSector(x, y, inner, outer, start, end, size)
  const back = inner > 0 ? `L${polar(x, y, inner, end)}${arcTo(x, y, inner, end, start)}` : `L${round(x)} ${round(y)}`
  return `M${polar(x, y, outer, start)}${arcTo(x, y, outer, start, end)}${back}Z`
}

const hole = (x: number, y: number, radius: number) =>
  `M${round(x + radius)} ${round(y)}A${round(radius)} ${round(radius)} 0 1 0 ${round(x - radius)} ${round(y)}A${round(radius)} ${round(radius)} 0 1 0 ${round(x + radius)} ${round(y)}Z`

/** Each corner is a circle touching the arc and the side: `size` in from both, so its centre sits at an angle off the side. */
function roundedSector(x: number, y: number, inner: number, outer: number, start: number, end: number, size: number): string {
  const direction = end >= start ? 1 : -1
  const sweep = direction > 0 ? 1 : 0
  const half = Math.abs(end - start) / 2
  const out = Math.min(half, Math.asin(size / (outer - size))) * direction
  const side = Math.sqrt(Math.max(0, (outer - size) ** 2 - size ** 2))
  const bend = `A${round(size)} ${round(size)} 0 0 ${sweep} `
  let path = `M${polar(x, y, side, start)}${bend}${polar(x, y, outer, start + out)}${arcTo(x, y, outer, start + out, end - out)}${bend}${polar(x, y, side, end)}`
  const innerSize = Math.min(size, (half * 2 * inner) / (2 - Math.min(1.9, half * 2)))
  if (inner <= 0 || innerSize < 0.5) path += inner > 0 ? `L${polar(x, y, inner, end)}${arcTo(x, y, inner, end, start)}` : `L${round(x)} ${round(y)}`
  else {
    const into = Math.min(half, Math.asin(innerSize / (inner + innerSize))) * direction
    const rise = Math.sqrt(Math.max(0, (inner + innerSize) ** 2 - innerSize ** 2))
    const turn = `A${round(innerSize)} ${round(innerSize)} 0 0 ${sweep} `
    path += `L${polar(x, y, rise, end)}${turn}${polar(x, y, inner, end - into)}${arcTo(x, y, inner, end - into, start + into)}${turn}${polar(x, y, rise, start)}`
  }
  return `${path}Z`
}

// ---------------------------------------------------------------------- scene ---

const paths = new WeakMap<Mark, Path2D>()

function pathOf(mark: Mark): Path2D {
  let path = paths.get(mark)
  if (!path) {
    path = new Path2D(mark.path ?? (mark.circle ? circlePath(...mark.circle) : mark.rect ? rectPath(...mark.rect) : ''))
    if (mark.matrix) {
      // Moved here rather than on the canvas, where it would stretch the outline too.
      const placed = new Path2D()
      placed.addPath(path, mark.matrix)
      path = placed
    }
    paths.set(mark, path)
  }
  return path
}

const SVG = 'http://www.w3.org/2000/svg'

/** What a mark looks like under `focus`. */
function styleOf(mark: Mark, focus: Focus | null): MarkStyle {
  if (!focus || !mark.datum) return mark.style
  const key = datumKey(mark.datum)
  if (focus.lit.has(key)) {
    if (mark.hover) return { ...mark.style, ...mark.hover }
    if (mark.hover === null || mark.text || typeof mark.style.fill !== 'string' || mark.style.fill === 'none') return mark.style
    return { ...mark.style, fill: lift(mark.style.fill) }
  }
  return focus.kept && !focus.kept.has(key) && mark.dim ? { ...mark.style, ...mark.dim } : mark.style
}

/** The box a mark is drawn to: a canvas, or an `svg` for print and for scaling. */
export interface Surface {
  readonly element: HTMLElement | SVGSVGElement
  resize(width: number, height: number): void
  paint(marks: readonly Mark[], focus: Focus | null): void
  /** Paints what is lit over the picture as it is, on a layer of its own. Only for a surface where that is cheaper. */
  paintOver?(marks: readonly Mark[], focus: Focus | null): void
}

/** From this many marks a hover is painted over the picture rather than into it. */
const DENSE = 1000

const byLevel = (a: Mark, b: Mark): number => (a.z ?? 2) - (b.z ?? 2) || (a.z2 ?? 0) - (b.z2 ?? 0)

export class Scene {
  /** Back to front. */
  #marks: readonly Mark[] = []
  readonly surface: Surface
  focus: Focus | null = null
  /** Whether the picture on the surface shows these marks at rest. */
  #resting = false
  /** The marks of each datum. Built when first asked for: most updates are drawn and never pointed at. */
  #byDatum?: Map<string, Mark[]>

  constructor(renderer: 'canvas' | 'svg') {
    this.surface = renderer === 'svg' ? new SvgSurface() : new CanvasSurface()
  }

  get marks(): readonly Mark[] {
    return this.#marks
  }

  set marks(marks: readonly Mark[]) {
    // Stable: marks on one level keep the order they were made in.
    this.#marks = [...marks].sort(byLevel)
    this.#resting = false
    this.#byDatum = undefined
  }

  /** What is drawn for one datum, back to front. */
  of(key: string): readonly Mark[] {
    if (!this.#byDatum) {
      this.#byDatum = new Map()
      for (const mark of this.#marks) {
        if (!mark.datum) continue
        const own = datumKey(mark.datum)
        const known = this.#byDatum.get(own)
        if (known) known.push(mark)
        else this.#byDatum.set(own, [mark])
      }
    }
    return this.#byDatum.get(key) ?? []
  }

  resize(width: number, height: number): void {
    this.surface.resize(width, height)
    this.#resting = false
  }

  paint(): void {
    const { focus, surface } = this
    // What looks the same when it is pointed at is not painted again: a group of a treemap would cover what is in it.
    const lit = focus ? [...focus.lit].map((key) => this.of(key)).flatMap((marks) => (marks.some((mark) => mark.hover !== null) ? marks : [])) : []
    if (surface.paintOver && this.#marks.length >= DENSE && !focus?.kept && !lit.some((mark) => mark.fixed) && this.#onTop(lit)) {
      if (!this.#resting) surface.paint(this.#marks, null)
      this.#resting = true
      surface.paintOver(lit, focus)
      return
    }
    surface.paint(this.#lifted(), focus)
    this.#resting = false
  }

  /** Whether nothing else is drawn on a level above any of these marks. */
  #onTop(lit: readonly Mark[]): boolean {
    if (lit.length === 0) return true
    const own = new Set(lit)
    let last = this.#marks.length - 1
    while (last >= 0 && own.has(this.#marks[last])) last -= 1
    return last < 0 || lit.every((mark) => byLevel(mark, this.#marks[last]) >= 0)
  }

  /** Whether anything looks different under `focus` than at rest. */
  shows(focus: Focus | null): boolean {
    return focus !== null && (focus.kept !== null || [...focus.lit].some((key) => this.of(key).some((mark) => mark.hover !== null && !mark.text)))
  }

  /** What is lit comes to the front of its level with all of its marks, so an outline is not half hidden by a neighbour. */
  #lifted(): readonly Mark[] {
    const { focus } = this
    if (!focus || focus.lit.size === 0) return this.#marks
    const rises = new Set([...focus.lit].filter((key) => this.of(key).some((mark) => mark.hover !== null && !mark.fixed)))
    const ordered: Mark[] = []
    let held: Mark[] = []
    let level: Mark | undefined
    for (const mark of this.#marks) {
      if (level && byLevel(mark, level) !== 0) {
        ordered.push(...held)
        held = []
      }
      level = mark
      if (mark.datum && !mark.fixed && rises.has(datumKey(mark.datum))) held.push(mark.hoverPath ? { ...mark, path: mark.hoverPath } : mark)
      else ordered.push(mark)
    }
    ordered.push(...held)
    return ordered
  }

  /** The front-most mark with a datum at a point, or `null`. */
  hit(px: number, py: number): Mark | null {
    const context = probeContext()
    if (!context) return null
    for (let index = this.#marks.length - 1; index >= 0; index -= 1) {
      const mark = this.#marks[index]
      if (mark.silent || !mark.datum || !contains(context, mark, px, py)) continue
      return mark
    }
    return null
  }
}

function contains(context: CanvasRenderingContext2D, mark: Mark, px: number, py: number): boolean {
  const { clip, view } = mark
  if (clip && (px < clip[0] || py < clip[1] || px > clip[0] + clip[2] || py > clip[1] + clip[3])) return false
  if (mark.turn) {
    const { angle, x, y } = mark.turn
    const [dx, dy] = [px - x, py - y]
    px = x + dx * Math.cos(angle) + dy * Math.sin(angle)
    py = y - dx * Math.sin(angle) + dy * Math.cos(angle)
  }
  const { style } = mark
  const reach = style.stroke && style.stroke !== 'none' ? (style.lineWidth ?? 1) / 2 : 0
  if (mark.circle) return Math.hypot(px - mark.circle[0], py - mark.circle[1]) <= mark.circle[2] + reach
  if (mark.rect) {
    const [x, y, width, height] = mark.rect
    return px >= x - reach && py >= y - reach && px <= x + width + reach && py <= y + height + reach
  }
  if (mark.text) return hitsText(mark.text, px, py)
  if (view) {
    px = (px - view.x) / view.scale
    py = (py - view.y) / view.scale
  }
  if (mark.box) {
    const [left, top, right, bottom] = mark.box
    const beside = reach / (view?.scale ?? 1)
    if (px < left - beside || py < top - beside || px > right + beside || py > bottom + beside) return false
  }
  const path = pathOf(mark)
  if (style.fill && style.fill !== 'none' && context.isPointInPath(path, px, py)) return true
  if (!reach) return false
  // A line thinner than a fingertip is met a little beside itself; the outline of a shape is not, it would take from the next.
  context.lineWidth = (style.fill && style.fill !== 'none' ? reach * 2 : Math.max(5, reach * 2)) / (view?.scale ?? 1)
  return context.isPointInStroke(path, px, py)
}

function hitsText(runs: readonly TextRun[], px: number, py: number): boolean {
  return runs.some((run) => {
    const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(run.font)?.[1] ?? '12')
    return Math.abs(py - run.y) <= size * 0.6 && px >= run.x && px <= run.x + textWidth(run.text, run.font)
  })
}

const widths = new Map<string, number>()
let measuredWith = 0
let fonts: FontFaceSet | undefined

/** The fonts of the page. Kept, as WebKit forgets the listeners of `document.fonts` once nothing holds on to it. */
export function pageFonts(): FontFaceSet | undefined {
  if (!fonts) {
    fonts = document.fonts
    // For as long as the page lives: a font may come in while no chart is there to hear of it.
    fonts?.addEventListener?.('loadingdone', forgetWidths)
  }
  return fonts
}

/** Changes when the fonts of the page do: what was measured before is out of date. */
export const fontsLoaded = (): number => measuredWith

/** The width of one line in one font. Kept: labels are measured again on every layout. */
export function textWidth(text: string, font: string): number {
  const key = `${font}|${text}`
  let width = widths.get(key)
  if (width === undefined) {
    pageFonts()
    const context = probeContext()
    if (!context) return text.length * 6
    context.font = font
    width = context.measureText(text).width
    if (widths.size > 5000) widths.clear()
    widths.set(key, width)
  }
  return width
}

/** Fonts still loading measure like their fallback: the widths are read again once they are in. */
export function forgetWidths(): void {
  widths.clear()
  measuredWith += 1
}

// --------------------------------------------------------------------- canvas ---

/** One canvas, one canvas pixel per screen pixel at whatever zoom the page is now. */
class Layer {
  readonly canvas = document.createElement('canvas')
  readonly #context = this.canvas.getContext('2d')
  empty = true

  /** Clears the canvas, sized for `width` by `height`, and hands over its context. */
  open(width: number, height: number, ratio: number): CanvasRenderingContext2D | null {
    const [across, down] = [Math.round(width * ratio), Math.round(height * ratio)]
    if (this.canvas.width !== across) this.canvas.width = across
    if (this.canvas.height !== down) this.canvas.height = down
    this.#context?.setTransform(ratio, 0, 0, ratio, 0, 0)
    this.#context?.clearRect(0, 0, width, height)
    this.empty = true
    return this.#context
  }

  fit(width: number, height: number): void {
    this.canvas.style.cssText = `position:absolute;inset:0;width:${width}px;height:${height}px`
  }
}

class CanvasSurface implements Surface {
  readonly element = document.createElement('div')
  readonly #picture = new Layer()
  /** Made the first time a hover is painted over a dense picture. */
  #over?: Layer
  #width = 0
  #height = 0

  constructor() {
    this.element.append(this.#picture.canvas)
  }

  resize(width: number, height: number): void {
    this.#width = width
    this.#height = height
    this.element.style.cssText = `position:relative;width:${width}px;height:${height}px`
    this.#picture.fit(width, height)
    this.#over?.fit(width, height)
    // Sized now, not on the next paint: what reads the canvas in between finds one of the right size.
    this.#picture.open(width, height, this.#ratio)
  }

  get #ratio(): number {
    return globalThis.devicePixelRatio || 1
  }

  paint(marks: readonly Mark[], focus: Focus | null): void {
    if (this.#over && !this.#over.empty) this.#over.open(this.#width, this.#height, this.#ratio)
    this.#fill(this.#picture, marks, focus)
  }

  paintOver(marks: readonly Mark[], focus: Focus | null): void {
    if (marks.length === 0 && (!this.#over || this.#over.empty)) return
    if (!this.#over) {
      this.#over = new Layer()
      this.#over.canvas.dataset.layer = 'hover'
      this.#over.fit(this.#width, this.#height)
      this.element.append(this.#over.canvas)
    }
    this.#fill(this.#over, marks, focus)
  }

  #fill(layer: Layer, marks: readonly Mark[], focus: Focus | null): void {
    const ratio = this.#ratio
    const context = layer.open(this.#width, this.#height, ratio)
    if (!context) return
    layer.empty = marks.length === 0
    let clip: Mark['clip']
    context.save()
    for (const mark of marks) {
      if (mark.clip !== clip) {
        context.restore()
        context.save()
        clip = mark.clip
        if (clip) {
          context.beginPath()
          context.rect(...(clip as [number, number, number, number]))
          context.clip()
        }
      }
      this.#paintMark(context, mark, styleOf(mark, focus), ratio)
    }
    context.restore()
  }

  #paintMark(context: CanvasRenderingContext2D, mark: Mark, style: MarkStyle, ratio: number): void {
    const { turn, view } = mark
    const opacity = style.opacity ?? 1
    if (opacity <= 0) return
    const moved = turn || view || mark.matrix
    if (view) context.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y)
    if (mark.matrix && mark.text) context.transform(mark.matrix.a, mark.matrix.b, mark.matrix.c, mark.matrix.d, mark.matrix.e, mark.matrix.f)
    if (turn) {
      context.translate(turn.x, turn.y)
      context.rotate(turn.angle)
      context.translate(-turn.x, -turn.y)
    }
    if (mark.text) this.#paintText(context, mark.text, style, opacity)
    else {
      const { fill, stroke, lineWidth = 1 } = style
      const filled = fill && fill !== 'none'
      const stroked = stroke && stroke !== 'none' && lineWidth > 0
      let path: Path2D | undefined
      if (mark.circle) {
        context.beginPath()
        context.arc(mark.circle[0], mark.circle[1], mark.circle[2], 0, TURN)
      } else if (mark.rect) {
        context.beginPath()
        context.rect(...(mark.rect as [number, number, number, number]))
      } else path = pathOf(mark)
      if (filled) {
        context.globalAlpha = opacity * (style.fillOpacity ?? 1)
        context.fillStyle = typeof fill === 'string' ? fill : paintOf(context, fill)
        if (style.shadowBlur) {
          context.shadowBlur = style.shadowBlur * ratio
          context.shadowColor = style.shadowColor ?? 'rgba(0, 0, 0, 0.3)'
        }
        if (path) context.fill(path)
        else context.fill()
        if (style.shadowBlur) context.shadowBlur = 0
      }
      if (stroked) {
        context.globalAlpha = opacity * (style.strokeOpacity ?? 1)
        context.strokeStyle = stroke
        context.lineWidth = lineWidth / (view?.scale ?? 1)
        context.lineCap = style.lineCap ?? 'butt'
        context.lineJoin = style.lineJoin ?? 'miter'
        if (style.lineDash) context.setLineDash(style.lineDash.map((part) => part / (view?.scale ?? 1)))
        if (path) context.stroke(path)
        else context.stroke()
        if (style.lineDash) context.setLineDash([])
      }
    }
    if (moved) context.setTransform(ratio, 0, 0, ratio, 0, 0)
  }

  #paintText(context: CanvasRenderingContext2D, runs: readonly TextRun[], style: MarkStyle, opacity: number): void {
    context.globalAlpha = opacity * (style.fillOpacity ?? 1)
    context.textAlign = 'left'
    for (const run of runs) {
      context.textBaseline = run.baseline ? 'alphabetic' : 'middle'
      context.font = run.font
      if (style.stroke && style.lineWidth) {
        context.strokeStyle = style.stroke
        context.lineWidth = style.lineWidth
        context.lineJoin = 'round'
        context.strokeText(run.text, run.x, run.y)
      }
      context.fillStyle = run.fill
      context.fillText(run.text, run.x, run.y)
    }
  }
}

function paintOf(context: CanvasRenderingContext2D, fill: Pattern | Gradient): CanvasPattern | CanvasGradient | string {
  if ('image' in fill) return context.createPattern(fill.image, fill.repeat ?? 'repeat') ?? 'transparent'
  const gradient = context.createLinearGradient(...fill.from, ...fill.to)
  for (const [at, color] of fill.stops) gradient.addColorStop(at, color)
  return gradient
}

// ------------------------------------------------------------------------ svg ---

let ids = 0

/** A plain rewrite of the picture on every paint: SVG is for charts that print and scale, not for ones that stream. */
class SvgSurface implements Surface {
  readonly element = document.createElementNS(SVG, 'svg')
  readonly #prefix = `c2n-chart-${(ids += 1)}`

  constructor() {
    this.element.setAttribute('aria-hidden', 'true')
  }

  resize(width: number, height: number): void {
    this.element.setAttribute('width', String(width))
    this.element.setAttribute('height', String(height))
    this.element.setAttribute('viewBox', `0 0 ${width} ${height}`)
    // The box around it hears the pointer: its shapes are replaced on every paint, and a press on one that is gone is no click.
    // Left to right, on any page: a text is placed by its left end.
    this.element.style.cssText = 'display:block;-webkit-user-select:none;user-select:none;pointer-events:none;direction:ltr'
  }

  paint(marks: readonly Mark[], focus: Focus | null): void {
    const defs = document.createElementNS(SVG, 'defs')
    const nodes: Element[] = []
    /** The marks cut to one box are in one group: a clip on a mark would go through the mark's own transform. */
    const clips = new Map<Mark['clip'], string>()
    let group: Element | undefined
    let clip: Mark['clip']
    for (const mark of marks) {
      const node = this.#nodeOf(mark, styleOf(mark, focus), defs)
      if (!node) continue
      if (!mark.clip) nodes.push(node)
      else if (group && clip === mark.clip && nodes[nodes.length - 1] === group) group.append(node)
      else {
        clip = mark.clip
        let id = clips.get(clip)
        if (!id) {
          clips.set(clip, (id = `${this.#prefix}-clip-${clips.size}`))
          const [x, y, width, height] = clip
          defs.append(create('clipPath', { id }, create('rect', { x, y, width, height })))
        }
        nodes.push((group = create('g', { 'clip-path': `url(#${id})` }, node)))
      }
    }
    this.element.replaceChildren(...(defs.childElementCount > 0 ? [defs] : []), ...nodes)
  }

  #nodeOf(mark: Mark, style: MarkStyle, defs: Element): Element | null {
    const opacity = style.opacity ?? 1
    if (opacity <= 0) return null
    const { turn, view } = mark
    const moves: string[] = []
    if (view) moves.push(`translate(${view.x} ${view.y}) scale(${view.scale})`)
    if (mark.matrix) moves.push(mark.matrix.toString())
    if (turn) moves.push(`rotate(${round((turn.angle * 180) / Math.PI)} ${round(turn.x)} ${round(turn.y)})`)
    const shared: Record<string, unknown> = { transform: moves.join(' ') || undefined }
    if (mark.text) {
      const halo =
        style.stroke && style.lineWidth ? { stroke: style.stroke, 'stroke-width': style.lineWidth, 'paint-order': 'stroke', 'stroke-linejoin': 'round' } : {}
      const texts = mark.text.map((run) => {
        const node = create('text', {
          ...halo,
          x: round(run.x),
          y: round(run.y),
          'dominant-baseline': run.baseline ? undefined : 'central',
          fill: run.fill,
        })
        // Through the CSSOM: the security policy of a page may forbid style attributes.
        node.style.font = run.font
        node.setAttribute('xml:space', 'preserve')
        node.textContent = run.text
        return node
      })
      const alpha = opacity * (style.fillOpacity ?? 1)
      if (texts.length === 1) {
        for (const [name, value] of Object.entries({ ...shared, opacity: alpha === 1 ? undefined : alpha }))
          if (value !== undefined) texts[0].setAttribute(name, String(value))
        return texts[0]
      }
      return create('g', { ...shared, opacity: alpha === 1 ? undefined : alpha }, ...texts)
    }
    const fill = !style.fill || style.fill === 'none' ? 'none' : typeof style.fill === 'string' ? style.fill : this.#paintServer(style.fill, defs)
    // A see-through colour is written as a colour and an opacity, which every reader of SVG knows.
    const [solid, alpha] = split(fill)
    const fillAlpha = round(opacity * (style.fillOpacity ?? 1) * alpha)
    const strokeAlpha = opacity * (style.strokeOpacity ?? 1)
    const stroked = style.stroke && style.stroke !== 'none' && (style.lineWidth ?? 1) > 0
    const node = create('path', {
      ...shared,
      d: mark.path ?? (mark.circle ? circlePath(...mark.circle) : mark.rect ? rectPath(...mark.rect) : ''),
      fill: solid,
      'fill-opacity': fill === 'none' || fillAlpha === 1 ? undefined : fillAlpha,
      ...(stroked
        ? {
            stroke: style.stroke,
            'stroke-width': style.lineWidth ?? 1,
            'stroke-opacity': strokeAlpha === 1 ? undefined : strokeAlpha,
            'stroke-dasharray': style.lineDash?.join(' '),
            'stroke-linecap': style.lineCap,
            'stroke-linejoin': style.lineJoin,
            'vector-effect': view ? 'non-scaling-stroke' : undefined,
          }
        : {}),
    })
    if (style.shadowBlur) node.style.filter = `drop-shadow(0 0 ${style.shadowBlur / 2}px ${style.shadowColor})`
    return node
  }

  #paintServer(fill: Pattern | Gradient, defs: Element): string {
    const id = `${this.#prefix}-paint-${defs.childElementCount}`
    if ('image' in fill) {
      const { width, height } = fill.image
      defs.append(create('pattern', { id, width, height, patternUnits: 'userSpaceOnUse' }, create('image', { width, height, href: fill.image.toDataURL() })))
    } else {
      const [x1, y1] = fill.from
      const [x2, y2] = fill.to
      const stops = fill.stops.map(([offset, color]) => create('stop', { offset, 'stop-color': color }))
      defs.append(create('linearGradient', { id, x1, y1, x2, y2, gradientUnits: 'userSpaceOnUse' }, ...stops))
    }
    return `url(#${id})`
  }
}

function split(fill: string): [string, number] {
  if (!/^(rgba|hsla|#(....|........)$)|\/|^transparent$/.test(fill)) return [fill, 1]
  const [red, green, blue, alpha] = rgba(fill)
  return alpha < 1 ? [`rgb(${red}, ${green}, ${blue})`, alpha] : [fill, 1]
}

function create(tag: string, attributes: Record<string, unknown>, ...children: Element[]): SVGElement {
  const node = document.createElementNS(SVG, tag)
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined) node.setAttribute(name, String(value))
  node.append(...children)
  return node
}
