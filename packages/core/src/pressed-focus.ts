import { composedSelectionRanges, isComposingKey } from './dom-helper.js'

/** On every component's prototype: what the listeners look for, whichever copy of this module installed them. */
export const COMPONENT = Symbol.for('c2n.component')

const INSTALLED = Symbol.for('c2n.pressed-focus')

const isComponent = (element: Element) => COMPONENT in element

/** Whether Tab can stop at the element, or in its shadow tree. */
const isStop = (element: Element): boolean => {
  // An editor is one, for which WebKit has no `tabIndex`; a link in its text is not.
  const editable = (node: Element | null) => !!(node as HTMLElement | null)?.isContentEditable
  const reachable = editable(element) ? !editable(element.parentElement) : (element as HTMLElement).tabIndex >= 0
  if (reachable && !element.matches(':disabled, [inert], [inert] *, a:not([href], [tabindex])') && element.checkVisibility({ visibilityProperty: true }))
    return true
  // Out of the tab order, a component takes its shadow tree with it.
  if (Number(element.getAttribute('tabindex')) < 0) return false
  return !!element.shadowRoot && [...element.shadowRoot.querySelectorAll('*')].some(isStop)
}

/** Whether Tab has a stop left in `container`, after `part` or, going backward, before it. */
const hasStopFrom = (container: Element, part: Node, backward: boolean) => {
  const side = backward ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING
  return [...container.querySelectorAll('*')].some((element) => part.compareDocumentPosition(element) & side && isStop(element))
}

/**
 * Lets Tab and Shift+Tab leave a component's row, card or cell after a click on it, in WebKit (Safari, and every browser
 * on iOS). WebKit starts the next Tab from the part that was pressed (the label in the row), and in a shadow tree finds
 * the focused element around it again, each time: the keyboard is stuck there.
 *
 * On the first Tab after such a press, the element is focused again just before the browser moves on, so that Tab starts
 * from the element itself. An element with a stop further on (a table with links) is left to the browser, which goes
 * there. The focus does not move, so its events are kept from the component and the page; only a capture listener added
 * to `window` before the first component hears them.
 *
 * `customElement` calls it for every component. The listeners are installed once per page and shared by every copy of
 * this module, and are never removed: they belong to the page.
 */
export function installPressedFocus(): void {
  // No feature tells this apart: only a real press shows it. The other engines are left alone, as `blur()` is not free
  // (an element shown while `:focus-within` holds would lose the focus).
  if (typeof window === 'undefined' || navigator.vendor !== 'Apple Computer, Inc.') return
  // jsdom gives that vendor too, and has no layout.
  if (!('checkVisibility' in Element.prototype)) return
  const page = window as unknown as Record<symbol, boolean>
  if (page[INSTALLED]) return
  page[INSTALLED] = true

  /** What the last press went through, from the part under the pointer up. */
  let pressed: EventTarget[] = []
  /** Whether Tab was left to the browser since, for a stop it had ahead. */
  let left = false
  let silent = false
  /** What waits for the end of a Tab. */
  let last = () => {}

  for (const type of ['focusout', 'blur', 'focusin', 'focus'])
    window.addEventListener(type, (event) => silent && event.stopImmediatePropagation(), { capture: true })

  const settle = (event: KeyboardEvent, target?: EventTarget) => {
    // A component that gave Tab another meaning keeps the focus, and the next Tab still starts from the pressed part.
    if (event.defaultPrevented) return
    const path = pressed
    pressed = []
    if (!(target instanceof Element) || path.indexOf(target) < 1) return
    const root = target.getRootNode()
    if (!(root instanceof ShadowRoot) || !(isComponent(target) || isComponent(root.host))) return
    // A handler that moved the focus (a menu that closes, back to its button) has Tab start from there.
    if (root.activeElement !== target) return
    // A field commits its value on `blur()`, and Tab goes through the parts of a date or a player: they are left alone.
    if (target.matches('input, textarea, select, audio, video')) return
    // From a cell of a table with links, the next link is the right place, and the browser finds it. Should it skip that
    // link (Safari does, unless its settings say otherwise), the focus is still here on the next Tab.
    const part = path.find((node) => node instanceof Node && target.contains(node)) as Node
    if (!left && hasStopFrom(target, part, event.shiftKey)) {
      left = true
      pressed = path
      return
    }
    // An editor loses its caret or selection to the blur, and starts over at its first character.
    const selection = (target as HTMLElement).isContentEditable ? getSelection() : null
    const range = selection && composedSelectionRanges(selection, [root])?.[0]
    const backward = selection?.direction === 'backward'
    silent = true
    try {
      ;(target as HTMLElement).blur()
      ;(target as HTMLElement).focus({ preventScroll: true })
    } finally {
      silent = false
    }
    // Hidden by the blur, it lost the focus for good: the component and the page have to know.
    if (root.activeElement !== target) {
      target.dispatchEvent(new FocusEvent('blur', { composed: true }))
      target.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true }))
      return
    }
    if (range) {
      const { startContainer, startOffset, endContainer, endOffset } = range
      if (backward) selection!.setBaseAndExtent(endContainer, endOffset, startContainer, startOffset)
      else selection!.setBaseAndExtent(startContainer, startOffset, endContainer, endOffset)
    }
  }

  window.addEventListener(
    'pointerdown',
    (event) => {
      pressed = event.composedPath()
      left = false
    },
    { capture: true, passive: true },
  )
  window.addEventListener(
    'keydown',
    (event) => {
      // One left by a key stopped through `cancelBubble` must not run on this one.
      window.removeEventListener('keydown', last)
      // With Option too, with which Safari stops at every control. On Linux, WebKit has no `key` for Shift+Tab.
      if (!pressed.length || (event.key !== 'Tab' && event.code !== 'Tab')) return
      if (event.ctrlKey || event.metaKey || isComposingKey(event)) return
      // Decided once every handler has run: on `window` at the end, or, when one stops the event, right after it.
      const target = event.composedPath()[0]
      let done = false
      const settled = (last = () => {
        if (!done) settle(event, target)
        done = true
      })
      if (event.cancelBubble) return queueMicrotask(settled)
      window.addEventListener('keydown', settled, { once: true })
      for (const stop of ['stopPropagation', 'stopImmediatePropagation'] as const)
        event[stop] = () => {
          Event.prototype[stop].call(event)
          window.removeEventListener('keydown', settled)
          queueMicrotask(settled)
        }
    },
    { capture: true },
  )
}
