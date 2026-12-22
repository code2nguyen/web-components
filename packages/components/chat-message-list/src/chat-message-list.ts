import { observeDataState, type DataStateChangeDetail } from '@c2n/core/data-helper.js'
import { LitElement, html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { guard } from 'lit/directives/guard.js'
import { repeat } from 'lit/directives/repeat.js'
import { styleMap } from 'lit/directives/style-map.js'
import { query, state } from 'lit/decorators.js'
import { property, jsonPropertyConverter, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { hasSlottedContent } from '@c2n/core/dom-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { chatMessageListMessages } from './messages.js'
import styles from './chat-message-list.scss?inline'
import { MessageWindow } from './message-window.js'
import {
  MessagePages,
  type ChatMessageListDataSource,
  type ChatMessageListItem,
  type ChatMessageListItemHeightEstimator,
  type ChatMessageListItemRenderer,
} from './message-pages.js'

export type {
  ChatMessageListDataSource,
  ChatMessageListItem,
  ChatMessageListItemContext,
  ChatMessageListItemHeightEstimator,
  ChatMessageListItemRenderer,
  ChatMessageListItemsRequest,
} from './message-pages.js'

/** Distance from the bottom, in pixels, that still counts as reading the latest message. */
const BOTTOM_THRESHOLD = 24
/** Distance from the top, in pixels, at which `load-older` is requested. */
const TOP_THRESHOLD = 64

/** Events fired by {@link ChatMessageList}, keyed for `addEventListener`. */
export interface ChatMessageListEventMap {
  'data-state-change': CustomEvent<DataStateChangeDetail>
  'range-change': CustomEvent<{ start: number; end: number; mounted: number }>
  'load-older': CustomEvent<void>
  'at-bottom-change': CustomEvent<boolean>
}

export interface ChatMessageList {
  addEventListener: TypedAddEventListener<ChatMessageList, ChatMessageListEventMap>
  removeEventListener: TypedRemoveEventListener<ChatMessageList, ChatMessageListEventMap>
}

/**
 * Scrolling conversation log that keeps the latest message in view, offers a jump back to it with an unread count,
 * and requests older history when the reader scrolls to the top. Compose it with `c2-chat-message` rows and a
 * `c2-chat-input` to build a chat room or chatbot.
 *
 * Give the element a height or place it in a flex column. For long conversations, supply items or a paged
 * dataSource to render a measured window of messages and keep the rest out of the DOM.
 *
 * @tag c2-chat-message-list
 *
 * @slot - Conversation rows, usually `c2-chat-message` elements. Any element counts as one message.
 * @slot start - Content above the first message, such as a "Load earlier messages" button or a conversation intro.
 * @slot loading - Indicator above messages while `loading` is set or over the viewport while a virtual page loads.
 * @slot error - Content shown when a virtual page fails to load. Call retry() to request it again.
 * @slot empty - Content shown while the list has no messages.
 * @slot jump-icon - Icon inside the jump-to-latest button.
 *
 * @event {CustomEvent<DataStateChangeDetail>} data-state-change - After a transition, read `detail.previous` and `detail.state`. Does not bubble or fire on first render.
 * @event {CustomEvent<{start: number, end: number, mounted: number}>} range-change - Virtual window or mounted row count changed. Zero-based start inclusive, end exclusive, including the buffer. Does not bubble.
 * @event {CustomEvent<void>} load-older - Fired once when the reader scrolls near the top while `has-more` is set and `loading` is not. Does not bubble.
 * @event {CustomEvent<boolean>} at-bottom-change - Fired when the list starts or stops following the latest message; `detail` is `true` at the bottom. Does not bubble.
 *
 * @csspart scroller - The focusable scrolling `log` region.
 * @csspart content - Column wrapping the start slot, the loading indicator, the default slot of messages and the empty region; sets their spacing and does not style inside assigned messages.
 * @csspart loading - Region wrapping the `loading` slot and its text fallback.
 * @csspart error - Alert region wrapping the error slot and its fallback when a virtual page fails to load.
 * @csspart item - One measured message in the virtual window.
 * @csspart empty - Region wrapping the `empty` slot, shown only while no messages are assigned.
 * @csspart jump-button - Floating button that scrolls to the latest message.
 * @csspart badge - Unread message count inside the jump button.
 *
 * @cssproperty {color} [--c2-chat-message-list--background=transparent]
 * @cssproperty {outline} [--c2-chat-message-list__scroller__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {scrollbar-width} [--c2-chat-message-list__scrollbar--width=thin] - `scrollbar-width` of the log: `thin`, `auto` or `none`.
 * @cssproperty {pixel} [--c2-chat-message-list__scrollbar--size=8px] - Scrollbar thickness in browsers without `scrollbar-color` (Safari before 26).
 * @cssproperty {color} [--c2-chat-message-list__scrollbar__track--color=transparent]
 * @cssproperty {color} [--c2-chat-message-list__scrollbar__thumb--color=color-mix(in srgb, currentColor 22%, transparent)]
 * @cssproperty {color} [--c2-chat-message-list__scrollbar__thumb__hover--color=color-mix(in srgb, currentColor 40%, transparent)]
 * @cssproperty {padding} [--c2-chat-message-list__content--padding=16px]
 * @cssproperty {pixel} [--c2-chat-message-list__content--gap=16px]
 * @cssproperty {margin} [--c2-chat-message-list__content--margin-top=auto]
 * @cssproperty {color} [--c2-chat-message-list__loading--color=#71717a]
 * @cssproperty {font-size} [--c2-chat-message-list__loading--font-size=12px]
 * @cssproperty {color} [--c2-chat-message-list__empty--color=#6b6b74]
 * @cssproperty {font-size} [--c2-chat-message-list__empty--font-size=14px]
 * @cssproperty {pixel} [--c2-chat-message-list__jump-button--size=32px] - Height and minimum width of the jump button.
 * @cssproperty {pixel} [--c2-chat-message-list__jump-button--bottom=16px]
 * @cssproperty {border} [--c2-chat-message-list__jump-button--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-chat-message-list__jump-button--border-radius=999px]
 * @cssproperty {color} [--c2-chat-message-list__jump-button--background=#ffffff]
 * @cssproperty {color} [--c2-chat-message-list__jump-button--color=#18181b]
 * @cssproperty {box-shadow} [--c2-chat-message-list__jump-button--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {color} [--c2-chat-message-list__jump-button__hover--background=#f4f4f5]
 * @cssproperty {outline} [--c2-chat-message-list__jump-button__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-chat-message-list__jump-icon--size=18px] - Width and height of the jump icon.
 * @cssproperty {color} [--c2-chat-message-list__badge--background=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-chat-message-list__badge--color=#ffffff]
 * @cssproperty {font-size} [--c2-chat-message-list__badge--font-size=12px]
 * @cssproperty {font-weight} [--c2-chat-message-list__badge--font-weight=600]
 *
 * @slotcomponent c2-chat-message
 * @accepts default c2-chat-message
 */
@customElement('c2-chat-message-list')
export class ChatMessageList extends LitElement {
  constructor() {
    super()
    observeDataState(this)
  }

  /** Primary data status. Read after updateComplete. Errors take precedence over loading and empty results. */
  get dataState(): 'loading' | 'empty' | 'error' | 'ready' {
    const model = this.window
    let pending = this.loading
    if (this.dataSource && model.count) {
      const last = model.indexAt(model.top + model.viewport)
      for (let index = model.indexAt(model.top); index <= last; index++) {
        if (this.pages.hasError(index)) return 'error'
        if (!this.paused && !this.pages.get(index)) pending = true
      }
    }
    if (pending) return 'loading'
    return this.empty || (this.paused && this.dataSource && this.pages.loadedPages().next().done) ? 'empty' : 'ready'
  }

  static override styles = unsafeCSS(styles)

  /** Accessible name of the conversation log. Empty, it is the `label` message ("Conversation"). */
  @property() label = ''
  /** Enables `load-older` for slotted messages and items. A dataSource handles paging directly. */
  @property({ type: Boolean, reflect: true, attribute: 'has-more' }) hasMore = false
  /** Shows the `loading` slot, marks the log busy and holds back further `load-older` events. */
  @property({ type: Boolean, reflect: true }) loading = false
  /** Accessible name of the jump-to-latest button. Empty, it is the `jump` message ("Jump to latest message"). */
  @property({ attribute: 'jump-label' }) jumpLabel = ''

  /** Chronological messages with stable, unique ids. Supplying an array enables variable-height virtualization instead of the default slot. Replace the array to update it. */
  @property({ converter: jsonPropertyConverter }) items?: readonly ChatMessageListItem[]
  /** Paged virtual history. Takes precedence over items and slotted messages. Replace the source to reset the history. */
  @property({ attribute: false }) dataSource?: ChatMessageListDataSource
  /** Renders a virtual message from { item, index }. Defaults to item.text, treated as plain text. */
  @property({ attribute: false }) renderItem?: ChatMessageListItemRenderer

  /** Estimates an unmeasured virtual row's height in CSS pixels from { item, index }, excluding the gap. Defaults to 64 until data arrives or if the result is invalid. */
  @property({ attribute: false }) estimateItemHeight?: ChatMessageListItemHeightEstimator

  private readonly window = new MessageWindow()
  private readonly pages = new MessagePages((start, items) => {
    if (start !== undefined && items && this.estimateItemHeight) {
      const model = this.window
      const anchor = model.indexAt(model.top + model.gap)
      const before = model.offset(anchor)
      model.estimatePage(start, items, this.estimateItemHeight)
      model.top += model.offset(anchor) - before
      this.restorePosition = true
    }
    this.requestUpdate()
  })
  private observed = new Set<HTMLElement>()
  private rendered?: { start: number; end: number; mounted: number }
  private restorePosition = false
  private measureFrame?: number
  private measurements = new Map<Element, ResizeObserverEntry>()
  private announcement = ''

  private get virtual() {
    return !!this.dataSource || Array.isArray(this.items)
  }

  private readonly msg = new LocalizeController(this, chatMessageListMessages)

  /** Whether the list follows new messages, i.e. the reader is at the bottom. */
  @state() private following = true
  @state() private unread = 0
  @state() private empty = true

  // Keep the first render identical to SSR, then reconcile rows assigned before upgrade.
  private readonly hydration = new SlotReplayController(this, () => this.readMessages())

  @query('.c2-chat-message-list__scroller') private scroller?: HTMLElement
  @query('.c2-chat-message-list__content') private content?: HTMLElement

  private resizeObserver?: ResizeObserver
  private lastScrollTop = 0
  private lastScrollHeight = 0
  private firstMessage: Element | null = null
  private lastMessage: Element | null = null
  private prependPending = false
  private loadRequested = false

  /** Whether the list is at the bottom and follows new messages. */
  get atBottom(): boolean {
    return this.following
  }

  /** Number of messages appended since the reader scrolled away from the bottom. */
  get unreadCount(): number {
    return this.unread
  }

  /** Scrolls to the latest message and follows new ones again. Virtual histories jump directly to avoid loading intermediate pages. */
  scrollToBottom(behavior: ScrollBehavior = 'auto'): void {
    const scroller = this.scroller
    if (!scroller) return
    this.setFollowing(true)
    if (this.virtual) {
      this.window.top = Math.max(0, this.window.height - this.window.viewport)
      this.restorePosition = true
      this.requestUpdate()
      return
    }
    scroller.scrollTo({ top: scroller.scrollHeight, behavior })
  }

  /** Scrolls to a zero-based virtual message index, clamped to the available history. The last rows align to the bottom. */
  scrollToIndex(index: number): void {
    if (!this.virtual || !Number.isFinite(index)) return
    if (this.isUpdatePending) {
      void this.updateComplete.then(() => this.scrollToIndex(index))
      return
    }
    const model = this.window
    if (!model.count) return
    const target = Math.min(model.count - 1, Math.max(0, Math.floor(index)))
    model.top = model.offset(target)
    this.setFollowing(target === model.count - 1)
    this.restorePosition = true
    this.requestUpdate()
  }

  private paused = false

  /** Drops cached history and fetches the current window again. */
  refresh(): void {
    this.paused = false
    this.pages.clear()
    this.requestUpdate()
  }

  /** Stops pending history requests until refresh or a new source. */
  cancelLoad(): void {
    if (!this.pages.loading) return
    this.paused = true
    this.pages.cancel()
    this.requestUpdate()
  }

  /** Requests any failed pages in the current virtual window again. */
  retry(): void {
    this.pages.retry()
  }

  override connectedCallback() {
    super.connectedCallback()
    if (this.hasUpdated) {
      this.observe()
      if (this.virtual) {
        this.restorePosition = true
        this.requestUpdate()
      }
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.resizeObserver?.disconnect()
    this.resizeObserver = undefined
    if (this.measureFrame !== undefined) cancelAnimationFrame(this.measureFrame)
    this.measureFrame = undefined
    this.measurements.clear()
    this.observed.clear()
    this.pages.clear()
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    if (changed.has('dataSource')) {
      this.paused = false
      this.pages.clear()
    }
    if (this.virtual) {
      if (changed.has('dataSource') || (!this.dataSource && changed.has('items')) || !this.hasUpdated) this.updateHistory(changed)
      else if (changed.has('estimateItemHeight')) this.reestimate()
      if (changed.has('loading')) {
        this.restorePosition = true
        if (!this.loading) this.loadRequested = false
      }
      if (this.following) this.window.top = Math.max(0, this.window.height - this.window.viewport)
      this.empty = this.window.count === 0
      return
    }
    if (this.rendered) {
      this.rendered = undefined
      this.window.reset()
      this.empty = !hasSlottedContent(this)
      this.following = true
      this.unread = 0
    }
    if (!this.hasUpdated && !this.hydration.hydrating) this.empty = !hasSlottedContent(this)
    if (changed.has('loading') && this.hasUpdated) {
      if (!this.loading) this.loadRequested = false
      // The indicator sits above the messages; showing or hiding it must not move them.
      this.expectPrepend()
    }
  }

  protected override firstUpdated() {
    this.observe()
    if (this.scroller) this.scroller.scrollTop = this.scroller.scrollHeight
  }

  private observe() {
    if (this.resizeObserver || !this.scroller || !this.content) return
    this.resizeObserver = new ResizeObserver((entries) => {
      if (!this.virtual) return this.handleResize()
      // Measuring a row can bring another one into the buffer. Observe that next window in a
      // separate rendering cycle, outside the browser's resize notification loop.
      for (const entry of entries) this.measurements.set(entry.target, entry)
      this.measureFrame ??= requestAnimationFrame(() => {
        this.measureFrame = undefined
        if (this.virtual) this.measureWindow([...this.measurements.values()])
        this.measurements.clear()
      })
    })
    this.resizeObserver.observe(this.scroller)
    if (!this.virtual) this.resizeObserver.observe(this.content)
  }

  private reestimate() {
    const model = this.window
    const anchor = model.indexAt(model.top + model.gap)
    const before = model.offset(anchor)
    model.setEstimates(this.dataSource ? undefined : this.items, this.estimateItemHeight)
    model.remap((index) => index)
    if (this.dataSource && this.estimateItemHeight) {
      for (const [start, items] of this.pages.loadedPages()) model.estimatePage(start, items, this.estimateItemHeight)
    }
    model.top += model.offset(anchor) - before
    this.restorePosition = true
  }

  private updateHistory(changed: PropertyValues<this>) {
    const model = this.window
    const previous = changed.get('items')
    const items = this.dataSource ? undefined : this.items
    const oldCount = model.count
    const anchor = model.indexAt(model.top + model.gap)
    const count = this.dataSource?.total ?? items?.length ?? 0
    model.count = Number.isSafeInteger(count) && count > 0 && count < 2 ** 31 ? count : 0
    this.restorePosition = true
    this.loadRequested = false
    this.announcement = ''
    if (items && previous?.length && !changed.get('dataSource') && items.length) {
      // Match the visible message and the previous tail by id on prepend or trim.
      const last = previous[previous.length - 1].id
      const end = items[oldCount - 1]?.id === last ? oldCount - 1 : items.findIndex((item) => item.id === last)
      const kept = this.keptMessage(previous, items, anchor)
      if (kept) {
        const { row, next, find } = kept
        const shift = next - row
        const inset = model.top - model.offset(row)
        const rebase = model.setEstimates(items, this.estimateItemHeight, changed.has('estimateItemHeight') ? undefined : previous)
        model.remap((index) => (index === row || items[index + shift]?.id === previous[index]?.id ? index + shift : find(previous[index]?.id)), rebase)
        // The place of a deleted message can lie above the start, where the list cannot scroll.
        model.top = Math.max(-this.windowStart(), model.offset(next) + inset)
        if (end >= 0 && end < items.length - 1) {
          if (!this.following) this.unread += items.length - 1 - end
          this.announcement = items[items.length - 1].text
        }
        return
      }
    }
    model.reset()
    model.setEstimates(items, this.estimateItemHeight)
    this.following = true
    this.unread = 0
    model.top = 0
  }

  /**
   * The message that holds the reading position when the array is replaced: the first visible one, the one that took
   * its place under a new id (a reply that finished streaming), or the nearest one left. Undefined when most are
   * gone and others came: that is another conversation, even if both start with the same greeting.
   */
  private keptMessage(previous: readonly ChatMessageListItem[], items: readonly ChatMessageListItem[], anchor: number) {
    let indexes: Map<ChatMessageListItem['id'], number> | undefined
    const find = (id?: ChatMessageListItem['id']) => {
      indexes ??= new Map(items.map((item, index) => [item.id, index]))
      return id === undefined ? -1 : (indexes.get(id) ?? -1)
    }
    const at = (row: number) => (items[row]?.id === previous[row]?.id ? row : find(previous[row]?.id))
    if (at(anchor) >= 0) return { row: anchor, next: at(anchor), find }
    const left = previous.filter((item) => find(item.id) >= 0).length
    if (left * 2 < previous.length && left < items.length) return
    let row = anchor + 1
    while (row < previous.length && at(row) < 0) row++
    if (row >= previous.length) for (row = anchor - 1; row >= 0 && at(row) < 0;) row--
    if (row < 0) return
    const next = anchor ? at(anchor - 1) + 1 : 0
    // Its neighbours are still side by side around one new message; with more between them, history was inserted there.
    const adjacent = row < anchor || at(row) === next + 1
    const replaced = adjacent && (!anchor || next > 0) && next < items.length && !previous.some((item) => item.id === items[next].id)
    return replaced ? { row: anchor, next, find } : { row, next: at(row), find }
  }

  private windowStart() {
    const viewport = this.scroller!
    const surface = this.renderRoot.querySelector<HTMLElement>('.history')
    if (!surface) return 0
    return surface.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop
  }

  private measureWindow(entries: ResizeObserverEntry[]) {
    const model = this.window
    const scroller = this.scroller!
    const anchor = model.indexAt(model.top + model.gap)
    const before = model.offset(anchor)
    const gap = parseFloat(getComputedStyle(this.content!).rowGap) || 0
    let changed = model.viewport !== scroller.clientHeight || gap !== model.gap
    model.viewport = scroller.clientHeight
    model.gap = gap
    for (const entry of entries) {
      const row = entry.target as HTMLElement
      if (this.observed.has(row) && entry.borderBoxSize[0].inlineSize > 0) {
        if (model.measure(Number(row.dataset.index), entry.borderBoxSize[0].blockSize)) changed = true
      }
    }
    if (!changed) return this.followIfClamped()
    // Keep the first visible message at the same screen coordinate, including changes to rows above it.
    model.top += model.offset(anchor) - before
    this.restorePosition = true
    this.requestUpdate()
  }

  // An index near the end can be clamped to the bottom without a user scroll event.
  // Wait for the tail rows to be measured before deciding to follow new arrivals.
  private followIfClamped() {
    const scroller = this.scroller!
    if (this.following || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 1) return
    const model = this.window
    const first = model.indexAt(model.top)
    let remaining = model.count - first
    // An image may have grown since the last ResizeObserver delivery. Pinning now would
    // scroll the requested message out of view when the new measurement comes in.
    for (const row of this.observed) {
      const index = Number(row.dataset.index)
      if (index < first) continue
      const height = model.offset(index + 1) - model.offset(index) - model.gap
      if (Math.abs(height - row.getBoundingClientRect().height) > 0.5) return
      remaining--
    }
    if (!remaining) this.setFollowing(true)
  }

  protected override updated(changed: PropertyValues<this>) {
    if (!this.isConnected || !this.resizeObserver) return
    if (!this.virtual && !this.observed.size && !changed.has('items') && !changed.has('dataSource')) return
    const observer = this.resizeObserver
    if (changed.has('items') || changed.has('dataSource')) {
      if (this.virtual) observer.unobserve(this.content!)
      else observer.observe(this.content!)
    }
    const rows = new Set(this.renderRoot.querySelectorAll<HTMLElement>('.history > .history-row'))
    for (const row of this.observed) if (!rows.has(row)) observer.unobserve(row)
    for (const row of rows) if (!this.observed.has(row)) observer.observe(row, { box: 'border-box' })
    this.observed = rows
    if (!this.virtual) return
    const model = this.window
    const scroller = this.scroller!
    const { start, end } = model.range()
    if (this.restorePosition) {
      this.restorePosition = false
      scroller.scrollTop = this.following ? scroller.scrollHeight : this.windowStart() + model.top / model.scale
      this.lastScrollTop = scroller.scrollTop
      this.lastScrollHeight = scroller.scrollHeight
      if (!this.following) {
        void this.updateComplete.then(() => {
          if (this.isConnected && this.virtual && !this.isUpdatePending) this.followIfClamped()
        })
      }
    }
    if (this.isConnected && !this.paused && this.dataSource) this.pages.load(this.dataSource, start, end)
    const mounted = rows.size
    if (this.rendered?.start !== start || this.rendered.end !== end || this.rendered.mounted !== mounted) {
      this.rendered = { start, end, mounted }
      this.dispatchEvent(new CustomEvent('range-change', { detail: { start, end, mounted } }))
    }
  }

  private renderHistory() {
    const model = this.window
    const { start, end } = model.range()
    const rows = []
    const adjustment = model.top - model.top / model.scale
    for (let index = start; index < end; index++) {
      const item = this.dataSource ? this.pages.get(index) : this.items?.[index]
      if (item) rows.push({ item, index })
    }
    return html`
      <div class="history" style=${styleMap({ height: model.physicalHeight + 'px' })}>
        ${repeat(
          rows,
          ({ item }) => item.id,
          ({ index, item }) =>
            html` <div class="history-row" data-index=${index} part="item" style=${styleMap({ top: model.offset(index) - adjustment + 'px' })}>
              ${guard([this.renderItem, item, index], () => (this.renderItem ? this.renderItem({ item, index }) : item.text))}
            </div>`,
        )}
      </div>
    `
  }

  private handleResize() {
    const scroller = this.scroller
    if (!scroller) return
    if (this.following) {
      scroller.scrollTop = scroller.scrollHeight
    } else if (this.prependPending) {
      // Older messages were inserted above the viewport: keep the messages being read in place.
      scroller.scrollTop = this.lastScrollTop + scroller.scrollHeight - this.lastScrollHeight
    }
    this.prependPending = false
    this.lastScrollTop = scroller.scrollTop
    this.lastScrollHeight = scroller.scrollHeight
  }

  private handleScroll() {
    const scroller = this.scroller
    if (!scroller) return
    const { scrollTop, scrollHeight, clientHeight } = scroller
    const atBottom = scrollHeight - scrollTop - clientHeight <= BOTTOM_THRESHOLD
    const movedUp = scrollTop < this.lastScrollTop
    if (this.virtual && this.window.count) {
      // Ignore the acknowledgement of a position we restored. It may have been rounded, or
      // clamped at the bottom before the last image was measured. Neither is a user scroll.
      if (this.restorePosition || scrollTop === this.lastScrollTop) return
      const model = this.window
      const previous = model.range()
      model.top = (scrollTop - this.windowStart()) * model.scale
      const next = model.range()
      if (previous.start !== next.start || previous.end !== next.end || model.scale !== 1) this.requestUpdate()
    }
    // Content growth or a smooth scroll towards the bottom never unpins the list, only the reader scrolling up.
    this.setFollowing(atBottom || (this.following && !movedUp))

    if (scrollTop > TOP_THRESHOLD) {
      this.loadRequested = false
    } else if (movedUp && !this.dataSource && this.hasMore && !this.loading && !this.loadRequested) {
      this.loadRequested = true
      this.dispatchEvent(new CustomEvent('load-older'))
    }
    this.lastScrollTop = scrollTop
    this.lastScrollHeight = scrollHeight
  }

  private readMessages() {
    if (this.virtual) return
    const messages = this.renderRoot.querySelector<HTMLSlotElement>('slot:not([name])')!.assignedElements()
    const previousFirst = this.firstMessage
    const previousLast = this.lastMessage
    if (previousFirst && messages[0] !== previousFirst && messages.includes(previousFirst)) {
      this.expectPrepend()
    }
    if (!this.following && previousLast) {
      const index = messages.indexOf(previousLast)
      if (index >= 0) this.unread += messages.length - 1 - index
    }
    this.firstMessage = messages[0] ?? null
    this.lastMessage = messages[messages.length - 1] ?? null
    this.empty = messages.length === 0
    this.loadRequested = false
  }

  /** Marks the next resize as content inserted above the viewport. */
  private expectPrepend() {
    if (this.following || this.prependPending) return
    this.prependPending = true
    // A prepend that changes no size produces no resize callback; drop the flag before the next unrelated one.
    requestAnimationFrame(() => requestAnimationFrame(() => (this.prependPending = false)))
  }

  private setFollowing(following: boolean) {
    if (following) this.unread = 0
    if (following === this.following) return
    this.following = following
    this.dispatchEvent(new CustomEvent('at-bottom-change', { detail: following }))
  }

  private handleJump() {
    const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.scrollToBottom(reduceMotion ? 'auto' : 'smooth')
    // The button hides once the list follows again; keep focus inside the conversation.
    this.scroller?.focus({ preventScroll: true })
  }

  override render() {
    const model = this.window
    const state = this.dataState
    const pending = state === 'loading'
    const failed = state === 'error'
    return html`
      <div
        class="c2-chat-message-list__scroller"
        part="scroller"
        role="log"
        aria-label=${this.label || this.msg.t('label')}
        aria-live=${this.virtual ? 'off' : 'polite'}
        aria-relevant="additions"
        aria-busy=${pending ? 'true' : 'false'}
        tabindex="0"
        @scroll=${this.handleScroll}
      >
        <div class="c2-chat-message-list__content" part="content">
          <slot name="start"></slot>
          ${pending && this.loading ? html`<div class="c2-chat-message-list__loading" part="loading"><slot name="loading">${this.msg.t('loading')}</slot></div>` : nothing}
          ${this.virtual ? (model.count ? this.renderHistory() : nothing) : html`<slot @slotchange=${this.readMessages}></slot>`}
          <div class="c2-chat-message-list__empty" part="empty" ?hidden=${state !== 'empty'}><slot name="empty"></slot></div>
        </div>
      </div>
      ${
        failed
          ? html`<div part="error" class="history-notice" role="alert"><slot name="error">${this.msg.t('error')}</slot></div>`
          : pending && !this.loading
            ? html`<div part="loading" class="history-notice" role="status"><slot name="loading">${this.msg.t('fetching')}</slot></div>`
            : nothing
      }
      ${this.virtual ? html`<div class="c2-chat-message-list__visually-hidden" role="status">${this.announcement}</div>` : nothing}
      <button class="c2-chat-message-list__jump-button" part="jump-button" type="button" ?hidden=${this.following} @click=${this.handleJump}>
        <span class="c2-chat-message-list__visually-hidden">${this.jumpLabel || this.msg.t('jump')}</span>
        <span class="c2-chat-message-list__jump-icon" aria-hidden="true">
          <slot name="jump-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 5v14M19 12l-7 7-7-7" />
            </svg>
          </slot>
        </span>
        ${this.unread > 0 ? html`<span class="c2-chat-message-list__badge" part="badge">${this.unread}</span>` : nothing}
      </button>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-chat-message-list': ChatMessageList
  }
}
