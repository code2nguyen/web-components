import { html, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { customElement } from '@c2n/core/element-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import {
  DropZoneController,
  endItemDrag,
  itemDropTargetAt,
  itemDropTargetOf,
  startItemDrag,
  startNativeItemDrag,
  writeItemPayload,
  type DropPoint,
  type DropZoneItems,
  type ItemDrag,
  type ItemDropTarget,
} from '@c2n/core/controllers/drop-zone.js'
import { trackRead } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { Tree, type TreeEventMap } from './tree'
import { TreeItem } from './tree-item'
import { attachReorder, canNest, insertNodes, parentOf, removeNodes, rowBox, type ReorderHandle } from './tree-reorder'
import type { TreeNode } from './tree-types'
import { sortableTreeMessages } from './sortable-tree-messages.js'
import styles from './sortable-tree.scss?inline'
import itemStyles from './sortable-tree-item.scss?inline'

/** Detail of `c2-sortable-tree`'s `item-move` event, fired before the tree moves a row. */
export interface TreeItemMoveEventDetail {
  /** The node being moved. */
  node: TreeNode
  /** Its new parent, or `null` for the root. */
  parent: TreeNode | null
  /** Its index among the new parent's children, counted without the moved node. */
  index: number
  /** Its parent before the move, or `null` for the root. */
  previousParent: TreeNode | null
  /** Its index among its previous siblings. */
  previousIndex: number
}

/** Detail of the `item-drop` event: nodes dropped on the tree from outside it, before the tree changes. */
export interface TreeItemDropEventDetail {
  /** The payload kind of the drop: the tree's `drop-kind`. */
  kind: string
  /** The nodes the tree adds, in the order of the payload. */
  items: TreeNode[]
  /** The dropped entries the tree turns away: not a node with a `value`, or a value the tree already holds. */
  refused: unknown[]
  /** The parent the nodes go under, or `null` for the root. */
  parent: TreeNode | null
  /** Their index among that parent's children. */
  index: number
  /**
   * In a tree authored in markup, the element to add a `c2-tree-item` per node to (`parentElement.insertBefore(row,
   * before)`): the parent row, or the tree at the root. A data-driven tree adds the nodes to `items` itself.
   */
  parentElement: Element
  /** The element to insert the new rows before, or `null` to append them. */
  before: Element | null
}

/** Detail of the `item-move-out` event: nodes another place took, before they leave the tree. */
export interface TreeItemMoveOutEventDetail {
  /** The payload kind they left as: the tree's `drag-kind`. */
  kind: string
  /** The nodes that leave, each with its subtree. */
  items: TreeNode[]
  /**
   * Their rows. A data-driven tree takes the nodes out of `items` itself; in a tree authored in markup the
   * application removes these elements (`row.remove()`).
   */
  rows: Element[]
  /**
   * The c2n element that took them (another tree, a list, a board). A drop anywhere else (a text field, a page's own drop area,
   * another window) takes a copy, and they stay.
   */
  target: Element
}

/** Events fired by {@link SortableTree}, keyed for `addEventListener`. */
export interface SortableTreeEventMap extends TreeEventMap {
  'item-move': CustomEvent<TreeItemMoveEventDetail>
  'item-drop': CustomEvent<TreeItemDropEventDetail>
  'item-move-out': CustomEvent<TreeItemMoveOutEventDetail>
}

export interface SortableTree {
  addEventListener: TypedAddEventListener<SortableTree, SortableTreeEventMap>
  removeEventListener: TypedRemoveEventListener<SortableTree, SortableTreeEventMap>
}

/** Distance past the tree's edge, in pixels, that still counts as the tree for its own drag. */
const EDGE_MARGIN = 40

/** The styles of the grip and of a dragged row, which each row adopts: a plain `c2-tree` has neither. */
const itemSheet = unsafeCSS(itemStyles)

