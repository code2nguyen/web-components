import { html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { arrayPropertyConverter, property, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { isComposingKey } from '@c2n/core/dom-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { SlotCopies } from '@c2n/core/controllers/slot-copies.js'
import '@c2n/overlay'
import { SearchField, type SearchFieldEventMap, type SearchFieldPopup } from './search-field.js'
import { recentSearchFieldMessages } from './recent-messages.js'
import styles from './recent-search-field.scss?inline'

export interface RecentSearchFieldChangeDetail {
  /** The new list of recent searches, most recent first. */
  recent: string[]
}

/** Events fired by {@link RecentSearchField}, keyed for `addEventListener`. */
export interface RecentSearchFieldEventMap extends SearchFieldEventMap {
  'recent-change': CustomEvent<RecentSearchFieldChangeDetail>
}

export interface RecentSearchField {
  addEventListener: TypedAddEventListener<RecentSearchField, RecentSearchFieldEventMap>
  removeEventListener: TypedRemoveEventListener<RecentSearchField, RecentSearchFieldEventMap>
}

const STORAGE_PREFIX = 'c2n-search-history:'

/**
 * A `c2-search-field` that offers the recent searches under it while it has focus: all of them while it is empty, those
 * containing the query while typing. Arrow keys move through them and Enter (or a click) runs one: `search` then fires
 * with the trigger `recent`. Escape closes the list before it does anything to the query.
 *
 * Give the list yourself through `recent`, recording each `search` whose `trigger` is `submit` or `recent`, or set
 * `history-key` and the field records the searches committed with Enter or picked from the list, keeps the latest
 * `recent-limit` and persists them in `localStorage`. The panel's Clear button empties the list; both ways fire
 * `recent-change`.
 *
 * Everything else is `c2-search-field`: the debounced `search`, `shortcut`, `loading`, the icons and the variables. While
 * the list is open the host also has `:state(expanded)`.
 *
 * ```html
 * <c2-recent-search-field placeholder="Search issues" history-key="issues"></c2-recent-search-field>
 * ```
 *
 * @tag c2-recent-search-field
 *
 * @slot recent-icon - Replaces the clock shown before each recent search. Drawn as a copy in each row (a page-level SVG symbol it uses comes along): style it with inline styles, attributes or inherited custom properties; page class rules, listeners and properties set on the slotted element do not reach the copies.
 *
 * @csspart recent-icon - The icon before each recent search (the clock, or the copy of the `recent-icon` slot). Hide it with `::part(recent-icon) { display: none }`.
 * @csspart clear-recent-button - The Clear button in the header of the recent searches. Hide it with `::part(clear-recent-button) { display: none }`.
 *
 * @event {CustomEvent<SearchFieldSearchDetail>} search - The query to run: after the debounce while typing, at once on Enter or on a recent search, and with an empty value when cleared. Does not bubble; listen on the element.
 * @event {CustomEvent<RecentSearchFieldChangeDetail>} recent-change - Fired when the field changed `recent` itself: a search recorded under `history-key`, or the Clear button. Does not bubble.
 *
 * @cssproperty {color} [--c2-search-field__panel--background=#ffffff]
 * @cssproperty {border} [--c2-search-field__panel--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-search-field__panel--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-search-field__panel--box-shadow=0 12px 32px rgba(24, 24, 27, 0.14)]
 * @cssproperty {pixel} [--c2-search-field__panel--max-height=320px]
 * @cssproperty {padding} [--c2-search-field__panel--padding=4px]
 * @cssproperty {pixel} [--c2-search-field__panel--offset=6px] - Gap between the field and the panel.
 *
 * @cssproperty {padding} [--c2-search-field__header--padding=6px 8px]
 * @cssproperty {color} [--c2-search-field__header--color=#71717a]
 * @cssproperty {font-size} [--c2-search-field__header--font-size=12px]
 * @cssproperty {font-weight} [--c2-search-field__header--font-weight=500]
 * @cssproperty {color} [--c2-search-field__header-action--color=rgb(2, 101, 220)]
 * @cssproperty {outline} [--c2-search-field__header-action__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Keyboard focus ring of the Clear button.
 *
 * @cssproperty {pixel} [--c2-search-field__option--min-height=32px]
 * @cssproperty {padding} [--c2-search-field__option--padding=6px 8px]
 * @cssproperty {pixel} [--c2-search-field__option--gap=8px]
 * @cssproperty {border-radius} [--c2-search-field__option--border-radius=4px]
 * @cssproperty {color} [--c2-search-field__option--color=#18181b]
 * @cssproperty {color} [--c2-search-field__option__active--background=#f4f4f5]
 * @cssproperty {color} [--c2-search-field__option-icon--color=#71717a]
 * @cssproperty {font-weight} [--c2-search-field__highlight--font-weight=600]
 */
@customElement('c2-recent-search-field')
export class RecentSearchField extends SearchField {
  static override styles = [SearchField.styles, unsafeCSS(styles)]

  private readonly recentMsg = new LocalizeController(this, recentSearchFieldMessages)
  /** A slotted node shows in one slot only: the rows each draw a copy of the author's icon. */
  private readonly recentIcon = new SlotCopies(this, 'recent-icon')
  /** The server does not know the stored history: the first render draws what it drew, and the history follows. */
  private readonly hydration = new SlotReplayController(this, () => this.loadHistory())

  /** Recent searches, most recent first. As an attribute, separated by semicolons or a JSON array. */
  @property({ attribute: 'recent', converter: arrayPropertyConverter }) recent: string[] = []

  /** When set, the field records committed searches into `recent` itself and keeps them in `localStorage` under this key. */
  @property({ attribute: 'history-key' }) historyKey = ''

  /** Most recent searches shown, and kept under `history-key`. */
  @property({ type: Number, attribute: 'recent-limit' }) recentLimit = 5

  /** Heading of the recent-searches panel. Defaults to "Recent searches" in the nearest `lang` (English, or a language the app adds). */
  @property({ attribute: 'recent-label' }) recentLabel = ''

  @state() private dismissed = false
  @state() private activeIndex = -1

  @query('.field') private readonly box?: HTMLElement | null

  override connectedCallback() {
    super.connectedCallback()
    if (!isServer && !this.hydration.hydrating) this.loadHistory()
  }

  override clear(): void {
    this.activeIndex = -1
    super.clear()
  }

  /** Empties the recent searches (and the stored history under `history-key`), firing `recent-change`. */
  clearRecent(): void {
    this.updateRecent([])
  }

  /** The recent searches the panel shows for the current query. */
  private get recentMatches(): string[] {
    const query = this.value.trim().toLocaleLowerCase()
    const recent = Array.isArray(this.recent) ? this.recent : []
    const filtered = query ? recent.filter((item) => item.toLocaleLowerCase().includes(query) && item.toLocaleLowerCase() !== query) : recent
    return filtered.slice(0, Math.max(0, this.recentLimit))
  }

  private get open() {
    return this.focused && !this.dismissed && !this.effectiveDisabled && this.recentMatches.length > 0
  }

  private get hasRecent() {
    return this.recentMatches.length > 0 || !!this.historyKey || this.recent.length > 0
  }

  /** @internal */
  protected override get popup(): SearchFieldPopup | undefined {
    if (!this.hasRecent) return undefined
    const open = this.open
    return { id: 'recent-list', open, activeId: open && this.activeIndex >= 0 ? `recent-${this.activeIndex}` : undefined }
  }

  private get storageKey() {
    return this.historyKey ? `${STORAGE_PREFIX}${this.historyKey}` : ''
  }

  /**
   * Reads the stored history into `recent`. On connection a key with nothing stored keeps the authored `recent` as a
   * seed; after a key change it starts empty, so one key's searches never leak into another's history.
   */
  private loadHistory(keyChanged = false) {
    if (!this.storageKey) return
    let stored: unknown = null
    try {
      stored = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null')
    } catch {
      // Storage unavailable (private mode, sandboxed frame) or a corrupted entry: treat it as nothing stored.
    }
    if (Array.isArray(stored)) this.recent = stored.filter((item): item is string => typeof item === 'string')
    else if (keyChanged) this.recent = []
    this.activeIndex = -1
  }

  private updateRecent(recent: string[]) {
    this.recent = recent
    this.activeIndex = -1
    if (this.storageKey) {
      try {
        if (recent.length) localStorage.setItem(this.storageKey, JSON.stringify(recent))
        else localStorage.removeItem(this.storageKey)
      } catch {
        // The list still updates for this page.
      }
    }
    this.dispatchEvent(new CustomEvent<RecentSearchFieldChangeDetail>('recent-change', { detail: { recent: [...recent] } }))
  }

  private record(query: string) {
    const value = query.trim()
    if (!this.historyKey || !value) return
    const recent = [value, ...this.recent.filter((item) => item !== value)].slice(0, Math.max(1, this.recentLimit))
    this.updateRecent(recent)
  }

  private pick(item: string) {
    this.setQuery(item)
    this.dismissed = true
    this.activeIndex = -1
    this.emitEdit()
    this.emitSearch('recent', true)
    this.record(item)
  }

  /** @internal */
  protected override handleInput(event: Event) {
    this.dismissed = false
    this.activeIndex = -1
    super.handleInput(event)
  }

  /** @internal */
  protected override handleKeydown(event: KeyboardEvent) {
    if (isComposingKey(event)) return
    const matches = this.recentMatches
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!matches.length) return
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const active = this.open ? this.activeIndex : -1
      this.dismissed = false
      this.activeIndex = active < 0 ? (step > 0 ? 0 : matches.length - 1) : (active + step + matches.length) % matches.length
      return
    }
    if (event.key === 'Enter') {
      const active = this.open && this.activeIndex >= 0 ? matches[this.activeIndex] : undefined
      if (active !== undefined) {
        event.preventDefault()
        this.pick(active)
        return
      }
      this.dismissed = true
      this.activeIndex = -1
      super.handleKeydown(event)
      this.record(this.value)
      return
    }
    if (event.key === 'Escape' && this.open) {
      // Closing the panel is all this Escape does: a dialog or find bar around the field must not close with it.
      event.preventDefault()
      event.stopPropagation()
      this.dismissed = true
      this.activeIndex = -1
      return
    }
    super.handleKeydown(event)
  }

  /** @internal */
  protected override handleFocusin() {
    super.handleFocusin()
    this.dismissed = false
  }

  /** Moving between the input and the panel's Clear button keeps the panel open. @internal */
  protected override handleFocusout(event: FocusEvent) {
    super.handleFocusout(event)
    if (!this.focused) this.activeIndex = -1
  }

  private handlePanelKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    // Focusing the input runs handleFocusin, which reopens the panel: dismiss after it.
    this.input?.focus()
    this.dismissed = true
  }

  private handleClearRecentClick() {
    this.clearRecent()
    this.input?.focus()
  }

  protected override willUpdate(changed: PropertyValues) {
    if (changed.has('historyKey') && changed.get('historyKey') !== undefined) this.loadHistory(true)
    super.willUpdate(changed)
  }

  protected override updated(changed: PropertyValues) {
    super.updated(changed)
    if (this.open) this.internals.states.add('expanded')
    else this.internals.states.delete('expanded')
    if (changed.has('activeIndex') && this.activeIndex >= 0) {
      this.renderRoot.querySelector(`#recent-${this.activeIndex}`)?.scrollIntoView({ block: 'nearest' })
    }
  }

  private renderHighlighted(text: string) {
    const query = this.value.trim()
    const index = query ? text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase()) : -1
    if (index < 0) return text
    return html`${text.slice(0, index)}<mark>${text.slice(index, index + query.length)}</mark>${text.slice(index + query.length)}`
  }

  /** @internal */
  protected override renderPopup(): unknown {
    return html`${this.recentIcon.source()}${this.hasRecent ? this.renderPanel() : nothing}`
  }

  private renderPanel() {
    const matches = this.recentMatches
    return html`<c2-overlay popover="manual" fit-anchor .anchor=${this.box ?? undefined} .open=${this.open}>
      <div
        class="panel"
        @pointerdown=${(event: Event) => event.preventDefault()}
        @focusin=${this.handleFocusin}
        @focusout=${this.handleFocusout}
        @keydown=${this.handlePanelKeydown}
      >
        <div class="panel-header">
          <span id="recent-label">${this.recentLabel || this.recentMsg.t('recent')}</span>
          <button
            class="panel-action"
            part="clear-recent-button"
            type="button"
            aria-label=${this.recentMsg.t('clearRecent')}
            @click=${this.handleClearRecentClick}
          >
            ${this.recentMsg.t('clear')}
          </button>
        </div>
        <div id="recent-list" class="list" role="listbox" aria-labelledby="recent-label">
          ${matches.map(
            (item, index) =>
              html`<div
                id=${`recent-${index}`}
                class="option"
                role="option"
                aria-selected=${index === this.activeIndex ? 'true' : 'false'}
                @pointerenter=${() => (this.activeIndex = index)}
                @click=${() => this.pick(item)}
              >
                <span class="option-icon" part="recent-icon" aria-hidden="true">
                  ${
                    this.recentIcon.assigned
                      ? this.recentIcon.copy(String(index))
                      : html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="9"></circle>
                          <path d="M12 7v5l3 2"></path>
                        </svg>`
                  }
                </span>
                <span class="option-text">${this.renderHighlighted(item)}</span>
              </div>`,
          )}
        </div>
      </div>
    </c2-overlay>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-recent-search-field': RecentSearchField
  }
}
