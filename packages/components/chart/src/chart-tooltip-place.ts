import { parentOf } from './chart-theme.js'
import type { ChartTooltipContext } from './chart-types.js'

type Side = 'top' | 'bottom' | 'start' | 'end'

/** How far a tooltip stays from its point, and from the edges of the window. */
const GAP = 10
const EDGE = 8
/** More than a scrollbar takes, and less than the toolbar of a phone. */
const SCROLLBAR = 30
/** What the toolbars of a phone take of its height, at most. */
const TOOLBARS = 130

/** The sides to try for each one asked for. The last is taken even without room, moved into the window. */
const SIDES: Record<Side, readonly Side[]> = {
  top: ['top', 'bottom'],
  bottom: ['bottom', 'top'],
  start: ['start', 'end', 'top', 'bottom'],
  end: ['end', 'start', 'top', 'bottom'],
}

/** The same place, measured twice: in between the page may have scrolled by parts of a pixel. */
export const near = (one: number, other: number): boolean => Math.abs(one - other) < 0.5

interface Corner {
  left: number
  top: number
}

/** Where a plot was in the window, and the size the window had. */
interface Placed extends Corner {
  innerWidth: number
  innerHeight: number
}

type PlotElement = Element & { getPlotBounds(): DOMRect }

/** Where the corner of a tooltip of this size goes in the window, beside the point or the mark it tells of: on the side asked for, or the next with room. */
function placeTooltip(chart: Element, plot: Placed, { px, py, mark }: ChartTooltipContext, size: { width: number; height: number }, placement: Side): Corner {
  const { x, y, width, height } = mark ?? { x: px, y: py, width: 0, height: 0 }
  const box = { left: plot.left + x, right: plot.left + x + width, top: plot.top + y, bottom: plot.top + y + height }
  const sides = SIDES[placement] ?? SIDES.top
  const { innerWidth, innerHeight } = plot
  // Which side `start` is on. The others are the same in both directions, and the pointer need not pay for the question.
  const rtl = sides.length > 2 && getComputedStyle(chart).direction === 'rtl'
  let left = 0
  let top = 0
  for (const side of sides) {
    left = plot.left + px - size.width / 2
    top = (box.top + box.bottom - size.height) / 2
    if (side === 'top' || side === 'bottom') {
      top = side === 'top' ? box.top - size.height - GAP : box.bottom + GAP
      if (top >= EDGE && top + size.height <= innerHeight - EDGE) break
    } else {
      left = (side === 'start') !== rtl ? box.left - size.width - GAP : box.right + GAP
      if (left >= EDGE && left + size.width <= innerWidth - EDGE) break
    }
  }
  return {
    left: Math.max(EDGE, Math.min(left, innerWidth - size.width - EDGE)),
    top: Math.max(EDGE, Math.min(top, innerHeight - size.height - EDGE)),
  }
}

/**
 * Keeps a tooltip on its point. It is placed when the point is hovered, in the window as it is then. As the page scrolls it
 * goes along with the plot, out of the window too: it neither changes sides nor stops at an edge.
 */
export class TooltipPlace {
  /** Where the plot was when the tooltip was placed, and for which point. */
  #from?: Placed & { px: number; py: number; inWindow: boolean }

  of(chart: PlotElement, context: ChartTooltipContext, size: { width: number; height: number }, placement: Side): Corner {
    const { left, top } = chart.getPlotBounds()
    const { px, py, mark } = context
    // Without the scrollbars: a tooltip under one would have the page scroll for it.
    const { clientWidth: innerWidth, clientHeight } = document.scrollingElement ?? document.documentElement
    // A phone keeps `clientHeight` as it was before its toolbar folded away, which is more than the height of a scrollbar.
    const innerHeight = window.innerHeight - clientHeight < SCROLLBAR ? Math.min(window.innerHeight, clientHeight) : window.innerHeight
    const { x, y, width, height } = mark ?? { x: px, y: py, width: 0, height: 0 }
    const inWindow = left + x + width >= 0 && left + x <= innerWidth && top + y + height >= 0 && top + y <= window.innerHeight
    const now = { left, top, px, py, innerWidth, innerHeight, inWindow }
    let from = this.#from
    const samePlace = from && near(from.px, px) && near(from.py, py)
    // A phone resizes the window as it scrolls, when its toolbars fold away: so much counts only while nothing scrolled.
    const taller = from ? Math.abs(from.innerHeight - innerHeight) : 0
    const resized =
      from &&
      (from.innerWidth !== innerWidth || taller > (window.matchMedia('(pointer: coarse)').matches ? TOOLBARS : 0) || (taller > 0 && near(from.top, top)))
    // A point told of out of the window has its tooltip at the edge, and its own place once it comes in.
    if (!from || ((!samePlace || resized || !from.inWindow) && inWindow)) from = this.#from = now
    else if (!samePlace || resized) {
      // Out of the window it stays beside its point, which new rows may move in the plot, and within the width of the window:
      // the page would scroll sideways for it.
      // Another point may be one that was out of the window then too, and has its own place once it comes in.
      const wasIn = from.inWindow && from.top + y + height >= 0 && from.top + y <= window.innerHeight
      from = this.#from = { ...from, left, px, py, innerWidth, inWindow: wasIn }
    }
    const corner = placeTooltip(chart, from, context, size, placement)
    return { left: corner.left + left - from.left, top: corner.top + top - from.top }
  }

  /** The hover is over, or the reader acts after a scroll: the next one is placed anew. */
  clear(): void {
    this.#from = undefined
  }
}

/**
 * What a length written on the element is multiplied by: the CSS `zoom` around it. What is measured already is. WebKit may have
 * no number to give for the whole, and has each part of it.
 */
export function zoomOf(element: Element): number {
  if (element.currentCSSZoom) return element.currentCSSZoom
  let zoom = 1
  for (let node: Element | null = element; node; node = parentOf(node)) zoom *= parseFloat(getComputedStyle(node).zoom) || 1
  return zoom
}

/** Where it is said. */
const POSITION = ['px', 'py', 'mark']

/** Whether two contexts say the same, whatever a chart adds to its own, wherever the pointer is. */
export function saysTheSame(one: ChartTooltipContext, other: ChartTooltipContext): boolean {
  // An application may write a series anew each time it renders: what is said of it is its name.
  const said = ({ entries, ...rest }: ChartTooltipContext) => ({
    ...rest,
    ...Object.fromEntries(entries.map(({ series, ...entry }, at) => [`entry ${at}`, { ...entry, field: series.field, label: series.label }])),
  })
  return alike(said(one), said(other), 4, POSITION)
}

/** Compares values, and what objects hold down to a depth: a row of the application may hold anything, itself included. */
function alike(one: unknown, other: unknown, depth: number, but: readonly string[] = []): boolean {
  if (Object.is(one, other)) return true
  if (!depth || typeof one !== 'object' || typeof other !== 'object' || !one || !other) return false
  const [a, b] = [one as Record<string, unknown>, other as Record<string, unknown>]
  return Object.keys({ ...a, ...b }).every((key) => but.includes(key) || alike(a[key], b[key], depth - 1))
}
