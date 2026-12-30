import type { ChartAdapter, ChartPixelBox } from './chart-adapter.js'
import type { ChartArea } from './chart-types.js'

/** What the selection needs of the chart it belongs to. */
export interface AreaSelectHost {
  /** Whether the reader may draw a rectangle now. */
  enabled(): boolean
  adapter(): ChartAdapter | undefined
  /** The element the engine draws into. */
  plot(): HTMLElement | null
  /** The clipping layer over the plotting box, holding the rectangle. `null` while the chart takes no selection. */
  layer(): HTMLElement | null
  /** A rectangle is being drawn: whatever the pointer had hovered no longer is. */
  started(): void
  /** The reader selected an area, or cleared the one there was. */
  selected(area: ChartArea | null): void
}

/** How far a press travels, in CSS pixels, before it is a rectangle rather than a click. The engines use the same. */
const DRAG_THRESHOLD = 4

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
  /** Whether the click that ends this press belongs to a rectangle. */
  #swallowClick = false

  constructor(host: AreaSelectHost) {
    this.#host = host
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
    if (Math.hypot(from.x - pressed.x, from.y - pressed.y) > 1) return

    this.cancel()
    const gesture = new AbortController()
    this.#gesture = gesture
    const { signal } = gesture
    const { pointerId } = event

    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointerId) return
      // The release never reached the page: a context menu, or another window, had it.
      if (next.pointerType === 'mouse' && next.buttons === 0) return this.cancel()
      if (!this.#box) {
        if (Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) <= DRAG_THRESHOLD) return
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
      gesture.abort()
      // The release tells the engine where the pointer is, but the chart still ignored what it hovered.
      if (box) this.#host.adapter()?.leave?.()
      this.#box = null
      if (box) this.#select(box)
      // A plain click puts the selection away, and still does what a click does.
      else if (this.area) this.set(null)
    }
    // modern-web-ignore: document-pointer-drag the plot captures the pointer once it has moved, so a plain click stays the engine's
    window.addEventListener('pointermove', move, { signal, capture: true })
    // Captured, or an ancestor that keeps the event to itself would leave the rectangle unfinished.
    window.addEventListener('pointerup', up, { signal, capture: true })
    // The browser took the touch for a scroll.
    window.addEventListener('pointercancel', () => this.cancel(), { signal, capture: true })
    window.addEventListener('contextmenu', () => this.cancel(), { signal })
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
    layer.hidden = !box || !frame
    if (!box || !frame) return
    Object.assign(layer.style, {
      left: `${frame.left - EDGE}px`,
      top: `${frame.top - EDGE}px`,
      width: `${frame.width + EDGE * 2}px`,
      height: `${frame.height + EDGE * 2}px`,
    })
    const rectangle = layer.firstElementChild as HTMLElement
    Object.assign(rectangle.style, {
      left: `${box.left - frame.left + EDGE}px`,
      top: `${box.top - frame.top + EDGE}px`,
      width: `${box.right - box.left}px`,
      height: `${box.bottom - box.top}px`,
    })
  }
}
