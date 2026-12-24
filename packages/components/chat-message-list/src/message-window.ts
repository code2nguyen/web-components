import type { ChatMessageListItem, ChatMessageListItemHeightEstimator } from './message-pages.js'

// Stay below the smallest browser scroll-height limit, as in core's uniform VirtualScrollController.
const MAX_HEIGHT = 8_200_000
const ESTIMATE = 64
const BUFFER = 480

function estimate(estimator: ChatMessageListItemHeightEstimator, item: ChatMessageListItem, index: number) {
  const height = estimator({ item, index })
  return Number.isFinite(height) && height > 0 ? Math.max(1, height) : ESTIMATE
}

/** A sparse Fenwick tree of differences from the estimate. Appending doesn't resize the tree.
 * Neither a measurement nor a scrollbar jump walks the history. */
export class MessageWindow {
  // Local histories have all their metadata. Prefix sums keep the initial pass linear and
  // let the sparse tree below store just the differences introduced by actual measurements.
  private prefix?: Float64Array
  private predicted = new Set<number>()
  private heights = new Map<number, number>()
  private sums = new Map<number, number>()
  count = 0
  gap = 16
  viewport = 480
  // Logical offset of the viewport within the messages, excluding the start slot and list padding.
  top = 0

  // Reuse the unchanged prefix of an immutable list on append or streaming edits.
  // Return whether any existing measurements need to be rebased on a new estimate.
  setEstimates(items?: readonly ChatMessageListItem[], estimator?: ChatMessageListItemHeightEstimator, previous?: readonly ChatMessageListItem[]) {
    const old = this.prefix
    if (!items || !estimator) {
      this.prefix = undefined
      return !!old
    }
    let start = 0
    if (old && previous) {
      while (start < items.length && previous[start] === items[start]) start++
    }
    const prefix = old && old.length > items.length ? old : new Float64Array(items.length + 1 + Math.ceil(items.length / 8))
    if (old && prefix !== old) prefix.set(old.subarray(0, start + 1))
    let before = prefix[start]
    let rebase = !previous || !old
    for (let i = start; i < items.length; i++) {
      const next = old?.[i + 1] ?? 0
      const prior = next - before
      const height = old && previous?.[i] === items[i] ? prior : estimate(estimator, items[i], i)
      if (height !== prior && this.heights.has(i)) rebase = true
      prefix[i + 1] = prefix[i] + height
      before = next
    }
    this.prefix = prefix
    return rebase
  }

  // Remote histories can be much larger than the local cache. Apply estimates only as pages
  // arrive, without enumerating missing pages or overwriting measurements on a return visit.
  estimatePage(start: number, items: readonly ChatMessageListItem[], estimator: ChatMessageListItemHeightEstimator) {
    for (const [offset, item] of items.entries()) {
      const index = start + offset
      if (this.heights.has(index) && !this.predicted.has(index)) continue
      this.measure(index, estimate(estimator, item, index))
      this.predicted.add(index)
    }
  }

  measure(index: number, height: number) {
    height = Math.max(1, height)
    const base = this.prefix ? this.prefix[index + 1] - this.prefix[index] : ESTIMATE
    const delta = height - (this.heights.get(index) ?? base)
    this.predicted.delete(index)
    this.heights.set(index, height)
    if (!delta) return false
    for (let i = index + 1; i > 0 && i < 2 ** 31; i += i & -i) this.sums.set(i, (this.sums.get(i) ?? 0) + delta)
    return true
  }

  reset() {
    this.prefix = undefined
    this.predicted.clear()
    this.heights.clear()
    this.sums.clear()
  }

  // Carry each measurement to the index its message has now; a negative one drops it. A row that
  // only moved keeps its size, so the ResizeObserver never reports it again.
  remap(move: (index: number) => number, force = true) {
    if (!force && [...this.heights.keys()].every((index) => move(index) === index)) return
    const previous = this.heights
    this.heights = new Map()
    this.sums.clear()
    for (const index of this.predicted) previous.delete(index)
    this.predicted.clear()
    for (const [index, height] of previous) {
      const next = move(index)
      if (next >= 0 && next < this.count) this.measure(next, height)
    }
  }

  offset(index: number) {
    let y = (this.prefix?.[index] ?? index * ESTIMATE) + index * this.gap
    for (let i = index; i > 0; i -= i & -i) y += this.sums.get(i) ?? 0
    return y
  }

  indexAt(y: number) {
    let low = 0
    let high = Math.max(0, this.count - 1)
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (this.offset(mid) > y) high = mid - 1
      else low = mid
    }
    return low
  }

  get height() {
    return Math.max(0, this.offset(this.count) - this.gap)
  }

  get physicalHeight() {
    return Math.min(this.height, MAX_HEIGHT)
  }

  get scale() {
    return this.height > MAX_HEIGHT ? (this.height - this.viewport) / (MAX_HEIGHT - this.viewport) : 1
  }

  range() {
    const start = this.indexAt(this.top - BUFFER)
    const end = Math.min(this.count, this.indexAt(this.top + this.viewport + BUFFER) + 1)
    return { start, end }
  }
}
