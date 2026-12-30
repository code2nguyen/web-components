/**
 * Path builders, memoised per curve.
 *
 * uPlot exposes its builders as factories that must be created once and reused: a fresh builder on every
 * option rebuild defeats its internal caching. They also live on the constructor, so they are only
 * reachable after the engine has loaded — hence the lazy lookup and the module-level cache.
 */
import type uPlot from 'uplot'
import type { Series } from 'uplot'
import type { ChartEngine } from '../chart-engine.js'
import { loadedUplot } from './uplot-loader.js'

export type ChartCurve = 'linear' | 'smooth' | 'step'

/** One set per engine: a builder of uPlot's cannot draw on the built-in plot, nor the reverse, and a page may use both. */
const builders = new Map<string, Series.PathBuilder | undefined>()

/**
 * The builder kept under `key`, made on the first call. Read synchronously: an option object is built inside an adapter
 * that already awaited the engine, and a builder resolved a microtask later would arrive after the engine had already read
 * `paths`: a chart would draw its first frame as straight lines.
 */
function builder(engine: ChartEngine, key: string, make: (paths: typeof uPlot.paths) => Series.PathBuilder | undefined): Series.PathBuilder | undefined {
  const paths = loadedUplot(engine)?.paths
  if (!paths) return undefined
  const own = `${engine}:${key}`
  if (!builders.has(own)) builders.set(own, make(paths))
  return builders.get(own)
}

/**
 * The path builder for a curve, or `undefined` for `linear` — uPlot's default is already a straight line,
 * and passing `undefined` keeps the fastest path.
 */
export function linePaths(engine: ChartEngine, curve: ChartCurve): Series.PathBuilder | undefined {
  if (curve === 'linear') return undefined
  return builder(engine, curve, (paths) => (curve === 'smooth' ? paths.spline?.() : paths.stepped?.({ align: 1 })))
}

/**
 * A stepped path that holds each value until the next point (`align: 1`, what `curve="step"` draws) or takes each
 * point's value back to the previous one (`align: -1`). The depth chart needs both: asks accumulate left to right and
 * bids right to left. Memoised and read synchronously, as {@link linePaths} is.
 */
export function steppedPaths(engine: ChartEngine, align: 1 | -1): Series.PathBuilder | undefined {
  return builder(engine, `step:${align}`, (paths) => paths.stepped?.({ align }))
}

/**
 * Applies an alpha to a resolved colour, for the fill under an area series.
 *
 * The theme controller always hands back a computed `rgb(…)` or `rgba(…)`, so this only has to handle those
 * two plus a hex literal a consumer may have set directly on a series.
 */