/** The grip is a control of its own, like the toggle: a click on it neither selects, expands nor follows the row. */
const keepClick = (event: Event) => {
  event.stopPropagation()
  event.preventDefault()
}

const grip = html`<span class="drag-handle" part="drag-handle" draggable="true" aria-hidden="true" @click=${keepClick}>
  <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <circle cx="6" cy="4" r="1.25" />
    <circle cx="10" cy="4" r="1.25" />
    <circle cx="6" cy="8" r="1.25" />
    <circle cx="10" cy="8" r="1.25" />
    <circle cx="6" cy="12" r="1.25" />
    <circle cx="10" cy="12" r="1.25" />
  </svg>
</span>`

/**
 * A `c2-tree` whose rows people drag to reorder and re-parent, and carry to and from other trees, lists and boards.
 *
 * ```html
 * <c2-sortable-tree aria-label="Main menu" max-depth="1">
 *   <c2-tree-item value="home" label="Home"></c2-tree-item>
 *   <c2-tree-item value="shop" label="Shop">
 *     <c2-tree-item value="new" label="New arrivals"></c2-tree-item>
 *   </c2-tree-item>
 * </c2-sortable-tree>
 * ```
 *
 * Drag right past the row above to nest under it, left to move out. A line marks where the row will land, a collapsed
 * branch opens when a row rests on it, and `max-depth` caps how deep a row and its subtree may go. The tree fires a
 * cancelable `item-move`, then moves the row itself: it rebuilds `items` in the data-driven mode and moves the element
 * in markup. Everything else is the `c2-tree`: rows, selection, expansion, lazy loading and renderers.
 *
 * With `drop-kind` it takes nodes dropped from outside, with `drag-kind` its rows leave for another tree, list or board.
 *
 * ### Keyboard
 *
 * The keys of `c2-tree`, and Alt with Arrow Up or Down to move the focused row among its siblings, Alt with Arrow Right
 * to nest it under the row above, Alt with Arrow Left to move it out of its parent; each move is announced. Escape
 * cancels a drag.
 *
 * @tag c2-sortable-tree
 *
 * @csspart item-drag-handle - With `items` and a `drag-kind`: the grip at the start of each generated row. Hide it with `::part(item-drag-handle) { display: none }`. On markup rows, `c2-tree-item::part(drag-handle) { display: none }`.
 * @csspart drop-indicator - The line marking where a dragged row will land.
 *
 * @event {CustomEvent<TreeItemMoveEventDetail>} item-move - Fired before the tree moves a row, by drag or keyboard. Call `preventDefault()` to keep the row where it is.
 * @event {CustomEvent<TreeItemMoveOutEventDetail>} item-move-out - Fired when another place took nodes of the `drag-kind` payload (a pointer drag carried off the tree, the drag handle's drag ending in a move, or `moveItemTo`). A data-driven tree then takes them out of `items`; in a tree authored in markup the application removes `detail.rows`, and when no listener reads them during the event they stay (a copy) and the tree warns once. Cancelable: `preventDefault()` keeps them, which makes the move a copy. Does not bubble.
 * @event {CustomEvent<TreeItemDropEventDetail>} item-drop - Fired when nodes of the `drop-kind` payload are dropped on the tree from outside it. A data-driven tree then adds them to `items`; in a tree authored in markup the application adds a `c2-tree-item` per node to `detail.parentElement`. Cancelable: `preventDefault()` adds none of them. Does not bubble: each of `c2-kanban`, `c2-reorder-list` and `c2-sortable-tree` sends its own `detail`, so a drop on one nested in another must not reach the outer one's listeners. Listen on the element itself.
 *
 * @cssproperty {color} [--c2-tree__drop-indicator--color=rgb(2, 101, 220)] - Colour of the line marking where a dragged row will land.
 * @cssproperty {pixel} [--c2-tree__drop-indicator--height=2px] - Thickness of that line.
 * @cssproperty {border-radius} [--c2-tree__drop-indicator--border-radius=999px] - Corner radius of that line.
 * @cssproperty {color} [--c2-tree__drop-target--outline-color=#0265dc] - Outline of the tree while nodes of its `drop-kind` are dragged over it.
 * @cssproperty {string} [--c2-tree__drop-target--outline-style=dashed] - Outline style while a drop is possible.
 * @cssproperty {length} [--c2-tree__drop-target--outline-width=2px] - Outline width while a drag is over the tree.
 * @cssproperty {length} [--c2-tree__drop-target--outline-offset=-2px] - Outline offset; negative keeps it inside the scrolling area.
 * @cssproperty {color} [--c2-tree__drop-refused--outline-color=#dc2626] - Outline of the tree while another kind of item is dragged over it, which it refuses.
 */
