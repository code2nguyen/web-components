/**
 * Reports which c2 components people use, to the application's own analytics. It sends nothing itself, and hears only
 * the events the application lists.
 */

/** One use of a component. It holds no content: no value, row, label or search text. */
export interface ComponentUsage {
  /** The event, such as `sort-change`. */
  readonly event: string
  /** The tag of the component that fired it, such as `c2-table`. */
  readonly component: string
  /** The nearest `data-track` on the component or around it. */
  readonly name: string | undefined
}

export interface TrackComponentsOptions {
  /**
   * Receives each use. `event` is the original one: read a value from its `detail` only when you mean to report it,
   * because it can hold what people typed or the rows of a table.
   */
  track: (usage: ComponentUsage, event: Event) => void
  /** The events to report, such as `valid-submit`. `click` is reported for plain buttons only. */
  events: readonly string[]
  /**
   * Where to listen. Default: the document. Some events stay inside the shadow root they are fired in: add the shadow
   * roots of the application's own elements to hear those.
   */
  roots?: readonly (Document | ShadowRoot | Element)[]
}

/** Buttons whose use is a click. `c2-split-button` fires `action` instead: its caret and its menu are clicked too. */
const buttonTags = new Set(['c2-button', 'c2-progress-button', 'c2-hold-button', 'c2-icon-button', 'c2-link-button', 'c2-copy-button', 'c2-float-button'])

/** The fields whose `input` is the one of their native control. The others fire their own. */
const nativeInputTags = new Set(['c2-checkbox', 'c2-switch', 'c2-card-input'])

/** Not `instanceof`: a root may be the document of another window. */
const isElement = (node: EventTarget): node is Element => (node as Partial<Node>).nodeType === 1

/** The c2 tag of an element, or of the c2 class that an application's own tag extends. */
function c2TagOf(element: Element): string | undefined {
  if (element.localName.startsWith('c2-')) return element.localName
  if (!element.localName.includes('-')) return undefined
  const view = element.ownerDocument.defaultView
  if (!view) return undefined
  for (let type = Object.getPrototypeOf(element.constructor); typeof type === 'function' && type !== view.HTMLElement; type = Object.getPrototypeOf(type)) {
    const tag = view.customElements.getName(type)
    if (tag?.startsWith('c2-')) return tag
  }
  return undefined
}

/**
 * Whether a node is a part inside a c2 component, rather than an element the application wrote. An application that
 * renders into one, such as a button in a table cell, says so with a `data-track` on it or around it there.
 */
function isPart(node: Node): boolean {
  const { host } = node.getRootNode() as Partial<ShadowRoot>
  if (!host) return false
  if (isElement(node) && node.closest('[data-track]')) return false
  return c2TagOf(host) !== undefined || isPart(host)
}

function usedComponent(event: Event): Element | undefined {
  const elements = event.composedPath().filter(isElement)
  const own = elements.filter((element) => !isPart(element))
  if (event.type !== 'click') {
    // The first component on the way is the one that speaks. It counts when it is also the target the application sees:
    // otherwise it is a part, such as the checkbox of a table row, or the event is of a native control in a form.
    const source = elements.find((element) => c2TagOf(element))
    if (!source || source !== own[0]) return undefined
    // Elsewhere, a native control is a part, such as a search box.
    return event.type !== 'input' || event.composedPath()[0] === source || nativeInputTags.has(c2TagOf(source) ?? '') ? source : undefined
  }
  // A click starts on a part of the button, or on an icon in it.
  const button = own.find((element) => buttonTags.has(c2TagOf(element) ?? '')) as (Element & { disabled?: boolean; running?: boolean }) | undefined
  if (!button || button.disabled || button.running || button.matches(':disabled')) return undefined
  // With actions, a float button only opens their menu.
  return button.querySelector('c2-float-button-action') ? undefined : button
}

/** The nearest `data-track`, on the element or around it, out of the shadow roots it is in. */
function nameOf(component: Element): string | undefined {
  for (let node: Node | null | undefined = component; node; node = node.parentNode ?? (node as Partial<ShadowRoot>).host) {
    const name = isElement(node) && node.getAttribute('data-track')
    if (name) return name
  }
  return undefined
}

/**
 * Calls `track` each time a c2 component fires one of `events`, and returns a function that stops it:
 *
 * ```ts
 * const stop = trackComponents({
 *   events: ['valid-submit', 'sort-change', 'click'],
 *   track: ({ event, component, name }) => analytics.capture(event, { component, name }),
 * })
 * ```
 *
 * It hears what a listener around the component hears: an event whose propagation a handler stops is not reported. Call
 * it in the browser, once the visitor agreed to it where that is needed.
 */
export function trackComponents({ track, events, roots = [document] }: TrackComponentsOptions): () => void {
  // Before the first listener: a call that throws leaves none behind.
  if (roots.some((root) => !root)) throw new TypeError('trackComponents: a root is missing. Call it once the element has its shadow root.')
  const controller = new AbortController()
  const { signal } = controller
  // An event that crosses shadow roots reaches several of `roots`: `null` once it is reported.
  const uses = new WeakMap<Event, ComponentUsage | null>()

  function report(event: Event) {
    const usage = uses.get(event)
    if (usage) uses.set(event, null)
    if (usage) track(usage, event)
  }

  // On the way down, before a handler can redraw the page or a component marks its button as running.
  function begin(event: Event) {
    if (uses.has(event)) return
    const component = usedComponent(event)
    // Not found is not final: only the listener on a closed shadow root sees what is inside it.
    if (!component) return
    uses.set(event, { event: event.type, component: component.localName, name: nameOf(component) })
    // The only phase that hears it outside the component.
    if (!event.bubbles) report(event)
  }

  for (const root of roots) {
    for (const type of new Set(events)) {
      root.addEventListener(type, begin, { capture: true, signal })
      // On the way up, after the components had their say: a group of radios stops the events of its options.
      root.addEventListener(type, report, { signal })
    }
  }
  return () => controller.abort()
}
