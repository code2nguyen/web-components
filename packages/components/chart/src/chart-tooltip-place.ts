import type { ChartTooltipContext } from './chart-types.js'

type Side = 'top' | 'bottom' | 'start' | 'end'

/** How far a tooltip stays from its point, and from the edges of the window. */
const GAP = 10
const EDGE = 8

/** The sides to try for each one asked for. The last is taken even without room, moved into the window. */
const SIDES: Record<Side, readonly Side[]> = {
  top: ['top', 'bottom'],
  bottom: ['bottom', 'top'],
  start: ['start', 'end', 'top', 'bottom'],
  end: ['end', 'start', 'top', 'bottom'],
}

/** Where the corner of a tooltip of this size goes in the window, beside the point or the mark of `chart` it tells of: on the side asked for, or the next with room. */
export function placeTooltip(
  chart: Element & { getPlotBounds(): DOMRect },
  { px, py, mark }: ChartTooltipContext,
  size: { width: number; height: number },
  placement: Side,
): { left: number; top: number } {
  const plot = chart.getPlotBounds()
  const { x, y, width, height } = mark ?? { x: px, y: py, width: 0, height: 0 }
  const box = { left: plot.left + x, right: plot.left + x + width, top: plot.top + y, bottom: plot.top + y + height }
  const sides = SIDES[placement] ?? SIDES.top
  const { innerWidth, innerHeight } = window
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
