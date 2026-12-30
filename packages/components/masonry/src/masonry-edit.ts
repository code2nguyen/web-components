import type { MasonryLayoutItem, MasonryLayoutSnapshot } from './masonry-model'

export type MasonryInputMethod = 'mouse' | 'touch' | 'pen' | 'keyboard'
export type MasonryAction = 'move' | 'resize'

export interface MasonryLayoutChangeDetail {
  layout: MasonryLayoutSnapshot
  itemId: string
  action: MasonryAction
  inputMethod: MasonryInputMethod
}

export interface MasonryEditSession {
  kind: MasonryAction
  inputMethod: MasonryInputMethod
  itemId: string
  original: MasonryLayoutSnapshot
  candidate: MasonryLayoutSnapshot
  phase: 'armed' | 'active' | 'committing' | 'canceled'
}

/** A tile's `min-rows`/`min-cols` as a span floor: a positive integer, otherwise 1. */
export function resolveMinSpan(value: number | undefined): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : 1
}

/**
 * Clamp a user-resized span between a floor of `min` and `max`. A span already below `min` (authored or restored that
 * way) is never pushed up: its floor is then its span when the edit began, so the tile cannot shrink further.
 */
export function clampResizedSpan(next: number, original: number, min: number, max = Number.POSITIVE_INFINITY): number {
  const floor = Math.max(1, Math.min(min, max, original))
  return Math.max(floor, Math.min(max, next))
}

/** The index range a moving tile may take in the order without it: within the pinned group, or after it. */
export function moveRange(others: readonly MasonryLayoutItem[], movingPinned: boolean, isPinned: (id: string) => boolean): [number, number] {
  const pinnedCount = others.filter((item) => isPinned(item.id)).length
  return movingPinned ? [0, pinnedCount] : [pinnedCount, others.length]
}
