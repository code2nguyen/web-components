/** Stable identity and plain text for a message. Renderers can read additional application data. */
export interface ChatHistoryItem {
  id: string | number
  text: string
  data?: unknown
}

export interface ChatHistoryItemContext {
  item: ChatHistoryItem
  /** Zero-based index in the full conversation, oldest first. */
  index: number
}

/** Return anything Lit can render, such as a string, a node or a template containing a c2-chat-message. */
export type ChatHistoryItemRenderer = (context: ChatHistoryItemContext) => unknown

/** Estimated row height in CSS pixels, excluding the gap. A real measurement always takes priority. */
export type ChatHistoryItemHeightEstimator = (context: ChatHistoryItemContext) => number

export interface ChatHistoryItemsRequest {
  start: number
  count: number
  signal: AbortSignal
}

/** A snapshot with a known size. Supply a new source when the conversation changes. */
export interface ChatHistoryDataSource {
  total: number
  /** Resolve exactly count messages in chronological order, starting at the zero-based start index. */
  getItems(request: ChatHistoryItemsRequest): Promise<readonly ChatHistoryItem[]>
}

const PAGE_SIZE = 64
const pageOf = (index: number) => index - (index % PAGE_SIZE)

/** Keep the current window and a few recently visited pages. Ignore even non-cooperative stale requests. */
export class MessagePages {
  private cache = new Map<number, readonly ChatHistoryItem[]>()
  private pending = new Map<number, AbortController>()
  private failed = new Set<number>()

  constructor(private invalidate: (start?: number, items?: readonly ChatHistoryItem[]) => void) {}

  loadedPages() {
    return this.cache.entries()
  }

  get(index: number) {
    return this.cache.get(pageOf(index))?.[index % PAGE_SIZE]
  }

  hasError(index: number) {
    return this.failed.has(pageOf(index))
  }

  retry() {
    this.failed.clear()
    this.invalidate()
  }

  get loading() {
    return this.pending.size > 0
  }

  cancel() {
    for (const controller of this.pending.values()) controller.abort()
    this.pending.clear()
  }

  clear() {
    this.cancel()
    this.cache.clear()
    this.failed.clear()
  }

  load(source: ChatHistoryDataSource, start: number, end: number) {
    const first = pageOf(start)
    for (const [page, controller] of this.pending) {
      if (page < first || page >= end) {
        controller.abort()
        this.pending.delete(page)
      }
    }
    for (const page of this.failed) if (page < first || page >= end) this.failed.delete(page)
    for (let page = first; page < end; page += PAGE_SIZE) {
      const items = this.cache.get(page)
      if (items) {
        this.cache.delete(page)
        this.cache.set(page, items)
      } else if (!this.pending.has(page) && !this.failed.has(page)) {
        void this.fetchPage(source, page)
      }
    }
    for (const page of this.cache.keys()) {
      if (this.cache.size <= 6) break
      if (page < first || page >= end) this.cache.delete(page)
    }
  }

  private async fetchPage(source: ChatHistoryDataSource, start: number) {
    const controller = new AbortController()
    const { signal } = controller
    this.pending.set(start, controller)
    const count = Math.min(PAGE_SIZE, source.total - start)
    try {
      const items = await source.getItems({ start, count, signal })
      if (signal.aborted) return
      if (items.length !== count) throw new RangeError('Unexpected message count')
      this.cache.set(start, items)
    } catch {
      if (!signal.aborted) this.failed.add(start)
    } finally {
      if (!signal.aborted) {
        this.pending.delete(start)
        this.invalidate(start, this.cache.get(start))
      }
    }
  }
}