@customElement('c2-sortable-tree')
export class SortableTree extends Tree {
  static override styles: CSSResultGroup = [Tree.styles, unsafeCSS(styles)]

  private readonly sortableMsg = new LocalizeController(this, sortableTreeMessages)

  /** @internal */
  protected override get itemParts(): string {
    return `${super.itemParts}, drag-handle: item-drag-handle`
  }

  /**
   * The kind of item payload the tree takes from outside (another tree, another window), as a source writes it with
   * `writeItemPayload(dataTransfer, kind, nodes)` from `@c2n/core/controllers/drop-zone.js` (MIME type
   * `application/x-c2n-<kind>+json`), each item a `TreeNode`. Empty (the default) takes none.
   * The middle of a row nests the nodes under it, its top or bottom edge puts them before or after it. The tree fires
   * `item-drop`, adds the nodes to `items` when it is data-driven, and announces how many were added; a node whose
   * value the tree already holds is not added. A tree in markup adds nothing itself: the application inserts the rows
   * from `item-drop`. A drop not cancelled counts as taken, and a source with a `drag-kind` then lets its items go; a
   * drop among markup rows whose `detail.items` no listener read during the event adds nothing (with a warning), so no
   * row leaves its source for a tree that never adds it: read it in the listener itself, not later in a state updater
   * or after an `await`.
   */
  @property({ type: String, attribute: 'drop-kind' }) dropKind = ''

  /**
   * The kind of item payload rows leave the tree as, each a `TreeNode` with its subtree, for a tree, list or board whose
   * `drop-kind` is the same. Empty (the default), rows stay in the tree. Set, a pointer drag carried off the tree drops
   * the row on the zone under the pointer that takes this kind; each row shows a drag handle (the `drag-handle` part of
   * `c2-tree-item`) whose drag the browser carries (dropped back on the tree, it moves the row there; a drop outside
   * c2n, in another window too, is a copy); and `moveItemTo` moves a row from code, the keyboard path an application
   * wires to a command. A row another place took leaves the tree after `item-move-out`: a data-driven tree takes it out
   * of `items`, the application removes a row in markup.
   */
  @property({ type: String, attribute: 'drag-kind' }) dragKind = ''

  /** Deepest level, `0` at the root, a moved row and its subtree may reach. Unset: no limit. */
  @property({ type: Number, attribute: 'max-depth' }) maxDepth?: number

  #warnedUnreadDrop = false
  #warnedUnreadMoveOut = false
  readonly #dropZone = new DropZoneController(this, {
    itemKind: () => this.dropKind,
    disabled: () => this.disabled,
    onItems: (drop) => this.#receiveDrop(drop),
    // A row's drag handle dropped back on the tree: the row moves there, as a pointer drag would put it.
    onOwnDrop: ({ point }) => {
      const item = this.#nativeDrag?.item
      // A row the application took out of the tree during the drag is not put back by dropping it.
      if (!item || !this.#reorder || !(this.contains(item) || item.getRootNode() === this.renderRoot)) return
      const { parent, before } = this.#dropPlace(point.y)
      // Back on the row itself, or on its own top edge: nothing to do, and nothing to say.
      if (parent === item || before === item) return
      if (!this.#reorder.moveTo(item, parent, before)) this.#announce(this.sortableMsg.t('cannotMove', item.resolvedLabel))
    },
  })

