/**
 * Path builders for the cartesian plot: straight, smooth and stepped lines, bars and point markers.
 *
 * A builder turns one series' rows into `Path2D`s in canvas pixels. It works in "along" and "across" coordinates (the
 * x values run along, the y values across), so a horizontal chart is the same code with the two swapped.
 */
import type { CartesianPlot, PlotScale } from './cartesian.js'

export interface SeriesPaths {
  stroke: Path2D | null
  fill: Path2D | null
  /** What the null rows leave uncovered. */
  clip?: Path2D | null
  /** Overrides the series' own: a bar without a stroke is painted in its fill. */
  width?: number
}

export type PathBuilder = (plot: CartesianPlot, seriesIndex: number, from: number, to: number) => SeriesPaths | null

type Column = ArrayLike<number | null | undefined>

/** One series, ready to be drawn: its rows, its scales and the plot's box, turned so that x runs along. */
interface Frame {
  xs: ArrayLike<number>
  ys: Column
  along: (value: number) => number
  across: (value: number) => number
  /** The walking order in pixels: `1` when the pixels rise with the index. */
  step: 1 | -1
  turned: boolean
  start: number
  length: number
  /** Where a fill ends: zero, or the edge of the plot nearest to it. */
  baseline: number
}

function frameOf(plot: CartesianPlot, seriesIndex: number): Frame {
  const { x } = plot.scales
  const series = plot.series[seriesIndex]
  const y = plot.scales[series.scale as string]
  const turned = x.ori === 1
  const { left, top, width, height } = plot.bbox
  const zero = Math.min(Math.max(0, y.min as number), y.max as number)
  const across = (value: number) => Math.round(plot.canvasPosition(value, y))
  return {
    xs: plot.data[0] as ArrayLike<number>,
    ys: plot.data[seriesIndex] as Column,
    along: (value) => Math.round(plot.canvasPosition(value, x)),
    across,
    step: (x.dir === -1) === turned ? 1 : -1,
    turned,
    start: turned ? top : left,
    length: turned ? height : width,
    baseline: across(zero),
  }
}

const lineTo = (path: Path2D, turned: boolean, along: number, across: number) => (turned ? path.lineTo(across, along) : path.lineTo(along, across))

/** The first and last row with a value. */
function trim(ys: Column, from: number, to: number): [number, number] {
  while (from < to && ys[from] == null) from += 1
  while (to > from && ys[to] == null) to -= 1
  return [from, to]
}

/** The stretches between the values around each run of nulls, in pixels along. `undefined` is a row that is not aligned, not a gap. */
function gapsOf(frame: Frame, from: number, to: number): [number, number][] {
  const { xs, ys, along, step } = frame
  const gaps: [number, number][] = []
  for (let index = from; index <= to; index += 1) {
    if (ys[index] !== null) continue
    const first = index
    while (index < to && ys[index + 1] === null) index += 1
    const [a, b] = [along(xs[Math.max(0, first - 1)]), along(xs[Math.min(xs.length - 1, index + 1)])]
    gaps.push(a <= b ? [a, b] : [b, a])
  }
  return step === 1 ? gaps : gaps.reverse()
}

/** Everything but the gaps, a little taller than the plot so a stroke on its edge keeps its width. */
function clipOf(plot: CartesianPlot, frame: Frame, gaps: [number, number][]): Path2D | null {
  if (!gaps.length) return null
  const clip = new Path2D()
  const { left, top, width, height } = plot.bbox
  const cover = (from: number, to: number) => {
    if (to <= from) return
    if (frame.turned) clip.rect(left - 5, from, width + 10, to - from)
    else clip.rect(from, top - 5, to - from, height + 10)
  }
  let end = frame.start
  for (const [from, to] of gaps) {
    if (to <= from) continue
    cover(end, from)
    end = Math.max(end, to)
  }
  cover(end, frame.start + frame.length)
  return clip
}

