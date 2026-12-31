import { LitElement, html, nothing, svg, unsafeCSS, isServer, type CSSResultGroup, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { property, assignSlot } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type { MenuSelectEventDetail } from '@c2n/menu'
import '@c2n/menu'
import '@c2n/menu/menu-item.js'
import { pageHeaderMessages } from './messages.js'
import styles from './page-header.scss?inline'

export interface OverflowChangeEventDetail {
  /** The actions now in "More actions", in the order they appear there. */
  folded: Element[]
}

/** Events fired by {@link PageHeader}, keyed for `addEventListener`. */
export interface PageHeaderEventMap {
  'overflow-change': CustomEvent<OverflowChangeEventDetail>
}

export interface PageHeader {
  addEventListener: TypedAddEventListener<PageHeader, PageHeaderEventMap>
  removeEventListener: TypedRemoveEventListener<PageHeader, PageHeaderEventMap>
}

/** Below this width of its own the page header stacks: parent link instead of the breadcrumb, actions on their own row. */
const NARROW_MAX = 600

const NAMED_SLOTS = ['breadcrumb', 'parent', 'leading', 'title-suffix', 'description', 'meta', 'actions', 'navigation', 'toolbar'] as const
type NamedSlot = (typeof NAMED_SLOTS)[number]

const BACK = svg`<path d="m15 18-6-6 6-6" />`
const MORE = svg`<circle cx="5" cy="12" r="1.25" /><circle cx="12" cy="12" r="1.25" /><circle cx="19" cy="12" r="1.25" />`

type Action = HTMLElement & { disabled?: boolean; href?: string; target?: string; type?: string; form?: HTMLFormElement | null; label?: string }

/** Actions whose activation a menu row can reproduce: a link navigates, a button clicks or submits. */
function isFoldable(element: Element): boolean {
  const tag = element.localName
  if (tag === 'a') return element.hasAttribute('href')
  // Not a `c2-hold-button`: a menu row would run its action without the hold that guards it.
  return tag === 'button' || tag === 'c2-button' || tag === 'c2-progress-button' || tag === 'c2-icon-button' || tag === 'c2-link-button'
}

function isDisabled(action: Action): boolean {
  return action.disabled === true || action.hasAttribute('disabled') || action.getAttribute('aria-disabled') === 'true'
}

/** The value of a row of More actions that is drawn as a link. */
const LINK_ROW = 'link'

/** Where a link action goes; `undefined` for an action that is not a link. */
function linkHref(action: Action): string | undefined {
  if (action.localName !== 'a' && action.localName !== 'c2-link-button') return undefined
  return action.href || action.getAttribute('href') || undefined
}

/**
 * Activates a folded action as a click on it would: the native control inside a component (so a `c2-link-button`
 * navigates and a `c2-button` submits with its name and value), otherwise the element itself.
 */
function activate(action: Action): void {
  const inner = action.shadowRoot?.querySelector<HTMLElement>('button, a[href]')
  ;(inner ?? action).click()
}

/** The text a folded action is known by in "More actions". */
function actionLabel(action: Action): string {
  return (
    action.getAttribute('menu-label') ||
    (typeof action.label === 'string' && action.label) ||
    action.getAttribute('aria-label') ||
    (action.textContent ?? '').replace(/\s+/g, ' ').trim()
  )
}

/** Folding order: actions without `overflow-priority` first (last in the row first), then by ascending priority. */
function foldOrder(actions: Action[]): Action[] {
  const priority = (action: Action) => {
    const value = Number.parseFloat(action.getAttribute('overflow-priority') ?? '')
    return Number.isFinite(value) ? value : -Infinity
  }
  return actions
    .map((action, index) => ({ action, index }))
    .sort((a, b) => priority(a.action) - priority(b.action) || b.index - a.index)
    .map(({ action }) => action)
}

/**
 * The top of a page: where you are (a breadcrumb, or a parent link on narrow widths), what this is (your heading, a
 * leading visual, status badges, a description, metadata), what you can do (page actions) and where you can go next
 * (tabs), with an optional toolbar for search and filters. Write the heading yourself — usually an `<h1>` — in the
 * default slot; the page header styles it and never decides its level.
 *
 * The layout follows its **own width**: below 600px the parent link replaces the breadcrumb, the leading visual hides
 * and the actions take their own row. The parent link is the `parent` slot, or is derived from the second-to-last item
 * of a slotted `c2-breadcrumb`.
 *
 * Actions that do not fit fold into a "More actions" menu, those without `overflow-priority` first (from the end of the
 * row), then by ascending priority. The action marked `primary` never folds and is drawn last. Only actions a menu row
 * can reproduce fold: `c2-button`, `c2-progress-button`, `c2-icon-button`, `c2-link-button`, `<button>` and `<a href>` (a folded link stays a
 * link, a folded submit button submits its form); anything else, such as a `c2-split-button`, always stays. A page
 * header rendered on the server cannot fold (its declarative shadow root cannot assign slots by hand), so its actions
 * wrap instead.
 *
 * To keep the title and the primary action in view while the page scrolls, use `c2-condensing-page-header`.
 *
 * @tag c2-page-header
 * @reads primary on child actions max=1
 * @reads overflow-priority on child actions
 * @reads menu-label on child actions
 *
 * @slot breadcrumb - Where the page sits: usually a `c2-breadcrumb`. Hidden below 600px.
 * @slot parent - A link to the parent page, shown below 600px instead of the breadcrumb. Without it, the link is derived from the breadcrumb.
 * @slot leading - A visual before the title: an icon, an avatar, a logo. Hidden below 600px.
 * @slot - The page title: your heading element, usually an `<h1>`.
 * @slot title-suffix - Status after the title, such as `c2-badge`s.
 * @slot description - A sentence under the title.
 * @slot meta - Facts about the page: a `c2-description-list`, dates, owners.
 * @slot actions - Page actions and tools, such as a `c2-search-field`. Mark the main one `primary`; set `overflow-priority` on the others to choose which fold first.
 * @slot navigation - Tabs below the title, usually links with `aria-current="page"` on the current one.
 * @slot toolbar - A row of search and filters at the bottom of the header.
 *
 * @csspart base - The `<header>` element containing every region.
 * @csspart context - Container wrapping the `breadcrumb` slot; hidden below 600px.
 * @csspart parent - Container wrapping the `parent` slot, whose fallback is the link derived from the breadcrumb; shown below 600px.
 * @csspart parent-link - The link to the parent page derived from the breadcrumb, shown below 600px.
 * @csspart parent-icon - The back chevron of the derived parent link. Hide it with `::part(parent-icon) { display: none }`.
 * @csspart title-row - The row containing the title area and the actions.
 * @csspart leading - Box wrapping the `leading` slot; it sizes the slotted visual.
 * @csspart actions - Container wrapping the `actions` slot, the More actions button and the primary action.
 * @csspart more-actions - The "More actions" button.
 * @csspart navigation - Container wrapping the `navigation` slot.
 * @csspart toolbar - Container wrapping the `toolbar` slot.
 *
 * @event {CustomEvent<OverflowChangeEventDetail>} overflow-change - The set of actions folded into "More actions" changed. Does not bubble.
 *
 * @cssproperty {padding} [--c2-page-header--padding-top=20px]
 * @cssproperty {padding} [--c2-page-header--padding-right=24px]
 * @cssproperty {padding} [--c2-page-header--padding-bottom=16px]
 * @cssproperty {padding} [--c2-page-header--padding-left=24px]
 * @cssproperty {pixel} [--c2-page-header--gap=12px] - Space between the rows.
 * @cssproperty {color} [--c2-page-header--background-color=transparent]
 * @cssproperty {color} --c2-page-header--color
 * @cssproperty {border} [--c2-page-header--border-bottom=none]
 * @cssproperty {font-size} [--c2-page-header__title--font-size=24px]
 * @cssproperty {font-weight} [--c2-page-header__title--font-weight=600]
 * @cssproperty {line-height} [--c2-page-header__title--line-height=1.25]
 * @cssproperty {number} [--c2-page-header__title--line-clamp=2]
 * @cssproperty {color} [--c2-page-header__title--color=#18181b]
 * @cssproperty {pixel} [--c2-page-header__title--min-width=240px] - Room kept for the title before actions fold.
 * @cssproperty {font-size} [--c2-page-header__title__narrow--font-size=20px]
 * @cssproperty {pixel} [--c2-page-header__leading--size=40px] - Width and height of the leading element before the title, such as an avatar or icon.
 * @cssproperty {color} [--c2-page-header__description--color=#52525b]
 * @cssproperty {font-size} [--c2-page-header__description--font-size=14px]
 * @cssproperty {color} [--c2-page-header__meta--color=#71717a]
 * @cssproperty {font-size} [--c2-page-header__meta--font-size=12px]
 * @cssproperty {pixel} [--c2-page-header__meta--gap=4px 16px]
 * @cssproperty {pixel} [--c2-page-header__actions--gap=8px]
 * @cssproperty {color} [--c2-page-header__link--color=rgb(2, 101, 220)] - The parent link.
 * @cssproperty {font-size} [--c2-page-header__link--font-size=14px]
 * @cssproperty {pixel} [--c2-page-header__more--size=36px] - Width and height of the more button.
 * @cssproperty {border-radius} [--c2-page-header__more--border-radius=8px]
 * @cssproperty {border} [--c2-page-header__more--border=1px solid #bcbcc6]
 * @cssproperty {color} [--c2-page-header__more--background-color=#ffffff]
 * @cssproperty {color} [--c2-page-header__more--color=#18181b]
 * @cssproperty {color} [--c2-page-header__more__hover--background-color=#f4f4f5]
 * @cssproperty {outline} [--c2-page-header__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-page-header__navigation--margin-top=4px]
 *
 * @internalcomponent c2-menu
 */
@customElement('c2-page-header')
export class PageHeader extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  // Slots pick their children by hand, so a folded action can be left out without writing `slot` on it (an attribute
  // the server never rendered, which React reports as a hydration mismatch).
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' }

  /** Overrides the target of the parent link derived from the breadcrumb. */
  @property({ attribute: 'parent-href' }) parentHref = ''

  /** Overrides the text of the parent link derived from the breadcrumb. */
  @property({ attribute: 'parent-label' }) parentLabel = ''

  /** Accessible name of the "More actions" button. Empty: "More actions" in the page language. */
  @property({ attribute: 'more-actions-label' }) moreActionsLabel = ''

  /**
   * The light-DOM children by the slot they asked for, `''` for the title.
   * @internal
   */
  @state() protected groups = new Map<string, (Element | Text)[]>()
  @state() private folded: Action[] = []
  @state() private narrow = false
  /** @internal */
  @state() protected parentLink: { href: string; label: string } | null = null
  /**
   * False for the first render, on the server and in the browser alike: a server renderer cannot see the light DOM, so
   * the first render shows every part and no derived content, which is also what hydration expects to find.
   * @internal
   */
  @state() protected collected = false

  @query('.title-row') private titleRow?: HTMLElement
  @query('.actions') private actionsElement?: HTMLElement
  @query('.more') private moreElement?: HTMLElement

  /** @internal */
  protected readonly internals = isServer ? undefined : this.attachInternals()
  /** @internal */
  protected readonly msg = new LocalizeController(this, pageHeaderMessages)

  private mutationObserver?: MutationObserver
  private breadcrumbObserver?: MutationObserver
  private resizeObserver?: ResizeObserver
  private measuredWidth = -1
  private foldScheduled = false
  private actionObserver?: ResizeObserver
  private actionWidths = new WeakMap<Element, number>()

  /** The actions currently folded into "More actions". */
  get foldedActions(): Element[] {
    return [...this.folded]
  }

  /** False only when the shadow root came from declarative shadow DOM (server rendering), which is always in named mode. */
  private get manualSlots(): boolean {
    return (this.renderRoot as ShadowRoot | undefined)?.slotAssignment === 'manual'
  }

  private get actions(): Action[] {
    return (this.groups.get('actions') ?? []).filter((node): node is Action => node instanceof HTMLElement)
  }

  private get primary(): Action | undefined {
    return this.actions.find((action) => action.hasAttribute('primary'))
  }

  override connectedCallback(): void {
    super.connectedCallback()
    if (isServer) return
    this.collectChildren()
    this.mutationObserver ??= new MutationObserver((records) => {
      const own = (record: MutationRecord) => (record.type === 'childList' ? record.target === this : (record.target as Node).parentNode === this)
      if (records.some(own)) this.collectChildren()
      else this.contentChanged()
    })
    this.mutationObserver.observe(this, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['slot', 'primary', 'overflow-priority', 'hidden'],
    })
    this.resizeObserver ??= new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1]
      const width = entry.contentBoxSize?.[0]?.inlineSize ?? entry.contentRect.width
      // In the next frame: changing the layout inside the callback is a ResizeObserver loop, which WebKit reports as an
      // uncaught error.
      requestAnimationFrame(() => this.handleResize(width))
    })
    this.resizeObserver.observe(this)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.mutationObserver?.disconnect()
    this.breadcrumbObserver?.disconnect()
    this.resizeObserver?.disconnect()
    this.actionObserver?.disconnect()
  }

  protected override firstUpdated(): void {
    if (isServer) return
    this.collected = true
  }

  /** Groups the light-DOM children by the slot they asked for; each slot is then assigned its group by hand. */
  private collectChildren() {
    const groups = new Map<string, (Element | Text)[]>()
    for (const node of this.childNodes) {
      let name = ''
      if (node instanceof Element) name = node.getAttribute('slot') ?? ''
      else if (!(node instanceof Text) || !(node.textContent ?? '').trim()) continue
      if (name && !NAMED_SLOTS.includes(name as NamedSlot)) continue
      groups.set(name, [...(groups.get(name) ?? []), node as Element | Text])
    }
    this.groups = groups
    this.folded = this.folded.filter((action) => this.actions.includes(action))
    this.observeBreadcrumb()
    this.observeActions()
    this.deriveParent()
    this.contentChanged()
    this.scheduleFold()
  }

  /**
   * The slotted children, or the text inside them, changed.
   * @internal
   */
  protected contentChanged(): void {}

  /**
   * The host changed size, in the frame after.
   * @internal
   */
  protected handleResize(width: number): void {
    if (Math.abs(width - this.measuredWidth) < 0.5) return
    this.measuredWidth = width
    this.narrow = width < NARROW_MAX
    this.scheduleFold()
  }

  /**
   * Re-folds when an action's own width changes: a `c2-button` measured before its module loaded is a line of plain
   * text, and a label can change. An action leaving the row (folded, so unassigned) reports 0 and is ignored, so
   * folding does not trigger itself.
   */
  private observeActions() {
    this.actionObserver ??= new ResizeObserver((entries) => {
      let changed = false
      for (const entry of entries) {
        const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width
        if (width <= 0) continue
        if (Math.abs((this.actionWidths.get(entry.target) ?? -1) - width) > 0.5) changed = true
        this.actionWidths.set(entry.target, width)
      }
      if (changed) requestAnimationFrame(() => this.scheduleFold())
    })
    this.actionObserver.disconnect()
    for (const action of this.actions) this.actionObserver.observe(action)
  }

  /** The parent link: the breadcrumb's second-to-last item, overridden by `parent-href` / `parent-label`. */
  private deriveParent() {
    const breadcrumb = (this.groups.get('breadcrumb') ?? []).find((node): node is Element => node instanceof Element && node.localName === 'c2-breadcrumb')
    const items = breadcrumb ? [...breadcrumb.children].filter((child) => child.getAttribute('slot') !== 'separator') : []
    const item = items.length >= 2 ? (items[items.length - 2] as Action) : undefined
    const href = this.parentHref || item?.href || item?.getAttribute('href') || ''
    const label = this.parentLabel || (item?.textContent ?? '').replace(/\s+/g, ' ').trim()
    this.parentLink = href && label ? { href, label } : null
  }

  private observeBreadcrumb() {
    this.breadcrumbObserver?.disconnect()
    const breadcrumb = (this.groups.get('breadcrumb') ?? []).find((node): node is Element => node instanceof Element)
    if (!breadcrumb) return
    this.breadcrumbObserver ??= new MutationObserver(() => this.deriveParent())
    this.breadcrumbObserver.observe(breadcrumb, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['href'] })
  }

  private scheduleFold() {
    if (isServer || this.foldScheduled || !this.manualSlots) return
    this.foldScheduled = true
    // Unfold everything, let it render, then measure and fold what does not fit; both happen before paint.
    const previous = this.folded
    this.folded = []
    void this.updateComplete.then(() => {
      this.foldScheduled = false
      this.fold(previous)
    })
  }

  private fold(previous: Action[]) {
    const row = this.titleRow
    const actionsElement = this.actionsElement
    if (!row || !actionsElement) return
    const style = getComputedStyle(this)
    const gap = Number.parseFloat(getComputedStyle(actionsElement).columnGap) || 0
    const minTitle = Number.parseFloat(style.getPropertyValue('--c2-page-header__title--min-width')) || 240
    const rowGap = Number.parseFloat(getComputedStyle(row).columnGap) || 0
    const available = this.narrow ? row.clientWidth : row.clientWidth - minTitle - rowGap
    const visible = this.actions.filter((action) => !action.hidden)
    const width = (action: Element) => action.getBoundingClientRect().width
    const moreWidth = this.moreElement ? this.moreElement.getBoundingClientRect().width || 36 : 36
    let total = visible.reduce((sum, action) => sum + width(action), 0) + gap * Math.max(0, visible.length - 1)
    const folded: Action[] = []
    if (total > available + 0.5) {
      total += moreWidth + gap
      for (const action of foldOrder(visible.filter((action) => action !== this.primary && isFoldable(action)))) {
        if (total <= available + 0.5) break
        folded.push(action)
        total -= width(action) + gap
      }
    }
    // The menu lists them in row order.
    const ordered = visible.filter((action) => folded.includes(action))
    this.folded = ordered
    if (ordered.length !== previous.length || ordered.some((action, index) => action !== previous[index])) {
      this.dispatchEvent(new CustomEvent<OverflowChangeEventDetail>('overflow-change', { detail: { folded: [...ordered] } }))
    }
  }

  private handleMenuSelect(event: CustomEvent<MenuSelectEventDetail>) {
    // The menu is an implementation detail: its event must not reach the page as if it came from the header.
    event.stopPropagation()
    // A row drawn as a link has no index: `handleLinkRowClick` follows the folded link in its place. The row decides, not
    // the action, whose `href` may have changed since.
    if (event.detail.value === LINK_ROW) return
    const action = this.folded[Number(event.detail.value)]
    if (action && !isDisabled(action)) activate(action)
  }

  /**
   * A plain click (or Enter) on a link row clicks the folded link itself, so its listeners, a client-side router and its
   * `target` or `download` work as when it is in the row. A click with a modifier key keeps the row's own link, which
   * the browser opens in a new tab or window.
   */
  private handleLinkRowClick(event: MouseEvent, action: Action) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    event.stopPropagation()
    if (!isDisabled(action)) activate(action)
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('parentHref') || changed.has('parentLabel')) this.deriveParent()
  }

  protected override updated(_changed: PropertyValues): void {
    const internals = this.internals
    if (internals) {
      const states: Record<string, boolean> = { narrow: this.narrow, 'has-folded': this.folded.length > 0 }
      for (const [name, on] of Object.entries(states)) {
        if (on) internals.states.add(name)
        else internals.states.delete(name)
      }
    }
  }

  private renderSlot(name: NamedSlot | '', nodes?: (Element | Text)[], fallback: unknown = nothing) {
    const assigned = nodes ?? this.groups.get(name) ?? []
    return this.manualSlots
      ? html`<slot name=${name || nothing} ${assignSlot(assigned)}>${fallback}</slot>`
      : html`<slot name=${name || nothing}>${fallback}</slot>`
  }

  private renderParentLink() {
    const link = this.parentLink
    if (!link || !this.collected) return nothing
    return html`<a class="parent-link" part="parent-link" href=${link.href} aria-label=${this.msg.t('backTo', link.label)}
      >${this.renderBackIcon()}<span>${link.label}</span></a
    >`
  }

  /** @internal */
  protected renderBackIcon(part = 'parent-icon') {
    return html`<svg
      part=${part}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      ${BACK}
    </svg>`
  }

  private renderMore() {
    const folded = this.folded
    return html`<c2-menu class="more-menu" @menu-select=${this.handleMenuSelect}>
      <button
        slot="trigger"
        class="more"
        part="more-actions"
        type="button"
        ?hidden=${folded.length === 0}
        aria-label=${this.moreActionsLabel || this.msg.t('moreActions')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${MORE}</svg>
      </button>
      ${folded.map((action, index) => {
        const href = linkHref(action)
        return html`<c2-menu-item
          value=${href === undefined ? String(index) : LINK_ROW}
          ?disabled=${isDisabled(action)}
          href=${href ?? nothing}
          target=${action.target || nothing}
          @click=${href === undefined ? nothing : (event: MouseEvent) => this.handleLinkRowClick(event, action)}
          >${actionLabel(action)}</c2-menu-item
        >`
      })}
    </c2-menu>`
  }

  /**
   * Drawn inside the header, after its last row.
   * @internal
   */
  protected renderAfter(): unknown {
    return nothing
  }

  override render() {
    const manual = this.manualSlots
    const primary = this.primary
    const rowActions = manual ? this.actions.filter((action) => action !== primary && !this.folded.includes(action)) : undefined
    const has = (name: NamedSlot | '') => !this.collected || (this.groups.get(name)?.length ?? 0) > 0
    return html`
      <header
        class=${classMap({
          'c2-page-header': true,
          narrow: this.narrow,
          'has-parent': this.collected && ((this.groups.get('parent')?.length ?? 0) > 0 || this.parentLink !== null),
          'has-leading': has('leading'),
          'has-navigation': has('navigation'),
          'has-toolbar': has('toolbar'),
        })}
        part="base"
      >
        <div class="context" part="context" ?hidden=${!has('breadcrumb')}>${this.renderSlot('breadcrumb')}</div>
        <div class="parent" part="parent">${this.renderSlot('parent')}${(this.groups.get('parent')?.length ?? 0) > 0 ? nothing : this.renderParentLink()}</div>
        <div class="title-row" part="title-row">
          <div class="title-area">
            <div class="title-line">
              <div class="leading" part="leading" ?hidden=${!has('leading')}>${this.renderSlot('leading')}</div>
              <div class="heading">${this.renderSlot('')}</div>
              <div class="suffix" ?hidden=${!has('title-suffix')}>${this.renderSlot('title-suffix')}</div>
            </div>
            <div class="description" ?hidden=${!has('description')}>${this.renderSlot('description')}</div>
            <div class="meta" ?hidden=${!has('meta')}>${this.renderSlot('meta')}</div>
          </div>
          <div class="actions" part="actions" ?hidden=${!has('actions')}>
            <span class="row-actions">${this.renderSlot('actions', rowActions)}</span>
            ${manual ? this.renderMore() : nothing}
            ${manual && primary ? html`<span class="primary"><slot name="primary-action" ${assignSlot([primary])}></slot></span>` : nothing}
          </div>
        </div>
        <div class="navigation" part="navigation" ?hidden=${!has('navigation')}>${this.renderSlot('navigation')}</div>
        <div class="toolbar" part="toolbar" ?hidden=${!has('toolbar')}>${this.renderSlot('toolbar')}</div>
        ${this.renderAfter()}
      </header>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-page-header': PageHeader
  }
}
