const THRESHOLD = 4
const EDGE = 40
const SPEED = 12

export interface DragHandlers {
  /** The pointer left its place: the drag begins. */
  start(): void
  move(x: number, y: number): void
  /** The press is over: on a drop, when the drag was cancelled (Escape, a lost pointer), or before it began. */
  end(dropped: boolean): void
  /** What scrolls while the pointer rests near its top or bottom edge. */
  scroller(): HTMLElement | null
}

/** Follows a press until it is released. Returns a function that cancels it. */
export function trackDrag(press: PointerEvent, handlers: DragHandlers): () => void {
  let started = false
  let frame = 0
  let y = press.clientY
  let x = press.clientX

  const scroll = () => {
    const scroller = handlers.scroller()
    if (scroller) {
      const inside = scroller.scrollHeight > scroller.clientHeight
      const box = scroller.getBoundingClientRect()
      const top = inside ? box.top : 0
      const bottom = inside ? box.bottom : window.innerHeight
      const by = y < top + EDGE ? -SPEED : y > bottom - EDGE ? SPEED : 0
      if (by) {
        if (inside) scroller.scrollTop += by
        else window.scrollBy(0, by)
        handlers.move(x, y)
      }
    }
    frame = requestAnimationFrame(scroll)
  }

  const finish = (dropped: boolean) => {
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onCancel)
    window.removeEventListener('keydown', onKey, true)
    handlers.end(started && dropped)
  }
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== press.pointerId) return
    // The release went elsewhere: to a context menu, or a dialog of the system.
    if (event.pointerType === 'mouse' && !event.buttons) return finish(false)
    ;({ clientX: x, clientY: y } = event)
    if (!started) {
      if (Math.hypot(x - press.clientX, y - press.clientY) < THRESHOLD) return
      started = true
      handlers.start()
      frame = requestAnimationFrame(scroll)
    }
    event.preventDefault()
    handlers.move(x, y)
  }
  const onUp = (event: PointerEvent) => event.pointerId === press.pointerId && finish(true)
  const onCancel = (event: PointerEvent) => event.pointerId === press.pointerId && finish(false)
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !started) return
    event.preventDefault()
    event.stopPropagation()
    finish(false)
  }

  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onCancel)
  window.addEventListener('keydown', onKey, true)
  return () => finish(false)
}

/** Where an entry dropped at `y` goes: before the first row whose middle is below it. */
export function dropIndex(rows: Iterable<Element>, y: number): number {
  let index = 0
  for (const row of rows) {
    const box = row.getBoundingClientRect()
    if (y < box.top + box.height / 2) return index
    index++
  }
  return index
}