/** Closes a line down to the baseline and cuts the gaps out: what every line shape ends with. */
function finish(
  plot: CartesianPlot,
  seriesIndex: number,
  frame: Frame,
  stroke: Path2D,
  ends: [number, number],
  hasGap: boolean,
  range: [number, number],
): SeriesPaths {
  const series = plot.series[seriesIndex]
  let fill: Path2D | null = null
  if (series.fill) {
    fill = new Path2D(stroke)
    lineTo(fill, frame.turned, ends[1], frame.baseline)
    lineTo(fill, frame.turned, ends[0], frame.baseline)
  }
  return { stroke, fill, clip: hasGap && !series.spanGaps ? clipOf(plot, frame, gapsOf(frame, ...range)) : null }
}

/**
 * A straight line. With four rows or more to a pixel it keeps, per pixel column, the first, lowest, highest and last
 * value: the same picture as every row, from a path as long as the plot is wide.
 */
export function linear(): PathBuilder {
  return (plot, seriesIndex, from, to) => {
    const frame = frameOf(plot, seriesIndex)
    const { xs, ys, along, across, turned, step } = frame
    ;[from, to] = trim(ys, from, to)
    const stroke = new Path2D()
    let hasGap = false
    const first = step === 1 ? from : to

    if (to - from >= frame.length * 4) {
      let column = NaN
      let [low, high, entry, exit] = [0, 0, 0, 0]
      let filled = false
      const close = () => {
        if (!filled || low === high) return
        if (entry !== low && exit !== low) lineTo(stroke, turned, column, across(low))
        if (entry !== high && exit !== high) lineTo(stroke, turned, column, across(high))
        lineTo(stroke, turned, column, across(exit))
      }
      // The x value where the next pixel column starts, so most rows are placed by one comparison.
      let edge = NaN
      const scale = plot.scales.x
      for (let index = first; index >= from && index <= to; index += step) {
        const x = xs[index]
        const pixel = (step === 1 ? x < edge : x > edge) ? column : along(x)
        const value = ys[index]
        if (value === null) hasGap = true
        if (pixel !== column) {
          close()
          filled = false
          column = pixel
          edge = plot.canvasValue(pixel + 0.5, scale)
        }
        if (value == null) continue
        if (!filled) {
          lineTo(stroke, turned, pixel, across(value))
          low = high = entry = value
          filled = true
        } else if (value < low) low = value
        else if (value > high) high = value
        exit = value
      }
      close()
    } else {
      for (let index = first; index >= from && index <= to; index += step) {
        const value = ys[index]
        if (value === null) hasGap = true
        else if (value !== undefined) lineTo(stroke, turned, along(xs[index]), across(value))
      }
    }
    const ends: [number, number] = [along(xs[from]), along(xs[to])]
    return finish(plot, seriesIndex, frame, stroke, step === 1 ? ends : [ends[1], ends[0]], hasGap, [from, to])
  }
}

/** Holds each value until the next row (`align: 1`), or takes it back to the previous one (`-1`). */
export function stepped({ align = 1 }: { align?: 1 | -1 } = {}): PathBuilder {
  return (plot, seriesIndex, from, to) => {
    const frame = frameOf(plot, seriesIndex)
    const { xs, ys, along, across, turned, step } = frame
    ;[from, to] = trim(ys, from, to)
    const stroke = new Path2D()
    let hasGap = false
    let previous: [number, number] | undefined
    let first = 0
    for (let index = step === 1 ? from : to; index >= from && index <= to; index += step) {
      const value = ys[index]
      if (value === null) hasGap = true
      if (value == null) continue
      const point: [number, number] = [along(xs[index]), across(value)]
      if (previous) lineTo(stroke, turned, align === 1 ? point[0] : previous[0], align === 1 ? previous[1] : point[1])
      else first = point[0]
      lineTo(stroke, turned, ...point)
      previous = point
    }
    const paths = finish(plot, seriesIndex, frame, stroke, [first, previous?.[0] ?? first], false, [from, to])
    if (!hasGap || plot.series[seriesIndex].spanGaps) return paths
    // The riser stands on the row itself, half its stroke either side of it: the gap moves over so as not to halve it.
    const half = (align * plot.series[seriesIndex].width * devicePixelRatio) / 2
    const gaps = gapsOf(frame, from, to).map(([a, b]): [number, number] => [a + half, b + half])
    return { ...paths, clip: clipOf(plot, frame, gaps) }
  }
}

