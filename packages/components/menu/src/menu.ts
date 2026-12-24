import { LitElement, html, nothing, unsafeCSS, isServer, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { fromRunningTrigger, redispatchEvent } from '@c2n/core/dom-helper.js'
import type { Overlay, Placement } from '@c2n/overlay'
import styles from './menu.scss?inline'
import { MenuItem } from './menu-item'
import { MenuRow } from './menu-row'
import type { MenuSelectEventDetail } from './menu-item'

import '@c2n/overlay'
import './menu-item'
import './menu-row'

export type { Placement }
export type { MenuItemType, MenuSelectEventDetail } from './menu-item'

/** Events fired by {@link Menu}, keyed for `addEventListener`. */
export interface MenuEventMap {
  'menu-select': CustomEvent<MenuSelectEventDetail>
  toggle: ToggleEvent
}

export interface Menu {
  addEventListener: TypedAddEventListener<Menu, MenuEventMap>
  removeEventListener: TypedRemoveEventListener<Menu, MenuEventMap>
}

/** c2 elements that are a button themselves, so a menu anchored to one announces itself on its inner button. */
const BUTTON_HOSTS = 'c2-button, c2-icon-button'

/**
 * A menu of commands anchored to a trigger. The trigger is slotted into `trigger` (a `c2-button`, a `c2-icon-button`,
 * a plain `<button>`, …) or named by `anchor`; the rows are `c2-menu-item` children, with `<hr>` separators and
 * `<h1>`–`<h6>` group headings between them. The surface is a native popover on the top layer positioned by
 * `c2-overlay`, so it flips near the viewport edge, light-dismisses on Escape and outside clicks, and is never clipped
 * by an `overflow: hidden` parent.
 *
 * Keyboard: the trigger opens the menu with Enter, Space or ArrowDown (ArrowUp opens it on the last row). Inside,
 * Arrow Up/Down move between enabled rows, Home/End jump to the first/last, typing letters jumps to a matching row,
 * Enter and Space activate, ArrowRight opens a submenu, ArrowLeft returns to its parent row, and Escape or Tab closes
 * the menu and returns focus to the trigger. In a right-to-left page (`dir="rtl"`) the two horizontal arrows swap and
 * submenus open on the left.
 *
 * Activating a row fires `menu-select` and closes the menu; `keep-open` on the menu (or on a single row) leaves it
 * open, which is what a list of `checkbox` rows wants.
 *
 * The surface is as wide as its rows, never narrower than `--c2-menu--min-width` and, when the menu owns its trigger,
 * never narrower than that trigger either. `fit-anchor` pins it to exactly the trigger's width instead.
 *
 * The host never writes its own attributes: while something is slotted into `trigger` it matches
 * `c2-menu:state(has-trigger)` (and takes space in the flow as an inline box); without one it is `display: contents`.
 *
 * @tag c2-menu
 * @references anchor *
 *
 * @slot default - The rows: `c2-menu-item` elements, plus `<hr>` separators, `<h1>`–`<h6>` group headings and `c2-menu-row` lines of small choices.
 * @slot trigger - The element that opens the menu. Omit it and point `anchor` at an element elsewhere on the page.
 *
 * @event {CustomEvent<MenuSelectEventDetail>} menu-select - Bubbles from the activated row: `detail.value`, `detail.checked` and `detail.data` of that row.
 * @event {ToggleEvent} toggle - Fired after the menu opens or closes; `newState` is `open` or `closed`.
 *
 * @cssproperty {color} [--c2-menu--background=#ffffff]
 * @cssproperty {pixel} [--c2-menu--min-width=128px] - Floor for the surface, which is otherwise as wide as its content (and never narrower than a slotted trigger).
 * @cssproperty {pixel} [--c2-menu--max-height=320px] - The menu scrolls past this height.
 *
 * @cssproperty {border} [--c2-menu--border-top=1px solid #e4e4e7]
 * @cssproperty {border} [--c2-menu--border-right=1px solid #e4e4e7]
 * @cssproperty {border} [--c2-menu--border-bottom=1px solid #e4e4e7]
 * @cssproperty {border} [--c2-menu--border-left=1px solid #e4e4e7]
 *
 * @cssproperty {border-radius} [--c2-menu--border-top-left-radius=8px]
 * @cssproperty {border-radius} [--c2-menu--border-top-right-radius=8px]
 * @cssproperty {border-radius} [--c2-menu--border-bottom-left-radius=8px]
 * @cssproperty {border-radius} [--c2-menu--border-bottom-right-radius=8px]
 *
 * @cssproperty {box-shadow} [--c2-menu--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 *
 * @cssproperty {padding} [--c2-menu--padding-top=4px]
 * @cssproperty {padding} [--c2-menu--padding-right=4px]
 * @cssproperty {padding} [--c2-menu--padding-bottom=4px]
 * @cssproperty {padding} [--c2-menu--padding-left=4px]
 *
 * @cssproperty {pixel} --c2-menu--gap - Space between the rows.
 *
 * @cssproperty {color} [--c2-menu__separator--color=#e4e4e7]
 * @cssproperty {margin} [--c2-menu__separator--margin=4px 0]
 *
 * @cssproperty {color} [--c2-menu__heading--color=#71717a]
 * @cssproperty {font-size} [--c2-menu__heading--font-size=11px]
 * @cssproperty {font-weight} [--c2-menu__heading--font-weight=600]
 * @cssproperty {letter-spacing} [--c2-menu__heading--letter-spacing=0.06em]
 * @cssproperty {text-transform} [--c2-menu__heading--text-transform=uppercase]
 * @cssproperty {padding} [--c2-menu__heading--padding-top=8px]
 * @cssproperty {padding} [--c2-menu__heading--padding-right=8px]
 * @cssproperty {padding} [--c2-menu__heading--padding-bottom=4px]
 * @cssproperty {padding} [--c2-menu__heading--padding-left=8px]
 *
 * @internalcomponent c2-overlay
 *
 * @slotcomponent c2-menu-item
 * @slotcomponent c2-menu-row
 * @accepts default c2-menu-item | c2-menu-row | native:hr | native:h1 | native:h2 | native:h3 | native:h4 | native:h5 | native:h6
 */
@customElement('c2-menu')
export class Menu extends LitElement {
  static override styles = unsafeCSS(styles)

  /** Whether the menu is showing. Set it to open or close the menu from code. */
  @property({ type: Boolean, reflect: true }) open = false

  /** Preferred placement of the surface (floating-ui names). Submenus default to `right-start` (`left-start` right to left). */
  @property({ reflect: true })
  placement:
    | 'top'
    | 'top-start'
    | 'top-end'
    | 'right'
    | 'right-start'
    | 'right-end'
    | 'bottom'
    | 'bottom-start'
    | 'bottom-end'
    | 'left'
    | 'left-start'
    | 'left-end' = 'bottom-start'

  /** Distance in pixels from the trigger along the placement direction. Defaults to the overlay's 8px gap. */
  @property({ type: Number }) offset: number | undefined = undefined

  /** Shift in pixels perpendicular to the placement direction. Positive values move towards the aligned end. */
  @property({ type: Number, attribute: 'cross-offset' }) crossOffset: number | undefined = undefined

  /** Anchor element, or (attribute) the id of an element in the same tree. Defaults to the slotted trigger. */
  @property() anchor: string | HTMLElement | undefined = undefined

  /** Make the surface exactly as wide as the anchor instead of as wide as its content. */
  @property({ type: Boolean, attribute: 'fit-anchor' }) fitAnchor = false

  /** Keep the menu open after a row is activated. Also available per row as `keep-open`. */
  @property({ type: Boolean, attribute: 'keep-open' }) keepOpen = false

  /** Ignores the trigger and never opens. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Accessible name of the surface. */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null

  @query('#overlay') private overlay?: Overlay

  @query('slot[name="trigger"]') private triggerSlot?: HTMLSlotElement

  @query('slot:not([name])') private itemSlot?: HTMLSlotElement

  @state() private anchorElement: HTMLElement | null = null

  // Custom states live on ElementInternals so the component never writes its own host.
  private readonly internals = this.attachInternals()

  /**
   * The placement handed to the overlay. A submenu opens beside its row, not under it, unless the author chose a
   * placement. Resolved at render rather than written to `placement`, which reflects: assigning it on connect put a
   * `placement` attribute on a host the server rendered without one.
   */
  private get effectivePlacement(): Menu['placement'] {
    if (this.getAttribute('slot') === 'submenu' && !this.hasAttribute('placement') && this.placement === 'bottom-start') {
      return this.isRtl ? 'left-start' : 'right-start'
    }
    return this.placement
  }

  /** Whether the menu reads right to left, which mirrors the horizontal arrow keys and the side a submenu opens on. */
  private get isRtl(): boolean {
    return !isServer && getComputedStyle(this).direction === 'rtl'
  }

  /** Whether something is slotted into `trigger`; a menu opened from one is never narrower than it. */
  @state() private hasTrigger = false

  /** The row that holds the roving `tabindex`. */
  private focusedItem: MenuItem | undefined = undefined

  /** Which row to focus once the surface is open. */
  private pendingFocus: 'first' | 'last' | 'none' = 'first'

  private typeahead = ''
  private typeaheadTimer: ReturnType<typeof setTimeout> | undefined

  /** Open state at the pointerdown that started the current press on the trigger, see `handleTriggerPointerDown`. */
  private openBeforePress: boolean | undefined = undefined

  /** Slotted rows, in DOM order (separators and headings excluded), with the choices of each `c2-menu-row`. */
  get items(): MenuItem[] {
    return (this.itemSlot?.assignedElements({ flatten: true }) ?? [])
      .flatMap((element) => (element instanceof MenuRow ? [...element.children] : [element instanceof MenuItem ? element : element.firstElementChild]))
      .filter((element): element is MenuItem => element instanceof MenuItem)
  }

  /** The `c2-menu-row` a row sits in, if any. */
  private rowOf(item: MenuItem | undefined): MenuRow | null {
    return item?.parentElement instanceof MenuRow ? item.parentElement : null
  }

  /**
   * The row ArrowDown (`step` 1) or ArrowUp (`step` -1) goes to: the next one along that is not in the same
   * `c2-menu-row`, and on entering a row from below, its first choice. Wraps round like a plain list.
   */
  private lineStep(enabled: MenuItem[], index: number, step: 1 | -1): MenuItem | undefined {
    const count = enabled.length
    if (!count) return undefined
    const row = this.rowOf(enabled[index])
    const wrap = (i: number) => (((i + step) % count) + count) % count
    let next = index
    let left = false
    for (let i = 0; i < count; i++) {
      next = wrap(next)
      if (!row || this.rowOf(enabled[next]) !== row) {
        left = true
        break
      }
    }
    // A menu that is one row and nothing else: there is no line to go to, so the keys step through its choices.
    if (!left) return enabled[wrap(index)]
    const target = enabled[index < 0 ? (step === 1 ? 0 : count - 1) : next]
    const targetRow = this.rowOf(target)
    return targetRow ? (enabled.find((item) => this.rowOf(item) === targetRow) ?? target) : target
  }

  private get enabledItems(): MenuItem[] {
    return this.items.filter((item) => !item.disabled)
  }

  /** The element that opens this menu: the slotted trigger, or the resolved `anchor`. */
  get triggerElement(): HTMLElement | null {
    const assigned = this.triggerSlot?.assignedElements({ flatten: true }) ?? []
    return (assigned.find((element): element is HTMLElement => element instanceof HTMLElement) ?? null) as HTMLElement | null
  }

  /** The row this menu is a submenu of, when it is slotted into a `c2-menu-item`. */
  get ownerItem(): MenuItem | null {
    return this.parentElement instanceof MenuItem ? this.parentElement : null
  }

  override connectedCallback() {
    super.connectedCallback()
    // Moved back into the page: give a slotted trigger its popup state again (`disconnectedCallback` took it off).
    if (this.hasUpdated) void this.syncTriggerAria()
    // A declarative shadow root (server rendering). Read it as `shadowRoot`: a menu rendered in another component's
    // shadow root connects with `defer-hydration`, before Lit has set `renderRoot`.
    if (!isServer && this.shadowRoot?.hasChildNodes()) {
      void this.updateComplete.then(() => {
        this.syncAnchor()
        this.syncItems()
      })
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    // An anchor elsewhere on the page stays when the menu goes: it no longer opens one.
    this.ariaGeneration++
    this.hasOpened = false
    this.clearTriggerAria()
    // Removed from the page, the popover is hidden without a `toggle` event: follow it, so a reconnected menu neither
    // reports itself open nor needs two presses to open again.
    this.open = false
    this.openBeforePress = undefined
  }

  /** Opens the menu. Pass `'last'` to start on the last row, `'none'` to leave focus where it is. */
  show(focus: 'first' | 'last' | 'none' = 'first'): void {
    if (this.disabled) return
    this.pendingFocus = focus
    this.open = true
  }

  /** Closes the menu. */
  close(): void {
    this.open = false
  }

  /** Opens the menu when closed and closes it when open; pass `true` or `false` to force one. Never opens while `disabled`. */
  toggle(force?: boolean): void {
    if (force === this.open) return
    const next = force ?? !this.open
    if (next) this.show()
    else this.close()
  }

  /** Moves focus to the first enabled row. */
  focusFirstItem(): void {
    this.focusItem(this.enabledItems[0])
  }

  /** Moves focus to the last enabled row. */
  focusLastItem(): void {
    const enabled = this.enabledItems
    this.focusItem(enabled[enabled.length - 1])
  }

  private resolveAnchor(): HTMLElement | null {
    if (this.anchor instanceof HTMLElement) return this.anchor
    if (typeof this.anchor === 'string' && this.anchor) {
      const root = this.getRootNode() as Document | ShadowRoot
      return (root.querySelector?.(`#${CSS.escape(this.anchor)}`) as HTMLElement | null) ?? null
    }
    return this.triggerElement
  }

  private syncAnchor() {
    const resolved = this.resolveAnchor()
    if (resolved !== this.anchorElement) this.anchorElement = resolved
    this.hasTrigger = !!this.triggerElement
    // A custom state, not a host attribute: this runs while the page upgrades, before a framework hydrates, and an
    // attribute the server never rendered is a hydration mismatch. The stylesheet reads it as `:host(:state(has-trigger))`.
    if (this.hasTrigger) this.internals.states.add('has-trigger')
    else this.internals.states.delete('has-trigger')
    void this.syncTriggerAria()
  }

  /** The element `syncTriggerAria` last wrote on, so a changed trigger or anchor does not keep a stale popup state. */
  private ariaTarget: HTMLElement | null = null
  private ariaGeneration = 0
  /** `aria-haspopup` / `aria-expanded` the target carried before this menu wrote them, put back when it lets go. */
  private authoredAria: [string | null, string | null] = [null, null]
  /** Whether this menu has opened since it was connected; a button named by `anchor` gets its state from then on. */
  private hasOpened = false

  /**
   * `aria-haspopup` / `aria-expanded` belong on the element that carries the button role. For a `c2-*` trigger that is
   * the control inside its shadow root, not the host, which is a plain generic element. A menu named by `anchor` gets
   * them on that anchor only when it is a button: an anchor may just be where the menu is placed (a row, a cell, the
   * pointer), and a submenu's anchor is its row, which states its own `aria-expanded`.
   */
  private async syncTriggerAria() {
    const slotted = this.triggerElement
    let trigger = slotted ?? (this.ownerItem ? null : this.anchorElement)
    // An anchor counts only when it is itself a button: a native one, or a c2 button host. A field, card or chip with a
    // button inside (a clear or close button) is only where the menu is placed.
    // It gets its state once the menu first opens, never on upgrade: the button belongs to the page, and an attribute
    // written before a framework hydrates it is a hydration mismatch.
    if (!slotted && trigger && (!this.hasOpened || !trigger.matches(`button, a[href], [role="button"], ${BUTTON_HOSTS}`))) trigger = null
    const generation = ++this.ariaGeneration
    let target: HTMLElement | null = null
    if (trigger) {
      // A c2 button not upgraded yet has no inner button: wait for it, or the state would land on its host.
      if (trigger.matches(`:not(:defined):is(${BUTTON_HOSTS})`)) await customElements.whenDefined(trigger.localName)
      const element = trigger as HTMLElement & { updateComplete?: Promise<unknown> }
      if (element.updateComplete) await element.updateComplete
      // A later call (a new anchor, a toggle) has written already: this one is stale.
      if (generation !== this.ariaGeneration) return
      // The inner control of a slotted custom-element trigger, or of a c2 button host named by `anchor`; any other
      // anchor (a `role="button"` element with a close button inside) is the button itself.
      const inner =
        trigger.localName.includes('-') && (slotted || trigger.matches(BUTTON_HOSTS))
          ? trigger.shadowRoot?.querySelector<HTMLElement>('button, a, [role="button"]')
          : null
      target = inner ?? trigger
    }
    this.clearTriggerAria(target)
    if (!target) return
    if (this.ariaTarget !== target) {
      this.ariaTarget = target
      this.authoredAria = [target.getAttribute('aria-haspopup'), target.getAttribute('aria-expanded')]
    }
    // modern-web-ignore: aria-attribute-on-other-element the trigger is a separate element the author points at (anchor/for), not a child; its own button role carries the popup state, and aria-haspopup/aria-expanded have no element-reference or internals form for another element (a c2-* trigger gets them inside its shadow root)
    target.setAttribute('aria-haspopup', 'menu')
    // modern-web-ignore: aria-attribute-on-other-element the popup state of the same trigger, as above
    target.setAttribute('aria-expanded', String(this.open))
  }

  /** Gives the element it last wrote on back its own popup state, unless that element is `keep`. */
  private clearTriggerAria(keep: HTMLElement | null = null) {
    const previous = this.ariaTarget
    if (!previous || previous === keep) return
    const [haspopup, expanded] = this.authoredAria
    // modern-web-ignore: aria-attribute-on-other-element restores the popup state its former trigger had before this menu wrote it
    if (haspopup === null) previous.removeAttribute('aria-haspopup')
    else previous.setAttribute('aria-haspopup', haspopup)
    // Not the value read back at the first open, which an app binding it may already have set to "true": an element
    // that had one gets "false", as nothing opens from it any more.
    // modern-web-ignore: aria-attribute-on-other-element as above
    if (expanded === null) previous.removeAttribute('aria-expanded')
    else previous.setAttribute('aria-expanded', 'false')
    this.ariaTarget = null
  }

  private focusItem(item?: MenuItem) {
    if (!item) return
    this.focusedItem = item
    for (const other of this.items) other.tabIndex = other === item ? 0 : -1
    item.focus()
  }

  /** Assigns the roving `tabindex` and reserves the indicator column when any row is checkable. */
  private syncItems() {
    const items = this.items
    const enabled = this.enabledItems
    if (!this.focusedItem || !enabled.includes(this.focusedItem)) this.focusedItem = enabled[0]

    // The choices of a c2-menu-row are ringed, not ticked: they never push the other labels along.
    const checkable = items.some((item) => item.type !== 'item' && !this.rowOf(item))
    for (const item of items) {
      item.reserveIndicator = checkable
      item.tabIndex = item === this.focusedItem ? 0 : -1
    }

    // Separators and headings are decoration: a `role="menu"` may only contain menu rows.
    for (const element of this.itemSlot?.assignedElements({ flatten: true }) ?? []) {
      // modern-web-ignore: aria-attribute-on-other-element a role has no element-reference form; a slotted heading must be presentational inside role=menu, and this runs after upgrade on author markup that cannot carry its own role in every framework
      if (/^h[1-6]$/.test(element.localName)) element.setAttribute('role', 'presentation')
    }
  }

  private openSubmenu(item: MenuItem, focus: 'first' | 'none') {
    const submenu = item.submenuElement
    if (!(submenu instanceof Menu) || item.disabled) return
    if (submenu.open) {
      if (focus === 'first') submenu.focusFirstItem()
      return
    }
    this.closeSubmenus(item)
    submenu.anchor = item
    item.expanded = true
    submenu.show(focus)
  }

  private closeSubmenus(except?: MenuItem) {
    for (const item of this.items) {
      if (item === except || !item.hasSubmenu) continue
      const submenu = item.submenuElement
      if (submenu instanceof Menu) submenu.close()
      item.expanded = false
    }
  }

  private itemFromEvent(event: Event): MenuItem | undefined {
    const target = event.target
    if (!(target instanceof Element)) return undefined
    const item = target instanceof MenuItem ? target : (target.closest('c2-menu-item') ?? undefined)
    return item && this.items.includes(item) ? item : undefined
  }

  /**
   * The popover light-dismisses itself when the press lands outside it — the trigger included — so by the time the
   * click arrives the menu is already closed and a naive toggle would reopen it. Remember the state at pointerdown,
   * which runs before the dismissal, and toggle from that instead.
   */
  private handleTriggerPointerDown = () => {
    this.openBeforePress = this.open
  }

  private handleTriggerClick = (event: Event) => {
    const wasOpen = this.openBeforePress ?? this.open
    this.openBeforePress = undefined
    if (this.disabled) return
    event.preventDefault()
    if (wasOpen) this.close()
    else this.show('first')
  }

  private handleTriggerKeydown = (event: KeyboardEvent) => {
    if (this.disabled || fromRunningTrigger(event)) return
    switch (event.key) {
      case 'Enter':
      case ' ':
        event.preventDefault()
        // Held since it picked a row, the key repeats on the trigger, where the focus is back: it opens nothing.
        if (!event.repeat) this.show('first')
        return
      case 'ArrowDown':
        event.preventDefault()
        this.show('first')
        return
      case 'ArrowUp':
        event.preventDefault()
        this.show('last')
        return
    }
  }

  private handleItemClick = (event: Event) => {
    const item = this.itemFromEvent(event)
    if (!item || item.disabled) return
    if (item.hasSubmenu) this.openSubmenu(item, 'none')
  }

  /** Hovering a row highlights it and swaps which submenu is open, the way a desktop menu does. */
  private handlePointerOver = (event: Event) => {
    const item = this.itemFromEvent(event)
    if (!item) return
    if (!item.disabled && this.focusedItem !== item) {
      this.focusedItem = item
      for (const other of this.items) other.tabIndex = other === item ? 0 : -1
    }
    if (item.hasSubmenu && !item.disabled) this.openSubmenu(item, 'none')
    else this.closeSubmenus()
  }

  private handleKeydown = (event: KeyboardEvent) => {
    const own = this.itemFromEvent(event)
    // A key a submenu left alone (ArrowRight on a plain row) is not this menu's either: it goes on to whatever holds
    // the menu, which is how a menubar moves to its next menu. Without this it reopened the submenu it came from.
    if (!own && event.target instanceof Element && event.target.closest('c2-menu-item')) return
    const enabled = this.enabledItems
    const current = own ?? this.focusedItem
    const index = current ? enabled.indexOf(current) : -1
    // Right to left, the arrow pointing away from the parent row (ArrowLeft) opens a submenu and the other returns.
    const horizontal = event.key === 'ArrowRight' || event.key === 'ArrowLeft'
    const key = horizontal && this.isRtl ? (event.key === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight') : event.key

    switch (key) {
      case 'ArrowDown':
        event.preventDefault()
        event.stopPropagation()
        this.focusItem(this.lineStep(enabled, index, 1))
        return
      case 'ArrowUp':
        event.preventDefault()
        event.stopPropagation()
        this.focusItem(this.lineStep(enabled, index, -1))
        return
      case 'Home':
        event.preventDefault()
        event.stopPropagation()
        this.focusItem(enabled[0])
        return
      case 'End':
        event.preventDefault()
        event.stopPropagation()
        this.focusItem(enabled[enabled.length - 1])
        return
      case 'ArrowRight':
        if (this.rowOf(current) && !current?.hasSubmenu) {
          event.preventDefault()
          event.stopPropagation()
          const next = enabled[index + 1]
          if (next && this.rowOf(next) === this.rowOf(current)) this.focusItem(next)
          return
        }
        if (current?.hasSubmenu) {
          event.preventDefault()
          event.stopPropagation()
          this.openSubmenu(current, 'first')
        }
        return
      case 'ArrowLeft':
        if (this.rowOf(current) && index > 0 && this.rowOf(enabled[index - 1]) === this.rowOf(current)) {
          event.preventDefault()
          event.stopPropagation()
          this.focusItem(enabled[index - 1])
          return
        }
        if (this.ownerItem) {
          event.preventDefault()
          event.stopPropagation()
          this.close()
          this.ownerItem.focus()
        }
        return
      case 'Enter':
      case ' ':
        if (!current) return
        event.preventDefault()
        event.stopPropagation()
        if (current.hasSubmenu) this.openSubmenu(current, 'first')
        else current.activate()
        return
      case 'Tab':
        event.preventDefault()
        event.stopPropagation()
        this.close()
        return
    }

    // Typeahead: letters jump to the next row whose label starts with what was typed.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.stopPropagation()
      clearTimeout(this.typeaheadTimer)
      this.typeahead += event.key.toLowerCase()
      this.typeaheadTimer = setTimeout(() => (this.typeahead = ''), 600)
      const start = Math.max(this.typeahead.length === 1 ? index + 1 : index, 0)
      const ordered = [...enabled.slice(start), ...enabled.slice(0, start)]
      const match = ordered.find((item) => item.displayText.toLowerCase().startsWith(this.typeahead))
      if (match) this.focusItem(match)
    }
  }

  private handleMenuSelect = (event: Event) => {
    const source = event.target instanceof MenuItem ? event.target : undefined
    const own = source && this.items.includes(source) ? source : undefined

    if (own?.type === 'radio') {
      for (const item of this.items) {
        if (item !== own && item.type === 'radio' && item.name === own.name) item.checked = false
      }
    }

    if (this.keepOpen || source?.keepOpen) return
    this.close()
  }

  private handleOverlayToggle = (event: Event) => {
    const isOpen = (event as ToggleEvent).newState === 'open'
    // A stale event (the menu was moved while opening, see `c2-overlay`): `disconnectedCallback` already closed it.
    if ((event.currentTarget as HTMLElement).matches(':popover-open') !== isOpen) return
    this.open = isOpen
    if (isOpen) this.hasOpened = true

    if (isOpen) {
      this.syncItems()
      if (this.pendingFocus === 'last') this.focusLastItem()
      else if (this.pendingFocus === 'first') this.focusFirstItem()
    } else {
      this.closeSubmenus()
      if (this.shouldReturnFocus()) this.returnFocus()
    }
    this.pendingFocus = 'first'
    void this.syncTriggerAria()
    redispatchEvent(this, event)
  }

  /**
   * Focus goes back to the trigger unless the dismissal handed it to a real control elsewhere — clicking a row leaves
   * the focus on that row in Chromium and WebKit but on the body in Firefox, and either way the trigger is where the
   * user was.
   */
  private shouldReturnFocus(): boolean {
    let active: Element | null = document.activeElement
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
    if (!active || active === document.body || active === document.documentElement) return true
    return this.items.some((item) => item === active || item.contains(active)) || !!this.overlay?.contains(active)
  }

  /** Focus goes back to the row that owns this submenu, or to the trigger. */
  private returnFocus() {
    const owner = this.ownerItem
    if (owner) {
      owner.focus()
      return
    }
    const trigger = this.triggerElement ?? (this.anchorElement as HTMLElement | null)
    trigger?.focus()
  }

  private handleSlotChange = () => {
    this.syncItems()
  }

  private handleTriggerSlotChange = () => {
    this.syncAnchor()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // The overlay needs its anchor in the same commit that opens it, so resolve it before rendering, not after.
    // There is no DOM to query under a server render; the anchor is resolved once the element upgrades.
    if (isServer) return
    // `resolveAnchor` falls back to the slotted trigger, so removing `anchor` drops the former one.
    if (changed.has('anchor') && (this.anchor || changed.get('anchor'))) this.anchorElement = this.resolveAnchor()
    // A server renderer has no DOM to query; the trigger is found once the element upgrades in the browser.
    else if (!this.anchorElement && !isServer) this.anchorElement = this.querySelector<HTMLElement>(':scope > [slot="trigger"]')
    this.hasTrigger = !!this.anchorElement
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has('open') && this.ownerItem) this.ownerItem.expanded = this.open
    if ((changed as Map<PropertyKey, unknown>).has('anchorElement')) void this.syncTriggerAria()
    if (changed.has('disabled') && this.disabled) this.close()
  }

  override render() {
    return html`<slot
        name="trigger"
        @slotchange=${this.handleTriggerSlotChange}
        @pointerdown=${this.handleTriggerPointerDown}
        @click=${this.handleTriggerClick}
        @keydown=${this.handleTriggerKeydown}
      ></slot>
      <c2-overlay
        id="overlay"
        class="overlay"
        .anchor=${this.anchorElement ?? undefined}
        .placement=${this.effectivePlacement}
        .offset=${this.offset}
        .crossOffset=${this.crossOffset}
        .open=${this.open}
        ?fit-anchor=${this.fitAnchor}
        ?free-width=${!this.hasTrigger}
        @toggle=${this.handleOverlayToggle}
      >
        <div
          class="menu"
          role="menu"
          aria-orientation="vertical"
          aria-label=${this.ariaLabel || nothing}
          @click=${this.handleItemClick}
          @pointerover=${this.handlePointerOver}
          @keydown=${this.handleKeydown}
          @menu-select=${this.handleMenuSelect}
        >
          <slot @slotchange=${this.handleSlotChange}></slot>
        </div>
      </c2-overlay>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-menu': Menu
  }
}
