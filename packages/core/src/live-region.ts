/**
 * Says something to screen reader users without moving their focus: "3 results", "Saved", "Item moved to Done".
 * `announce()` writes to one live region the whole page shares, created on first use at the end of `<body>`:
 *
 * ```ts
 * import { announce } from '@c2n/core/live-region.js'
 *
 * announce(this.msg.t('resultCount', results.length))
 * announce(this.msg.t('uploadFailed'), { politeness: 'assertive' })
 * ```
 *
 * Calls close together are debounced: within `delay` (150 ms) only the last text of each politeness is read, so a
 * count updated on every keystroke is read once the typing pauses, and the same text sent twice within that delay is
 * read once. Each announcement is its own node, so the same words said again later are read again, and it is removed
 * after `clearAfter` (7 seconds) so a reader browsing the page does not find stale messages at its end.
 *
 * A region outside an open modal `<dialog>` is inert, and screen readers do not read it. A component that speaks
 * while it is inside a modal (or is one) keeps its own `LiveAnnouncer` whose `root` is an element its template always
 * renders (an empty `<div>` reached with a `ref`), not the shadow root itself: Lit clears everything after its markers
 * there when the template changes, and a region removed that way takes its last text with it.
 */

export type Politeness = 'polite' | 'assertive'

export interface AnnounceOptions {
  /** `polite` (default) waits for the reader to finish; `assertive` interrupts it, for errors that need action now. */
  politeness?: Politeness
  /** Milliseconds the announcement stays in the region. Default: the announcer's `clearAfter`. */
  clearAfter?: number
}

export interface LiveAnnouncerOptions {
  /**
   * Where the region goes: an element (such as an open `<dialog>`), a shadow root, or a document (its body, as for an
   * iframe's or a popup's page). Default `document.body`.
   */
  root?: Element | ShadowRoot | DocumentFragment | Document
  /** Milliseconds calls are gathered before the last text is read. Default 150. */
  delay?: number
  /** Milliseconds an announcement stays in the region. Default 7000. */
  clearAfter?: number
}

// Milliseconds a new region is on the page before its first text: a reader ignores a region added with its content.
const SETTLE = 100

// Visually hidden, but read: not display:none or visibility:hidden, which take the region out of the accessibility tree.
const HIDDEN = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap'

/**
 * A live region and what is waiting to be said in it. Most code calls `announce()`, which shares one announcer;
 * make your own for a region in another place (`root`), such as inside a modal dialog.
 */
export class LiveAnnouncer {
  private container: HTMLElement | undefined
  private readonly logs = new Map<Politeness, HTMLElement>()
  private readonly pending = new Map<Politeness, ReturnType<typeof setTimeout>>()
  private readonly removals = new Set<ReturnType<typeof setTimeout>>()
  private readonly retries = new Map<Politeness, ReturnType<typeof setTimeout>>()
  private builtAt = -Infinity
  private readonly options: LiveAnnouncerOptions

  constructor(options: LiveAnnouncerOptions = {}) {
    this.options = options
  }

  /** Says `text`, after the debounce delay. Empty text says nothing. Without a DOM (server rendering) it does nothing. */
  announce(text: string, options: AnnounceOptions = {}): void {
    const message = text.trim()
    if (!message) return
    const politeness = options.politeness ?? 'polite'
    // The region exists before its first text lands: a reader ignores a live region added with its content.
    if (!this.log(politeness)) return
    clearTimeout(this.pending.get(politeness))
    // A newer text replaces one waiting for a rebuilt region too: only the last is read.
    clearTimeout(this.retries.get(politeness))
    this.retries.delete(politeness)
    const timer = setTimeout(() => {
      this.pending.delete(politeness)
      this.write(message, politeness, options.clearAfter)
    }, this.options.delay ?? 150)
    this.pending.set(politeness, timer)
  }

  /** Drops what is waiting and empties the region, of one politeness or both. */
  clear(politeness?: Politeness): void {
    for (const level of politeness ? [politeness] : (['polite', 'assertive'] as const)) {
      clearTimeout(this.pending.get(level))
      this.pending.delete(level)
      clearTimeout(this.retries.get(level))
      this.retries.delete(level)
      this.logs.get(level)?.replaceChildren()
    }
  }

  /** Clears everything and takes the region out of the page. A later `announce()` puts it back. */
  destroy(): void {
    this.clear()
    for (const timer of this.removals) clearTimeout(timer)
    this.removals.clear()
    this.container?.remove()
    this.container = undefined
    this.logs.clear()
  }

