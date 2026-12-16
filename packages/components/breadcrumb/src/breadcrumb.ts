import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { assignSlot, property, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { classMap } from 'lit/directives/class-map.js'
// Registers `c2-link-button`, the natural item element, and provides the ellipsis control.
import '@c2n/link-button'
import { LocalizeController } from '@c2n/core/localize.js'
import { breadcrumbMessages } from './messages.js'
import styles from './breadcrumb.scss?inline'

const LINK_BUTTON_TAG = 'c2-link-button'
const ITEM_SLOT = 'item-'

/**
 * Navigation trail. Every light-DOM child is one item, typically a `c2-link-button` with an `href`, and the last one
 * is the current page: it is marked `aria-current="page"` (through `selected` on a link button) and styled as text.
 * A separator is drawn between items, a chevron by default or whatever is placed in the `separator` slot. The trail
 * stays on one row: when the items do not fit the available width, some collapse behind an ellipsis, in priority
 * order: the current page is always shown, then the first item, then the items closest to the current page while room
 * remains. `max-items` caps how many are shown even when there is room. Clicking the ellipsis reveals every item
 * (wrapping if needed).
 *
 * @tag c2-breadcrumb
 *
 * @slot - The items, in order. Use `c2-link-button` for links; any element works for the current page.
 * @slot separator - Custom separator, cloned between every pair of items (text such as `/`, or an icon).
 *
 * @csspart separator - Component-owned region containing the `separator` slot or its fallback between breadcrumb items.
 * @csspart item - A list item containing one breadcrumb and its following separator.
 * @csspart ellipsis - The control that reveals breadcrumb items hidden by overflow or `max-items`.
 * @csspart list - The ordered list containing the complete breadcrumb trail.
 *
 * @cssproperty {pixel} [--c2-breadcrumb--gap=4px] - Space between an item and its separator.
 * @cssproperty {pixel} [--c2-breadcrumb__separator--size=14px] - Icon size and font size of the separator.
 * @cssproperty {color} [--c2-breadcrumb__separator--color=#a1a1aa]
 *
 * @cssproperty {color} [--c2-breadcrumb__item--color=#71717a]
 * @cssproperty {font-size} [--c2-breadcrumb__item--font-size=14px]
 * @cssproperty {font-weight} [--c2-breadcrumb__item--font-weight=500]
 * @cssproperty {padding} [--c2-breadcrumb__item--padding-top=2px]
 * @cssproperty {padding} [--c2-breadcrumb__item--padding-right=4px]
 * @cssproperty {padding} [--c2-breadcrumb__item--padding-bottom=2px]
 * @cssproperty {padding} [--c2-breadcrumb__item--padding-left=4px]
 * @cssproperty {border-radius} [--c2-breadcrumb__item--border-radius=4px]
 * @cssproperty {color} --c2-breadcrumb__item--background-color
 * @cssproperty {color} [--c2-breadcrumb__item__hover--color=#18181b]
 * @cssproperty {color} --c2-breadcrumb__item__hover--background-color
 * @cssproperty {text-decoration} [--c2-breadcrumb__item__hover--text-decoration=none]
 * @cssproperty {color} [--c2-breadcrumb__item__current--color=#18181b]
 * @cssproperty {font-weight} [--c2-breadcrumb__item__current--font-weight=500]
 * @cssproperty {color} --c2-breadcrumb__item__current--background-color
 * @internalcomponent c2-link-button
 * @slotcomponent c2-link-button
 * @accepts default c2-link-button
 */
@customElement('c2-breadcrumb')
export class Breadcrumb extends LitElement {
  static override styles = unsafeCSS(styles)

  // Each item's slot picks its item by hand instead of writing `slot` on it: an attribute written on a child while the
  // page upgrades is one the server never rendered, which React reports as a hydration mismatch.
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' }

  /** Upper bound on visible items (the first, then the last ones behind an ellipsis). `0` lets the width decide alone. */
  @property({ type: Number, attribute: 'max-items' }) maxItems = 0

  /** Accessible name of the navigation landmark. Unset, it is the `label` message ("Breadcrumb"). */
  @property({ type: String, attribute: 'aria-label' })
  override ariaLabel!: string

  private readonly msg = new LocalizeController(this, breadcrumbMessages)

  @state() private itemCount = 0
  @state() private expanded = false
  @state() private separatorNodes: Node[] = []
  /** Render every item invisibly to measure it; the next render shows the trail that fits. */
  @state() private measuring = true
  /** Collapsed layout: whether the first item is shown, and how many trailing items (including the current page). */
  @state() private collapsed: { showFirst: boolean; tail: number } | null = null

  @query('slot[name="separator"]') private separatorSlot!: HTMLSlotElement
  @query('.c2-breadcrumb-list') private list!: HTMLElement

  private observer?: MutationObserver
  /** The items as of the last `assignItems()`, which each item slot renders. */
  private itemElements: HTMLElement[] = []
  private resizeObserver?: ResizeObserver
  private measuredWidth = -1
  private automaticCurrent?: HTMLElement
  private measureScheduled = false
  /** Each item's width at the last measure, and the items being watched for a change to it. */
  private measuredItemWidths = new WeakMap<Element, number>()
  private watchedItems: HTMLElement[] = []
  /**
   * The shadow root came from the server (declarative shadow DOM). A server render cannot read the light DOM, so it
   * drew an empty trail; the first client render must draw the same one to hydrate, and the items are adopted after it.
   */
  private readonly hydration = new SlotReplayController(this, () => this.adoptChildren())

  override connectedCallback() {
    super.connectedCallback()
    if (!isServer) {
      // A server-rendered trail adopts them once hydrated, through the replay.
      if (!this.hydration.hydrating) this.adoptChildren()
      // `slot` changes too: a child that gains or loses `slot="separator"` changes which slot it belongs in, which
      // manual assignment does not pick up by itself. Attribute records on children need `subtree`, so filter the
      // records to the trail's own children: a mutation inside an item does not change the item list.
      this.observer ??= new MutationObserver((records) => {
        const affectsItems = (record: MutationRecord) => (record.type === 'childList' ? record.target === this : (record.target as Node).parentNode === this)
        // Before hydration the deferred adoption picks the change up; adopting now would break the hydration.
        if (records.some(affectsItems) && !this.hydration.hydrating) this.assignItems()
      })
      this.observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['slot'] })
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver ??= new ResizeObserver((entries) => {
          let itemChanged = false
          for (const entry of entries) {
            if (entry.target === this) {
              if (Math.abs(entry.contentRect.width - this.measuredWidth) > 0.5) this.requestMeasure()
              continue
            }
            // An item that renders after it was measured (a link button upgrading, a web font arriving) changes
            // width without the trail resizing: measure again, or a trail measured as fitting overflows. An item
            // hidden behind the ellipsis is not rendered and reads 0, which is not a change.
            const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width
            const measured = this.measuredItemWidths.get(entry.target)
            if (width > 0 && measured !== undefined && Math.abs(width - measured) > 0.5) itemChanged = true
          }
          // Next frame: measuring renders every item, which resized inside this callback is a ResizeObserver loop.
          if (itemChanged) requestAnimationFrame(() => this.requestMeasure())
        })
        this.resizeObserver.observe(this)
      }
    }
  }

  private adoptChildren() {
    this.separatorNodes = this.separatorChildren
    this.assignItems()
  }

  /** The children placed in the `separator` slot. Empty on the server, which has no light DOM to read. */
  private get separatorChildren(): Element[] {
    return isServer ? [] : [...this.children].filter((child) => child.getAttribute('slot') === 'separator')
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.observer?.disconnect()
    this.resizeObserver?.disconnect()
    this.watchedItems = []
  }

  /** The item elements, in order (everything except the separator content). */
  get items(): HTMLElement[] {
    if (isServer) return []
    return [...this.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.getAttribute('slot') !== 'separator')
  }

  /** Gives every item its own slot so each can sit in a list item with its separator, and marks the last as current. */
  private assignItems() {
    const items = this.items
    if (this.manualSlots) {
      this.itemElements = items
      this.requestUpdate()
    } else {
      items.forEach((item, index) => {
        const name = `${ITEM_SLOT}${index}`
        if (item.getAttribute('slot') !== name) item.setAttribute('slot', name)
      })
    }
    if (this.itemCount !== items.length) this.expanded = false
    this.itemCount = items.length
    this.markCurrent(items)
  }

  /**
   * Whether slots are assigned by hand. False only when the shadow root came from declarative shadow DOM (server
   * rendering), which is always in named mode; the trail then falls back to writing `slot` on its items.
   */
  private get manualSlots(): boolean {
    return (this.renderRoot as ShadowRoot | undefined)?.slotAssignment === 'manual'
  }

  private markCurrent(items: HTMLElement[]) {
    if (this.automaticCurrent) {
      this.automaticCurrent.removeAttribute(this.automaticCurrent.localName === LINK_BUTTON_TAG ? 'selected' : 'aria-current')
      this.automaticCurrent = undefined
    }
    const last = items[items.length - 1]
    if (!last) return
    const explicit = items.some((item) => item !== last && (item.hasAttribute('selected') || item.hasAttribute('aria-current')))
    for (const item of items) {
      const isCurrent = !explicit && item === last
      if (isCurrent && !item.hasAttribute('selected') && !item.hasAttribute('aria-current')) this.automaticCurrent = item
      if (item.localName === LINK_BUTTON_TAG) {
        if (isCurrent) item.setAttribute('selected', '')
        else if (item === last && explicit) item.removeAttribute('selected')
      } else if (isCurrent) {
        // modern-web-ignore: aria-attribute-on-other-element documented automatic current page: aria-current must sit on the author's own link (no element-reference or internals equivalent), set only when the author marked none
        item.setAttribute('aria-current', 'page')
      } else if (item === last) {
        item.removeAttribute('aria-current')
      }
    }
  }

  private handleSeparatorChange() {
    this.separatorNodes = this.separatorSlot
      .assignedNodes({ flatten: true })
      .filter((node) => node.nodeType === Node.ELEMENT_NODE || (node.textContent ?? '').trim() !== '')
  }

  override updated(changed: PropertyValues) {
    if (changed.has('maxItems') || changed.has('itemCount') || changed.has('separatorNodes') || this.measuring) this.scheduleMeasure()
  }

  private requestMeasure() {
    if (isServer || !this.isConnected || this.expanded) return
    this.measuring = true
  }

  private scheduleMeasure() {
    if (isServer || this.measureScheduled || this.expanded) return
    this.measureScheduled = true
    void this.updateComplete.then(() => {
      this.measureScheduled = false
      this.measure()
    })
  }

  /**
   * Reads the natural width of every item (all rendered, invisible) and decides what fits on one row, in priority
   * order: the current page always, then the first item, then the middle items closest to the current page.
   * `max-items` caps the count. Runs before paint, so there is no flicker.
   */
  private measure() {
    const list = this.list
    if (!list) return
    const items = [...list.querySelectorAll<HTMLElement>('.c2-breadcrumb-item:not(.c2-breadcrumb-item--ellipsis)')]
    const ellipsis = list.querySelector<HTMLElement>('.c2-breadcrumb-item--ellipsis')
    const available = list.clientWidth + 0.5
    this.measuredWidth = this.getBoundingClientRect().width
    const gap = parseFloat(getComputedStyle(list).columnGap) || 0
    const widths = items.map((item) => item.getBoundingClientRect().width)
    this.watchItems()
    const count = widths.length
    const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, count - 1)
    const maxVisible = this.maxItems > 0 ? this.maxItems : Infinity

    if (count < 2 || (total <= available && count <= maxVisible)) {
      this.collapsed = null
    } else {
      const ellipsisWidth = ellipsis?.getBoundingClientRect().width ?? 0
      // Ellipsis + current page is the floor, even when it overflows.
      let width = ellipsisWidth + gap + widths[count - 1]
      let visible = 1
      let tail = 1
      let showFirst = false
      if (visible < maxVisible && width + gap + widths[0] <= available) {
        showFirst = true
        width += gap + widths[0]
        visible++
      }
      for (let index = count - 2; index >= 1; index--) {
        if (visible >= maxVisible || width + gap + widths[index] > available) break
        width += gap + widths[index]
        tail++
        visible++
      }
      this.collapsed = { showFirst, tail }
    }
    this.measuring = false
  }

  /** Records every item's width as measured and watches it for a change. */
  private watchItems() {
    const items = this.items
    for (const item of this.watchedItems) if (!items.includes(item)) this.resizeObserver?.unobserve(item)
    for (const item of items) {
      this.measuredItemWidths.set(item, item.getBoundingClientRect().width)
      if (!this.watchedItems.includes(item)) this.resizeObserver?.observe(item)
    }
    this.watchedItems = items
  }

  private expand() {
    this.expanded = true
    this.updateComplete.then(() => {
      // Move focus to the first revealed item so keyboard users are not dropped.
      const revealed = this.items[1]
      revealed?.focus()
    })
  }

  private renderSeparator() {
    const custom = this.separatorNodes.length ? this.separatorNodes.map((node) => node.cloneNode(true)) : null
    return html`<span class="c2-breadcrumb-separator" part="separator" aria-hidden="true"
      >${
        custom ??
        html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>`
      }</span
    >`
  }

  private renderItem(index: number, last: boolean) {
    const slot = html`<slot name=${`${ITEM_SLOT}${index}`} ${assignSlot(this.itemElements.slice(index, index + 1))}></slot>`
    return html`<li class="c2-breadcrumb-item" part="item">${slot}${last ? nothing : this.renderSeparator()}</li>`
  }

  private renderEllipsis(hidden: number) {
    return html`<li class="c2-breadcrumb-item c2-breadcrumb-item--ellipsis" part="item">
      <c2-link-button class="c2-breadcrumb-ellipsis" part="ellipsis" aria-label=${this.msg.t('showMore', hidden)} @click=${this.expand}>…</c2-link-button>
      ${this.renderSeparator()}
    </li>`
  }

  override render() {
    const count = this.itemCount
    const indexes = [...Array(count).keys()]
    const all = indexes.map((index) => this.renderItem(index, index === count - 1))
    let content
    if (this.measuring) {
      // Everything, plus an ellipsis to measure, hidden by the `is-measuring` class.
      content = [...all, this.renderEllipsis(0)]
    } else if (this.expanded || !this.collapsed) {
      content = all
    } else {
      const { showFirst, tail } = this.collapsed
      const hidden = count - tail - (showFirst ? 1 : 0)
      content = [
        showFirst ? this.renderItem(0, false) : nothing,
        this.renderEllipsis(hidden),
        ...indexes.slice(count - tail).map((index) => this.renderItem(index, index === count - 1)),
      ]
    }
    return html`
      <nav class="c2-breadcrumb" aria-label=${this.ariaLabel || this.msg.t('label')}>
        <ol class=${classMap({ 'c2-breadcrumb-list': true, 'is-measuring': this.measuring, 'is-expanded': this.expanded })} part="list">
          ${content}
        </ol>
      </nav>
      <slot name="separator" class="c2-breadcrumb-separator-source" ${assignSlot(this.separatorChildren)} @slotchange=${this.handleSeparatorChange}></slot>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-breadcrumb': Breadcrumb
  }
}
