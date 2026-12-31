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

/** Where the corner of a tooltip of this size goes in the window, beside a point of `chart`: on the side asked for, or the next with room. */
export function placeTooltip(
  chart: Element,
  anchor: { x: number; y: number },
  size: { width: number; height: number },
  placement: Side,
): { left: number; top: number } {
  const sides = SIDES[placement] ?? SIDES.top
  const { innerWidth, innerHeight } = window
  // Which side `start` is on. The others are the same in both directions, and the pointer need not pay for the question.
  const rtl = sides.length > 2 && getComputedStyle(chart).direction === 'rtl'
  let left = 0
  let top = 0
  for (const side of sides) {
    left = anchor.x - size.width / 2
    top = anchor.y - size.height / 2
    if (side === 'top' || side === 'bottom') {
      top = side === 'top' ? anchor.y - size.height - GAP : anchor.y + GAP
      if (top >= EDGE && top + size.height <= innerHeight - EDGE) break
    } else {
      left = (side === 'start') !== rtl ? anchor.x - size.width - GAP : anchor.x + GAP
      if (left >= EDGE && left + size.width <= innerWidth - EDGE) break
    }
  }
  return {
    left: Math.max(EDGE, Math.min(left, innerWidth - size.width - EDGE)),
    top: Math.max(EDGE, Math.min(top, innerHeight - size.height - EDGE)),
  }
}
