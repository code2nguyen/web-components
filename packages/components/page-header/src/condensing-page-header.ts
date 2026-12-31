import { html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { PageHeader, type PageHeaderEventMap } from './page-header'
import styles from './condensing-page-header.scss?inline'

export interface CondensedChangeEventDetail {
  condensed: boolean
}

/** Events fired by {@link CondensingPageHeader}, keyed for `addEventListener`. */
export interface CondensingPageHeaderEventMap extends PageHeaderEventMap {
  'condensed-change': CustomEvent<CondensedChangeEventDetail>
}

export interface CondensingPageHeader {
  addEventListener: TypedAddEventListener<CondensingPageHeader, CondensingPageHeaderEventMap>
  removeEventListener: TypedRemoveEventListener<CondensingPageHeader, CondensingPageHeaderEventMap>
}

/**
 * A `c2-page-header` that stays in view as the page scrolls. Once the title has scrolled out, a condensed bar stays at
 * `--c2-page-header--sticky-top`, showing the parent link, the title, a copy of the title badges and the primary action
 * itself. Inside a `c2-app-shell` the offset comes from the shell, so the bar sits under its header with no CSS.
 *
 * With `large-title` the title is drawn large (`--c2-page-header__title__large--font-size`, kept below 600px) and
 * collapses into the condensed bar as it scrolls under it: the bar's title is centred, and where CSS scroll-driven
 * animations are supported the large title fades out while the bar fades in with the scroll position (elsewhere the bar
 * fades in once the title has gone). This is the mobile navigation bar: the parent link is the back control and the
 * primary action stays at the end of the bar. The scroll container is the nearest scrolling ancestor.
 *
 * Everything else is `c2-page-header`: the slots, the actions that fold into "More actions" and the variables.
 *
 * ```html
 * <c2-condensing-page-header>
 *   <h1>October supplier run</h1>
 *   <c2-button slot="actions" primary>Approve batch</c2-button>
 * </c2-condensing-page-header>
 * ```
 *
 * @tag c2-condensing-page-header
 * @reads primary on child actions max=1
 * @reads overflow-priority on child actions
 * @reads menu-label on child actions
 *
 * @csspart condensed - The condensed bar, shown once the title has scrolled out.
 * @csspart condensed-parent-link - The back link of the condensed bar, which holds only the chevron. Hide it with `::part(condensed-parent-link) { display: none }`: the condensed bar then has no way back to the parent page.
 * @csspart condensed-parent-icon - The back chevron inside the condensed bar's back link. It is the link's only content: hide `condensed-parent-link` instead, or the link stays as an empty box.
 *
 * @event {CustomEvent<CondensedChangeEventDetail>} condensed-change - The title scrolled out of view or back in. Does not bubble.
 *
 * @cssproperty {pixel} [--c2-page-header--sticky-top=var(--c2-app-shell--sticky-offset, 0px)] - Where the condensed bar stays. Inside a `c2-app-shell` it follows the shell.
 * @cssproperty {number} [--c2-page-header--z-index=5] - Stacking of the page header above the page.
 * @cssproperty {time} [--c2-page-header--transition-duration=180ms]
 * @cssproperty {font-size} [--c2-page-header__title__large--font-size=32px] - The title with `large-title`, at every width.
 * @cssproperty {number} [--c2-page-header__title__collapsed--scale=0.9] - How far a `large-title` title shrinks as it scrolls under the condensed bar.
 * @cssproperty {pixel} [--c2-page-header__condensed--height=48px]
 * @cssproperty {color} [--c2-page-header__condensed--background-color=rgba(255, 255, 255, 0.92)]
 * @cssproperty {backdrop-filter} [--c2-page-header__condensed--backdrop-filter=blur(12px)]
 * @cssproperty {border} [--c2-page-header__condensed--border-bottom=1px solid #e4e4e7]
 * @cssproperty {font-size} [--c2-page-header__condensed__title--font-size=14px]
 */
@customElement('c2-condensing-page-header')
export class CondensingPageHeader extends PageHeader {
  static override styles = [PageHeader.styles, unsafeCSS(styles)]

  /**
   * Draw the title large. It collapses into the condensed bar as it scrolls under it, the bar's title is centred, and
   * the fade follows the scroll position where scroll-driven animations are supported.
   */
  @property({ type: Boolean, reflect: true, attribute: 'large-title' }) largeTitle = false

  @state() private isCondensed = false
  /** `aria-hidden` copies of the title badges for the condensed bar, rebuilt only when the badges change. */
  @state() private suffixCopies: Node[] = []

  @query('.title-line') private titleLine?: HTMLElement
  @query('.primary') private primaryElement?: HTMLElement

  private titleObserver?: IntersectionObserver
  private observedTop = 0
  private scrollRootCache?: Element | null
  // How far below the sticky offset a large title's lower edge is when the header sticks (0 to the bar height).
  private condenseInset = 48
  private hostStart = -1
  private sheet?: CSSStyleSheet
  private geometry = ''

  /** Whether the condensed bar is showing. */
  get condensed(): boolean {
    return this.isCondensed
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.scrollRootCache = undefined
    this.observeTitle()
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.titleObserver?.disconnect()
    this.titleObserver = undefined
  }

  protected override firstUpdated(): void {
    super.firstUpdated()
    if (isServer) return
    // A shell measures its header after both have rendered; pick up its offset once it has.
    requestAnimationFrame(() => requestAnimationFrame(() => this.observeTitle()))
    this.sheet = new CSSStyleSheet()
    const root = this.renderRoot as ShadowRoot
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, this.sheet]
    this.observeTitle()
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed)
    if (changed.has('largeTitle')) {
      this.titleObserver?.disconnect()
      this.titleObserver = undefined
      this.observeTitle()
    }
    if (changed.has('isCondensed')) {
      if (this.isCondensed) this.internals?.states.add('condensed')
      else this.internals?.states.delete('condensed')
    }
    this.syncGeometry()
  }

  protected override handleResize(width: number): void {
    // Any height change moves the point where the header stops sliding up.
    this.syncGeometry()
    this.observeTitle()
    super.handleResize(width)
  }

  // The condensed bar repeats the title and its badges.
  protected override contentChanged(): void {
    this.suffixCopies = (this.groups.get('title-suffix') ?? [])
      .filter((node): node is Element => node instanceof Element)
      .map((node) => {
        const copy = node.cloneNode(true) as Element
        // A copy must not repeat an id the page relies on.
        for (const element of [copy, ...copy.querySelectorAll('[id]')]) element.removeAttribute('id')
        return copy
      })
  }

  /** The sticky offset as the stylesheet resolves it: the page header's own variable, else the enclosing shell's. */
  private get stickyTop(): number {
    const style = getComputedStyle(this)
    const value = style.getPropertyValue('--c2-page-header--sticky-top').trim() || style.getPropertyValue('--c2-app-shell--sticky-offset').trim()
    return Math.round(Number.parseFloat(value) || 0)
  }

  // The line the title must pass to condense, below the sticky offset. A header too short for its title to leave
  // condenses when it sticks (see `syncGeometry`), one pixel past where the title's lower edge comes to rest.
  private get condenseLine(): number {
    return this.stickyTop + (this.largeTitle || this.condenseInset ? this.condenseInset + 1 : 0)
  }

  // The scroll container the header sticks in, across shadow roots (null for the document's own scroller). Found once
  // per connection: walking the ancestors resolves their styles.
  private get scrollRoot(): Element | null {
    if (this.scrollRootCache !== undefined) return this.scrollRootCache
    const up = (node: Element): Element | null => node.assignedSlot ?? node.parentElement ?? ((node.parentNode as ShadowRoot | null)?.host || null)
    let root: Element | null = null
    for (let node = up(this); node && node !== document.documentElement && node !== document.body; node = up(node)) {
      const style = getComputedStyle(node)
      if (/auto|scroll|overlay|hidden/.test(`${style.overflowX} ${style.overflowY}`)) {
        root = node
        break
      }
    }
    return (this.scrollRootCache = root)
  }

  /**
   * Watches the title line against the area below `--c2-page-header--sticky-top`. The offset can change after the
   * observer was made (a `c2-app-shell` measures its header after both have rendered), so it is re-read on every
   * callback and resize, and the observer is rebuilt when it moved.
   */
  private observeTitle() {
    if (isServer || !this.isConnected || !this.titleLine) return
    const top = this.condenseLine
    // The root only changes on reconnection, which starts a new observer.
    if (this.titleObserver && top === this.observedTop) return
    this.titleObserver?.disconnect()
    this.observedTop = top
    this.titleObserver = new IntersectionObserver(
      (entries) => {
        this.syncGeometry()
        if (this.condenseLine !== this.observedTop) return this.observeTitle()
        const entry = entries.filter((entry) => entry.target === this.titleLine).pop()
        // Condensed when the title has left through the top, not when it is still below the fold.
        if (entry) this.setCondensed(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0) + 1)
      },
      { root: this.scrollRoot, rootMargin: `${-top}px 0px 0px 0px`, threshold: [0, 1] },
    )
    this.titleObserver.observe(this.titleLine)
    // The host starts to leave with the first scroll: the offset is read again then, even if the title of a short header
    // never reaches the line observed before the shell had measured its own header.
    this.titleObserver.observe(this)
  }

  private setCondensed(condensed: boolean) {
    if (condensed === this.isCondensed) return
    this.isCondensed = condensed
    this.dispatchEvent(new CustomEvent<CondensedChangeEventDetail>('condensed-change', { detail: { condensed } }))
  }

  /**
   * The host sticks with only its last `--c2-page-header__condensed--height` pixels in view, so it never leaves its
   * containing block; the primary action is shifted (not moved) into the bar, keeping its place, state and focus.
   */
  private syncGeometry() {
    if (!this.sheet) return
    const style = getComputedStyle(this)
    const condensedHeight = Number.parseFloat(style.getPropertyValue('--c2-page-header__condensed--height')) || 48
    const offset = Math.max(0, Math.round(this.offsetHeight - condensedHeight))
    // The title condenses as it leaves, or as the header sticks if that comes first: its lower edge is then `inset`
    // below the sticky offset. A header no taller than its bar never moves, so only a large title condenses there.
    const box = this.titleLine && this.relativeBox(this.titleLine)
    const inset = box && (offset || this.largeTitle) ? Math.min(condensedHeight, Math.max(0, box.top + box.height - offset)) : 0
    // A large title fades over the scroll before that point: its own height, or less when the header is too short to
    // have scrolled that far.
    const line = this.largeTitle ? box : undefined
    const start = line ? this.measureStart(offset) : -1
    const end = line && start >= 0 ? Math.round(start - this.stickyTop + line.top + line.height - inset - 1) : -1
    let geometry = `--_collapse-offset: ${offset}px;`
    // The fade is named only once its range is known, so it never holds the bar hidden.
    if (end > 0) {
      const range = `${end - Math.max(1, Math.min(line!.height, end))}px ${end}px`
      geometry += ` --_fade-range: ${range}; --_fade-title: c2-page-header-title-out; --_fade-bar: c2-page-header-bar-in;`
    }
    const primary = this.primaryElement
    if (primary) {
      const box = this.relativeBox(primary)
      const right = Number.parseFloat(style.getPropertyValue('--c2-page-header--padding-right')) || 24
      const x = Math.round(this.clientWidth - right - box.width - box.left)
      const y = Math.round(this.offsetHeight - condensedHeight + (condensedHeight - box.height) / 2 - box.top)
      // The width also counts before the bar shows: a centred large title leaves room for it while it fades in.
      geometry += ` --_primary-width: ${box.width}px; --_primary-x: ${x}px; --_primary-y: ${y}px;`
    }
    if (geometry !== this.geometry) {
      this.geometry = geometry
      this.sheet.replaceSync(`:host { ${geometry} }`)
    }
    if (inset !== this.condenseInset) {
      this.condenseInset = inset
      this.observeTitle()
    }
  }

  // Where the header starts in its scroll container's content, the origin of the fade's scroll range. While it is
  // stuck its box is not in its own place, so the last measure is kept.
  private measureStart(offset: number): number {
    const root = this.scrollRoot
    const scrolled = root ? root.scrollTop : window.scrollY
    const top = this.getBoundingClientRect().top - (root ? root.getBoundingClientRect().top + root.clientTop : 0)
    if (scrolled <= 0 || Math.abs(top - (this.stickyTop - offset)) >= 1) this.hostStart = Math.round(top + scrolled)
    return this.hostStart
  }

  /** The element's layout box relative to the host, ignoring any transform on it. */
  private relativeBox(element: HTMLElement) {
    let left = 0
    let top = 0
    let node: HTMLElement | null = element
    while (node && node !== this) {
      left += node.offsetLeft
      top += node.offsetTop
      node = node.offsetParent as HTMLElement | null
    }
    return { left, top, width: element.offsetWidth, height: element.offsetHeight }
  }

  protected override renderAfter() {
    if (!this.collected) return html`<div class="condensed-bar" part="condensed"></div>`
    const title = (this.groups.get('') ?? [])
      .map((node) => node.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    return html`<div class="condensed-bar" part="condensed" ?inert=${!this.isCondensed}>
      ${this.renderBack()}
      <span class="condensed-center"
        ><span class="condensed-title" aria-hidden="true">${title}</span> <span class="condensed-suffix" aria-hidden="true">${this.suffixCopies}</span></span
      >
    </div>`
  }

  private renderBack() {
    const link = this.parentLink
    if (!link) return nothing
    const name = this.msg.t('backTo', link.label)
    return html`<a class="parent-link back" part="condensed-parent-link" href=${link.href} aria-label=${name} title=${name}
      >${this.renderBackIcon('condensed-parent-icon')}</a
    >`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-condensing-page-header': CondensingPageHeader
  }
}
