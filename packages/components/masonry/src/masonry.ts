import { LitElement, html, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { assignSlot, property } from '@c2n/core/lit-helper.js'
import { state } from 'lit/decorators.js'
import { repeat } from 'lit/directives/repeat.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { packMasonry } from './masonry-pack'
import { normalizeAuthoredTiles, rangeForWidth, reconcileSnapshot, pinnedFirst, resolveColumns, validateSnapshot } from './masonry-model'
import type { MasonryLayoutErrorDetail, MasonryLayoutItem, MasonryLayoutSnapshot, MasonryPlacement, MasonryRange } from './masonry-model'
import type { MasonryItem } from './masonry-item'
import './masonry-item'
import styles from './masonry.scss?inline'

export type { MasonryColumns, MasonryLayoutItem, MasonryLayoutSnapshot, MasonryLayoutErrorDetail } from './masonry-model'

/** Typed events fired by a masonry container. */
export interface MasonryEventMap {
  'layout-error': CustomEvent<MasonryLayoutErrorDetail>
}

export interface Masonry {
  addEventListener: TypedAddEventListener<Masonry, MasonryEventMap>
  removeEventListener: TypedRemoveEventListener<Masonry, MasonryEventMap>
}

/** @internal */
export interface RenderedTile extends MasonryPlacement {
  slot: string
}

/**
 * Automatically packs direct `c2-masonry-item` children into the first available grid cells.
 * Use `c2-dashboard` when the application must choose fixed coordinates instead, and `c2-editable-masonry`, which
 * extends this one, to let people move and resize the tiles.
 *
 * @tag c2-masonry
 * @slot default - Direct `c2-masonry-item` children to pack.
 * @slotcomponent c2-masonry-item
 * @accepts default c2-masonry-item
 * @event {CustomEvent<MasonryLayoutErrorDetail>} layout-error - Invalid tile identities, spans, or supplied snapshot; does not bubble.
 * @csspart grid - Packed grid region.
 * @cssproperty {pixel} [--c2-masonry--gap=8px] - Gap between cells and tiles.
 * @cssproperty {pixel} [--c2-masonry--row-height=8px] - Height of one grid row.
 * @cssproperty {padding} [--c2-masonry--padding=0px] - Inset around the grid.
 * @cssproperty {color} [--c2-masonry--background=transparent] - Grid background.
 * @cssproperty {border} [--c2-masonry--border=none] - Outer border.
 * @cssproperty {border-radius} [--c2-masonry--border-radius=0px] - Outer corner radius.
 * @cssproperty {time} [--c2-masonry__motion--duration=160ms] - Decorative movement duration.
 * @cssproperty {timing-function} [--c2-masonry__motion--timing-function=ease] - Decorative movement easing.
 */
@customElement('c2-masonry')
export class Masonry extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  // Tiles pick their item by hand instead of writing `slot` on it: an attribute written on a child while the page
  // upgrades is one the server never rendered, which React reports as a hydration mismatch.
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' }

  /** Optional application-owned saved arrangement: the order and the spans of the tiles, by their `item-id`. */
  @property({ attribute: false }) layout?: MasonryLayoutSnapshot

  /** @internal */
  @state() protected renderedTiles: RenderedTile[] = []
  /** @internal */
  @state() protected columnCount = 1
  /** @internal */
  protected activeRange: MasonryRange = 'xs'
  /** The arrangement on show. @internal */
  protected committed: MasonryLayoutSnapshot = { version: 1, items: [] }
  private appliedLayout?: MasonryLayoutSnapshot
  private readonly authoredSignatures = new Map<string, string>()
  /** @internal */
  protected readonly itemById = new Map<string, MasonryItem>()
  private readonly slotById = new Map<string, string>()
  private resizeObserver?: ResizeObserver
  private resizeFrame = 0
  private observedWidth = -1
  private authoredElements: MasonryItem[] = []
  private authoredValues: string[] = []
  private mutationObserver?: MutationObserver
  private syncQueued = false
  /** Whether every tile has an identity of its own. @internal */
  protected uniqueIds = false
  private previousTilePositions?: Map<string, DOMRect>
  private readonly tileAnimations = new Map<string, Animation>()
  private readonly reportedErrors = new Set<string>()

  override connectedCallback(): void {
    super.connectedCallback()
    this.resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0
      if (width !== this.observedWidth) {
        this.observedWidth = width
        cancelAnimationFrame(this.resizeFrame)
        this.resizeFrame = requestAnimationFrame(() => this.scheduleSync())
      }
    })
    this.resizeObserver.observe(this)
    this.mutationObserver = new MutationObserver(() => this.scheduleSync())
    this.mutationObserver.observe(this, {
      childList: true,
      attributes: true,
      subtree: true,
      attributeFilter: ['item-id', 'rows', 'cols', 'cols-xs', 'cols-sm', 'cols-md', 'cols-lg', 'pinned'],
    })
    // `pinned` set as a property changes no attribute: the tile says so itself.
    this.addEventListener('c2-masonry-item-pinned', this.onItemPinned)
    this.scheduleSync()
  }

  private readonly onItemPinned = () => this.scheduleSync()

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.removeEventListener('c2-masonry-item-pinned', this.onItemPinned)
    this.resizeObserver?.disconnect()
    cancelAnimationFrame(this.resizeFrame)
    this.mutationObserver?.disconnect()
    for (const animation of this.tileAnimations.values()) animation.cancel()
    this.tileAnimations.clear()
    this.previousTilePositions = undefined
  }

  protected override updated(changes: PropertyValues<this>): void {
    super.updated(changes)
    if (changes.has('layout')) this.scheduleSync()
    this.animateRelocatedTiles()
  }

  /**
   * Whether tiles assign their slots by hand. False only when the shadow root came from declarative shadow DOM
   * (server rendering), which is always in named mode; the container then falls back to `slot` attributes.
   */
  private get manualSlots(): boolean {
    return (this.renderRoot as ShadowRoot).slotAssignment === 'manual'
  }

  private slotContent(id: string): MasonryItem[] {
    const item = this.itemById.get(id)
    return item ? [item] : []
  }

  /** Lays the tiles out again, once per task. @internal */
  protected scheduleSync(): void {
    if (this.syncQueued) return
    this.syncQueued = true
    queueMicrotask(() => {
      this.syncQueued = false
      if (this.isConnected) this.sync()
    })
  }

  private reportError(detail: MasonryLayoutErrorDetail): void {
    const key = `${detail.reason}:${detail.itemId ?? ''}`
    if (this.reportedErrors.has(key)) return
    this.reportedErrors.add(key)
    this.dispatchEvent(new CustomEvent<MasonryLayoutErrorDetail>('layout-error', { detail }))
  }

  /** What an element that extends this one draws on a tile, asked for each tile on every layout. @internal */
  protected tileControls(_item: MasonryItem): MasonryItem['controls'] {
    return undefined
  }

  /** Called when a tile was added, removed, moved or resized by its author, before the new layout. @internal */
  protected tilesChanged(): void {}

  /** An arrangement kept from before, to start from in place of the one on show. @internal */
  protected storedLayout(): MasonryLayoutSnapshot | undefined {
    return undefined
  }

  /** The arrangement to draw. @internal */
  protected get shownLayout(): MasonryLayoutSnapshot {
    return this.committed
  }

  /** @internal */
  protected sync(): void {
    const width = this.observedWidth
    if (width <= 0) return
    const { range, columns } = rangeForWidth(width)
    const items = Array.from(this.children).filter((child): child is MasonryItem => child.localName === 'c2-masonry-item')
    const signatures = items.map((item) => JSON.stringify([item.itemId, item.rows, item.cols, item.colsXs, item.colsSm, item.colsMd, item.colsLg, item.pinned]))
    const authoredChanged =
      items.length !== this.authoredElements.length ||
      items.some((item, index) => item !== this.authoredElements[index] || signatures[index] !== this.authoredValues[index])
    const reordered =
      items.length === this.authoredElements.length &&
      items.some((item, index) => item !== this.authoredElements[index]) &&
      items.every((item) => this.authoredElements.includes(item))
    if (authoredChanged) this.tilesChanged()
    this.authoredElements = items
    this.authoredValues = signatures
    const normalized = normalizeAuthoredTiles(items.map((item) => ({ id: item.itemId, rows: item.rows, cols: item.cols })))
    for (const error of normalized.errors) this.reportError(error)
    this.uniqueIds = normalized.uniqueIds
    const nextById = new Map<string, MasonryItem>()
    const nextSlots = new Map<string, string>()
    const authored: MasonryLayoutItem[] = []
    const seen = new Set<string>()

    for (const [index, item] of items.entries()) {
      const tile = normalized.tiles[index]
      let id = tile.id
      if (seen.has(id)) id = `__invalid-${index}`
      seen.add(id)
      const slot = `masonry-tile-${index}`
      if (!this.manualSlots && item.slot !== slot) item.slot = slot
      nextById.set(id, item)
      nextSlots.set(id, slot)
      for (const value of [item.colsXs, item.colsSm, item.colsMd, item.colsLg]) {
        if (value !== undefined && (!Number.isInteger(value) || value <= 0)) this.reportError({ reason: 'invalid-span', itemId: item.itemId })
      }
      const raw = {
        cols: tile.cols,
        colsXs: item.colsXs,
        colsSm: item.colsSm,
        colsMd: item.colsMd,
        colsLg: item.colsLg,
      }
      const columnsByRange = {
        xs: resolveColumns(raw, 'xs'),
        sm: resolveColumns(raw, 'sm'),
        md: resolveColumns(raw, 'md'),
        lg: resolveColumns(raw, 'lg'),
      }
      authored.push({ id, rows: tile.rows, columns: columnsByRange })
      const signature = signatures[index]
      const previous = this.authoredSignatures.get(id)
      if (previous !== undefined && previous !== signature) {
        const existing = this.committed.items.find((entry) => entry.id === id)
        if (existing) {
          existing.rows = tile.rows
          existing.columns = columnsByRange
        }
      }
      this.authoredSignatures.set(id, signature)
      item.controls = this.tileControls(item)
    }
    for (const key of this.authoredSignatures.keys()) if (!nextById.has(key)) this.authoredSignatures.delete(key)
    this.itemById.clear()
    this.slotById.clear()
    for (const [id, item] of nextById) this.itemById.set(id, item)
    for (const [id, slot] of nextSlots) this.slotById.set(id, slot)
    const authoredSnapshot: MasonryLayoutSnapshot = { version: 1, items: authored }
    this.committed = reconcileSnapshot(authoredSnapshot, this.storedLayout() ?? this.committed)
    if (reordered && this.layout === undefined) {
      const current = new Map(this.committed.items.map((item) => [item.id, item]))
      this.committed = { version: 1, items: authored.map((item) => current.get(item.id) ?? item) }
    }
    if (this.layout !== this.appliedLayout) {
      this.appliedLayout = this.layout
      if (this.layout === undefined) this.committed = reconcileSnapshot(authoredSnapshot)
      else if (validateSnapshot(this.layout)) this.committed = reconcileSnapshot(authoredSnapshot, this.layout)
      else this.reportError({ reason: 'invalid-layout' })
    }
    // Pinned tiles lead, whatever order the authored tiles, the stored layout or the application's snapshot gave.
    this.committed = pinnedFirst(this.committed, (id) => this.isPinned(id))
    this.activeRange = range
    this.columnCount = columns
    this.draw()
  }

  /** Packs `shownLayout` and draws it. @internal */
  protected draw(): void {
    if (!this.previousTilePositions) {
      const positions = new Map<string, DOMRect>()
      for (const tile of this.shadowRoot?.querySelectorAll<HTMLElement>('.tile[data-item-id]') ?? []) {
        const id = tile.dataset.itemId
        if (id) positions.set(id, tile.getBoundingClientRect())
      }
      if (positions.size) this.previousTilePositions = positions
    }
    for (const animation of this.tileAnimations.values()) animation.cancel()
    this.tileAnimations.clear()
    const inputs = this.shownLayout.items.map((item) => ({ id: item.id, columnSpan: item.columns[this.activeRange], rowSpan: item.rows }))
    const { placements } = packMasonry(inputs, this.columnCount)
    this.renderedTiles = placements.map((placement) => ({ ...placement, slot: this.slotById.get(placement.id) ?? '' }))
  }

  private animateRelocatedTiles(): void {
    const previous = this.previousTilePositions
    this.previousTilePositions = undefined
    if (!previous || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const tile of this.shadowRoot?.querySelectorAll<HTMLElement>('.tile[data-item-id]') ?? []) {
      const id = tile.dataset.itemId
      const from = id && previous.get(id)
      if (!id || !from || id === this.heldId) continue
      const to = tile.getBoundingClientRect()
      const dx = from.left - to.left
      const dy = from.top - to.top
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue
      const style = getComputedStyle(tile)
      const time = style.transitionDuration.split(',')[0].trim()
      const duration = parseFloat(time) * (time.endsWith('ms') ? 1 : 1000)
      if (!duration) continue
      const animation = tile.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
        duration,
        easing: style.transitionTimingFunction.split(',')[0].trim(),
      })
      this.tileAnimations.set(id, animation)
      animation.onfinish = () => {
        if (this.tileAnimations.get(id) === animation) this.tileAnimations.delete(id)
      }
    }
  }

  /** @internal */
  protected isPinned(id: string): boolean {
    return this.itemById.get(id)?.pinned ?? false
  }

  /** The tile in a person's hand, which is not animated to its place. @internal */
  protected get heldId(): string | undefined {
    return undefined
  }

  /** Drawn in the grid after the tiles. @internal */
  protected renderInGrid(): unknown {
    return undefined
  }

  override render() {
    return html`<div part="grid" class="grid" style="--masonry-columns:${this.columnCount}">
      ${repeat(
        this.renderedTiles,
        (placement) => placement.id,
        (placement) =>
          html`<div
            class="tile"
            data-item-id=${placement.id}
            style="grid-column:${placement.columnStart + 1} / span ${placement.columnSpan};grid-row:${placement.rowStart + 1} / span ${placement.rowSpan}"
          >
            <slot name=${placement.slot} ${assignSlot(this.slotContent(placement.id))}></slot>
          </div>`,
      )}
      ${this.renderInGrid()}
    </div>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-masonry': Masonry
  }
}