  /**
   * The region's element, once something was said: for tests, and for a page that moves it (into an open modal
   * dialog, say). A moved region keeps being used; a removed one is built again at the root.
   */
  get element(): HTMLElement | undefined {
    return this.container
  }

  private write(text: string, politeness: Politeness, clearAfter: number | undefined): void {
    const log = this.log(politeness)
    if (!log) return
    // A region built a moment ago (for this text or the other politeness's) gets its moment on the page first.
    // Monotonic time: a wall clock set back must not hold the text for as long as it moved.
    // (A millisecond of slack: a timer started right after the build may read a hair under the delay. At least
    // SETTLE whatever the debounce delay: with no delay, the text would land with the region.)
    const settle = Math.max(this.options.delay ?? 150, SETTLE)
    if (performance.now() - this.builtAt < settle - 1) {
      // The region was removed while the text waited: give the new one a moment on the page before the text lands.
      clearTimeout(this.retries.get(politeness))
      this.retries.set(
        politeness,
        setTimeout(() => {
          this.retries.delete(politeness)
          this.write(text, politeness, clearAfter)
        }, settle),
      )
      return
    }
    const node = log.ownerDocument.createElement('div')
    node.textContent = text
    log.append(node)
    const removal = setTimeout(
      () => {
        this.removals.delete(removal)
        node.remove()
        this.release()
      },
      clearAfter ?? this.options.clearAfter ?? 7000,
    )
    this.removals.add(removal)
  }

  /**
   * Lets go of a region the page dropped (a router swapped <body>) once nothing is left to clear in it: holding it
   * would keep the previous page alive through its parents until the next announcement.
   */
  private release(): void {
    if (!this.container || this.container.isConnected || this.removals.size || this.pending.size || this.retries.size) return
    // The same rule as the rebuild: a root that is itself off the page keeps its one region.
    if (!(this.root() as Node | undefined)?.isConnected) return
    this.container = undefined
    this.logs.clear()
  }

  /** The log of a politeness, made with the region on first use, and put back if the page removed it. */
  private root(): (ParentNode & Node) | undefined {
    const given = this.options.root as Node | undefined
    // A document cannot take a second child: its region goes in its body, as the default one does.
    return given?.nodeType === 9
      ? // A document given is the only one used: without a body yet, there is nowhere to speak.
        ((given as Document).body ?? undefined)
      : ((given as (ParentNode & Node) | undefined) ?? (typeof document !== 'undefined' ? document.body : undefined))
  }

  private log(politeness: Politeness): HTMLElement | undefined {
    const root = this.root()
    if (!root) return undefined
    // Rebuilt when it was removed, or when an ancestor left the page (a router swapped <body>) while the root is on it.
    // A region the page moved keeps being used, and a root that is itself off the page keeps its one region.
    if (!this.container || !this.container.parentNode || (!this.container.isConnected && (root as Node).isConnected)) {
      const doc = root.ownerDocument ?? (root as unknown as Document)
      const container = doc.createElement('div')
      container.dataset.c2LiveRegion = ''
      // Through the CSSOM, which a strict Content-Security-Policy (`style-src` without 'unsafe-inline') allows,
      // unlike a `style` attribute.
      container.style.cssText = HIDDEN
      // Two logs: a reader handles a polite and an assertive region differently, and one cannot switch at runtime.
      // `additions` reads each new node, not the whole log again when an old one is removed.
      for (const level of ['polite', 'assertive'] as const) {
        const log = doc.createElement('div')
        log.setAttribute('role', 'log')
        log.setAttribute('aria-live', level)
        log.setAttribute('aria-relevant', 'additions')
        container.append(log)
        this.logs.set(level, log)
      }
      root.append(container)
      this.container = container
      this.builtAt = performance.now()
    }
    return this.logs.get(politeness)
  }
}

let shared: LiveAnnouncer | undefined

/** The announcer `announce()` uses: one per page, its region at the end of `<body>`. */
export function liveAnnouncer(): LiveAnnouncer {
  shared ??= new LiveAnnouncer()
  return shared
}

/**
 * Says `text` to screen reader users through the page's shared live region, politely unless `politeness` says
 * otherwise. Pass text in the user's language: a component's message token, not a literal.
 */
export function announce(text: string, options?: AnnounceOptions): void {
  liveAnnouncer().announce(text, options)
}

/** Drops what is waiting and empties the shared region, of one politeness or both. */
export function clearAnnouncements(politeness?: Politeness): void {
  shared?.clear(politeness)
}