export function withAlpha(color: string, alpha: number): string {
  const rgb = /^rgba?\(([^)]+)\)$/.exec(color.trim())
  if (rgb) {
    const parts = rgb[1].split(/[,/]/).map((part) => part.trim())
    const [r, g, b] = parts
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())
  if (hex) {
    const value = parseInt(hex[1], 16)
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`
  }
  return color
}

/** uPlot's `BarsPathBuilderFacetUnit.ScaleValue`, which is a `const enum` and so cannot be imported here. */
const SCALE_VALUE = 1 as Series.BarsPathBuilderFacet['unit']

/**
 * The bars path builder for one series of a chart: `width` is the share of the band the whole group takes
 * and `gap` the share of each bar's slot given up to the gutter between grouped bars. Memoised on all four
 * arguments, since uPlot wants one builder reused rather than a fresh one per option rebuild.
 *
 * uPlot draws every series' bars on the same x, so a second series would sit exactly on top of the first.
 * Grouping is therefore ours to do: `disp` gives uPlot an explicit left edge and width per bar — in data
 * units, which is what it reads when no `unit` is set — placing each series in its own slot of the band.
 */
export function barPaths(engine: ChartEngine, width: number, gap: number, index: number, count: number, radius = 0): Series.PathBuilder | undefined {
  // `size[2]` is uPlot's minimum bar width in pixels, not a gap: one pixel, so a dense chart still paints.
  const size: [number, number, number] = [width, Infinity, 1]
  // uPlot expresses the corner radius as a share of the bar width. A tuple rounds only the value end,
  // keeping the baseline square so adjacent positive and negative bars still meet the axis cleanly.
  const roundedEnd: Series.BarsPathBuilderRadii = [radius, 0]
  return builder(engine, `bar:${width}:${gap}:${index}:${count}:${radius}`, (paths) =>
    count > 1
      ? paths.bars?.({
          size,
          radius: roundedEnd,
          disp: {
            // `unit: 1` is uPlot's "scale value": the numbers below are x values, not pixels or percentages.
            x0: { unit: SCALE_VALUE, values: (self) => layout(self, width, gap, count).left(index) },
            size: { unit: SCALE_VALUE, values: (self) => [layout(self, width, gap, count).barWidth] },
          },
        })
      : paths.bars?.({ size, radius: roundedEnd }),
  )
}

/** One group's geometry in data units, derived from the band width the x values themselves imply. */
export function layout(self: uPlot, width: number, gap: number, count: number) {
  const xs = self.data[0] as unknown as number[]
  const band = bandStep(self) * width
  const slot = band / count
  return {
    barWidth: slot * (1 - gap),
    /** Left edge of series `index`'s bar at every x, centred on the band with the gutter split evenly. */
    left: (index: number) => xs.map((x) => x - band / 2 + index * slot + (slot * gap) / 2),
  }
}

/** The x of a chart with a single band, whose width the rows cannot tell. */
export function onlyX(self: uPlot): number | undefined {
  const xs = self.data[0] as unknown as number[] | undefined
  if (!xs?.length || xs[0] !== xs[xs.length - 1]) return undefined
  return xs.every((x) => x === xs[0]) ? xs[0] : undefined
}

/**
 * Width of one band: the smallest gap between adjacent x values, which is how uPlot sizes bars itself. A single row has the
 * plot for a band, as it has there; rows that share their only x have no gap, and stay the hairlines uPlot makes of them.
 */
export function bandStep(self: uPlot): number {
  const xs = self.data[0] as unknown as number[]
  const { min, max } = self.scales.x
  if (xs.length === 1 && min != null && max != null) return max - min
  // Every series of a group asks twice per draw. Keyed on the array and its ends: an append into spare capacity makes a
  // new view, and one that has only just changed in place differs at an end.
  const cached = bandSteps.get(xs)
  if (cached && cached.length === xs.length && cached.first === xs[0] && cached.last === xs[xs.length - 1]) return cached.step
  const step = smallestStep(xs)
  bandSteps.set(xs, { length: xs.length, first: xs[0], last: xs[xs.length - 1], step })
  return step
}

const bandSteps = new WeakMap<object, { length: number; first: number; last: number; step: number }>()

function smallestStep(xs: readonly number[]): number {
  let smallest = Infinity
  for (let index = 1; index < xs.length; index += 1) {
    const delta = Math.abs(xs[index] - xs[index - 1])
    if (delta > 0 && delta < smallest) smallest = delta
  }
  return Number.isFinite(smallest) ? smallest : 1
}

/** A series drawn over the bars, which takes no place in a group nor in a stack. */
export interface OverlaySeries {
  overlay?: boolean
}

export function isOverlay(self: uPlot, seriesIndex: number): boolean {
  return !!(self.series[seriesIndex] as OverlaySeries | undefined)?.overlay
}

/** Surface left on each side of a line over the bars, in CSS pixels. */
const CASING = 2

/**
 * Hook for `drawSeries`, called once the series at `after` is drawn: outlines the next one in the colour of the surface
 * when it is a line over the bars. Its own colour may be as light or as dark as a bar's.
 */
export function drawCasing(self: uPlot, after: number, color: string): void {
  const next = self.series.findIndex((series, index) => index > after && series.show !== false)
  if (next < 0 || !isOverlay(self, next)) return
  // Both engines keep what a builder returned, under a name of their own.
  type Built = { stroke?: Path2D | null; clip?: Path2D | null; width?: number } | null | undefined
  const series = self.series[next] as uPlot.Series & { _paths?: Built; built?: Built }
  const paths = series._paths ?? series.built
  if (!paths?.stroke) return
  const { ctx, bbox } = self
  ctx.save()
  ctx.beginPath()
  ctx.rect(bbox.left, bbox.top, bbox.width, bbox.height)
  ctx.clip()
  if (paths.clip) ctx.clip(paths.clip)
  ctx.globalAlpha = series.alpha ?? 1
  ctx.strokeStyle = color
  ctx.lineJoin = 'round'
  ctx.lineWidth = ((paths.width ?? series.width ?? 1) + CASING * 2) * devicePixelRatio
  ctx.stroke(paths.stroke)
  ctx.restore()
}

/** How a bar chart's series combine within a band. */
export type BarStack = 'none' | 'normal' | 'percent'

/** Both ends of every stacked segment, per engine series index (index 0, the x values, is left empty). */
export interface StackExtents {
  y0: (number | null)[][]
  y1: (number | null)[][]
}

const stackCache = new WeakMap<uPlot, { data: unknown; signature: string; extents: StackExtents }>()

/**
 * The stacked segments of the series uPlot currently shows, read from the instance itself so a legend toggle
 * re-stacks the remaining series without touching the data. Positive values stack upwards from zero and negative
 * ones downwards, each on its own running total, so a mixed-sign series never draws across the other stack.
 * `percent` divides every segment by the band's absolute total, which makes each band 100 high.
 *
 * Memoised on the instance's data array and visibility: the path builder, the scale range, the hit test and the
 * labels all ask for it during one redraw.
 */
export function stackExtents(self: uPlot, mode: BarStack): StackExtents {
  const signature = `${mode}:${self.series.map((series) => (series.show === false ? 0 : 1)).join('')}`
  const hit = stackCache.get(self)
  if (hit && hit.data === self.data && hit.signature === signature) return hit.extents

  const columns = self.data as unknown as ((number | null | undefined)[] | undefined)[]
  const length = (columns[0] ?? []).length
  const y0: (number | null)[][] = [[]]
  const y1: (number | null)[][] = [[]]
  const positive = new Array<number>(length).fill(0)
  const negative = new Array<number>(length).fill(0)
  const total = new Array<number>(length).fill(0)

  if (mode === 'percent') {
    for (let seriesIndex = 1; seriesIndex < columns.length; seriesIndex += 1) {
      if (self.series[seriesIndex]?.show === false || isOverlay(self, seriesIndex)) continue
      const column = columns[seriesIndex] ?? []
      for (let index = 0; index < length; index += 1) total[index] += Math.abs(Number(column[index] ?? 0) || 0)
    }
  }

  for (let seriesIndex = 1; seriesIndex < columns.length; seriesIndex += 1) {
    const column = columns[seriesIndex] ?? []
    const starts: (number | null)[] = new Array(length).fill(null)
    const ends: (number | null)[] = new Array(length).fill(null)
    if (self.series[seriesIndex]?.show !== false && !isOverlay(self, seriesIndex)) {
      for (let index = 0; index < length; index += 1) {
        const raw = column[index]
        if (raw === null || raw === undefined || !Number.isFinite(raw)) continue
        const value = mode === 'percent' ? (total[index] > 0 ? (raw / total[index]) * 100 : 0) : raw
        const running = value < 0 ? negative : positive
        starts[index] = running[index]
        running[index] += value
        ends[index] = running[index]
      }
    }
    y0.push(starts)
    y1.push(ends)
  }

  const extents = { y0, y1 }
  stackCache.set(self, { data: self.data, signature, extents })
  return extents
}

/** The smallest and largest stacked end across the shown series, always including the zero baseline. */
export function stackRange(self: uPlot, mode: BarStack): [number, number] {
  const { y1 } = stackExtents(self, mode)
  let low = 0
  let high = 0
  for (let seriesIndex = 1; seriesIndex < y1.length; seriesIndex += 1) {
    for (const value of y1[seriesIndex]) {
      if (value === null) continue
      if (value < low) low = value
      if (value > high) high = value
    }
  }
  return [low, high]
}

/** The smallest and largest value of the lines and areas a scale has over the bars, with zero. */
export function overlayExtent(self: uPlot, scale: string): [number, number] {
  let low = 0
  let high = 0
  for (let seriesIndex = 1; seriesIndex < self.series.length; seriesIndex += 1) {
    const series = self.series[seriesIndex]
    if (!isOverlay(self, seriesIndex) || series.show === false || (series.scale ?? 'y') !== scale) continue
    for (const value of self.data[seriesIndex] as unknown as (number | null | undefined)[]) {
      if (value === null || value === undefined || !Number.isFinite(value)) continue
      if (value < low) low = value
      if (value > high) high = value
    }
  }
  return [low, high]
}

/**
 * The bars path builder for a stacked series: every series fills the whole group width, and `disp.y0`/`disp.y1`
 * hand uPlot each segment's two ends from {@link stackExtents}. Only the outermost shown series rounds its value
 * end; a radius on every segment would notch the stack at each seam.
 */
export function stackedBarPaths(engine: ChartEngine, width: number, mode: BarStack, radius = 0): Series.PathBuilder | undefined {
  return builder(engine, `stacked:${width}:${mode}:${radius}`, (paths) =>
    paths.bars?.({
      size: [width, Infinity, 1],
      radius: (self, seriesIndex) => {
        let outermost = 0
        for (let index = self.series.length - 1; index > 0; index -= 1) {
          if (self.series[index]?.show !== false && !isOverlay(self, index)) {
            outermost = index
            break
          }
        }
        return [seriesIndex === outermost ? radius : 0, 0]
      },
      disp: {
        y0: { unit: SCALE_VALUE, values: (self, seriesIndex) => stackExtents(self, mode).y0[seriesIndex] as number[] },
        y1: { unit: SCALE_VALUE, values: (self, seriesIndex) => stackExtents(self, mode).y1[seriesIndex] as number[] },
      },
    }),
  )
}
