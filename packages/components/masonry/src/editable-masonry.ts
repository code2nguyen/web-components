import { html, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { state } from 'lit/decorators.js'
import { customElement } from '@c2n/core/element-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController, formatMessage } from '@c2n/core/localize.js'
import { Masonry, type MasonryEventMap, type RenderedTile } from './masonry'
import { packLandings } from './masonry-pack'
import type { MasonryItem } from './masonry-item'
import { cloneSnapshot, validateSnapshot, MASONRY_COLUMN_COUNT, type MasonryLayoutItem, type MasonryLayoutSnapshot } from './masonry-model'
import {
  clampResizedSpan,
  moveRange,
  resolveMinSpan,
  type MasonryAction,
  type MasonryEditSession,
  type MasonryInputMethod,
  type MasonryLayoutChangeDetail,
} from './masonry-edit'
import { editableMasonryMessages } from './editable-masonry-messages'
import styles from './editable-masonry.scss?inline'
import itemStyles from './editable-masonry-item.scss?inline'

export type { MasonryLayoutChangeDetail } from './masonry-edit'

/** Typed events fired by an editable masonry. */
export interface EditableMasonryEventMap extends MasonryEventMap {
  'layout-change': CustomEvent<MasonryLayoutChangeDetail>
}

export interface EditableMasonry {
  addEventListener: TypedAddEventListener<EditableMasonry, EditableMasonryEventMap>
  removeEventListener: TypedRemoveEventListener<EditableMasonry, EditableMasonryEventMap>
}

interface PointerSession {
  pointerId: number
  control: HTMLElement
  resizeEdge?: 'right' | 'bottom' | 'corner'
  startX: number
  startY: number
  /** Where it began in the grid, which a scroll moves under the pointer. */
  startInGrid: { x: number; y: number }
  lastX: number
  lastY: number
  /** Where the tile (a move) or the grid (a resize) stood from the pointer when it went down. */
  offsetX: number
  offsetY: number
  /** Where the tile lands at each place in the order it may take, in pixels of the grid. Worked out once it moves. */
  landings?: { index: number; x: number; y: number }[]
  /** Where the tile is held, in pixels of the grid. */
  held?: { x: number; y: number }
}

/** The grid as the browser lays it out: the pitch of its columns and rows (their gap included) and its content box. */
interface GridGeometry {
  column: number
  row: number
  gap: number
  left: number
  top: number
  width: number
  height: number
  rtl: boolean
  /** What a transform around the grid makes of one pixel (a zoomed canvas). Pointers and rectangles count in those. */
  scale: number
}

/** The containers whose position on the page may name a saved layout. */
const CONTAINERS = 'c2-masonry, c2-editable-masonry'

type TileControls = NonNullable<MasonryItem['controls']>

const text = (key: 'move' | 'resize', label: string, locale: string) => formatMessage(editableMasonryMessages, locale, key, label)

const moveButton = (label: string, locale: string) =>
  html`<button type="button" part="move-handle" data-masonry-action="move" aria-label=${text('move', label, locale)} aria-describedby="edit-instructions">
    <slot name="move-icon"
      ><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3h1M10 3h1M5 8h1M10 8h1M5 13h1M10 13h1" /></svg
    ></slot>
  </button>`

/**
 * What a tile draws to be edited: its move button, unless it names a handle of its own, then the resize edges and the
 * instructions over it. The same function for every tile, so a layout redraws none.
 */
const tileControls: TileControls = (label, locale, moveHandle) => ({
  start: moveHandle ? undefined : moveButton(label, locale),
  over: html`<div part="controls" class="controls">
    <div part="resize-edge" class="resize-edge resize-edge--right" data-masonry-action="resize" data-masonry-edge="right"></div>
    <button
      type="button"
      part="resize-handle"
      class="resize-edge resize-edge--bottom"
      data-masonry-action="resize"
      data-masonry-edge="bottom"
      aria-label=${text('resize', label, locale)}
      aria-describedby="edit-instructions"
    ></button>
    <div part="resize-corner" class="resize-edge resize-edge--corner" data-masonry-action="resize" data-masonry-edge="corner"></div>
    <span id="edit-instructions" class="sr-only">${formatMessage(editableMasonryMessages, locale, 'instructions')}</span>
  </div>`,
})

/** The styles of the controls and of a dragged tile, which each tile adopts: in a plain `c2-masonry` it has neither. */
const itemSheet = unsafeCSS(itemStyles)

/**
 * A `c2-masonry` whose tiles people move and resize, by pointer or keyboard, and which remembers their arrangement.
 *
 * ```html
 * <c2-editable-masonry id="overview">
 *   <c2-masonry-item item-id="revenue" label="Revenue" rows="12" cols="4">…</c2-masonry-item>
 *   <c2-masonry-item item-id="orders" label="Orders" rows="9" cols="2">…</c2-masonry-item>
 * </c2-editable-masonry>
 * ```
 *
 * Every tile needs an `item-id` of its own. A tile shows a move handle and its resize edges while it is hovered or has
 * focus. On a control, Enter or Space starts an edit, the arrow keys change it, Enter or Space keeps it and Escape
 * cancels it. Set `readonly` to show the arrangement without the controls, until the person asks to edit it.
 *
 * @tag c2-editable-masonry
 * @event {CustomEvent<MasonryLayoutChangeDetail>} layout-change - Fired exactly once after a real user move or resize commit; does not bubble. Detail includes a complete restorable snapshot.
 * @csspart placeholder - Candidate occupied area during an edit session.
 * @cssproperty {color} [--c2-masonry__placeholder--background=rgb(37 99 235 / 8%)] - Candidate tile fill.
 * @cssproperty {border} [--c2-masonry__placeholder--border=2px dashed #2563eb] - Candidate tile edge.
 * @cssproperty {border-radius} [--c2-masonry__placeholder--border-radius=6px] - Candidate corners.
 */
@customElement('c2-editable-masonry')
export class EditableMasonry extends Masonry {
  static override styles: CSSResultGroup = [Masonry.styles, unsafeCSS(styles)]

  /** The live-region announcements in the nearest `lang` (English, or a language the app adds). */
  private readonly msg = new LocalizeController(this, editableMasonryMessages)

  /** Shows the arrangement without the move and resize controls. */
  @property({ type: Boolean, attribute: 'readonly' }) readOnly = false

  /** Saves committed user layouts to localStorage and restores them on load. Use `save-layout="false"` to opt out. */
  @property({ type: Boolean, attribute: 'save-layout' }) saveLayout = true

  /** Optional stable localStorage key; otherwise the page URL and element ID or position identify this container. */
  @property({ attribute: 'storage-key' }) storageKey?: string

  @state() private statusMessage = ''
  private loadedStorageKey?: string
  private session?: MasonryEditSession
  private pointer?: PointerSession
  private pointerFrame = 0
  private scrollFrame = 0

  private readonly onPointerDown = (event: PointerEvent) => this.startPointer(event)
  private readonly onPointerMove = (event: PointerEvent) => this.movePointer(event)
  private readonly onPointerUp = (event: PointerEvent) => this.endPointer(event)
  private readonly onPointerCancel = (event: PointerEvent) => {
    if (this.pointer?.pointerId === event.pointerId) this.cancelSession()
  }
  private readonly onLostCapture = (event: PointerEvent) => {
    if (this.pointer?.pointerId === event.pointerId) this.cancelSession()
  }
  private readonly onKeyDown = (event: KeyboardEvent) => this.handleKey(event)

  override connectedCallback(): void {
    super.connectedCallback()
    this.addEventListener('pointerdown', this.onPointerDown)
    this.addEventListener('pointermove', this.onPointerMove)
    this.addEventListener('pointerup', this.onPointerUp)
    this.addEventListener('pointercancel', this.onPointerCancel)
    this.addEventListener('lostpointercapture', this.onLostCapture)
    this.addEventListener('keydown', this.onKeyDown)
  }

  override disconnectedCallback(): void {
    this.cancelSession()
    this.removeEventListener('pointerdown', this.onPointerDown)
    this.removeEventListener('pointermove', this.onPointerMove)
    this.removeEventListener('pointerup', this.onPointerUp)
    this.removeEventListener('pointercancel', this.onPointerCancel)
    this.removeEventListener('lostpointercapture', this.onLostCapture)
    this.removeEventListener('keydown', this.onKeyDown)
    super.disconnectedCallback()
  }

  protected override updated(changes: PropertyValues<this>): void {
    // Before the others glide to their places: a tile that was let go glides from where the hand left it.
    this.holdTile()
    super.updated(changes)
    if (changes.has('readOnly') || changes.has('saveLayout') || changes.has('storageKey')) this.scheduleSync()
    // An update with no change is one for the language or its messages: the controls the tiles draw follow it.
    if (!changes.size) for (const item of this.itemById.values()) item.requestUpdate()
  }

  private resolveStorageKey(): string {
    const explicit = this.storageKey?.trim()
    if (explicit) return explicit
    const root = this.getRootNode()
    const containers = root instanceof Document || root instanceof ShadowRoot ? root.querySelectorAll(CONTAINERS) : document.querySelectorAll(CONTAINERS)
    const identity = this.id.trim() || String(Array.from(containers).indexOf(this))
    return `c2-masonry:${location.pathname}:${identity}`
  }

  private readStoredLayout(key: string): MasonryLayoutSnapshot | undefined {
    try {
      const saved = localStorage.getItem(key)
      if (!saved) return undefined
      const parsed: unknown = JSON.parse(saved)
      return validateSnapshot(parsed) ? parsed : undefined
    } catch {
      return undefined
    }
  }

  private saveCommittedLayout(): void {
    if (!this.saveLayout) return
    try {
      localStorage.setItem(this.resolveStorageKey(), JSON.stringify(this.committed))
    } catch {
      // Storage can be disabled or full; the user edit and layout-change event still succeed.
    }
  }

  /** @internal */
  protected override get shownLayout(): MasonryLayoutSnapshot {
    return this.session?.candidate ?? this.committed
  }

  /** @internal */
  protected override tilesChanged(): void {
    this.cancelSession()
  }

  /** The layout saved under this container's key, once per key. @internal */
  protected override storedLayout(): MasonryLayoutSnapshot | undefined {
    if (!this.saveLayout) return undefined
    const key = this.resolveStorageKey()
    if (key === this.loadedStorageKey) return undefined
    this.loadedStorageKey = key
    return this.layout === undefined ? this.readStoredLayout(key) : undefined
  }

  /** @internal */
  protected override sync(): void {
    const range = this.activeRange
    super.sync()
    if (this.session && (this.readOnly || !this.uniqueIds || range !== this.activeRange || !this.itemById.has(this.session.itemId))) this.cancelSession()
  }

  /** @internal */
  protected override tileControls(item: MasonryItem): MasonryItem['controls'] {
    // A tile the server drew must first draw the same again: it takes its controls once it has hydrated.
    if (!item.hasUpdated && item.shadowRoot?.firstChild) {
      void item.updateComplete.then(() => this.scheduleSync())
      return undefined
    }
    const root = item.renderRoot as ShadowRoot | undefined
    const sheet = itemSheet.styleSheet
    if (root && sheet && !root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets.push(sheet)
    if (this.readOnly || !this.uniqueIds) return undefined
    return tileControls
  }

  private controlFromEvent(event: Event): { control: HTMLElement; item: MasonryItem; action: MasonryAction } | undefined {
    const path = event.composedPath()
    const item = path.find((node): node is MasonryItem => node instanceof HTMLElement && node.localName === 'c2-masonry-item')
    // A tile's own `move-handle` element is found by its id, between the event target and the tile: nothing is written
    // on the application's element.
    const isOwnHandle = (node: EventTarget) => !!item?.moveHandle && node instanceof HTMLElement && node.id === item.moveHandle
    const control = path.find((node): node is HTMLElement => node instanceof HTMLElement && (!!node.dataset.masonryAction || isOwnHandle(node)))
    const action = control && isOwnHandle(control) ? 'move' : control?.dataset.masonryAction
    if (!control || !item || (action !== 'move' && action !== 'resize')) return undefined
    return { control, item, action }
  }

  private beginSession(item: MasonryItem, kind: MasonryAction, inputMethod: MasonryInputMethod, phase: 'armed' | 'active'): boolean {
    if (this.readOnly || !this.uniqueIds || !item.itemId || !this.committed.items.some((entry) => entry.id === item.itemId)) return false
    this.cancelSession()
    this.session = { kind, inputMethod, itemId: item.itemId, original: cloneSnapshot(this.committed), candidate: cloneSnapshot(this.committed), phase }
    item.toggleAttribute('data-dragging', true)
    this.statusMessage = this.msg.t('started', item.label || item.itemId, kind)
    this.draw()
    return true
  }

  private startPointer(event: PointerEvent): void {
    const target = this.controlFromEvent(event)
    // Where it is grabbed: one that still glides to its cell is put there when the session begins.
    const grabbed = target?.item.getBoundingClientRect()
    if (
      !target ||
      !grabbed ||
      !this.beginSession(target.item, target.action, event.pointerType === 'touch' ? 'touch' : event.pointerType === 'pen' ? 'pen' : 'mouse', 'armed')
    )
      return
    event.preventDefault()
    target.control.setPointerCapture(event.pointerId)
    const grid = this.gridGeometry()
    const origin = target.action === 'move' ? grabbed : grid
    this.pointer = {
      pointerId: event.pointerId,
      control: target.control,
      resizeEdge: target.action === 'resize' ? (target.control.dataset.masonryEdge as PointerSession['resizeEdge']) : undefined,
      startX: event.clientX,
      startY: event.clientY,
      startInGrid: { x: event.clientX - grid.left, y: event.clientY - grid.top },
      lastX: event.clientX,
      lastY: event.clientY,
      offsetX: event.clientX - origin.left,
      offsetY: event.clientY - origin.top,
    }
  }

  private movePointer(event: PointerEvent): void {
    const pointer = this.pointer
    if (!pointer || pointer.pointerId !== event.pointerId) return
    pointer.lastX = event.clientX
    pointer.lastY = event.clientY
    if (this.pointerFrame) return
    this.pointerFrame = requestAnimationFrame(() => {
      this.pointerFrame = 0
      this.applyPointerCandidate()
    })
  }

  private applyPointerCandidate(): void {
    const pointer = this.pointer
    const session = this.session
    if (!pointer || !session) return
    const grid = this.gridGeometry()
    const { startInGrid } = pointer
    // A press that hardly moves is no drag, and a tile brought back where it was taken lies there again.
    if (Math.hypot(pointer.lastX - grid.left - startInGrid.x, pointer.lastY - grid.top - startInGrid.y) < 4) {
      pointer.held = undefined
      if (session.phase === 'active') {
        session.candidate = cloneSnapshot(session.original)
        this.draw()
      }
      return
    }
    session.phase = 'active'
    if (session.kind === 'move') this.dragTile(pointer, session, grid)
    else {
      // Against the grid, not the window: scrolling while the edge is held counts too.
      const deltaX = Math.round(((pointer.lastX - pointer.startX) * (grid.rtl ? -1 : 1)) / grid.scale / grid.column)
      const deltaY = Math.round((pointer.lastY - grid.top - pointer.offsetY) / grid.scale / grid.row)
      const edge = pointer.resizeEdge
      this.resizeCandidate(edge === 'right' || edge === 'corner' ? deltaX : 0, edge === 'bottom' || edge === 'corner' ? deltaY : 0)
    }
    // An edge pulled sideways near the end of the page does not make the tile taller by scrolling it.
    if (session.kind === 'resize' && (pointer.resizeEdge === 'right' || Math.abs(pointer.lastY - pointer.startY) < grid.row * grid.scale))
      cancelAnimationFrame(this.scrollFrame)
    // Nor does one pulled up near the lower end, or down near the upper one.
    else this.updateAutoScroll(pointer.lastY, session.kind === 'resize' ? Math.sign(pointer.lastY - pointer.startY) : 0)
  }

  private get gridElement(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.grid')!
  }

  private gridGeometry(): GridGeometry {
    const grid = this.gridElement
    const style = getComputedStyle(grid)
    const rect = grid.getBoundingClientRect()
    const scale = rect.width / grid.offsetWidth || 1
    const pixels = (value: string) => parseFloat(value) || 0
    const left = rect.left + (grid.clientLeft + pixels(style.paddingLeft)) * scale
    const top = rect.top + (grid.clientTop + pixels(style.paddingTop)) * scale
    const width = grid.clientWidth - pixels(style.paddingLeft) - pixels(style.paddingRight)
    const height = grid.clientHeight - pixels(style.paddingTop) - pixels(style.paddingBottom)
    const gap = pixels(style.columnGap)
    return {
      column: Math.max(1, (width + gap) / this.columnCount),
      row: Math.max(1, (pixels(style.gridAutoRows) || 8) + pixels(style.rowGap)),
      gap,
      left,
      top,
      width,
      height,
      rtl: style.direction === 'rtl',
      scale,
    }
  }

  /** The start corner of a placement, in pixels of the grid. */
  private cornerOf(placement: Pick<RenderedTile, 'columnStart' | 'rowStart' | 'columnSpan'>, grid: GridGeometry): { x: number; y: number } {
    const x = placement.columnStart * grid.column
    return { x: grid.rtl ? grid.width - x - placement.columnSpan * grid.column + grid.gap : x, y: placement.rowStart * grid.row }
  }

  /** The tile stays in the hand; the outline goes where the tile would land closest to it. */
  private dragTile(pointer: PointerSession, session: MasonryEditSession, grid: GridGeometry): void {
    pointer.landings ??= this.landingsOf(session, grid)
    const tile = this.itemById.get(session.itemId)
    if (!tile) return
    // Kept over the grid, which would grow under a tile that is pulled past its edge.
    const clamp = (value: number, room: number) => Math.max(0, Math.min(value, Math.max(0, room)))
    const x = (pointer.lastX - pointer.offsetX - grid.left) / grid.scale
    const y = (pointer.lastY - pointer.offsetY - grid.top) / grid.scale
    pointer.held = { x: clamp(x, grid.width - tile.offsetWidth), y: clamp(y, grid.height - tile.offsetHeight) }
    const indexIn = (layout: MasonryLayoutSnapshot) => layout.items.findIndex((item) => item.id === session.itemId)
    const origin = indexIn(session.original)
    const current = indexIn(session.candidate)
    // Several places in the order can be one cell: the one the tile came from is no move at all.
    let nearest: { index: number; distance: number } | undefined
    for (const landing of [...pointer.landings].sort((a, b) => Number(b.index === origin) - Number(a.index === origin))) {
      const distance = Math.hypot(landing.x - x, landing.y - y)
      if (!nearest || distance < nearest.distance) nearest = { index: landing.index, distance }
    }
    if (nearest && nearest.index !== current) this.moveCandidate(nearest.index)
    // The first move draws the outline where the tile stood.
    else if (!this.gridElement.querySelector('.placeholder')) this.draw()
    this.holdTile()
  }

  /** Every place in the order the tile may take, packed once per drag: the pointer only chooses between them. */
  private landingsOf(session: MasonryEditSession, grid: GridGeometry): NonNullable<PointerSession['landings']> {
    const others = session.original.items.filter((item) => item.id !== session.itemId)
    const moving = session.original.items.find((item) => item.id === session.itemId)
    if (!moving) return []
    const [min, max] = moveRange(others, this.isPinned(moving.id), (id) => this.isPinned(id))
    const span = (item: MasonryLayoutItem) => ({ id: item.id, columnSpan: item.columns[this.activeRange], rowSpan: item.rows })
    return packLandings(others.map(span), span(moving), this.columnCount)
      .map((placement, index) => ({ index, ...this.cornerOf(placement, grid) }))
      .slice(min, max + 1)
  }

  /** @internal */
  protected override get heldId(): string | undefined {
    return this.pointer?.held && this.session?.itemId
  }

  /** Puts the held tile under the pointer, from the cell it is drawn in, and lets go of one that is not held any more. */
  private holdTile(): void {
    const { heldId } = this
    for (const tile of this.gridElement.querySelectorAll<HTMLElement>('.tile.held') ?? []) {
      if (tile.dataset.itemId === heldId) continue
      // Let go in one step: the glide measures the tile in its cell, and a transition would still have it at the hand.
      tile.style.transition = 'none'
      tile.style.transform = ''
      tile.classList.remove('held')
      tile.getBoundingClientRect()
      tile.style.transition = ''
    }
    const held = this.pointer?.held
    if (!heldId || !held) return
    const tile = Array.from(this.gridElement.querySelectorAll<HTMLElement>('.tile')).find((entry) => entry.dataset.itemId === heldId)
    if (!tile) return
    // From the cell the browser has it in: a new one is there after the next render, which calls this again.
    const { paddingLeft, paddingTop } = getComputedStyle(this.gridElement)
    const x = held.x - tile.offsetLeft + (parseFloat(paddingLeft) || 0)
    const y = held.y - tile.offsetTop + (parseFloat(paddingTop) || 0)
    tile.classList.add('held')
    tile.style.transform = `translate(${x}px, ${y}px)`
  }

  private endPointer(event: PointerEvent): void {
    if (!this.pointer || this.pointer.pointerId !== event.pointerId) return
    this.pointer.lastX = event.clientX
    this.pointer.lastY = event.clientY
    cancelAnimationFrame(this.pointerFrame)
    this.pointerFrame = 0
    this.applyPointerCandidate()
    const control = this.pointer.control
    this.pointer = undefined
    if (control.hasPointerCapture(event.pointerId)) control.releasePointerCapture(event.pointerId)
    this.commitSession()
  }

  private handleKey(event: KeyboardEvent): void {
    const target = this.controlFromEvent(event)
    if (!target || this.readOnly || !this.uniqueIds) return
    if (!this.session) {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      this.beginSession(target.item, target.action, 'keyboard', 'active')
      return
    }
    if (this.session.inputMethod !== 'keyboard' || this.session.itemId !== target.item.itemId || this.session.kind !== target.action) return
    if (event.key === 'Escape') {
      event.preventDefault()
      this.cancelSession()
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      this.commitSession()
      return
    }
    const index = this.session.candidate.items.findIndex((item) => item.id === this.session?.itemId)
    // From right to left the next tile, and the edge that is pulled, are on the left.
    const [back, ahead] = getComputedStyle(this).direction === 'rtl' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']
    if (target.action === 'move') {
      const last = this.session.candidate.items.length - 1
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? last
            : event.key === back || event.key === 'ArrowUp'
              ? index - 1
              : event.key === ahead || event.key === 'ArrowDown'
                ? index + 1
                : index
      if (next === index && !['Home', 'End', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.key)) return
      event.preventDefault()
      this.moveCandidate(Math.max(0, Math.min(last, next)))
    } else {
      const columnDelta = event.key === back ? -1 : event.key === ahead ? 1 : 0
      const rowDelta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
      if (!columnDelta && !rowDelta) return
      event.preventDefault()
      const base = this.session.original.items.find((item) => item.id === this.session?.itemId)
      const current = this.session.candidate.items.find((item) => item.id === this.session?.itemId)
      if (!base || !current) return
      this.applyResize(current, base, current.columns[this.activeRange] + columnDelta, current.rows + rowDelta)
      this.draw()
    }
  }

  private moveCandidate(targetIndex: number): void {
    if (!this.session) return
    const candidate = cloneSnapshot(this.session.original)
    const from = candidate.items.findIndex((item) => item.id === this.session?.itemId)
    if (from < 0) return
    const [item] = candidate.items.splice(from, 1)
    // A pinned tile stays among the pinned ones, any other after them.
    const [min, max] = moveRange(candidate.items, this.isPinned(item.id), (id) => this.isPinned(id))
    candidate.items.splice(Math.max(min, Math.min(max, targetIndex)), 0, item)
    this.session.candidate = candidate
    this.statusMessage = this.msg.t(
      'position',
      this.itemById.get(item.id)?.label || item.id,
      candidate.items.findIndex((entry) => entry.id === item.id) + 1,
      candidate.items.length,
    )
    this.draw()
  }

  private resizeCandidate(columnDelta: number, rowDelta: number): void {
    if (!this.session) return
    const candidate = cloneSnapshot(this.session.original)
    const item = candidate.items.find((entry) => entry.id === this.session?.itemId)
    const original = this.session.original.items.find((entry) => entry.id === this.session?.itemId)
    if (!item || !original) return
    this.applyResize(item, original, original.columns[this.activeRange] + columnDelta, original.rows + rowDelta)
    this.session.candidate = candidate
    this.draw()
  }

  /**
   * Set a resize candidate's spans for the active range, kept within the tile's `min-cols`/`min-rows` and the range's
   * column count, and announce them. `original` is the tile when the edit began: a span already below its minimum is
   * not pushed up, only kept from shrinking further.
   */
  private applyResize(item: MasonryLayoutItem, original: MasonryLayoutItem, columns: number, rows: number): void {
    const element = this.itemById.get(item.id)
    const range = this.activeRange
    item.columns[range] = clampResizedSpan(columns, original.columns[range], resolveMinSpan(element?.minCols), MASONRY_COLUMN_COUNT[range])
    item.rows = clampResizedSpan(rows, original.rows, resolveMinSpan(element?.minRows))
    const atMinimum = columns < item.columns[range] || rows < item.rows
    this.statusMessage = this.msg.t('size', element?.label || item.id, item.columns[range], item.rows, atMinimum)
  }

  private commitSession(): void {
    const session = this.session
    if (!session) return
    const changed = JSON.stringify(session.original) !== JSON.stringify(session.candidate)
    this.finishSession()
    if (!changed) {
      this.draw()
      this.statusMessage = this.msg.t('noChange')
      return
    }
    this.committed = cloneSnapshot(session.candidate)
    this.saveCommittedLayout()
    this.draw()
    this.statusMessage = this.msg.t('saved', this.itemById.get(session.itemId)?.label || session.itemId, session.kind)
    const detail: MasonryLayoutChangeDetail = {
      layout: cloneSnapshot(this.committed),
      itemId: session.itemId,
      action: session.kind,
      inputMethod: session.inputMethod,
    }
    this.dispatchEvent(new CustomEvent<MasonryLayoutChangeDetail>('layout-change', { detail }))
  }

  private cancelSession(): void {
    if (!this.session) return
    const item = this.itemById.get(this.session.itemId)
    const label = item?.label || this.session.itemId
    this.finishSession()
    this.draw()
    this.statusMessage = this.msg.t('canceled', label)
    if (!item?.isConnected) {
      // Made focusable only here: a tabindex written on connect is an attribute the server never rendered, which fails React hydration.
      if (!this.hasAttribute('tabindex')) this.tabIndex = -1
      this.focus()
    }
  }

  private finishSession(): void {
    cancelAnimationFrame(this.pointerFrame)
    this.pointerFrame = 0
    const id = this.session?.itemId
    if (id) this.itemById.get(id)?.removeAttribute('data-dragging')
    this.session = undefined
    if (this.pointer) {
      const { control, pointerId } = this.pointer
      this.pointer = undefined
      if (control.hasPointerCapture(pointerId)) control.releasePointerCapture(pointerId)
    }
    cancelAnimationFrame(this.scrollFrame)
    this.scrollFrame = 0
  }

  /** Scrolls while the pointer is near an end; with `only`, in that direction. */
  private updateAutoScroll(clientY: number, only = 0): void {
    cancelAnimationFrame(this.scrollFrame)
    let scroller: HTMLElement | null = this.parentElement
    while (scroller && scroller.scrollHeight <= scroller.clientHeight) scroller = scroller.parentElement
    scroller ??= document.scrollingElement as HTMLElement | null
    if (!scroller) return
    const rect = scroller.getBoundingClientRect()
    // A pulled edge gets longer with each step: that takes the very end, and goes slowly.
    const zone = only ? 12 : 48
    const direction = clientY < rect.top + zone ? -1 : clientY > rect.bottom - zone ? 1 : 0
    if (!direction || (only && direction !== only)) return
    const tick = () => {
      if (!this.pointer || !this.session) return
      scroller.scrollTop += direction * (only ? 3 : 12)
      // The page moved under a pointer that did not. This asks for the next step too.
      this.applyPointerCandidate()
    }
    this.scrollFrame = requestAnimationFrame(tick)
  }

  /** @internal */
  protected override renderInGrid(): unknown {
    const session = this.session
    const tile = session?.phase === 'active' && this.renderedTiles.find((entry) => entry.id === session.itemId)
    if (!tile) return undefined
    return html`<div
      part="placeholder"
      class="placeholder"
      style="grid-column:${tile.columnStart + 1} / span ${tile.columnSpan};grid-row:${tile.rowStart + 1} / span ${tile.rowSpan}"
      aria-hidden="true"
    ></div>`
  }

  override render() {
    return html`${super.render()}<span class="sr-only" role="status" aria-live="polite">${this.statusMessage || nothing}</span>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-editable-masonry': EditableMasonry
  }
}