/** The Fritsch-Carlson slopes, which keep a curve between its points: no overshoot past a peak the data does not have. */
export function monotoneSlopes(xs: readonly number[], ys: readonly number[]): number[] {
  const count = xs.length
  const run = Array.from({ length: count - 1 }, (_, index) => xs[index + 1] - xs[index])
  const rise = run.map((dx, index) => (ys[index + 1] - ys[index]) / dx)
  return xs.map((_, index) => {
    if (index === 0) return rise[0]
    if (index === count - 1) return rise[count - 2]
    const [before, after] = [rise[index - 1], rise[index]]
    if (!(before * after > 0)) return 0
    const [a, b] = [run[index - 1], run[index]]
    const slope = (3 * (a + b)) / ((2 * b + a) / before + (b + 2 * a) / after)
    return Number.isFinite(slope) ? slope : 0
  })
}

/** A smooth line through every point. */
export function spline(): PathBuilder {
  const straight = linear()
  return (plot, seriesIndex, from, to) => {
    const frame = frameOf(plot, seriesIndex)
    const { xs, ys, across, turned, step } = frame
    ;[from, to] = trim(ys, from, to)
    // With a row or more to a pixel there is nothing to round, and a peak to keep.
    if (to - from >= frame.length) return straight(plot, seriesIndex, from, to)
    const px: number[] = []
    const py: number[] = []
    let hasGap = false
    for (let index = step === 1 ? from : to; index >= from && index <= to; index += step) {
      const value = ys[index]
      if (value === null) hasGap = true
      if (value == null) continue
      // Not rounded: rows that share a pixel each keep their value.
      const x = plot.canvasPosition(xs[index], plot.scales.x)
      if (px.length && px[px.length - 1] === x) py[py.length - 1] = across(value)
      else {
        px.push(x)
        py.push(across(value))
      }
    }
    if (!px.length) return null
    const stroke = new Path2D()
    lineTo(stroke, turned, px[0], py[0])
    if (px.length === 2) lineTo(stroke, turned, px[1], py[1])
    else if (px.length > 2) {
      const slopes = monotoneSlopes(px, py)
      for (let index = 1; index < px.length; index += 1) {
        const third = (px[index] - px[index - 1]) / 3
        const [ax, ay] = [px[index - 1] + third, py[index - 1] + slopes[index - 1] * third]
        const [bx, by] = [px[index] - third, py[index] - slopes[index] * third]
        if (turned) stroke.bezierCurveTo(ay, ax, by, bx, py[index], px[index])
        else stroke.bezierCurveTo(ax, ay, bx, by, px[index], py[index])
      }
    }
    return finish(plot, seriesIndex, frame, stroke, [px[0], px[px.length - 1]], hasGap, [from, to])
  }
}

/** Per-row values in scale units. */
interface Facet {
  values: (plot: CartesianPlot, seriesIndex: number) => ArrayLike<number | null>
}

export interface BarOptions {
  /** Share of a band a bar takes, and its largest and smallest width in CSS pixels. */
  size?: [factor: number, max?: number, min?: number]
  /** Corner radii at the value end and at the baseline, as shares of the bar's width. */
  radius?: [number, number] | ((plot: CartesianPlot, seriesIndex: number) => [number, number])
  /** `x0` and `size` place grouped bars, `y0` and `y1` stacked ones. */
  disp?: { x0?: Facet; size?: Facet; y0?: Facet; y1?: Facet }
}

/** The distance between the closest two rows the series has, in pixels: one band. */
function bandWidth(xs: ArrayLike<number>, ys: Column, along: (value: number) => number, fallback: number): number {
  let previous = -1
  let smallest = Infinity
  let width = fallback
  for (let index = 0; index < xs.length; index += 1) {
    if (ys[index] === undefined) continue
    if (previous >= 0) {
      const delta = Math.abs(xs[index] - xs[previous])
      if (delta < smallest) {
        smallest = delta
        width = Math.abs(along(xs[index]) - along(xs[previous]))
      }
    }
    previous = index
  }
  return width
}

