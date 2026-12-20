import type { VirtualScrollRange } from '@c2n/core/controllers/virtual-scroll.js'

/** The same conservative scroll-height limit used by the uniform virtualizer. */
const MAX_SCROLL_HEIGHT = 8_200_000

/** Count entries smaller than `line` in a sorted list of display lines. */
export function detailCountBefore(lines: readonly number[], line: number): number {
  let low = 0
  let high = lines.length
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (lines[middle] < line) low = middle + 1
    else high = middle
  }
  return low
}

// A Fenwick tree stores only the differences from the estimate. Unvisited rows cost no memory, even for a million-row
// source. Split the integer into two words so remote totals do not overflow JavaScript's 32-bit bitwise operators.
function lowBit(index: number): number {
  const lower = index >>> 0
  if (lower) return (lower & -lower) >>> 0
  const upper = index / 0x100000000
  return (upper & -upper) * 0x100000000
}

type Measurement = { height: number; row: unknown }

class SparseHeights {
  #count = 0
  #estimate = 0
  #measured = new Map<number, Measurement>()
  #tree = new Map<number, number>()

  configure(count: number, estimate: number, keep: (index: number, row: unknown) => boolean) {
    this.#count = count
    this.#estimate = estimate
    this.#tree.clear()
    for (const [index, measured] of this.#measured) {
      if (index >= count || !keep(index, measured.row)) this.#measured.delete(index)
      else this.#add(index, measured.height - estimate)
    }
  }

  #add(index: number, delta: number) {
    if (!delta) return
    for (let entry = index + 1; entry <= this.#count; entry += lowBit(entry)) {
      const value = (this.#tree.get(entry) ?? 0) + delta
      if (value) this.#tree.set(entry, value)
      else this.#tree.delete(entry)
    }
  }

  measure(index: number, height: number, row: unknown): boolean {
    if (!Number.isSafeInteger(index) || index < 0 || index >= this.#count || !Number.isFinite(height) || height <= 0) return false
    const measured = this.#measured.get(index)
    const old = measured?.height ?? this.#estimate
    if (Math.abs(old - height) < 0.01 && measured?.row === row) return false
    this.#measured.set(index, { height, row })
    this.#add(index, height - old)
    return Math.abs(old - height) >= 0.01
  }

  height(index: number): number {
    return this.#measured.get(index)?.height ?? this.#estimate
  }

  prefix(end: number): number {
    let result = 0
    for (let entry = end; entry > 0; entry -= lowBit(entry)) result += this.#tree.get(entry) ?? 0
    return result
  }
}

interface Anchor {
  index: number
  within: number
}

/** Offset model for a measured table. A display line consists of a body row and, optionally, its open detail panel. */
export class VariableRowWindow {
  #body = new SparseHeights()
  #details = new SparseHeights()
  #count = 0
  #estimate = 36
  #detailEstimate = 0
  #open: readonly number[] = []

  configure(count: number, estimate: number, open: readonly number[], detailEstimate: number, rowAt: (index: number) => unknown, reset: boolean) {
    // Fenwick indices must be integers. A malformed paging option or remote total must not enter the offset model.
    this.#count = Number.isFinite(count) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(count))) : 0
    this.#estimate = Number.isFinite(estimate) && estimate > 0 ? estimate : 36
    this.#detailEstimate = Number.isFinite(detailEstimate) && detailEstimate > 0 ? detailEstimate : 0
    this.#open = open
    const retained = (index: number, row: unknown) => !reset && rowAt(index) === row
    this.#body.configure(this.#count, this.#estimate, retained)
    const expanded = new Set(open)
    this.#details.configure(this.#count, this.#detailEstimate, (index, row) => expanded.has(index) && retained(index, row))
  }

  measure(index: number, body: number, detail: number | undefined, row: unknown): boolean {
    const bodyChanged = this.#body.measure(index, body, row)
    const detailChanged = detail !== undefined && this.#details.measure(index, detail, row)
    return bodyChanged || detailChanged
  }

  #top(index: number): number {
    return index * this.#estimate + detailCountBefore(this.#open, index) * this.#detailEstimate + this.#body.prefix(index) + this.#details.prefix(index)
  }

  #indexAt(offset: number): number {
    let low = 0
    let high = this.#count
    while (low < high) {
      const middle = low + Math.floor((high - low) / 2)
      if (this.#top(middle) <= offset) low = middle + 1
      else high = middle
    }
    return Math.max(0, low - 1)
  }

  #scale(total: number, room: number): number {
    return total > MAX_SCROLL_HEIGHT && room < MAX_SCROLL_HEIGHT ? (total - room) / (MAX_SCROLL_HEIGHT - room) : 1
  }

  #physical(offset: number, room: number): number {
    const total = this.#top(this.#count)
    return Math.max(0, Math.min(Math.max(0, total - room), offset)) / this.#scale(total, room)
  }

  anchor(scrollTop: number, room: number): Anchor {
    const offset = scrollTop * this.#scale(this.#top(this.#count), room)
    const index = this.#indexAt(offset)
    return { index, within: Math.max(0, offset - this.#top(index)) }
  }

  restore(anchor: Anchor, room: number): number {
    if (!this.#count) return 0
    const index = Math.min(anchor.index, this.#count - 1)
    const top = this.#top(index)
    return this.#physical(top + Math.min(anchor.within, Math.max(0, this.#top(index + 1) - top - 1)), room)
  }

  scrollTo(index: number, scrollTop: number, room: number): number {
    if (!this.#count) return 0
    if (!Number.isFinite(index)) return scrollTop
    index = Math.max(0, Math.min(this.#count - 1, Math.floor(index)))
    const offset = scrollTop * this.#scale(this.#top(this.#count), room)
    const top = this.#top(index)
    const height = this.#body.height(index)
    if (top < offset || height > room) return this.#physical(top, room)
    if (top + height > offset + room) return this.#physical(top + height - room, room)
    return scrollTop
  }

  range(scrollTop: number, room: number, overscan: number): VirtualScrollRange {
    if (!this.#count) return { start: 0, end: 0, paddingTop: 0, paddingBottom: 0 }
    const total = this.#top(this.#count)
    const offset = scrollTop * this.#scale(total, room)
    const start = Math.max(0, this.#indexAt(offset) - overscan)
    const end = Math.min(this.#count, this.#indexAt(offset + room) + 1 + overscan)
    const paddingTop = Math.max(0, this.#top(start) - (offset - scrollTop))
    return { start, end, paddingTop, paddingBottom: Math.max(0, Math.min(total, MAX_SCROLL_HEIGHT) - paddingTop - (this.#top(end) - this.#top(start))) }
  }
}

export function sameRange(a: VirtualScrollRange | undefined, b: VirtualScrollRange): boolean {
  return (
    a !== undefined &&
    a.start === b.start &&
    a.end === b.end &&
    Math.abs(a.paddingTop - b.paddingTop) < 0.01 &&
    Math.abs(a.paddingBottom - b.paddingBottom) < 0.01
  )
}