  /** The moves within the tree, by pointer and keyboard, once it has rendered. */
  #reorder?: ReorderHandle

  override disconnectedCallback() {
    super.disconnectedCallback()
    // A drag carried off the tree ends with it: the zone it hovered goes dark, and the page's drag is over.
    const carried = this.#carried
    this.#carried = undefined
    carried?.target?.hover(null)
    if (carried) endItemDrag(carried.drag)
    // A browser drag from a handle ends with the tree too, once it is still out of the page a task later (moved, it is
    // back by then): the drop it may still make elsewhere is a copy.
    const native = this.#nativeDrag
    if (native)
      setTimeout(() => {
        if (this.isConnected || this.#nativeDrag !== native) return
        this.#nativeDrag = undefined
        endItemDrag(native.drag)
      })
  }

  override updated(changed: PropertyValues<this>) {
    super.updated(changed)
    this.#reorder ??= attachReorder(this, {
      carryOut: (item, point) => this.#carryOut(item, point),
      dropOut: (point) => this.#dropOut(point),
    })
  }

  /** @internal */
  protected override rowStart(item: TreeItem): unknown {
    const root = item.renderRoot as ShadowRoot | undefined
    const sheet = itemSheet.styleSheet
    if (root && sheet && !root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets.push(sheet)
    return this.dragKind && !this.disabled && !item.disabled ? grip : undefined
  }

  // ---- rows leaving the tree ----

  /** The row carried off the tree by a pointer drag, and the zone under the pointer that would take it. */
  #carried?: { item: TreeItem; drag: ItemDrag; target: ItemDropTarget | null }
  /** The row the browser carries from its drag handle, while it lasts. */
  #nativeDrag?: { item: TreeItem; drag: ItemDrag }

  /** A row as the node it leaves as: with its subtree, read from `items` or from the rows in markup. */
  #nodeWithSubtree(item: TreeItem): TreeNode {
    if (item.getRootNode() === this.renderRoot) {
      const find = (nodes: TreeNode[]): TreeNode | undefined => {
        for (const node of nodes) {
          if (node.value === item.value) return node
          const inner = node.children && find(node.children)
          if (inner) return inner
        }
        return undefined
      }
      const found = find(this.items)
      if (found) return found
    }
    const children = item.childItems.map((child) => this.#nodeWithSubtree(child))
    const { value, disabled, data, hasChildren } = item.node
    return {
      value,
      // The text the row shows, slotted label included.
      label: item.resolvedLabel,
      ...(disabled ? { disabled } : {}),
      ...(data === undefined ? {} : { data }),
      ...(children.length ? { children } : {}),
      // A branch whose children were never loaded stays one: the place it lands loads them.
      ...(hasChildren && !children.length ? { hasChildren } : {}),
    }
  }

  /** The drag that carries a row off the tree, or `null` when the tree lets none leave. */
  #dragOutOf(item: TreeItem): ItemDrag | null {
    if (!this.dragKind || this.disabled || item.disabled) return null
    return { kind: this.dragKind, items: [this.#nodeWithSubtree(item)], source: this }
  }

  /**
   * Off the tree with a `drag-kind`: finds the zone under the pointer that takes the row and shows the drag over it.
   * Returns whether the drag is off the tree. A zone under the pointer wins over the tree's own box, which also covers
   * rows a scrolling ancestor hides. Called by the reorder module on each move of a pointer drag.
   */
  #carryOut(item: TreeItem, point: DropPoint): boolean {
    const clear = (): false => {
      if (this.#carried?.target) {
        this.#carried.target.hover(null)
        this.#carried.target = null
      }
      return false
    }
    // A tree taken out of the page mid-drag carries nothing any more.
    if (!this.dragKind || !this.isConnected) return clear()
    if (!this.#carried || this.#carried.item !== item) {
      // A drag of another row left behind: its zone goes dark and its drag ends.
      if (this.#carried) {
        this.#carried.target?.hover(null)
        endItemDrag(this.#carried.drag)
        this.#carried = undefined
      }
      const drag = this.#dragOutOf(item)
      // The row can no longer leave: off the tree, the release moves it nowhere.
      if (!drag) return !this.#onTree(point, EDGE_MARGIN)
      startItemDrag(drag)
      this.#carried = { item, drag, target: null }
    }
    const current = this.#carried
    const target = itemDropTargetAt(point, current.drag)
    // Just past the tree's edge, still its own: the drag scrolls it there, as it does without a `drag-kind`.
    if (!target && this.#onTree(point, EDGE_MARGIN)) return clear()
    if (target !== current.target) current.target?.hover(null)
    current.target = target
    target?.hover(point)
    return true
  }

  /**
   * Ends a pointer drag: when it was carried off the tree onto a zone that takes it, the row moves there. Returns
   * whether the drag was off the tree, where it is not a move within it.
   */
  #dropOut(point: DropPoint | null): boolean {
    const carried = this.#carried
    this.#carried = undefined
    // A row that could not leave (the tree made read-only mid-drag) and is released off the tree moves nowhere.
    if (!carried) return !!point && !!this.dragKind && !this.#onTree(point, EDGE_MARGIN)
    carried.target?.hover(null)
    endItemDrag(carried.drag)
    if (!point) return false
    if (carried.target) {
      if (carried.target.take(carried.drag, point) > 0) this.#moveOut(carried.drag, [carried.item], carried.target.host)
      else this.#announce(this.sortableMsg.t('cancelled', carried.item.resolvedLabel))
      return true
    }
    if (this.#onTree(point, EDGE_MARGIN)) return false
    this.#announce(this.sortableMsg.t('cancelled', carried.item.resolvedLabel))
    return true
  }

  /** Whether a point is on the tree, or within `margin` of it. */
  #onTree(point: DropPoint, margin = 0): boolean {
    const box = this.getBoundingClientRect()
    return point.x >= box.left - margin && point.x <= box.right + margin && point.y >= box.top - margin && point.y <= box.bottom + margin
  }

  /**
   * Moves a row to another tree, list or board whose `drop-kind` is the tree's `drag-kind`, without a pointer: the
   * keyboard path to another instance, which an application wires to a command. The node lands at the target's
   * natural place (the end of its root). Returns whether it moved: not when the tree has no `drag-kind`, holds
   * no row of that value, the target takes no such node, a listener cancelled the move, or a drag or keyboard move is in
   * progress.
   */
  moveItemTo(target: Element, value: string): boolean {
    if (this.#reorder?.busy()) return false
    const item = this.allItems.find((candidate) => candidate.value === value)
    const drag = item ? this.#dragOutOf(item) : null
    const zone = drag ? itemDropTargetOf(target, drag) : null
    if (!item || !drag || !zone) return false
    // No page drag to start: the zone takes the items straight away, and a drag in flight elsewhere is left alone.
    if (zone.take(drag) === 0) return false
    return this.#moveOut(drag, [item], target)
  }

  /** Takes rows another place took out of the tree, unless `item-move-out` is cancelled. */
  #moveOut(drag: ItemDrag, leaving: TreeItem[], target: Element): boolean {
    // A row the application already moved into the target (the element itself) is no longer the tree's to give up.
    const rows = leaving.filter((row) => this.contains(row) || row.getRootNode() === this.renderRoot)
    if (!rows.length) {
      this.#announce(this.sortableMsg.t('movedOut', leaving[0].resolvedLabel))
      return true
    }
    const items = drag.items as TreeNode[]
    const detail: TreeItemMoveOutEventDetail = { kind: drag.kind, items, rows, target }
    // Read either way: a listener removes the rows themselves, or the application's records by the items they carry.
    const readRows = trackRead(detail, 'rows')
    const readItems = trackRead(detail, 'items')
    const read = () => readRows() || readItems()
    // Read before the event: an application removes rows authored in markup from its listener.
    const focused = rows.some((row) => row.matches(':focus-within'))
    const visible = this.visibleItems
    if (!this.dispatchEvent(new CustomEvent<TreeItemMoveOutEventDetail>('item-move-out', { detail, cancelable: true }))) return false
    // Rows written in markup that no listener read stay (the tree removes only its own data rows): the move is a copy,
    // said so rather than announced.
    if (rows.some((row) => row.getRootNode() !== this.renderRoot) && !read()) {
      if (!this.#warnedUnreadMoveOut)
        console.warn(
          'c2-sortable-tree: rows written in markup and taken by another place stayed, because no `item-move-out` listener read `detail.rows` to remove them.',
        )
      this.#warnedUnreadMoveOut = true
      return false
    }
    // Focus inside a row that leaves (the command that moved it) goes to the next row that stays, else the one before.
    if (focused) {
      const leaving = (row: TreeItem) => rows.some((moved) => moved === row || moved.contains(row))
      const at = visible.findIndex(leaving)
      const neighbour =
        visible.slice(at).find((row) => !leaving(row)) ??
        visible
          .slice(0, at)
          .reverse()
          .find((row) => !leaving(row))
      const value = neighbour?.value
      const refocus = () => {
        if (value !== undefined && this.allItems.some((row) => row.value === value)) this.focusItem(value)
        // No row left: the empty state takes focus, rather than the page.
        else this.renderRoot.querySelector<HTMLElement>('.empty')?.focus()
      }
      // A framework removes the rows on its next render: a frame later, the tree has redrawn.
      void this.updateComplete.then(() => requestAnimationFrame(() => void this.updateComplete.then(refocus)))
    }
    const inData = rows.filter((row) => row.getRootNode() === this.renderRoot)
    if (inData.length) this.items = removeNodes(this.items, new Set(inData.map((row) => row.value)))
    this.#forget(items)
    this.#announce(this.sortableMsg.t('movedOut', rows[0].resolvedLabel))
    return true
  }

  /**
   * Whether a node is the drag handle of one of this tree's rows, drawn in the row's shadow root: not an app's element
   * with that part, nor a row of a tree nested in a row.
   */
  #isRowGrip(node: EventTarget): boolean {
    if (!(node instanceof Element) || !node.part.contains('drag-handle')) return false
    const row = (node.getRootNode() as ShadowRoot).host
    return row instanceof TreeItem && this.allItems.includes(row)
  }

  /** Drops nodes that left the tree, with their subtrees, from the selection and the expanded rows. */
  #forget(nodes: TreeNode[]) {
    const gone = new Set<string>()
    const walk = (list: TreeNode[]) => {
      for (const node of list) {
        gone.add(node.value)
        if (node.children) walk(node.children)
      }
    }
    walk(nodes)
    if (this.expandedItems.some((value) => gone.has(value))) this.expandedItems = this.expandedItems.filter((value) => !gone.has(value))
    if (this.value.some((value) => gone.has(value))) this.commitSelection(this.value.filter((value) => !gone.has(value)))
  }

  #announce(text: string) {
    this.#reorder?.announce(text)
  }

  /** A row's drag handle: the browser carries the node, as JSON under the `drag-kind` and a line of text. */
  #handleHandleDragStart = (event: DragEvent) => {
    const path = event.composedPath()
    const fromHandle = path.some((node) => this.#isRowGrip(node))
    if (!fromHandle || !event.dataTransfer) return
    // A pointer or keyboard move already under way keeps the row: the browser's drag would carry it a second time.
    if (this.#reorder?.busy()) {
      event.preventDefault()
      return
    }
    const item = path.find((node): node is TreeItem => node instanceof TreeItem)
    const drag = item ? this.#dragOutOf(item) : null
    if (!drag || !item) {
      event.preventDefault()
      return
    }
    try {
      writeItemPayload(event.dataTransfer, drag.kind, drag.items)
    } catch {
      // A node that cannot be written as JSON (a cycle, a BigInt) does not leave by the browser's drag.
      event.preventDefault()
      return
    }
    event.dataTransfer.effectAllowed = 'copyMove'
    const row = item.renderRoot.querySelector('.row')
    if (row) {
      const box = row.getBoundingClientRect()
      event.dataTransfer.setDragImage(row, event.clientX - box.left, event.clientY - box.top)
    }
    const carried = { item, drag }
    this.#nativeDrag = carried
    // A `dragend` that never reached the tree (its row left the page): the drag is finished all the same.
    startNativeItemDrag(event, drag, () => {
      if (this.#nativeDrag === carried) this.#handleHandleDragEnd()
    })
  }

  #handleHandleDragEnd = () => {
    const carried = this.#nativeDrag
    if (!carried) return
    this.#nativeDrag = undefined
    endItemDrag(carried.drag)
    // Only a c2n zone that took the row moves it, and it says so in `drag.target`; anywhere else (a text field, another
    // window) took a copy: `dropEffect` cannot tell the two apart, and WebKit reports `none` here either way.
    // A tree made read-only during the drag keeps its rows: the move becomes a copy.
    if (carried.drag.target && !this.disabled) this.#moveOut(carried.drag, [carried.item], carried.drag.target)
  }

  /** Where nodes dropped at a point land: into the row's middle, before its top edge, after its bottom edge. */
  #dropPlace(y: number): { parent: TreeItem | null; before: TreeItem | null } {
    const nextOf = (row: TreeItem): TreeItem | null => {
      const parent = parentOf(row)
      const siblings = parent ? parent.childItems : this.rootItems
      return siblings[siblings.indexOf(row) + 1] ?? null
    }
    const rows = this.visibleItems
    // A point between two rows (a row gap, the tree's padding) counts as the nearer row's edge, so the drop stays at
    // that depth instead of falling to the end of the root.
    let nearest: { row: TreeItem; distance: number } | undefined
    for (const row of rows) {
      const box = rowBox(row)
      const distance = y < box.top ? box.top - y : y >= box.bottom ? y - box.bottom + 1 : 0
      if (!nearest || distance < nearest.distance) nearest = { row, distance }
    }
    const last = rows[rows.length - 1]
    // Below the last row is the end of the root; anywhere above it belongs to the nearest row.
    if (nearest && last && y < rowBox(last).bottom) {
      const { row } = nearest
      const box = rowBox(row)
      const at = Math.min(Math.max((y - box.top) / (box.height || 1), 0), 1)
      const nestable = canNest(row)
      if (at < 0.25) return { parent: parentOf(row), before: row }
      // The bottom edge of an open branch sits right above its first child: the nodes go there, at the top of it.
      if (at > 0.75 && nestable && row.expanded && row.childItems.length > 0) return { parent: row, before: row.childItems[0] }
      if (at > 0.75 || !nestable) return { parent: parentOf(row), before: nextOf(row) }
      return { parent: row, before: null }
    }
    return { parent: null, before: null }
  }

  /** Adds the nodes of an item payload dropped on the tree at the place under the pointer; returns how many it took. */
  #receiveDrop({ kind, items: dropped, point }: DropZoneItems): number {
    // Without a point (a keyboard move from another tree) the nodes go to the end of the root.
    const { parent, before } = point ? this.#dropPlace(point.y) : { parent: null, before: null }
    const siblings = parent ? parent.childItems : this.rootItems
    const index = before ? Math.max(0, siblings.indexOf(before)) : siblings.length
    const values = new Set<string>()
    const walk = (rows: TreeItem[]) => {
      for (const row of rows) {
        values.add(row.value)
        walk(row.childItems)
      }
    }
    walk(this.rootItems)
    const items: TreeNode[] = []
    const refused: unknown[] = []
    // Every value in a dropped node, its children included: one the tree already holds would make two rows answer to it.
    const valuesOf = (node: unknown, into: string[]): boolean => {
      const value = node && typeof node === 'object' ? (node as TreeNode).value : undefined
      if (typeof value !== 'string' || !value) return false
      // The payload may come from another window: a node of the wrong shape is refused, not read.
      const { label, children } = node as { label?: unknown; children?: unknown }
      if ((label !== undefined && typeof label !== 'string') || (children !== undefined && !Array.isArray(children))) return false
      into.push(value)
      return ((children as unknown[] | undefined) ?? []).every((child) => valuesOf(child, into))
    }
    // `max-depth` holds for drops as for the tree's own moves: the level they land at plus their subtree's height.
    const level = parent ? parent.level + 1 : 0
    const heightOf = (node: TreeNode): number => Math.max(0, ...(node.children ?? []).map((child) => heightOf(child) + 1))
    const tooDeep = (node: unknown) => this.maxDepth != null && level + heightOf(node as TreeNode) > this.maxDepth
    for (const entry of dropped) {
      const own: string[] = []
      let readable: boolean
      try {
        readable = valuesOf(entry, own) && !tooDeep(entry)
      } catch {
        // Nested past what the stack can walk: not a tree anyone drew.
        readable = false
      }
      if (!readable || own.some((value) => values.has(value)) || new Set(own).size !== own.length) {
        refused.push(entry)
        continue
      }
      for (const value of own) values.add(value)
      items.push(entry as TreeNode)
    }
    if (!items.length) return 0
    const reference = parent ?? before ?? this.rootItems[this.rootItems.length - 1]
    const inData = reference ? reference.getRootNode() === this.renderRoot : !this.hasAuthoredRows()
    const parentElement = parent ?? this
    // A row from data sits in this shadow root; one from markup may be wrapped (an island, a layout `div`): `before` is
    // the wrapper that is a child of `parentElement`, so `parentElement.insertBefore(row, before)` works.
    const outer = (row: TreeItem): Element => {
      if (inData) return row
      let node: Element = row
      while (node.parentElement && node.parentElement !== parentElement) node = node.parentElement
      return node.parentElement === parentElement ? node : row
    }
    const detail: TreeItemDropEventDetail = {
      kind,
      items,
      refused,
      parent: parent?.node ?? null,
      index,
      parentElement,
      before: before ? outer(before) : null,
    }
    const read = trackRead(detail, 'items')
    if (!this.dispatchEvent(new CustomEvent<TreeItemDropEventDetail>('item-drop', { detail, cancelable: true }))) return 0
    // Among rows written in markup the tree adds none itself: a drop whose items nobody read added nothing, and a source
    // with a `drag-kind` must not let them go.
    if (!inData && !read()) {
      if (!this.#warnedUnreadDrop)
        console.warn('c2-sortable-tree: a drop among rows written in markup added nothing, because no `item-drop` listener read `detail.items` to add them.')
      this.#warnedUnreadDrop = true
      return 0
    }
    if (inData) this.items = insertNodes(this.items, parent?.value ?? null, index, items)
    // The new rows show under their parent.
    if (parent && !parent.expanded) void this.updateComplete.then(() => this.expand(parent.value))
    return items.length
  }

  override render() {
    const zone = this.#dropZone
    return html`
      <div
        class="drop-zone ${zone.over ? (zone.acceptable ? 'drop-target' : 'drop-refused') : ''}"
        @dragenter=${zone.handleDragEnter}
        @dragover=${zone.handleDragOver}
        @dragleave=${zone.handleDragLeave}
        @drop=${zone.handleDrop}
        @dragstart=${this.#handleHandleDragStart}
        @dragend=${this.#handleHandleDragEnd}
      >
        ${super.render()}
      </div>
      <div class="drop-status" role="status" aria-live="polite" aria-atomic="true">${zone.announcement}</div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-sortable-tree': SortableTree
  }
}
