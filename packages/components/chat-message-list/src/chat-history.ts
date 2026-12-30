import { html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { guard } from 'lit/directives/guard.js'
import { repeat } from 'lit/directives/repeat.js'
import { styleMap } from 'lit/directives/style-map.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { ChatMessageList, type ChatMessageListEventMap } from './chat-message-list'
import { chatHistoryMessages } from './chat-history-messages'
import { MessageWindow } from './message-window'
import {
  MessagePages,
  type ChatHistoryDataSource,
  type ChatHistoryItem,
  type ChatHistoryItemHeightEstimator,
  type ChatHistoryItemRenderer,
} from './message-pages'
import styles from './chat-history.scss?inline'

export type {
  ChatHistoryDataSource,
  ChatHistoryItem,
  ChatHistoryItemContext,
  ChatHistoryItemHeightEstimator,
  ChatHistoryItemRenderer,
  ChatHistoryItemsRequest,
} from './message-pages'

/** Events fired by {@link ChatHistory}, keyed for `addEventListener`. */
export interface ChatHistoryEventMap extends ChatMessageListEventMap {
  'range-change': CustomEvent<{ start: number; end: number; mounted: number }>
}

export interface ChatHistory {
  addEventListener: TypedAddEventListener<ChatHistory, ChatHistoryEventMap>
  removeEventListener: TypedRemoveEventListener<ChatHistory, ChatHistoryEventMap>
}

/**
 * A `c2-chat-message-list` for a conversation of any length: it takes the messages as data and keeps only the ones
 * around the viewport on the page. Give it `items`, or a `dataSource` that loads pages from a server as the reader
 * scrolls. Rows of any height are measured as they show, and the reader's place holds while messages arrive, load
 * above or grow.
 *
 * Everything else is `c2-chat-message-list`: following the latest message, the jump button with its unread count,
 * `has-more`, and the variables. Messages written as children belong in that element.
 *
 * ```html
 * <c2-chat-history label="Ride notes" items='[{ "id": 1, "text": "The path is open again." }]'></c2-chat-history>
 * ```
 *
 * @tag c2-chat-history
 *
 * @slot - Not used: the messages come from `items` or `dataSource`, and children are not shown.
 * @slot start - Content above the first message, such as a conversation intro.
 * @slot loading - Indicator above the messages while `loading` is set, or over the viewport while a page loads.
 * @slot error - Content shown when a page fails to load. Call `retry()` to request it again.
 * @slot empty - Content shown while there are no messages.
 * @slot jump-icon - Icon inside the jump-to-latest button.
 *
 * @event {CustomEvent<{start: number, end: number, mounted: number}>} range-change - The window or the number of mounted rows changed. Zero-based start inclusive, end exclusive, including the buffer. Does not bubble.
 *
 * @csspart item - One message in the window.
 * @csspart loading - Status region wrapping the `loading` slot and its text fallback: above the messages while `loading` is set, over the viewport while a page loads.
 * @csspart error - Alert region wrapping the `error` slot and its fallback when a page fails to load.
 *
 * @accepts default c2-chat-message 0 - it is not shown: use `items` or `dataSource`
 */
@customElement('c2-chat-history')
export class ChatHistory extends ChatMessageList {
  static override styles = [ChatMessageList.styles, unsafeCSS(styles)]

  /** `error` while a page in view failed to load, `loading` while one is on its way, then `empty` or `ready`. Read after updateComplete. */
  override get dataState(): 'loading' | 'empty' | 'error' | 'ready' {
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

  /** Chronological messages with stable, unique ids. Replace the array to update it. */
  @property({ converter: jsonPropertyConverter }) items?: readonly ChatHistoryItem[]
  /** Pages loaded from a server as the reader scrolls. Takes precedence over `items`. Replace the source to reset the history. */
  @property({ attribute: false }) dataSource?: ChatHistoryDataSource
  /** Renders a message from { item, index }. Defaults to item.text, treated as plain text. */
  @property({ attribute: false }) renderItem?: ChatHistoryItemRenderer

  /** Estimates an unmeasured row's height in CSS pixels from { item, index }, excluding the gap. Defaults to 64 until data arrives or if the result is invalid. */
  @property({ attribute: false }) estimateItemHeight?: ChatHistoryItemHeightEstimator

  private readonly historyMsg = new LocalizeController(this, chatHistoryMessages)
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

  /** Scrolls to the latest message and follows new ones again. It jumps there, so that the pages between are not loaded. */
  override scrollToBottom(_behavior?: ScrollBehavior): void {
    if (!this.scroller) return
    this.setFollowing(true)
    this.window.top = Math.max(0, this.window.height - this.window.viewport)
    this.restorePosition = true
    this.requestUpdate()
  }

  /** Scrolls to a zero-based message index, clamped to the available history. The last rows align to the bottom. */
  scrollToIndex(index: number): void {
    if (!Number.isFinite(index)) return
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

  /** Requests any failed pages in the current window again. */
  retry(): void {
    this.pages.retry()
  }

  override connectedCallback() {
    super.connectedCallback()
    if (!this.hasUpdated) return
    this.restorePosition = true
    this.requestUpdate()
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    if (this.measureFrame !== undefined) cancelAnimationFrame(this.measureFrame)
    this.measureFrame = undefined
    this.measurements.clear()
    this.observed.clear()
    this.pages.clear()
  }

  // The base reads its slotted messages here; this element has none.
  protected override willUpdate(changed: PropertyValues<this>) {
    if (changed.has('dataSource')) {
      this.paused = false
      this.pages.clear()
    }
    if (changed.has('dataSource') || (!this.dataSource && changed.has('items')) || !this.hasUpdated) this.updateHistory(changed)
    else if (changed.has('estimateItemHeight')) this.reestimate()
    if (changed.has('loading')) {
      this.restorePosition = true
      if (!this.loading) this.loadRequested = false
    }
    if (this.following) this.window.top = Math.max(0, this.window.height - this.window.viewport)
    this.empty = this.window.count === 0
  }

  protected override readMessages() {}

  protected override observe() {
    if (this.resizeObserver || !this.scroller) return
    this.resizeObserver = new ResizeObserver((entries) => {
      // Measuring a row can bring another one into the buffer. Observe that next window in a
      // separate rendering cycle, outside the browser's resize notification loop.
      for (const entry of entries) this.measurements.set(entry.target, entry)
      this.measureFrame ??= requestAnimationFrame(() => {
        this.measureFrame = undefined
        this.measureWindow([...this.measurements.values()])
        this.measurements.clear()
      })
    })
    this.resizeObserver.observe(this.scroller)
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
  private keptMessage(previous: readonly ChatHistoryItem[], items: readonly ChatHistoryItem[], anchor: number) {
    let indexes: Map<ChatHistoryItem['id'], number> | undefined
    const find = (id?: ChatHistoryItem['id']) => {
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

  protected override updated() {
    if (!this.isConnected || !this.resizeObserver) return
    const observer = this.resizeObserver
    const rows = new Set(this.renderRoot.querySelectorAll<HTMLElement>('.history > .history-row'))
    for (const row of this.observed) if (!rows.has(row)) observer.unobserve(row)
    for (const row of rows) if (!this.observed.has(row)) observer.observe(row, { box: 'border-box' })
    this.observed = rows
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
          if (this.isConnected && !this.isUpdatePending) this.followIfClamped()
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

  protected override handleScroll() {
    const { scroller } = this
    if (!scroller) return
    if (this.window.count) {
      const { scrollTop } = scroller
      // Ignore the acknowledgement of a position we restored. It may have been rounded, or
      // clamped at the bottom before the last image was measured. Neither is a user scroll.
      if (this.restorePosition || scrollTop === this.lastScrollTop) return
      const model = this.window
      const previous = model.range()
      model.top = (scrollTop - this.windowStart()) * model.scale
      const next = model.range()
      if (previous.start !== next.start || previous.end !== next.end || model.scale !== 1) this.requestUpdate()
    }
    super.handleScroll()
  }

  /** A `dataSource` loads its own pages. */
  protected override get canLoadOlder() {
    return !this.dataSource && super.canLoadOlder
  }

  // Rows come and go as the reader scrolls: only new arrivals are read, from a region of their own.
  protected override get liveness() {
    return 'off' as const
  }

  protected override renderMessages(): unknown {
    return this.window.count ? this.renderHistory() : nothing
  }

  protected override renderNotice() {
    const state = this.dataState
    return html`
      ${
        state === 'error'
          ? html`<div part="error" class="history-notice" role="alert"><slot name="error">${this.historyMsg.t('error')}</slot></div>`
          : state === 'loading' && !this.loading
            ? html`<div part="loading" class="history-notice" role="status"><slot name="loading">${this.historyMsg.t('fetching')}</slot></div>`
            : nothing
      }
      <div class="c2-chat-message-list__visually-hidden" role="status">${this.announcement}</div>
    `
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
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-chat-history': ChatHistory
  }
}
