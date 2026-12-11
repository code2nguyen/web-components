import { LitElement, isServer, nothing, html, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { customElement } from '@c2n/core/element-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { actionBarMessages } from './messages'
import styles from './action-bar.scss?inline'

/** Events fired by {@link ActionBar}, keyed for `addEventListener`. */
export interface ActionBarEventMap {
  clear: Event
}

export interface ActionBar {
  addEventListener: TypedAddEventListener<ActionBar, ActionBarEventMap>
  removeEventListener: TypedRemoveEventListener<ActionBar, ActionBarEventMap>
}

/**
 * A floating bar for what to do with the current selection: "3 selected", the bulk actions, and a button that clears
 * the selection. Place it after the collection it acts on (a `c2-table`, a `c2-list`, a grid of cards), inside the same
 * scroll container: it sticks to the bottom of that container and floats over the content, taking no room in the
 * layout. Leave some bottom padding on the collection so the bar never covers its last row.
 *
 * The app owns the selection. Set `count` from it: the bar shows while `count` is above zero and slides away at zero.
 * The clear button and Escape fire `clear`; empty the selection there, which sets `count` back to 0. Escape that a
 * popup inside the bar uses (an open `c2-select` or menu) does not clear: the bar skips an Escape inside an open
 * popover or one whose `keydown` was `preventDefault()`ed. The count is announced to screen readers ("3 selected") as
 * it changes, in the built-in wording even when the `label` slot replaces the visible text. Hiding the bar takes its actions out
 * of the Tab order, so an action that empties the selection should move focus back to the collection.
 *
 * Set `open` to show the bar with no selection at all: a floating toolbar of the actions alone, with no count and no clear
 * button, that switches to the selection layout while `count` is above zero. Add `hide-on-scroll` to tuck the bar away
 * while its scroll container (or the page) scrolls; it comes back as the scroll ends, and stays while focus is in it.
 *
 * Put the actions in the default slot: `c2-button`s, a `c2-button-group toolbar` for one Tab stop with arrow keys,
 * or a menu of further actions. The actions stay on one line. Where the bar is 480px wide or less (a phone), the count
 * and the clear button share the top row and the actions take a full-width row below; actions that still do not fit
 * scroll sideways, and the edge with more actions past it fades.
 *
 * @tag c2-action-bar
 *
 * @slot default - The actions: `c2-button`, `c2-icon-button`, a `c2-button-group`, a `c2-select`.
 * @slot label - Replaces the "N selected" text, for example to name what is selected ("3 orders selected").
 * @slot clear-icon - Replaces the clear button's × icon.
 *
 * @csspart divider - The rule between the count and the actions. Hide it with `::part(divider) { display: none }`, which also takes its gap away (`--c2-action-bar__divider--border-left: none` leaves the gap of an empty item).
 * @csspart clear-button - The built-in clear button. Hide it with `::part(clear-button) { display: none }`; Escape still fires `clear` while the focus is in the bar; offer your own way to clear the selection for pointer users. The container's end padding is `--c2-action-bar__container--padding`.
 *
 * @event {Event} clear - The clear button was activated or Escape was pressed in the bar. Empty the selection in response; the bar does not change `count` itself. Does not bubble.
 *
 * @cssproperty {string} [--c2-action-bar--position=sticky] - `sticky` follows the bottom of the scroll container; `fixed` pins the bar to the viewport.
 * @cssproperty {pixel} [--c2-action-bar--inset-bottom=16px] - Distance from the bottom edge.
 * @cssproperty {number} [--c2-action-bar--z-index=10]
 * @cssproperty {color} [--c2-action-bar__container--background=#ffffff]
 * @cssproperty {color} [--c2-action-bar__container--color=#18181b]
 * @cssproperty {border} [--c2-action-bar__container--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-action-bar__container--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-action-bar__container--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {padding} [--c2-action-bar__container--padding=6px 6px 6px 16px]
 * @cssproperty {padding} [--c2-action-bar__container__toolbar--padding=6px] - The padding of an `open` bar with nothing selected, which shows the actions alone.
 * @cssproperty {pixel} [--c2-action-bar__container--gap=12px] - Space between the count, the divider, the actions and the clear button.
 * @cssproperty {pixel} [--c2-action-bar__container--max-width=calc(100% - 32px)] - Past this width the actions scroll sideways (or wrap, with `--c2-action-bar__actions--flex-wrap: wrap`).
 * @cssproperty {pixel} [--c2-action-bar__container--offset=8px] - How far the bar slides as it shows and hides.
 * @cssproperty {time} [--c2-action-bar__container--transition-duration=150ms]
 * @cssproperty {font-size} [--c2-action-bar__label--font-size=14px]
 * @cssproperty {font-weight} [--c2-action-bar__label--font-weight=500]
 * @cssproperty {color} [--c2-action-bar__label--color=#18181b]
 * @cssproperty {border} [--c2-action-bar__divider--border-left=1px solid #e4e4e7] - The rule between the count and the actions; `none` removes it.
 * @cssproperty {pixel} [--c2-action-bar__divider--height=20px]
 * @cssproperty {pixel} [--c2-action-bar__actions--gap=8px]
 * @cssproperty {string} [--c2-action-bar__actions--flex-wrap=nowrap] - `nowrap` keeps the actions on one line, scrolling sideways when the bar is narrower than they are; `wrap` stacks them onto further lines instead.
 * @cssproperty {pixel} [--c2-action-bar__actions__fade--size=24px] - How far the fade reaches in from an edge that has more actions scrolled past it.
 * @cssproperty {pixel} [--c2-action-bar__clear--size=28px] - Width and height of the clear button.
 * @cssproperty {border-radius} [--c2-action-bar__clear--border-radius=6px]
 * @cssproperty {color} [--c2-action-bar__clear--color=#71717a]
 * @cssproperty {color} [--c2-action-bar__clear__hover--background=#f4f4f5]
 * @cssproperty {color} [--c2-action-bar__clear__hover--color=#18181b]
 * @cssproperty {outline} [--c2-action-bar__clear__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-action-bar__clear-icon--size=16px] - Width and height of the clear icon.
 */
@customElement('c2-action-bar')
export class ActionBar extends LitElement {
  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, actionBarMessages)

  constructor() {
    super()
    this.internals.role = 'group'
  }

  /** How many items are selected. The bar shows while it is above zero. */
  @property({ type: Number }) count = 0

  /**
   * Shows the bar even when nothing is selected: a floating toolbar of the actions alone, with no count line, divider
   * or clear button. While `count` is above zero it shows the selection layout as usual.
   */
  @property({ type: Boolean }) open = false

  /**
   * Hides the bar while its scroll container or the page scrolls, and shows it again once the scroll ends. A bar that
   * holds focus stays.
   */
  @property({ type: Boolean, attribute: 'hide-on-scroll' }) hideOnScroll = false

  /** A scroll that the bar hides for is under way. */
  @state() private scrolling = false

  /**
   * While `hide-on-scroll` is set: the bar's ancestors in the flat tree (so a scroll container in the shadow root of a
   * component the bar is slotted into counts), among them the document and shadow roots listened to.
   */
  private ancestors = new Set<Node>()
  /** The ancestors that are scrolling now: the bar comes back once the last of them ends. */
  private scrollers = new Set<EventTarget>()
  private scrollTimer?: ReturnType<typeof setTimeout>

  /**
   * Whether the bar shows the actions alone (`open` with nothing selected). Like `shownCount`, it keeps the last
   * layout while the bar fades out, so a closing toolbar does not grow a count line on the way out.
   */
  private toolbar = false

  /**
   * The count the label shows. It keeps the last non-zero count while the bar fades out, so the label does not read
   * "0 selected" on the way out, and so the live region has nothing new to announce.
   */
  private shownCount = 0

  /** Which ends of the actions have more actions scrolled past them; that end fades. */
  @state() private overflow = { start: false, end: false }

  @query('.actions') private actionsElement?: HTMLElement
  @query('.bar') private barElement?: HTMLElement

  /** Whether the bar was open at the last update: it slides only when that changes, never on the first render. */
  private wasOpen?: boolean

  private resizeObserver?: ResizeObserver

  /** Fires `clear`, as the clear button and Escape do. */
  clear(): void {
    this.dispatchEvent(new Event('clear'))
  }

  override connectedCallback() {
    super.connectedCallback()
    this.addEventListener('keydown', this.handleKeydown)
    this.addEventListener('focusin', this.handleScrollEnd)
    if (this.hasUpdated) this.listenToScroll()
  }

  override disconnectedCallback() {
    this.removeEventListener('keydown', this.handleKeydown)
    this.removeEventListener('focusin', this.handleScrollEnd)
    this.listenToScroll(false)
    this.resizeObserver?.disconnect()
    this.resizeObserver = undefined
    super.disconnectedCallback()
  }

  protected override firstUpdated(): void {
    this.observeActions()
  }

  /** Watches the actions box and every action in it, so the fades follow a resize or an action changing width. */
  private observeActions = (): void => {
    const actions = this.actionsElement
    if (!actions || typeof ResizeObserver === 'undefined') return
    this.resizeObserver ??= new ResizeObserver(this.measureOverflow)
    this.resizeObserver.disconnect()
    this.resizeObserver.observe(actions)
    // Observing measures once, after layout. Measuring here instead would flush styles before `updated` marks the bar
    // open, and an open bar would then slide in rather than start in place.
    for (const action of actions.querySelector('slot')?.assignedElements() ?? []) this.resizeObserver.observe(action)
  }

  private measureOverflow = (): void => {
    const actions = this.actionsElement
    if (!actions) return
    // `scrollLeft` counts down from 0 in right-to-left, so its magnitude is the distance from the start.
    const scrolled = Math.abs(actions.scrollLeft)
    const start = scrolled > 1
    const end = scrolled + actions.clientWidth < actions.scrollWidth - 1
    if (start !== this.overflow.start || end !== this.overflow.end) this.overflow = { start, end }
  }

  /**
   * Listens for scrolls while `hide-on-scroll` is set. Scroll events neither bubble nor cross a shadow boundary, but
   * are seen on the way down, so one capturing listener on each document or shadow root among the bar's ancestors
   * hears every container that scrolls it.
   */
  private listenToScroll(on = this.hideOnScroll): void {
    for (const node of this.ancestors) {
      node.removeEventListener('scroll', this.handleScroll, true)
      node.removeEventListener('scrollend', this.handleScrollEnd, true)
    }
    this.ancestors.clear()
    this.handleScrollEnd()
    if (!on || !this.isConnected) return
    for (let node = this.assignedSlot ?? this.parentNode; node; node = (node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host) {
      this.ancestors.add(node)
      if (node instanceof Element) continue
      // modern-web-ignore: scroll-listener-visual hides while a scroll is under way, not at a scroll position; no CSS query says "scrolling", and hiding also takes the actions out of the Tab order
      node.addEventListener('scroll', this.handleScroll, { capture: true, passive: true })
      // `scrollend` is Baseline newly available; without it, `handleScroll` ends the scroll on a timer.
      if ('onscrollend' in window) node.addEventListener('scrollend', this.handleScrollEnd, true)
    }
  }

  private handleScroll = (event: Event): void => {
    const target = event.target as Node
    if (!this.ancestors.has(target) || (!this.scrolling && this.matches(':focus-within'))) return
    this.scrollers.add(target)
    this.scrolling = true
    // Without `scrollend`, the scroll counts as ended once it has been still for 150ms. With it, a longer stillness
    // still ends it: an engine may not deliver `scrollend` for every scroll (Firefox for a wheel scroll here), and a
    // bar left hidden would take its actions away for good.
    clearTimeout(this.scrollTimer)
    this.scrollTimer = setTimeout(this.handleScrollEnd, 'onscrollend' in window ? 3000 : 150)
  }

  /** A scroll ended (`scrollend`), or, with no event, every scroll did: focus came in, or the timer ran out. */
  private handleScrollEnd = (event?: Event): void => {
    if (event?.type === 'scrollend') this.scrollers.delete(event.target as Node)
    else {
      this.scrollers.clear()
      clearTimeout(this.scrollTimer)
    }
    this.scrolling = this.scrollers.size > 0
  }

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.defaultPrevented || this.count <= 0) return
    // Escape in an open menu or select inside the bar closes that popup; it does not clear the selection.
    if (event.composedPath().some((node) => node instanceof Element && node.matches(':popover-open'))) return
    this.clear()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('count') && this.count > 0) this.shownCount = this.count
    if (this.count > 0 || this.open) {
      const toolbar = this.open && this.count <= 0
      // The clear button leaves with the selection: focus on it moves to the first action rather than to the page.
      if (toolbar && !this.toolbar && this.shadowRoot?.activeElement?.matches('.clear')) void this.updateComplete.then(() => this.focusFirstAction())
      this.toolbar = toolbar
    }
    // Before the render, so a bar a scroll had hidden shows again in the same update.
    if (changed.has('hideOnScroll') && !isServer) this.listenToScroll()
  }

  private focusFirstAction(): void {
    const first = this.actionsElement?.querySelector('slot')?.assignedElements()[0]
    if (first instanceof HTMLElement) first.focus()
  }

  protected override updated(): void {
    this.internals.ariaLabel = this.msg.t(this.toolbar ? 'toolbar' : 'actions')
    const open = (this.count > 0 || this.open) && !this.scrolling
    if (open) this.internals.states.add('open')
    else this.internals.states.delete('open')
    if (this.wasOpen !== undefined && open !== this.wasOpen) this.slide(open)
    this.wasOpen = open
  }

  /**
   * Slides the bar up into place as it shows, and down as it hides, while it fades (a CSS transition). An animation
   * rather than a transition, so the closed bar rests in place: only while it moves does it reach below its spot.
   */
  private slide(open: boolean): void {
    const bar = this.barElement
    if (!bar?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const style = getComputedStyle(bar)
    const offset = style.getPropertyValue('--_offset').trim() || '0px'
    const duration = milliseconds(style.getPropertyValue('--_duration'))
    if (!(duration > 0) || parseFloat(offset) === 0) return
    const down = `-50% ${offset}`
    const rest = '-50% 0'
    bar.animate({ translate: open ? [down, rest] : [rest, down] }, { duration, easing: 'ease' })
  }

  override render() {
    // An open bar with nothing selected is a toolbar: the actions alone.
    const toolbar = this.toolbar
    // The live region sits outside the bar: the bar is `visibility: hidden` while closed, and a region that enters
    // the accessibility tree together with its first text is often not announced. It says the count even when the
    // `label` slot replaces the visible text, and nothing at zero.
    return html`<span class="announcer" role="status">${this.count > 0 ? this.msg.t('selected', this.count) : nothing}</span>
      <div class=${classMap({ bar: true, toolbar })}>
        ${
          toolbar
            ? nothing
            : html`<span class="label"><slot name="label">${this.msg.t('selected', this.shownCount)}</slot></span>
                <span class="divider" part="divider" aria-hidden="true"></span>`
        }
        <div class=${classMap({ actions: true, 'fade-start': this.overflow.start, 'fade-end': this.overflow.end })} @scroll=${this.measureOverflow}>
          <slot @slotchange=${this.observeActions}></slot>
        </div>
        ${
          toolbar
            ? nothing
            : html`<button type="button" class="clear" part="clear-button" aria-label=${this.msg.t('clear')} @click=${this.clear}>
                <slot name="clear-icon"
                  ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M6 18 18 6"></path></svg
                ></slot>
              </button>`
        }
      </div>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-action-bar': ActionBar
  }
}

/** A CSS time (`150ms`, `0.2s`) in milliseconds; NaN for anything else. */
function milliseconds(time: string): number {
  const value = parseFloat(time)
  return time.trim().endsWith('ms') ? value : value * 1000
}
