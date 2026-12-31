import type { ChartAdapter, ChartPixelBox } from './chart-adapter.js'
import { isCovered } from './chart-covered.js'
import type { ChartArea } from './chart-types.js'
import { CONTEXT_MENU_REQUEST_EVENT } from '@c2n/core/context-menu-helper.js'

/** What the selection needs of the chart it belongs to. */
export interface AreaSelectHost {
  /** Whether the reader may draw a rectangle now. */
  enabled(): boolean
  /** Whether a finger has to rest before it draws. */
  holds(): boolean
  adapter(): ChartAdapter | undefined
  /** The element the engine draws into. */
  plot(): HTMLElement | null
  /** The clipping layer over the plotting box, holding the rectangle. `null` while the chart takes no selection. */
  layer(): HTMLElement | null
  /** A rectangle is being drawn: whatever the pointer had hovered no longer is. */
  started(): void
  /** A finger has rested long enough, or no longer does: the lines came or went. */
  rested(): void
  /** The reader selected an area, or cleared the one there was. */
  selected(area: ChartArea | null): void
}

/** How far a press travels, in CSS pixels, before it is a rectangle rather than a click. The engines use the same. */
const DRAG_THRESHOLD = 4

/** The same for a finger, which is never quite still. Below what browsers scroll from, so that the chart decides first. */
const TOUCH_THRESHOLD = 5

/** How long a finger rests, in milliseconds, before it draws whichever way it goes. */
const HOLD_DELAY = 400

/** How far it then has to go: a menu the application opens on a long press lets the finger slip by 10. */
const HOLD_THRESHOLD = 12

/**
 * What a finger that moved this far is doing: scrolling the page when it goes up or down, within 30° or so, and drawing
 * when it goes any flatter. `undefined` while it has hardly moved, which says nothing about where it is going.
 */
const intent = (dx: number, dy: number): 'draw' | 'scroll' | undefined => {
  if (Math.hypot(dx, dy) <= TOUCH_THRESHOLD) return undefined
  return Math.abs(dy) > Math.abs(dx) * 1.75 ? 'scroll' : 'draw'
}

/** How far the faded part reaches past the plotting box, for the half of a point on its edge that is outside. */
const EDGE = 6

/**
 * Draws a rectangle over the plot by dragging, and keeps it where it was drawn. The selected area is held as axis
 * values, so the rectangle follows its data through a resize, a zoom or new rows.
 */
export class AreaSelect {
  /** The selected area, or `null`. */
  area: ChartArea | null = null
  /** The value axis the area was selected on, as the adapter names it. */
  #axis: string | undefined
  #host: AreaSelectHost
  /** The rectangle being drawn, in pixels from the plot element's corner. */
  #box: ChartPixelBox | null = null
  #gesture?: AbortController
  /** Where the finger of this gesture landed, in the window. `null` for a mouse, and without a gesture. */
  #landed: { x: number; y: number } | null = null
  /** The finger rested before it moved: the page does not scroll with it any more. Where it did, from the plot element's corner. */
  #held: { x: number; y: number } | null = null
  /** Whether the click that ends this press belongs to a rectangle. */
  #swallowClick = false

  constructor(host: AreaSelectHost) {
    this.#host = host
  }

  /** The lines show where the rectangle would start. */
  get resting(): boolean {
    return this.#held !== null
  }

  get dragging(): boolean {
    return this.#box !== null
  }