export function bars({ size: [factor = 0.6, max = Infinity, min = 1] = [0.6], radius = [0, 0], disp = {} }: BarOptions = {}): PathBuilder {
  return (plot, seriesIndex, from, to) => {
    const series = plot.series[seriesIndex]
    const { x } = plot.scales
    const y = plot.scales[series.scale as string]
    const frame = frameOf(plot, seriesIndex)
    const { turned } = frame
    const ratio = devicePixelRatio
    const place = (scale: PlotScale) => (value: number) => plot.canvasPosition(value, scale)
    const [along, across] = [place(x), place(y)]
    const lefts = disp.x0?.values(plot, seriesIndex) as ArrayLike<number> | undefined
    const xs = lefts ?? frame.xs
    const ys = disp.y1?.values(plot, seriesIndex) ?? frame.ys
    const bases = disp.y0?.values(plot, seriesIndex)
    const band = bandWidth(xs, frame.ys, along, frame.length)
    const slot = lefts && disp.size ? Math.abs(along(disp.size.values(plot, seriesIndex)[0] as number) - along(0)) : undefined
    let gap = slot === undefined ? band * (1 - factor) : band - slot
    if (gap < 1) gap = 0
    // Snapping bars this close to each other to whole pixels would make the gaps between them visibly uneven.
    const round = gap < 5 ? (value: number) => value : Math.round
    const inner = slot === undefined ? band - gap : slot
    let line = Math.round(series.width * ratio)
    if (line >= inner / 2) line = 0
    // The stroke is drawn inside the bar where there is a gap to keep, and over the seam where bars touch.
    const inset = gap > 0 ? line : 0
    const width = round(Math.min(Math.max(band - gap - inset, min * ratio), max * ratio))
    const shift = lefts ? (turned === (x.dir === -1) ? -inset / 2 : width + inset / 2) : width / 2
    const [valueShare, baseShare] = typeof radius === 'function' ? radius(plot, seriesIndex) : radius
    const path = new Path2D()

    for (let index = from; index <= to; index += 1) {
      const value = ys[index]
      if (value == null) continue
      const base = bases ? (bases[index] ?? 0) : undefined
      if (base === value) continue
      const start = round(along(xs[index]) - shift)
      const [end, foot] = [round(across(value)), round(base === undefined ? frame.baseline : across(base))]
      const near = Math.min(end, foot) + Math.floor(line / 2)
      const length = Math.max(0, Math.abs(end - foot) - line)
      if (length === 0) continue
      const reach = Math.min(length, width / 2)
      const [top, bottom] = [Math.min(reach, valueShare * width), Math.min(reach, baseShare * width)]
      // The value end is up or to the right for a positive bar, and the other way round for a negative one.
      const valueFirst = end <= foot
      const [first, last] = valueFirst ? [top, bottom] : [bottom, top]
      if (turned) {
        if (first || last) path.roundRect(near, start, length, width, [first, last, last, first])
        else path.rect(near, start, length, width)
      } else if (first || last) path.roundRect(start, near, width, length, [first, first, last, last])
      else path.rect(start, near, width, length)
    }
    return line > 0 ? { stroke: path, fill: path, width: line / ratio } : { stroke: null, fill: path, width: 0 }
  }
}

/** One dot per row with a value, in the range. */
export function pointPath(plot: CartesianPlot, seriesIndex: number, from: number, to: number, radius: number): Path2D {
  const { xs, ys, along, across, turned } = frameOf(plot, seriesIndex)
  const path = new Path2D()
  for (let index = from; index <= to; index += 1) {
    const value = ys[index]
    if (value == null) continue
    const [a, b] = [along(xs[index]), across(value)]
    const [x, y] = turned ? [b, a] : [a, b]
    path.moveTo(x + radius, y)
    path.arc(x, y, radius, 0, Math.PI * 2)
  }
  return path
}
