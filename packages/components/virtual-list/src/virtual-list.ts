import { LitElement, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { query, state } from 'lit/decorators.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import styles from './virtual-list.scss?inline'
import { property, arrayPropertyConverter, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { observeDataState, type DataStateChangeDetail, defaultCompare, getFieldValue, sortEntryConverter, type SortEntry } from '@c2n/core/data-helper.js'
import { VirtualScrollController } from '@c2n/core/controllers/virtual-scroll.js'
import { SlotPresenceController, deepActiveElement, containOverscroll } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { virtualListMessages } from './messages.js'
import type {
  VirtualListDataSource,
  VirtualListItemContext,
  VirtualListItemEventDetail,
  VirtualListItemRenderer,
  VirtualListLoadMoreEventDetail,
  VirtualListMatcher,
  VirtualListSearchChangeEventDetail,
  VirtualListSelectionChangeEventDetail,
  VirtualListSelectionMode,
  VirtualListVirtualMode,
} from './virtual-list-types.js'

import { isFromInteractiveContent } from '@c2n/list-item'
import '@c2n/spinner'
import '@c2n/text-field'
import type { TextField } from '@c2n/text-field'

/** How long a typed run is treated as one typeahead query, matching `c2-list`. */
const TYPEAHEAD_WINDOW = 600

/** Fields tried in order when no `label-field` is given, so a list of plain objects renders without configuration. */
const IMPLICIT_LABEL_FIELDS = ['label', 'name', 'title', 'value']

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Events fired by {@link VirtualList}, keyed for `addEventListener`. */
export interface VirtualListEventMap {
  'data-state-change': CustomEvent<DataStateChangeDetail>
  'selection-change': CustomEvent<VirtualListSelectionChangeEventDetail>
  'item-click': CustomEvent<VirtualListItemEventDetail>
  'search-change': CustomEvent<VirtualListSearchChangeEventDetail>
  'load-more': CustomEvent<VirtualListLoadMoreEventDetail>
}

export interface VirtualList {
  addEventListener: TypedAddEventListener<VirtualList, VirtualListEventMap>
  removeEventListener: TypedRemoveEventListener<VirtualList, VirtualListEventMap>
}

/**
 * A long list that only renders what you can see. It windows `items` to the visible range plus an overscan margin with
 * the same `VirtualScrollController` the data grid uses, so 50 000 rows cost the same DOM as 20, and it renders every
 * visible row as a real `c2-list-item` — the same markup, slots, selection styling and theme as `c2-list`.
 *
 * ```html
 * <c2-virtual-list
 *   style="height: 320px"
 *   searchable
 *   highlight
 *   selection="single"
 *   item-key="id"
 *   label-field="name"
 *   description-field="team"
 * ></c2-virtual-list>
 * <script type="module">
 *   document.querySelector('c2-virtual-list').items = people
 * </script>
 * ```
 *
 * **Give the host a height** (or `--c2-virtual-list--max-height`) — the list scrolls inside it.
 *
 * **Uniform item height.** Windowing needs every row to be the same height. The height comes from
 * `--c2-virtual-list__item--height` and is re-measured from the first rendered row, so a theme change is picked up;
 * `item-height` is only the estimate used for the first paint. A list with two-line rows must raise the variable.
 *
 * A run of adjacent selected rows squares the corners between them, so it reads as one block rather than a stack of
 * separate pills — the same `joined-before` / `joined-after` contract `c2-list` uses.
 *
 * **Search.** `searchable` adds a search field above the list; `search` is also a plain property, so an external input
 * can drive it instead. Matching runs over `search-fields` (falling back to `label-field` and `description-field`, then
 * to every string value of the item), and `matcher` replaces that logic outright. `highlight` wraps the matched text in
 * `<mark>`. With a `dataSource` the query is sent to the server instead and the local matcher is never used.
 *
 * **Styling `renderItem` output.** Rendered rows live in the shadow root, so page selectors do not reach them; give
 * the elements `renderItem` returns a `part` (`<span part="status status-${item.state}">`) and style them with
 * `c2-virtual-list::part(status-failed)`. `::part()` takes no attribute or class selector, so put the variant in the
 * part name.
 *
 * Set `aria-label` on the host to name the list; it is mirrored onto the inner `role="listbox"`, which falls back to
 * `Items`.
 *
 * @tag c2-virtual-list
 *
 * @slot search - Replaces the built-in search field with the app's own, a `c2-search-field` for instance. Set `search` yourself from its events. A letter typed on a row then jumps to the next row starting with it.
 * @slot toolbar - Extra controls beside the search field, for a filter chip or a count. Hidden when empty.
 * @slot footer - Bar below the list, for a total or a pager. Hidden when empty.
 * @slot empty - Replaces the built-in "no items" message.
 * @slot no-results - Replaces the built-in "no matches" message shown while a search is active.
 * @slot loading - Replaces the built-in spinner shown while the first items load.
 * @slot error - Replaces the built-in message shown when `error` is set.
 * @slot more-loading - Replaces the spinner and "Loading more…" under the last item while a page loads (`has-more`).
 * @slot more-error - Replaces the message and Retry button of a failed page (`load-more-error`); call `retryLoadMore()` from it.
 *
 * @csspart search - Header row containing the built-in search field and the `search` and `toolbar` slots.
 * @csspart viewport - Scroll container that holds the listbox and its empty, loading or error state.
 * @csspart items - Inner listbox containing the rendered rows and virtual-scroll spacers.
 * @csspart item - Every rendered `c2-list-item`, including loading placeholders.
 * @csspart item-selected - A rendered item while it is selected; exposed in addition to `item`.
 * @csspart skeleton - Placeholder shown inside an item while its remote data block is loading.
 * @csspart state - Shared container for the `empty`, `loading`, or `error` slot and its fallback message.
 * @csspart highlight - A `<mark>` around text that matches the active search query.
 * @csspart footer - Footer row containing the `footer` slot.
 * @csspart more - Row under the last item while `has-more`, containing the `more-loading` slot (fallback: spinner and message) or the `more-error` slot (fallback: message and Retry button).
 * @csspart more-retry - The Retry button of a failed page (`load-more-error`).
 *
 * @internalcomponent c2-list-item
 * @internalcomponent c2-text-field
 * @internalcomponent c2-spinner
 *
 * @event {CustomEvent<DataStateChangeDetail>} data-state-change - After a transition, read `detail.previous` and `detail.state`. Does not bubble or fire on first render.
 * @event {CustomEvent<VirtualListSelectionChangeEventDetail>} selection-change - Fired when the user changes the item selection or a selection method updates it. `detail.value` is the array of selected keys, `detail.items` the matching items. Does not bubble: several components fire `selection-change`, so a listener belongs on the element itself rather than on an ancestor.
 * @event {CustomEvent<VirtualListItemEventDetail>} item-click - Fired when a row is clicked, before the selection is applied.
 * @event {CustomEvent<VirtualListSearchChangeEventDetail>} search-change - Fired after the query settles, with the number of items that match.
 * @event {CustomEvent<VirtualListLoadMoreEventDetail>} load-more - Fired while `has-more` when the end of the list comes within `load-more-distance` of the view, with the number of items loaded so far (and `retry` after the Retry button). Append the next page to `items`; until `items`, `has-more` or `load-more-error` changes, it is not fired again. Does not bubble.
 *
 * @cssproperty {color} [--c2-virtual-list--background=#ffffff]
 * @cssproperty {color} [--c2-virtual-list--color=#18181b]
 * @cssproperty {font-size} [--c2-virtual-list--font-size=14px]
 * @cssproperty {pixel} [--c2-virtual-list--max-height=none] - Caps the height when the host is not sized itself; the list scrolls.
 *
 * @cssproperty {border} --c2-virtual-list--border-top
 * @cssproperty {border} --c2-virtual-list--border-right
 * @cssproperty {border} --c2-virtual-list--border-bottom
 * @cssproperty {border} --c2-virtual-list--border-left
 *
 * @cssproperty {border-radius} [--c2-virtual-list--border-top-left-radius=8px]
 * @cssproperty {border-radius} [--c2-virtual-list--border-top-right-radius=8px]
 * @cssproperty {border-radius} [--c2-virtual-list--border-bottom-left-radius=8px]
 * @cssproperty {border-radius} [--c2-virtual-list--border-bottom-right-radius=8px]
 *
 * @cssproperty {box-shadow} --c2-virtual-list--box-shadow
 *
 * @cssproperty {color} [--c2-virtual-list__search--background=transparent]
 * @cssproperty {padding} [--c2-virtual-list__search--padding=8px]
 * @cssproperty {pixel} [--c2-virtual-list__search--gap=8px]
 * @cssproperty {border} [--c2-virtual-list__search--border-bottom=1px solid #e4e4e7]
 *
 * @cssproperty {color} [--c2-virtual-list__search-field--background=#ffffff] - Themes the built-in `c2-text-field`.
 * @cssproperty {border} [--c2-virtual-list__search-field--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-virtual-list__search-field--border-radius=6px]
 * @cssproperty {pixel} [--c2-virtual-list__search-field--min-height=32px]
 *
 * @cssproperty {pixel} [--c2-virtual-list__viewport--padding=4px]
 *
 * @cssproperty {pixel} [--c2-virtual-list__item--height=36px] - Row height; windowing needs it uniform.
 *
 *
 * @cssproperty {color} [--c2-virtual-list__highlight--background=#fef08a]
 * @cssproperty {color} [--c2-virtual-list__highlight--color=inherit]
 * @cssproperty {font-weight} [--c2-virtual-list__highlight--font-weight=600]
 * @cssproperty {border-radius} [--c2-virtual-list__highlight--border-radius=4px]
 *
 * @cssproperty {color} [--c2-virtual-list__skeleton--background=#f4f4f5] - Placeholder shown in rows whose `dataSource` block is still loading.
 * @cssproperty {border-radius} [--c2-virtual-list__skeleton--border-radius=4px]
 *
 * @cssproperty {color} [--c2-virtual-list__state--color=#71717a] - Colour of the empty, no-results and loading messages.
 * @cssproperty {padding} [--c2-virtual-list__state--padding=32px 12px]
 * @cssproperty {font-size} [--c2-virtual-list__state--font-size=14px]
 * @cssproperty {color} [--c2-virtual-list__state__error--color=rgb(211, 21, 16)]
 *
 * @cssproperty {padding} [--c2-virtual-list__more--padding=12px] - The loading or error row under the last item (`has-more`).
 * @cssproperty {color} [--c2-virtual-list__more--color=#71717a]
 * @cssproperty {font-size} [--c2-virtual-list__more--font-size=13px]
 * @cssproperty {color} [--c2-virtual-list__more__error--color=rgb(211, 21, 16)]
 * @cssproperty {color} [--c2-virtual-list__more-retry--color=rgb(2, 101, 220)] - The Retry button of a failed page.
 *
 * @cssproperty {color} [--c2-virtual-list__footer--background=transparent]
 * @cssproperty {padding} [--c2-virtual-list__footer--padding=8px 12px]
 * @cssproperty {border} [--c2-virtual-list__footer--border-top=1px solid #e4e4e7]
 */
@customElement('c2-virtual-list')
export class VirtualList extends LitElement {
  constructor() {
    super()
    observeDataState(this)
  }

  /** Primary data status. Read after updateComplete. Errors take precedence over loading and empty results. */
  get dataState(): 'loading' | 'empty' | 'error' | 'ready' {
    if (this.error) return 'error'
    if (this.loading || this.#isBootstrapping || this.#recovering) return 'loading'
    return this.itemCount ? 'ready' : 'empty'
  }

  static override styles = unsafeCSS(styles)

  @query('.viewport') private viewport!: HTMLElement | null
  @query('.search-field') private searchFieldElement!: TextField | null

  /** The items to display. An array in the property, JSON in the attribute. */
  @property({ converter: jsonPropertyConverter }) items: unknown[] = []

  /** Field used as the identity of an item, for selection and typeahead. Falls back to the item index. */
  @property({ type: String, attribute: 'item-key' }) itemKey = ''

  /** Field read for a row's primary text. Defaults to `label`, `name`, `title` or `value`, then the item itself. */
  @property({ type: String, attribute: 'label-field' }) labelField = ''

  /** Field read for a row's second, muted line. */
  @property({ type: String, attribute: 'description-field' }) descriptionField = ''

  /** Field whose truthy value makes a row unselectable. */
  @property({ type: String, attribute: 'disabled-field' }) disabledField = ''

  /**
   * Renders a row's content, replacing the label/description pair. The result is placed in this list's shadow root,
   * out of reach of a page stylesheet, but a `part` it carries is exposed: return `` html`<span part="badge">…</span>` ``
   * and style it with `c2-virtual-list::part(badge)`.
   */
  @property({ attribute: false }) renderItem?: VirtualListItemRenderer

  /** Replaces the built-in field matching while searching. */
  @property({ attribute: false }) matcher?: VirtualListMatcher

  /** Client-side sort comparator for the `sort` field's values. */
  @property({ attribute: false }) comparator?: (a: unknown, b: unknown) => number

  /** Lazy item source used instead of `items`; the list requests one block at a time as rows scroll into view. */
  @property({ attribute: false }) dataSource?: VirtualListDataSource

  /** Shows the built-in search field above the list. */
  @property({ type: Boolean }) searchable = false

  /** The query the list is filtered by. Set by the built-in field, or from outside. */
  @property({ type: String, reflect: true }) search = ''

  /** Fields the query is matched against: an array in the property, `;`-separated in the attribute. */
  @property({ converter: arrayPropertyConverter, attribute: 'search-fields' }) searchFields: string[] = []

  /** Queries shorter than this are ignored, so the list is not filtered on the first keystroke. */
  @property({ type: Number, attribute: 'min-search-length' }) minSearchLength = 1

  /** Milliseconds the built-in field waits after the last keystroke before the query is applied. */
  @property({ type: Number, attribute: 'search-debounce' }) searchDebounce = 200

  /** Placeholder of the built-in search field, and its accessible name. Empty, it is the `search` message ("Search"). */
  @property({ type: String, attribute: 'search-placeholder' }) searchPlaceholder = ''

  /** Wraps the matched part of a row's text in `<mark part="highlight">`. */
  @property({ type: Boolean }) highlight = false

  /** The sort: `SortEntry` in the property, `field:asc` or its JSON in the `sort` attribute. */
  @property({ converter: sortEntryConverter, attribute: 'sort', reflect: true }) sort?: SortEntry

  /**
   * `single` selects one row at a time, `multiple` supports ⌘/ctrl-click and shift-click ranges. With a finger, each tap
   * adds a row to several or takes it away; a tap on a button or a link in the row leaves the choice alone.
   */
  @property({ type: String }) selection: VirtualListSelectionMode = 'none'

  /** Keys of the selected items: an array in the property, `;`-separated in the attribute. */
  @property({ converter: arrayPropertyConverter, reflect: true }) value: string[] = []

  /** `auto` windows past `virtual-threshold` items; `always` and `never` force it. */
  @property({ type: String }) virtual: VirtualListVirtualMode = 'auto'

  /** Item height in pixels used before the first row has been measured. */
  @property({ type: Number, attribute: 'item-height' }) itemHeight = 36

  /** Rows rendered above and below the viewport while windowing. */
  @property({ type: Number }) overscan = 6

  /** Item count past which `virtual="auto"` starts windowing. */
  @property({ type: Number, attribute: 'virtual-threshold' }) virtualThreshold = 100

  /**
   * More items can be loaded after the last one: when the end of the list comes within `load-more-distance` of the
   * view, the list fires `load-more` and shows a loading row under the last item until `items` changes. Set it to
   * false once the last page is in. Ignored with a `dataSource`, which pages by itself.
   */
  @property({ type: Boolean, attribute: 'has-more' }) hasMore = false

  /** How close to the view, in pixels, the end of the list comes before `load-more` fires. */
  @property({ type: Number, attribute: 'load-more-distance' }) loadMoreDistance = 240

  /**
   * Loading the next page failed: the row under the last item shows this message (or a built-in one for `true`) and a
   * Retry button, which clears it and fires `load-more` again with `retry`.
   */
  @property({
    attribute: 'load-more-error',
    // `"false"` and `"0"` are what a framework writes for a false flag, as for the boolean properties.
    converter: { fromAttribute: (value: string | null) => (value === null || value === 'false' || value === '0' ? '' : value || true) },
  })
  loadMoreError: string | boolean = ''

  /** Number of items the list asks a `dataSource` for at a time. */
  @property({ type: Number, attribute: 'block-size' }) blockSize = 100

  /** Shows the loading state; implied while a `dataSource` resolves its first block. */
  @property({ type: Boolean, reflect: true }) loading = false

  /** Shows the error state with this message. */
  @property({ type: String }) error = ''

  /** Message shown when there are no items at all. Defaults to the translatable `empty` message; an empty string shows none. */
  @property({ type: String, attribute: 'empty-message' }) emptyMessage?: string

  /** Message shown when a search is active and nothing matches. Defaults to the translatable `noResults` message; an empty string shows none. */
  @property({ type: String, attribute: 'no-results-message' }) noResultsMessage?: string

  private readonly slotPresence = new SlotPresenceController(this, ['toolbar', 'footer'])
  private readonly msg = new LocalizeController(this, virtualListMessages)

  /** `load-more` was fired and the page has not arrived: no second request until the items change. */
  #loadingMore = false
  /** The number of items when `load-more` was fired: a different number is the page arriving. */
  #requestedAt = 0
  /** Wakes the end check when the page scrolls, for a list that grows with its content rather than scrolling. */
  #moreObserver?: IntersectionObserver
  #observedMore?: Element
  /** The end check waiting for the next frame, when the rows drawn by the last update have their height. */
  #endFrame = 0
  /** The next `load-more` is the retry of a failed page. */
  #retrying = false
  /** A page has arrived since the last update: the observer reads the row afresh. */
  #pageArrived = false
  @state() private remoteTotal = -1
  @state() private focusedIndex = 0

  /** The items on show: `items` after search and sort. Empty while a `dataSource` is in charge. */
  #visibleItems: unknown[] = []
  #blocks = new Map<number, unknown[]>()
  #pendingBlocks = new Set<number>()
  /** A retry is waiting for the blocks that failed: the state is `loading` until they are in. */
  #recovering = false
  /** The `error` a failed request set, told apart from one the application set. */
  #requestError = ''
  #measuredItemHeight = 0
  /** `value` as a set, rebuilt only when the array identity changes, so a big selection costs one lookup per row. */
  #selectedKeysOf: string[] | undefined
  #selectedKeysSet = new Set<string>()
  #selectionAnchor = -1
  #requests?: AbortController
  #paused = false

  #abortRequests() {
    this.#requests?.abort()
    this.#requests = undefined
    this.#pendingBlocks.clear()
    this.#recovering = false
  }
  #pendingFocus = false
  #pendingScrollTop = false
  #searchTimer?: ReturnType<typeof setTimeout>
  #typeahead = ''
  #typeaheadTimer?: ReturnType<typeof setTimeout>

  #virtualizer = new VirtualScrollController(this, {
    scrollElement: () => this.viewport,
    itemCount: () => this.itemCount,
    itemHeight: () => this.#itemHeightPx,
    overscan: () => this.overscan,
    enabled: () => this.isVirtualized,
  })

  /** Number of items on show right now: the filtered `items`, or the `dataSource` total for the current query. */
  get itemCount(): number {
    return this.dataSource ? Math.max(0, this.remoteTotal) : this.#visibleItems.length
  }

  /** Whether the rows are currently windowed. */
  get isVirtualized(): boolean {
    if (this.virtual === 'never') return false
    if (this.virtual === 'always') return true
    return this.itemCount > this.virtualThreshold
  }

  /** Whether a query is currently narrowing the list. */
  get searching(): boolean {
    return this.search.trim().length >= this.minSearchLength
  }

  get #itemHeightPx(): number {
    return this.#measuredItemHeight || this.itemHeight
  }

  get #selectedKeys(): Set<string> {
    if (this.#selectedKeysOf !== this.value) {
      this.#selectedKeysOf = this.value
      this.#selectedKeysSet = new Set(this.value)
    }
    return this.#selectedKeysSet
  }

  get #isBootstrapping(): boolean {
    return Boolean(this.dataSource) && !this.#paused && this.remoteTotal < 0 && !this.error
  }

  /** The items currently selected. Only the loaded ones when a `dataSource` is used. */
  getSelectedItems(): unknown[] {
    const keys = this.#selectedKeys
    const selected: unknown[] = []
    for (let index = 0; index < this.itemCount; index++) {
      const item = this.#itemAt(index)
      if (item !== undefined && keys.has(this.#keyAt(index, item))) selected.push(item)
    }
    return selected
  }

  /** Whether the given key is in the current selection. */
  isSelected(value: string): boolean {
    return this.#selectedKeys.has(value)
  }

  /** Selects every enabled loaded item. Only meaningful with `selection="multiple"`. */
  selectAll(): void {
    if (this.selection !== 'multiple') return
    const keys: string[] = []
    for (let index = 0; index < this.itemCount; index++) {
      const item = this.#itemAt(index)
      if (item !== undefined && !this.#isDisabled(item)) keys.push(this.#keyAt(index, item))
    }
    this.#commitSelection(keys)
  }

  /** Deselects every selected item. */
  clearSelection(): void {
    this.#commitSelection([])
  }

  /** Scrolls the item at `index` into view, aligning it to the closest edge. */
  scrollToIndex(index: number): void {
    this.#virtualizer.scrollToIndex(index)
  }

  /** Moves the roving focus to `index`, scrolling it into view first. */
  focusItem(index: number): void {
    this.#moveFocus(index)
  }

  /** Asks again for what failed to load, keeping the loaded rows and the position. An `error` the application set itself reloads from the start. Does nothing while healthy or loading. */
  retry(): void {
    if (!this.dataSource || !this.error) return
    // An error that no request raised (the application's own) is about rows that count as loaded: ask for them again.
    if (!this.#blocks.size || this.error !== this.#requestError) return this.refresh()
    // A request left from the outage could bring the error back.
    this.#abortRequests()
    this.error = ''
    this.#paused = false
    this.#ensureBlocks()
    this.#recovering = this.#pendingBlocks.size > 0
  }

  /** Aborts outstanding requests and pauses automatic fetching until refresh or a new query. */
  cancelLoad(): void {
    if (!this.dataSource || !this.#pendingBlocks.size) return
    this.#paused = true
    this.#abortRequests()
    this.requestUpdate()
  }

  /**
   * Re-reads the data. With a `dataSource` that drops every cached block and asks for the visible one again;
   * otherwise it re-runs the search and the sort — which is what an `items` array mutated in place needs, since
   * Lit only sees a new array.
   */
  refresh(): void {
    if (this.dataSource) {
      this.error = ''
      this.#resetRemote()
      this.requestUpdate()
      return
    }
    this.#rebuildVisibleItems()
    this.requestUpdate()
  }

  /**
   * Asks for the page that failed again: clears `load-more-error` and fires `load-more` with `retry`. The built-in
   * Retry button calls it; a `more-error` slot calls it from its own. A control in that slot goes with the error:
   * when it still has the focus once the page is asked for, the focus moves to the last item.
   */
  async retryLoadMore(): Promise<void> {
    const asked = this.querySelector(':scope > [slot="more-error"]:focus-within') ? deepActiveElement() : null
    this.#retrying = true
    this.loadMoreError = ''
    // The cleared error resets the request state in the next update; ask once it has.
    await this.updateComplete
    this.#requestMore()
    // The slotted control is no longer shown and would drop the focus to the page: keep it in the list, where the
    // next page starts. Not when the app moved the focus itself, or failed again at once and shows the control.
    if (asked && !this.loadMoreError && deepActiveElement() === asked) this.#moveFocus(this.itemCount - 1)
  }

  override connectedCallback() {
    super.connectedCallback()
    // Moved in the page: the observer was dropped on the way out.
    if (this.hasUpdated) this.requestUpdate()
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.#abortRequests()
    this.#moreObserver?.disconnect()
    this.#moreObserver = undefined
    this.#observedMore = undefined
    cancelAnimationFrame(this.#endFrame)
    clearTimeout(this.#searchTimer)
    clearTimeout(this.#typeaheadTimer)
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    // The page asked for has arrived, or the app has said there is none: a new request may go.
    // An `items` array grown in place and `refresh()` count as the page arriving too.
    if (this.#loadingMore && (changed.has('items') || changed.has('hasMore') || changed.has('loadMoreError') || this.items.length !== this.#requestedAt)) {
      this.#loadingMore = false
      this.#pageArrived = true
    }
    // A string slips in through `@astrojs/lit`, which assigns island props directly and so skips the converter.
    if (typeof this.value === 'string') this.value = arrayPropertyConverter.fromAttribute(this.value)
    if (typeof this.searchFields === 'string') this.searchFields = arrayPropertyConverter.fromAttribute(this.searchFields)

    const queryChanged = changed.has('search') || changed.has('minSearchLength')
    const sortChanged = changed.has('sort') || changed.has('comparator')

    if (changed.has('dataSource') && !this.dataSource) this.#resetRemote()
    if (this.hasUpdated && !changed.has('error') && (changed.has('dataSource') || (this.dataSource && (queryChanged || sortChanged)))) this.error = ''
    if (this.dataSource) {
      // The server owns filtering and ordering, so a new query or sort makes every cached block wrong.
      if (queryChanged || sortChanged || changed.has('dataSource')) this.#resetRemote()
    } else if (
      changed.has('dataSource') ||
      queryChanged ||
      sortChanged ||
      changed.has('items') ||
      changed.has('searchFields') ||
      changed.has('matcher') ||
      changed.has('labelField') ||
      changed.has('descriptionField')
    ) {
      this.#rebuildVisibleItems()
      if (queryChanged || sortChanged) this.#pendingScrollTop = true
    }

    if (queryChanged && changed.get('search') !== undefined) {
      this.dispatchEvent(
        new CustomEvent<VirtualListSearchChangeEventDetail>('search-change', {
          bubbles: true,
          composed: true,
          detail: { search: this.search, matchCount: this.dataSource ? this.remoteTotal : this.#visibleItems.length },
        }),
      )
    }
  }

  protected override updated(changed: PropertyValues) {
    if (!this.error) this.#requestError = ''
    super.updated(changed)
    if (this.#pendingScrollTop) {
      this.#pendingScrollTop = false
      if (this.viewport) this.viewport.scrollTop = 0
    }
    this.#measureItemHeight()
    if (this.#pendingFocus) {
      const row = this.renderRoot.querySelector<HTMLElement>('.item[tabindex="0"]')
      // The row may not exist yet: `scrollToIndex` only moves `scrollTop`, and the window follows on the scroll event.
      if (row) {
        this.#pendingFocus = false
        row.focus()
      }
    } else {
      this.#syncFocusToWindow()
    }
    if (this.dataSource) this.#ensureBlocks()
    this.#watchEnd(changed.has('loadMoreDistance'))
  }

  /**
   * Fires `load-more` when the row under the last item is within `load-more-distance` of the view. The position is
   * read after each update and on each scroll of the viewport, so a page that does not fill the view asks for the next
   * at once and a page that does waits for the scroll. A list that grows with its content scrolls with the page
   * instead, which an IntersectionObserver reports.
   */
  #watchEnd(distanceChanged = false) {
    const more = this.renderRoot.querySelector('.more')
    if (more !== this.#observedMore || distanceChanged) {
      this.#moreObserver?.disconnect()
      this.#moreObserver = undefined
      this.#observedMore = more ?? undefined
      if (more && typeof IntersectionObserver !== 'undefined') {
        this.#moreObserver = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && this.#requestMore(), {
          rootMargin: `0px 0px ${Math.max(0, this.loadMoreDistance)}px 0px`,
        })
        this.#moreObserver.observe(more)
      }
    } else if (this.#pageArrived && more && this.#moreObserver) {
      // An observer reports changes only: observed again, it reports where the row now is, near the view or not.
      this.#moreObserver.unobserve(more)
      this.#moreObserver.observe(more)
    }
    this.#pageArrived = false
    // The rows are list items that draw themselves after this update: measure once they have.
    cancelAnimationFrame(this.#endFrame)
    this.#endFrame = requestAnimationFrame(this.#checkEnd)
  }

  #checkEnd = () => {
    if (!this.hasMore || this.dataSource || this.#loadingMore || this.loadMoreError) return
    const more = this.#observedMore
    const viewport = this.viewport
    if (!more || !viewport) return
    const row = more.getBoundingClientRect()
    // Hidden (`display: none` on the list or a parent): nothing is in view.
    if (!row.width && !row.height) return
    const bottom = viewport.scrollHeight > viewport.clientHeight ? viewport.getBoundingClientRect().bottom : document.documentElement.clientHeight
    if (row.top <= bottom + Math.max(0, this.loadMoreDistance)) this.#requestMore()
  }

  /** Fires `load-more` once per page: not while one is on its way, not after an error, not with a `dataSource`. */
  #requestMore() {
    if (!this.hasMore || this.dataSource || this.#loadingMore || this.loadMoreError) return
    const retry = this.#retrying
    this.#retrying = false
    this.#loadingMore = true
    this.#requestedAt = this.items.length
    this.requestUpdate()
    this.dispatchEvent(new CustomEvent<VirtualListLoadMoreEventDetail>('load-more', { detail: { count: this.items.length, retry } }))
  }

  #retryMore = () => {
    // The button goes with the error: keep the focus in the list, on the last item, where the next page starts.
    const focused = this.shadowRoot?.activeElement?.classList.contains('more-retry')
    void this.retryLoadMore()
    if (focused && this.itemCount > 0) this.#moveFocus(this.itemCount - 1)
  }

  /** The row under the last item while more can be loaded: the loading message, or the error with Retry. */
  #renderMore() {
    if (this.dataSource || !this.hasMore) return nothing
    const failed = this.loadMoreError
    if (failed) {
      return html`<div class="more more--error" part="more" role="alert">
        <slot name="more-error">
          <span>${typeof failed === 'string' && failed !== 'true' ? failed : this.msg.t('loadMoreFailed')}</span>
          <button class="more-retry" part="more-retry" type="button" @click=${this.#retryMore}>${this.msg.t('retry')}</button>
        </slot>
      </div>`
    }
    return html`<div class="more" part="more" role="status">
      ${this.#loadingMore ? html`<slot name="more-loading"><c2-spinner></c2-spinner><span>${this.msg.t('loadingMore')}</span></slot>` : nothing}
    </div>`
  }

  override render() {
    const range = this.#virtualizer.range
    const count = this.itemCount
    const hasSearchBar = this.searchable || this.slotPresence.has('toolbar')

    return html`
      <div class="search" part="search" ?hidden=${!hasSearchBar}>
        ${this.searchable ? html`<slot name="search">${this.#renderSearchField()}</slot>` : nothing}
        <slot name="toolbar" @slotchange=${this.slotPresence.handleSlotChange}></slot>
      </div>
      <div class="viewport" part="viewport" @pointerenter=${containOverscroll} @focusin=${containOverscroll} @scroll=${this.#checkEnd}>
        <div
          class="items"
          part="items"
          role="listbox"
          aria-multiselectable=${this.selection === 'multiple' ? 'true' : nothing}
          aria-busy=${this.dataState === 'loading' ? 'true' : 'false'}
          aria-label=${this.ariaLabel || this.msg.t('label')}
          @pointerdown=${this.#handlePress}
          @pointercancel=${this.#handlePress}
          @click=${this.#handleClick}
          @keydown=${this.#handleKeyDown}
        >
          ${range.paddingTop > 0 ? html`<div class="spacer" role="presentation" style="height:${range.paddingTop}px"></div>` : nothing}
          ${this.#renderRows(range.start, Math.min(range.end, count))}
          ${range.paddingBottom > 0 ? html`<div class="spacer" role="presentation" style="height:${range.paddingBottom}px"></div>` : nothing}
        </div>
        ${this.#renderMore()} ${this.#renderState(count)}
      </div>
      <div class="footer" part="footer" ?hidden=${!this.slotPresence.has('footer')}>
        <slot name="footer" @slotchange=${this.slotPresence.handleSlotChange}></slot>
      </div>
    `
  }

  #renderSearchField() {
    return html`
      <c2-text-field
        class="search-field"
        type="search"
        clearable
        .value=${this.search}
        placeholder=${this.searchPlaceholder || this.msg.t('search')}
        aria-label=${this.searchPlaceholder || this.msg.t('search')}
        @input=${this.#handleSearchInput}
        @clear=${this.#handleSearchClear}
        @keydown=${this.#handleSearchKeyDown}
      ></c2-text-field>
    `
  }

  #renderState(count: number) {
    if (this.error) {
      return html`<div class="state state--error" part="state"><slot name="error">${this.error || nothing}</slot></div>`
    }
    if (count > 0) return nothing
    // An empty list with more to come is waiting for its first page: the row under it says so.
    if (this.hasMore && !this.dataSource && !this.searching) return nothing
    if (this.dataState === 'loading') {
      return html`<div class="state" part="state">
        <slot name="loading"><c2-spinner></c2-spinner></slot>
      </div>`
    }
    if (this.searching) {
      return html`<div class="state" part="state"><slot name="no-results">${(this.noResultsMessage ?? this.msg.t('noResults')) || nothing}</slot></div>`
    }
    return html`<div class="state" part="state"><slot name="empty">${(this.emptyMessage ?? this.msg.t('empty')) || nothing}</slot></div>`
  }

  #renderRows(start: number, end: number): unknown {
    const rows: TemplateResult[] = []
    for (let index = start; index < end; index++) rows.push(this.#renderRow(index))
    return rows
  }

  #renderRow(index: number): TemplateResult {
    const item = this.#itemAt(index)
    // A `dataSource` block that has not arrived yet still owes a row, or the list would jump as it loads.
    if (item === undefined) {
      return html`
        <c2-list-item class="item" part="item" .applyContext=${true} .disabled=${true} aria-busy="true" data-index=${index}>
          <span class="skeleton" part="skeleton"></span>
        </c2-list-item>
      `
    }

    const key = this.#keyAt(index, item)
    const selected = this.selection !== 'none' && this.#selectedKeys.has(key)
    // Neighbours are read from the data, not the DOM: at the edge of the window the next row is not rendered yet, but
    // it is still the one the run continues into.
    const joinedBefore = selected && this.#isSelectedAt(index - 1)
    const joinedAfter = selected && this.#isSelectedAt(index + 1)

    return html`
      <c2-list-item
        class="item"
        part=${`item${selected ? ' item-selected' : ''}`}
        data-index=${index}
        ?joined-before=${joinedBefore}
        ?joined-after=${joinedAfter}
        .applyContext=${true}
        .value=${key}
        .data=${item}
        .disabled=${this.#isDisabled(item)}
        .selected=${selected}
        tabindex=${index === this.focusedIndex ? 0 : -1}
        aria-posinset=${index + 1}
        aria-setsize=${this.itemCount}
        >${this.#renderContent(item, index)}</c2-list-item
      >
    `
  }

  #renderContent(item: unknown, index: number): unknown {
    if (this.renderItem) {
      const context: VirtualListItemContext = { item, index, search: this.search }
      return this.renderItem(context)
    }
    const description = this.descriptionField ? this.#textOf(getFieldValue(item, this.descriptionField)) : ''
    return html`${this.#decorate(this.#labelOf(item))}${description ? html`<span slot="description">${this.#decorate(description)}</span>` : nothing}`
  }

  /** Wraps every occurrence of the query in `<mark>`, so a match is visible without the reader hunting for it. */
  #decorate(text: string): unknown {
    if (!this.highlight || !this.searching || !text) return text
    const query = this.search.trim()
    const parts = text.split(new RegExp(`(${escapeRegExp(query)})`, 'ig'))
    if (parts.length === 1) return text
    return parts.map((part, index) => (index % 2 === 1 ? html`<mark part="highlight">${part}</mark>` : part))
  }

  // --- data pipeline -------------------------------------------------------------------------------------------

  /** Search, then sort — the order a reader expects: they filter first and only then ask how it is ordered. */
  #rebuildVisibleItems() {
    const source = Array.isArray(this.items) ? this.items : []
    const next = this.searching ? source.filter((item) => this.#matches(item)) : source.slice()
    this.#visibleItems = this.#applySort(next)
  }

  #matches(item: unknown): boolean {
    const query = this.search.trim().toLowerCase()
    if (this.matcher) return this.matcher(item, query)
    for (const value of this.#searchableValues(item)) {
      if (value.toLowerCase().includes(query)) return true
    }
    return false
  }

  /** The strings a query is tested against: the declared fields, else the labelled ones, else everything scalar. */
  #searchableValues(item: unknown): string[] {
    const fields = this.searchFields.length ? this.searchFields : [this.labelField, this.descriptionField].filter(Boolean)
    if (fields.length) return fields.map((field) => this.#textOf(getFieldValue(item, field)))
    if (item === null || typeof item !== 'object') return [this.#textOf(item)]
    return Object.values(item as Record<string, unknown>)
      .filter((value) => typeof value === 'string' || typeof value === 'number')
      .map((value) => String(value))
  }

  #applySort(items: unknown[]): unknown[] {
    const sort = this.sort
    if (!sort?.field) return items
    const compare = this.comparator ?? defaultCompare
    const direction = sort.direction === 'desc' ? -1 : 1
    return items.sort((a, b) => direction * compare(getFieldValue(a, sort.field), getFieldValue(b, sort.field)))
  }

  #itemAt(index: number): unknown {
    if (!this.dataSource) return this.#visibleItems[index]
    const block = this.#blocks.get(Math.floor(index / this.blockSize))
    return block?.[index % this.blockSize]
  }

  #keyAt(index: number, item: unknown): string {
    if (!this.itemKey) return String(index)
    const key = getFieldValue(item, this.itemKey)
    return key === undefined || key === null ? String(index) : String(key)
  }

  /** Whether the row at `index` is selected — false for one a `dataSource` has not delivered, which cannot be. */
  #isSelectedAt(index: number): boolean {
    if (index < 0 || index >= this.itemCount) return false
    const item = this.#itemAt(index)
    return item !== undefined && this.#selectedKeys.has(this.#keyAt(index, item))
  }

  #isDisabled(item: unknown): boolean {
    return this.disabledField ? Boolean(getFieldValue(item, this.disabledField)) : false
  }

  #textOf(value: unknown): string {
    return value === undefined || value === null ? '' : String(value)
  }

  /** A row's primary text: the declared field, the first conventional one, or the item itself for a list of strings. */
  #labelOf(item: unknown): string {
    if (this.labelField) return this.#textOf(getFieldValue(item, this.labelField))
    if (item === null || typeof item !== 'object') return this.#textOf(item)
    const record = item as Record<string, unknown>
    for (const field of IMPLICIT_LABEL_FIELDS) {
      if (record[field] !== undefined) return this.#textOf(record[field])
    }
    return ''
  }

  // --- remote blocks -------------------------------------------------------------------------------------------

  #resetRemote() {
    this.#blocks.clear()
    this.#abortRequests()
    this.#paused = false
    this.remoteTotal = -1
    this.#pendingScrollTop = true
  }

  /** Asks the source for whatever block the visible window needs and has not got. */
  #ensureBlocks() {
    const source = this.dataSource
    if (!this.isConnected || this.#paused || !source || this.error) return
    const range = this.#virtualizer.range
    const first = this.remoteTotal < 0 ? 0 : Math.floor(range.start / this.blockSize)
    const last = this.remoteTotal < 0 ? 0 : Math.floor(Math.max(range.start, range.end - 1) / this.blockSize)

    for (let block = first; block <= last; block++) {
      if (this.#blocks.has(block) || this.#pendingBlocks.has(block)) continue
      this.#pendingBlocks.add(block)
      const { signal } = (this.#requests ??= new AbortController())
      void Promise.resolve()
        .then(() =>
          signal.aborted
            ? undefined
            : source.getItems({
                signal,
                start: block * this.blockSize,
                count: this.blockSize,
                search: this.searching ? this.search.trim() : '',
                sort: this.sort,
              }),
        )
        .then((result) => {
          // A query or sort changed while this was in flight: its rows belong to a list that no longer exists.
          if (signal.aborted || source !== this.dataSource) return
          if (!result) {
            // The source may have said what went wrong itself.
            if (this.error) return
            throw new Error(this.msg.t('loadFailed'))
          }
          this.#blocks.set(block, result.items ?? [])
          if (result.total !== undefined) this.remoteTotal = result.total
          else if (this.remoteTotal < 0) this.remoteTotal = (result.items ?? []).length
          this.requestUpdate()
        })
        .catch((reason: unknown) => {
          if (signal.aborted || source !== this.dataSource) return
          this.error = this.#requestError = (reason instanceof Error ? reason.message : String(reason ?? '')) || this.msg.t('loadFailed')
        })
        .finally(() => {
          if (signal.aborted) return
          this.#pendingBlocks.delete(block)
          if (this.#recovering && !this.#pendingBlocks.size) {
            this.#recovering = false
            this.requestUpdate()
          }
        })
    }
  }

  // --- search --------------------------------------------------------------------------------------------------

  #handleSearchInput = (event: Event) => {
    this.#scheduleSearch((event.target as TextField).value)
  }

  #handleSearchClear = () => {
    clearTimeout(this.#searchTimer)
    this.search = ''
  }

  #handleSearchKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'Enter') return
    if (this.itemCount === 0) return
    event.preventDefault()
    this.#moveFocus(this.focusedIndex)
  }

  #scheduleSearch(next: string) {
    clearTimeout(this.#searchTimer)
    // Debounced so a long list is not re-filtered — or a server not re-queried — on every keystroke.
    this.#searchTimer = setTimeout(
      () => {
        this.search = next
      },
      Math.max(0, this.searchDebounce),
    )
  }

  /** Sends a character typed on the list to the search field, so typing anywhere in the component starts a search. */
  #typeIntoSearchField(character: string) {
    const field = this.searchFieldElement
    if (!field) return
    field.value = `${field.value}${character}`
    field.focus()
    this.#scheduleSearch(field.value)
  }

  /** The `c2-list` behaviour for a list with no search field: jump to the next row whose label starts with the run. */
  #typeaheadTo(character: string) {
    clearTimeout(this.#typeaheadTimer)
    this.#typeahead += character.toLowerCase()
    this.#typeaheadTimer = setTimeout(() => (this.#typeahead = ''), TYPEAHEAD_WINDOW)

    const count = this.itemCount
    // Bounded: a typeahead is a convenience, and scanning a million labels for one would stall the keystroke.
    const scan = Math.min(count, 2000)
    for (let step = 1; step <= scan; step++) {
      const index = (this.focusedIndex + step) % count
      const item = this.#itemAt(index)
      if (item === undefined) continue
      if (this.#labelOf(item).toLowerCase().startsWith(this.#typeahead)) {
        this.#moveFocus(index)
        return
      }
    }
  }

  // --- selection -----------------------------------------------------------------------------------------------

  /** What the last press was made with: a finger has no Ctrl key, so its tap adds a row or takes it away. */
  #pressedWith = ''
  #pressTimer?: ReturnType<typeof setTimeout>
  /** One tap chooses once, however many clicks the label and the box it lands on make of it. */
  #tapped = false

  #handlePress = (event: PointerEvent) => {
    clearTimeout(this.#pressTimer)
    this.#pressedWith = event.type === 'pointerdown' ? event.pointerType : ''
    this.#tapped = false
  }

  #handleClick = (event: MouseEvent) => {
    const touch = this.#pressedWith === 'touch'
    // Not at once: a tap on a label clicks its field too, in the same turn.
    clearTimeout(this.#pressTimer)
    this.#pressTimer = setTimeout(() => (this.#pressedWith = ''))
    const row = (event.target as Element | null)?.closest?.('c2-list-item')
    if (!(row instanceof HTMLElement) || !row.classList.contains('item')) return
    const index = Number(row.dataset.index)
    if (!Number.isInteger(index)) return
    const item = this.#itemAt(index)
    if (item === undefined || this.#isDisabled(item)) return

    this.focusedIndex = index
    const select = !touch || this.selection !== 'multiple' || (!this.#tapped && this.#tapSelects(event, row))
    this.#tapped = touch && (this.#tapped || select)
    this.#activate(index, item, event.shiftKey, touch || event.metaKey || event.ctrlKey, select)
  }

  /**
   * Whether a tap that started on something in the row still toggles it. A box there stands for the choice, so it does. A
   * button or a link is there for itself: opening the menu of a row does not choose it.
   */
  #tapSelects(event: Event, row: Element): boolean {
    const path = event.composedPath()
    const inside = path.slice(0, path.indexOf(row)).filter((node) => node instanceof Element)
    const label = inside.find((node) => node instanceof HTMLLabelElement)
    const field = label?.control
    if (field && !inside.includes(field)) {
      // The browser clicks the field of a label next: that one counts. One that is off gets no click, and shows the choice.
      if (!event.defaultPrevented && !field.matches(':disabled')) return false
      inside.push(field)
    }
    if (inside.some((node) => node.matches('input[type="checkbox"]:not([role="switch"]), [role="checkbox"], c2-checkbox'))) return true
    return !isFromInteractiveContent(event, row)
  }

  #activate(index: number, item: unknown, range: boolean, additive: boolean, select = true) {
    const key = this.#keyAt(index, item)
    this.dispatchEvent(new CustomEvent<VirtualListItemEventDetail>('item-click', { bubbles: true, composed: true, detail: { item, index, key } }))
    if (this.selection === 'none' || !select) return

    if (this.selection === 'single') {
      this.#selectionAnchor = index
      this.#commitSelection([key])
      return
    }

    if (range && this.#selectionAnchor >= 0) {
      this.#commitSelection(this.#keysBetween(this.#selectionAnchor, index))
      return
    }

    this.#selectionAnchor = index
    if (additive) this.#commitSelection(this.value.includes(key) ? this.value.filter((entry) => entry !== key) : [...this.value, key])
    else this.#commitSelection([key])
  }

  #keysBetween(from: number, to: number): string[] {
    const [start, end] = from <= to ? [from, to] : [to, from]
    const keys: string[] = []
    for (let index = start; index <= end; index++) {
      const item = this.#itemAt(index)
      if (item !== undefined) keys.push(this.#keyAt(index, item))
    }
    return keys
  }

  #commitSelection(next: string[]) {
    if (next.length === this.value.length && next.every((key, index) => key === this.value[index])) return
    this.value = next
    this.dispatchEvent(
      new CustomEvent<VirtualListSelectionChangeEventDetail>('selection-change', {
        bubbles: false,
        composed: true,
        detail: { value: [...next], items: this.getSelectedItems() },
      }),
    )
  }

  // --- keyboard ------------------------------------------------------------------------------------------------

  #handleKeyDown = (event: KeyboardEvent) => {
    const count = this.itemCount
    if (count === 0) return

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a' && this.selection === 'multiple') {
      event.preventDefault()
      this.selectAll()
      return
    }

    // Rows per viewport, for PageUp/PageDown; one row of overlap keeps the reader's place.
    const viewportRows = Math.max(1, Math.floor((this.viewport?.clientHeight ?? 0) / this.#itemHeightPx) - 1)
    let index = this.focusedIndex

    switch (event.key) {
      case 'ArrowDown':
        index = Math.min(count - 1, index + 1)
        break
      case 'ArrowUp':
        index = Math.max(0, index - 1)
        break
      case 'Home':
        index = 0
        break
      case 'End':
        index = count - 1
        break
      case 'PageDown':
        index = Math.min(count - 1, index + viewportRows)
        break
      case 'PageUp':
        index = Math.max(0, index - viewportRows)
        break
      case 'Enter':
      case ' ': {
        const item = this.#itemAt(index)
        if (item === undefined || this.#isDisabled(item)) return
        event.preventDefault()
        this.#activate(index, item, event.shiftKey, event.metaKey || event.ctrlKey)
        return
      }
      default:
        if (event.key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
          event.preventDefault()
          // A field in the `search` slot is the app's: the list cannot type into it, so a key jumps to a row instead.
          if (this.searchable && !this.querySelector(':scope > [slot="search"]')) this.#typeIntoSearchField(event.key)
          else this.#typeaheadTo(event.key)
        }
        return
    }

    event.preventDefault()
    this.#moveFocus(index)
  }

  #moveFocus(index: number) {
    const count = this.itemCount
    if (count === 0) return
    this.focusedIndex = Math.min(Math.max(index, 0), count - 1)
    this.#pendingFocus = true
    this.#virtualizer.scrollToIndex(this.focusedIndex)
  }

  /**
   * Keeps the roving tab stop inside the rendered window. Scrolling far away would otherwise leave no row with
   * `tabindex="0"`, and the list would drop out of the tab order entirely.
   */
  #syncFocusToWindow() {
    const { start, end } = this.#virtualizer.range
    if (end <= start) return
    const clamped = Math.min(Math.max(this.focusedIndex, start), end - 1)
    if (clamped === this.focusedIndex) return
    // Only chase the DOM focus when the list actually had it; otherwise just move the tab stop.
    if (this.shadowRoot?.activeElement) this.#pendingFocus = true
    this.focusedIndex = clamped
  }

  // --- misc ----------------------------------------------------------------------------------------------------

  #measureItemHeight() {
    const row = this.renderRoot.querySelector<HTMLElement>('.item')
    if (!row) return
    const height = row.getBoundingClientRect().height
    // Deliberately unrounded: a fraction of a pixel per row compounds to thousands of pixels over a long list.
    if (height > 0 && Math.abs(height - this.#measuredItemHeight) > 0.01) {
      this.#measuredItemHeight = height
      this.requestUpdate()
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-virtual-list': VirtualList
  }
}