  readonly handlePointerDown = (event: PointerEvent): void => {
    this.#swallowClick = false
    const plot = this.#host.plot()
    // The overlay's own controls (an annotation's marker, a map's zoom button) keep their presses.
    if (!plot || !this.#host.enabled() || event.button !== 0 || !event.isPrimary || !event.composedPath().includes(plot)) return
    const frame = this.#host.adapter()?.xGeometry?.([])?.plot
    if (!frame) return
    const offset = (at: PointerEvent) => {
      // Read every time: the page may scroll under a rectangle being drawn.
      const origin = plot.getBoundingClientRect()
      // Both are pixels of the screen; the plot counts its own, which an ancestor's `transform` or `zoom` may scale.
      return {
        x: ((at.clientX - origin.left) * plot.offsetWidth) / (origin.width || 1),
        y: ((at.clientY - origin.top) * plot.offsetHeight) / (origin.height || 1),
      }
    }
    const place = (at: PointerEvent) => {
      const { x, y } = offset(at)
      return { x: Math.min(frame.left + frame.width, Math.max(frame.left, x)), y: Math.min(frame.top + frame.height, Math.max(frame.top, y)) }
    }
    // A press on an axis label is not one on the plot.
    const from = place(event)
    const pressed = offset(event)
    // A pen that has to rest is a finger: some browsers scroll the page with it too.
    const touch = event.pointerType === 'touch' || (event.pointerType === 'pen' && this.#host.holds())
    if (Math.hypot(from.x - pressed.x, from.y - pressed.y) > 1) return

    this.cancel()
    const gesture = new AbortController()
    this.#gesture = gesture
    const { signal } = gesture
    const { pointerId } = event
    /** The browser asked for the menu of a long press, and it was not wanted. */
    let resting = false
    const covered = () => isCovered(plot, event.clientX, event.clientY)
    let silenced = false
    if (touch) {
      this.#landed = { x: event.clientX, y: event.clientY }
      // The touch stays with the element it landed on, which leaves the page when new options have the engine draw afresh.
      event.composedPath()[0].addEventListener('touchmove', this.handleTouchMove, { capture: true, passive: false, signal })
      const hold = setTimeout(() => {
        // It is drawing already.
        if (this.#box) return
        this.#held = from
        this.place()
        this.#host.rested()
      }, HOLD_DELAY)
      signal.addEventListener('abort', () => {
        clearTimeout(hold)
        this.#landed = null
        if (!this.#held) return
        this.#held = null
        this.place()
        this.#host.rested()
      })
    }

    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return
      // The release never reached the page: a context menu, or another window, had it.
      if (next.pointerType === 'mouse' && next.buttons === 0) return this.cancel()
      if (!this.#box) {
        const [dx, dy] = [next.clientX - event.clientX, next.clientY - event.clientY]
        const waits = touch && !this.#held && this.#host.holds()
        if (Math.hypot(dx, dy) <= (this.#held || waits ? HOLD_THRESHOLD : touch ? TOUCH_THRESHOLD : DRAG_THRESHOLD)) return
        // A menu may take its time to show.
        if (resting && covered()) return this.cancel()
        if (waits || (touch && !this.#held && intent(dx, dy) === 'scroll')) return this.cancel()
        // The pointer is the rectangle's from here, wherever it goes: the engine stops following it.
        plot.setPointerCapture(pointerId)
        this.#swallowClick = true
        this.#host.adapter()?.leave?.()
        this.#host.started()
      }
      // Neither engine sees these moves, or it would light up what the pointer crosses.
      next.stopPropagation()
      const to = place(next)
      this.#box = { left: Math.min(from.x, to.x), right: Math.max(from.x, to.x), top: Math.min(from.y, to.y), bottom: Math.max(from.y, to.y) }
      this.place()
    }
    const up = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return
      const box = this.#box
      const held = this.#held !== null
      gesture.abort()
      // The release tells the engine where the pointer is, but the chart still ignored what it hovered.
      if (box) this.#host.adapter()?.leave?.()
      this.#box = null
      if (box) this.#select(box)
      // A finger that saw the lines and lifts has changed its mind. Some browsers still send a click for it.
      else if (held) this.#swallowClick = true
      // A plain click puts the selection away, and still does what a click does. A long press is none.
      else if (this.area && !resting) this.set(null)
    }
    // modern-web-ignore: document-pointer-drag the plot captures the pointer once it has moved, so a plain click stays the engine's
    window.addEventListener('pointermove', move, { signal, capture: true })
    // Captured, or an ancestor that keeps the event to itself would leave the rectangle unfinished.
    window.addEventListener('pointerup', up, { signal, capture: true })
    // A second finger makes it a pinch, wherever it lands.
    window.addEventListener('pointerdown', (next) => !next.isPrimary && this.cancel(), { signal, capture: true })
    // The browser took the touch for a scroll.
    window.addEventListener('pointercancel', () => this.cancel(), { signal, capture: true })
    // `c2-context-menu` counts a long press itself. It asks what the press is on, then opens, unless it has nothing to show.
    // Listened to on the plot, from where the path also holds a menu that is in a closed shadow root.
    plot.addEventListener(
      CONTEXT_MENU_REQUEST_EVENT,
      (request) => {
        const giveUp = (open: Event) =>
          setTimeout(() => {
            if (!signal.aborted && !open.defaultPrevented) this.cancel()
          })
        for (const around of request.composedPath()) around.addEventListener('context-menu-open', giveUp, { signal })
      },
      { signal },
    )
    window.addEventListener(
      'contextmenu',
      () => {
        if (!touch) return this.cancel()
        resting = true
        // Whoever shows a menu has the press from here, even one that keeps the event to itself. A page that only turns the
        // browser's menu off looks the same: the finger then draws slanted only, which costs less than a lost selection.
        // With `hold` it could not draw at all, so there only a menu that is over the finger has the press.
        setTimeout(() => {
          if (!signal.aborted && !silenced && (!this.#host.holds() || covered())) this.cancel()
        })
      },
      { signal, capture: true },
    )
    window.addEventListener(
      'contextmenu',
      (menu) => {
        // Android asks for the menu of a finger that rests, and showing its own would end the touch.
        if (!touch || menu.defaultPrevented) return
        menu.preventDefault()
        silenced = true
      },
      { signal },
    )
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape' || !this.#box) return
        // It is this rectangle that Escape puts away, not the dialog around the chart.
        key.preventDefault()
        key.stopPropagation()
        this.cancel()
      },
      { signal, capture: true },
    )
  }

  /**
   * Keeps the page still under a finger that draws. `touch-action` cannot: it lets the page scroll with any drag that is
   * more down than sideways, which most rectangles are.
   */
  readonly handleTouchMove = {
    capture: true,
    passive: false,
    handleEvent: (event: TouchEvent): void => {
      const [finger] = event.targetTouches
      if (!this.#landed || !finger) return
      const [dx, dy] = [finger.clientX - this.#landed.x, finger.clientY - this.#landed.y]
      // The same answer as the pointer event of this move gets: a move prevented and then left to the page would do nothing.
      if (!this.#box && !this.#held && (this.#host.holds() || intent(dx, dy) !== 'draw')) return
      if (event.cancelable) event.preventDefault()
      // ECharts follows a finger by these.
      if (this.#box) event.stopPropagation()
    },
  }

  /** Listens in the capture phase: the click ending a drag must not reach the engine as a click on a point. */
  readonly handleClick = {
    capture: true,
    handleEvent: (event: Event): void => {
      if (!this.#swallowClick) return
      this.#swallowClick = false
      // Not every drag ends in a click (a touch does not), so the next one may be on a button of the overlay.
      const plot = this.#host.plot()
      if (plot && event.composedPath().includes(plot)) event.stopPropagation()
    },
  }

  /** Drops the rectangle being drawn, back to the selection there was. */
  cancel(): void {
    this.#gesture?.abort()
    this.#gesture = undefined
    if (!this.#box) return
    this.#box = null
    this.place()
  }

  /** Selects an area, or clears the selection. */
  set(area: ChartArea | null): void {
    this.area = area
    this.#axis = this.#host.adapter()?.valueAxis?.()
    this.place()
    this.#host.selected(area)
  }

  #select({ left, right, top, bottom }: ChartPixelBox): void {
    const adapter = this.#host.adapter()
    const from = adapter?.valueAt?.(left, bottom)
    const to = adapter?.valueAt?.(right, top)
    if (!from || !to) return this.place()
    this.set({ x: Math.min(from.x, to.x), x2: Math.max(from.x, to.x), y: Math.min(from.y, to.y), y2: Math.max(from.y, to.y) })
  }

  /** The pixels an area covers now, or `null` when it has none. */
  boxOf(area: ChartArea): ChartPixelBox | null {
    const adapter = this.#host.adapter()
    const from = adapter?.pixelAt?.(area.x, area.y)
    const to = adapter?.pixelAt?.(area.x2, area.y2, true)
    if (!from || !to) return null
    return { left: Math.min(from.x, to.x), right: Math.max(from.x, to.x), top: Math.min(from.y, to.y), bottom: Math.max(from.y, to.y) }
  }

  /** Puts the rectangle where it belongs. Runs after every engine draw, writing to the nodes and nothing else. */
  place(): void {
    const layer = this.#host.layer()
    if (!layer) return
    const frame = this.#host.adapter()?.xGeometry?.([])?.plot
    // With the series of its axis hidden, the area's values would be read on the other axis.
    const known = this.area && this.#axis === this.#host.adapter()?.valueAxis?.()
    const box = this.#box ?? (this.area && known ? this.boxOf(this.area) : null)
    const start = this.#box ? null : this.#held
    layer.hidden = !(box || start) || !frame
    if (!frame) return
    Object.assign(layer.style, {
      left: `${frame.left - EDGE}px`,
      top: `${frame.top - EDGE}px`,
      width: `${frame.width + EDGE * 2}px`,
      height: `${frame.height + EDGE * 2}px`,
    })
    const [rectangle, lines] = layer.children as HTMLCollectionOf<HTMLElement>
    lines.hidden = !start
    if (start) {
      lines.style.inset = `${EDGE}px`
      lines.style.setProperty('--_x', `${start.x - frame.left}px`)
      lines.style.setProperty('--_y', `${start.y - frame.top}px`)
    }
    rectangle.hidden = !box
    // The one there was stays, but its border next to the lines would look like more of them.
    rectangle.classList.toggle('selection--resting', !!start)
    if (!box) return
    Object.assign(rectangle.style, {
      left: `${box.left - frame.left + EDGE}px`,
      top: `${box.top - frame.top + EDGE}px`,
      width: `${box.right - box.left}px`,
      height: `${box.bottom - box.top}px`,
    })
  }
}
