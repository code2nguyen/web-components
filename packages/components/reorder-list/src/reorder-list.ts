import { html, LitElement, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { query, state } from 'lit/decorators.js'
import { arrayPropertyConverter, assignSlot, property, jsonPropertyConverter, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { repeat } from 'lit/directives/repeat.js'
import { styleMap } from 'lit/directives/style-map.js'
import { animate, type Options as MotionOptions } from '@lit-labs/motion'
import { LocalizeController } from '@c2n/core/localize.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import {
  DropZoneController,
  endItemDrag,
  itemDropTargetAt,
  itemDropTargetOf,
  startItemDrag,
  startNativeItemDrag,
  writeItemPayload,
  type DropZoneItems,
  type ItemDrag,
  type ItemDropTarget,
} from '@c2n/core/controllers/drop-zone.js'
import { trackRead } from '@c2n/core/dom-helper.js'
import { CONTEXT_MENU_REQUEST_EVENT } from '@c2n/core/context-menu-helper.js'
import { reorderListMessages } from './messages'
import styles from './reorder-list.scss?inline'

export type ReorderInputMethod = 'mouse' | 'touch' | 'pen' | 'keyboard'

export interface ReorderItemReference {
  element: HTMLElement
  key?: string
}

export interface ReorderEventDetail {
  item: ReorderItemReference
  fromIndex: number
  toIndex: number
  order: readonly ReorderItemReference[]
  inputMethod: ReorderInputMethod
}

export type ReorderSwipeSide = 'start' | 'end'
export type ReorderSwipeTone = 'danger' | 'warning' | 'success' | 'accent' | 'neutral'
export type ReorderSwipeIcon = 'delete' | 'archive' | 'check' | 'flag' | 'pin' | 'none'

/** One action revealed by swiping an item. */
export interface ReorderSwipeAction {
  /** Identifies the action in `swipe-action`. The id `delete` removes the item unless the event is canceled. */
  id: string
  /** Visible label and accessible name. */
  label: string
  /** `end` (default) is revealed by swiping towards the start edge, `start` by swiping towards the end edge. */
  side?: ReorderSwipeSide
  /** Colour of the action. Defaults to `neutral`. */
  tone?: ReorderSwipeTone
  /** Built-in icon above the label. Defaults to the icon matching `id` when there is one. */
  icon?: ReorderSwipeIcon
  /** Key that runs the action on a focused item, compared case-insensitively with `KeyboardEvent.key` (`Delete`, `e`). */
  key?: string
}

export interface ReorderSwipeActionEventDetail {
  item: ReorderItemReference
  action: ReorderSwipeAction
  /** How the action was chosen: its revealed button, a swipe past the threshold, or its key. */
  trigger: 'button' | 'full-swipe' | 'key'
  inputMethod: ReorderInputMethod
}

/** The actions of a swipeable list that sets none: one red Delete, revealed from the end edge. */
export const defaultSwipeActions: readonly ReorderSwipeAction[] = Object.freeze([
  Object.freeze({ id: 'delete', label: 'Delete', side: 'end', tone: 'danger', icon: 'delete', key: 'Delete' } as ReorderSwipeAction),
])

/** What `renderRank` is called with, once per row of a `ranked` list. */
export interface ReorderListRankContext {
  /** The row. */
  item: ReorderItemReference
  /** The row's position, from 1, as currently displayed (it follows a row that is being moved). */
  rank: number
  /** The number of rows. */
  count: number
  /** Whether the row is the one being moved by keyboard. */
  active: boolean
}

/** Draws the content of a row's `rank` badge: anything Lit can render. */
export type ReorderListRankRenderer = (context: ReorderListRankContext) => unknown

export interface ReorderErrorEventDetail {
  reason: 'duplicate-key'
  key: string
  elements: readonly HTMLElement[]
}

/** Detail of the `item-drop` event: items dropped on the list from outside it, for the application to add as rows. */
export interface ReorderItemDropEventDetail {
  /** The payload kind of the drop: the list's `drop-kind`. */
  kind: string
  /** The items the source wrote, in its order. */
  items: unknown[]
  /** The displayed position the new rows take, from 0: the row the pointer was over, or past it. */
  index: number
  /**
   * The light-DOM row to insert the new rows before (`list.insertBefore(row, detail.before)`), or `null` to append
   * them. It is not the displayed row at `index` once the user has reordered: the list keeps the light DOM in place and
   * a row added before this one is shown at `index`.
   */
  before: HTMLElement | null
}

/** Detail of the `item-move-out` event: rows another place took, for the application to remove. */
export interface ReorderItemMoveOutEventDetail {
  /** The payload kind they left as: the list's `drag-kind`. */
  kind: string
  /** What the target was given for each row: `dragData` of it, or `{ id, label }` from its `data-reorder-key` and label. */
  items: unknown[]
  /** The light-DOM rows to remove (`row.remove()`), in the same order. */
  rows: HTMLElement[]
  /**
   * The c2n element that took them (another list, a board, a tree). A drop anywhere else (a text field, a page's own drop area,
   * another window) takes a copy, and they stay.
   */
  target: Element
}

/** Builds what a row carries when it leaves the list (`drag-kind`): any value `JSON.stringify` keeps. */
export type ReorderListDragData = (row: ReorderItemReference) => unknown

/** Events fired by {@link ReorderList}, keyed for `addEventListener`. */
export interface ReorderListEventMap {
  'item-move-out': CustomEvent<ReorderItemMoveOutEventDetail>
  reorder: CustomEvent<ReorderEventDetail>
  'reorder-error': CustomEvent<ReorderErrorEventDetail>
  'swipe-action': CustomEvent<ReorderSwipeActionEventDetail>
  'item-drop': CustomEvent<ReorderItemDropEventDetail>
  input: Event
  /** @deprecated Listen for `reorder`. */
  change: CustomEvent<number[]>
}

export interface ReorderList {
  addEventListener: TypedAddEventListener<ReorderList, ReorderListEventMap>
  removeEventListener: TypedRemoveEventListener<ReorderList, ReorderListEventMap>
}

interface Point {
  x: number
  y: number
}

type SessionPhase = 'armed-pointer' | 'dragging-pointer' | 'swiping-pointer' | 'reordering-keyboard'

interface ReorderSession {
  phase: SessionPhase
  inputMethod: ReorderInputMethod
  item: HTMLElement
  originalOrder: readonly HTMLElement[]
  candidateOrder: readonly HTMLElement[]
  fromIndex: number
  candidateIndex: number
  pointerId?: number
  originPoint?: Point
  latestPoint?: Point
  pickupOffset?: Point
  canDrag?: boolean
  canSwipe?: boolean
  swipeBase?: number
  /** The row carried off the list (`drag-kind`), and the zone under the pointer that would take it. */
  out?: { drag: ItemDrag; target: ItemDropTarget | null }
  /** The row could not leave when the drag first went for it (`dragData` threw, say): it is not tried again. */
  stays?: boolean
  /** A finger rests on the row: it is picked up when this ends, and a move before that is a scroll. */
  hold?: ReturnType<typeof setTimeout>
  /** What the finger landed on: its touches still go there when the row is drawn elsewhere, and no longer reach the list. */
  touched?: EventTarget
  /** The trees the press went through: a menu around the list opens in one of them. */
  roots?: EventTarget[]
}

interface SwipeState {
  item: HTMLElement
  offset: number
  dragging: boolean
}

const SWIPE_ICONS: Record<Exclude<ReorderSwipeIcon, 'none'>, string> = {
  delete: 'M3.5 6.5h17M9 6.5v-2a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5.5 6.5l1 13A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5l1-13',
  archive: 'M3.5 4.5h17v4h-17zM5 8.5v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-10M10 12.5h4',
  check: 'M4.5 12.5l5 5L19.5 7',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  pin: 'M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
}
const SWIPE_START_THRESHOLD = 8
/** How long a finger must rest on a row before it picks the row up; a shorter touch scrolls as usual. As in the sortable tree. */
const TOUCH_DELAY = 350
/** How far a resting finger may slip. */
const TOUCH_SLIP = 8

/** After this no click follows the touch. */
const preventTap = (event: Event): void => {
  if (event.cancelable) event.preventDefault()
}
/** Past this share of the item's width, releasing a swipe runs the outermost action instead of revealing the actions. */
const FULL_SWIPE_RATIO = 0.55

const SPECIAL_SLOTS = new Set(['placeholder', 'dragging-item'])
/** The grip of a row's drag handle: two columns of three dots. */
const grip = html`<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
  <circle cx="6" cy="4" r="1.25" />
  <circle cx="10" cy="4" r="1.25" />
  <circle cx="6" cy="8" r="1.25" />
  <circle cx="10" cy="8" r="1.25" />
  <circle cx="6" cy="12" r="1.25" />
  <circle cx="10" cy="12" r="1.25" />
</svg>`

const INTERACTIVE_SELECTOR = 'a[href],button,input,select,textarea,summary,[contenteditable]:not([contenteditable="false"]),[draggable="true"]'
const DEFAULT_DRAG_THRESHOLD = 10
const EDGE_SCROLL_ZONE = 40
const EDGE_SCROLL_STEP = 8
let componentId = 0

/** Element reflection lets the list in the shadow root be labelled by elements in the light DOM, which ids cannot reach. */
const canReferenceElements = typeof Element !== 'undefined' && 'ariaLabelledByElements' in Element.prototype
const LABEL_ATTRIBUTES = ['aria-label', 'aria-labelledby', 'id']

type LabelledElement = HTMLElement & { ariaLabelledByElements: Element[] | null }

function parseMotionDuration(value: string): number {
  const duration = Number.parseFloat(value)
  if (!Number.isFinite(duration)) return 0
  return value.trim().endsWith('ms') ? duration : duration * 1000
}

/**
 * Presents consumer-owned direct children as one vertical list and lets users reorder movable items with pointer or
 * keyboard input when `editable`. The component commits visual order immediately without moving consumer-owned light
 * DOM. Applications persist the typed `reorder` result and may later reconcile their authored children.
 *
 * With `swipeable`, an item also slides sideways to reveal the `swipe-actions` behind it (a red Delete by default):
 * tap an action or swipe past half the item's width to run the outermost one, and tap the item, swipe it back, press
 * Escape or tap elsewhere to close it again. A vertical drag still reorders; a horizontal one swipes.
 *
 * Use `data-fixed` to pin an item at its absolute position, `data-reorder-key` for optional stable application
 * identity, and `data-reorder-label` for announcements. A finger on a grip drawn inside an item with
 * `touch-action: none` drags at once, without a hold. Non-empty keys must be unique. Editable lists need an
 * accessible name through `aria-label`, `aria-labelledby` or a `<label for>`. A finger scrolls the page as
 * everywhere else: held on a row for a moment, it picks the row up. Interactive descendants retain their native behavior and never arm a reorder.
 *
 * With `ranked`, each row shows its position in a `rank` badge. With a `name`, the list is a form control: it submits
 * the `data-reorder-key` of each keyed row in the displayed order, and `value` reads or sets that order (the `value`
 * attribute, keys separated by `;`, sets the initial one). When rows are added or removed, the list keeps the order the
 * user committed for the rows that stayed; only rows the light DOM itself moved return to its order.
 *
 * @tag c2-reorder-list
 *
 * @slot - Ordinary direct-child items. Numeric or private slot metadata is assigned internally and is not consumer API.
 * @slot placeholder - Optional destination feedback shown only during pointer reordering.
 * @slot dragging-item - Optional pointer preview shown only during pointer reordering, in place of the row itself.
 *
 * @csspart container - Ordered-list layout and component-owned spacing boundary.
 * @csspart rank - With `ranked`, the badge region before each row's content, containing the row's position or what `renderRank` returns; hidden from assistive technology, which already announces the position.
 * @csspart item - Repeated component-owned placement wrapper around the default slot's assigned ordinary item; styles placement, not assigned content.
 * @csspart drag-handle - With a `drag-kind`, the grip at the start of each movable row: the browser carries the row from it, to another list, a board or a tree; elsewhere, another window too, the drop is a copy.
 * @csspart placeholder - Component-owned destination marker wrapping the `placeholder` slot or its visible fallback; styles placement, not assigned content.
 * @csspart dragging-item - Fixed-position component-owned preview region wrapping the `dragging-item` slot or the row being dragged; styles placement, not assigned content.
 * @csspart swipe-content - With `swipeable`, the sliding layer around an item's slot; styles placement, not assigned content.
 * @csspart swipe-actions - With `swipeable`, the layer behind an item holding its revealed actions.
 * @csspart swipe-action - One revealed swipe action button.
 *
 * @event {CustomEvent<ReorderEventDetail>} reorder - Fired once after a real committed user reorder. Bubbles and crosses shadow boundaries; not cancelable.
 * @event {Event} input - Fired after `reorder` when a user reorder changes `value`. Bubbles and crosses shadow boundaries.
 * @event {CustomEvent<ReorderErrorEventDetail>} reorder-error - Fired when duplicate non-empty item keys prevent pickup.
 * @event {CustomEvent<number[]>} change - Deprecated numeric permutation emitted with `reorder` during the compatibility window.
 * @event {CustomEvent<ReorderSwipeActionEventDetail>} swipe-action - Fired when a swipe action runs, from its button, a full swipe or its key. Bubbles, crosses shadow boundaries and is cancelable: the `delete` action removes the item unless the event is canceled.
 * @event {CustomEvent<ReorderItemMoveOutEventDetail>} item-move-out - Fired when another place took rows of the `drag-kind` payload (a pointer drag carried off the list, the drag handle's drag ending in a move, or `moveItemTo`). The list draws no rows of its own: the application removes `detail.rows`; when no listener reads them during the event, they stay (a copy) and the list warns once. Cancelable, like the board's and the tree's: `preventDefault()` says the rows stay (a copy), and the list announces no move. Does not bubble.
 * @event {CustomEvent<ReorderItemDropEventDetail>} item-drop - Fired when items of the `drop-kind` payload are dropped on the list from outside it. The application adds a row for each, before `detail.before`. Cancelable: `preventDefault()` announces them as not added. Does not bubble: each of `c2-kanban`, `c2-reorder-list` and `c2-sortable-tree` sends its own `detail`, so a drop on one nested in another must not reach the outer one's listeners. Listen on the element itself.
 *
 * @cssproperty {length} [--c2-reorder-list--container-border-width=0px] - Container border width.
 * @cssproperty {color} [--c2-reorder-list__container__drop-target--outline-color=#0265dc] - Outline of the list while items of its `drop-kind` are dragged over it.
 * @cssproperty {string} [--c2-reorder-list__container__drop-target--outline-style=dashed] - Outline style while a drop is possible.
 * @cssproperty {length} [--c2-reorder-list__container__drop-target--outline-width=2px] - Outline width while a drag is over the list.
 * @cssproperty {length} [--c2-reorder-list__container__drop-target--outline-offset=2px] - Outline offset from the list's edge.
 * @cssproperty {color} [--c2-reorder-list__container__drop-refused--outline-color=#dc2626] - Outline of the list while another kind of item is dragged over it, which it refuses.
 * @cssproperty {color} [--c2-reorder-list--container-border-color=#bcbcc6] - Container border color.
 * @cssproperty {length} [--c2-reorder-list--container-border-radius=8px] - Container corner radius.
 * @cssproperty {length} [--c2-reorder-list--container-padding=0px] - Padding inside the list.
 * @cssproperty {length} [--c2-reorder-list--container-margin=0px] - Margin around the list.
 * @cssproperty {length} [--c2-reorder-list--container-gap=0px] - Space between item placements.
 * @cssproperty {color} [--c2-reorder-list--item-background=transparent] - Item placement background.
 * @cssproperty {length} [--c2-reorder-list--item-padding=0px] - Item placement padding.
 * @cssproperty {length} [--c2-reorder-list--divider-height=0px] - Thickness of the divider between items; `0px` for none.
 * @cssproperty {color} [--c2-reorder-list--divider-color=#bcbcc6] - Colour of the divider between items.
 * @cssproperty {color} [--c2-reorder-list--placeholder-background=rgb(37 99 235 / 8%)] - Background of the gap that shows where a dragged item will land.
 * @cssproperty {color} [--c2-reorder-list--dragging-item-background=transparent] - Background of the item while it is dragged.
 * @cssproperty {color} [--c2-reorder-list__dragging-row--background-color=#ffffff] - Surface of the row in the hand, which lies over the others. Unless it is set, the row takes the background the list stands on. Not used under a `dragging-item` slot.
 * @cssproperty {length} [--c2-reorder-list__item__focus--outline-width=2px] - Keyboard focus-ring width.
 * @cssproperty {color} [--c2-reorder-list__item__focus--outline-color=#2563eb] - Keyboard focus-ring color.
 * @cssproperty {length} [--c2-reorder-list__item__focus--outline-offset=2px] - Keyboard focus-ring offset.
 * @cssproperty {number} [--c2-reorder-list__item__active--opacity=0.45] - Active source opacity.
 * @cssproperty {length} [--c2-reorder-list__placeholder--border-width=2px] - Destination border width.
 * @cssproperty {string} [--c2-reorder-list__placeholder--border-style=dashed] - Destination border style.
 * @cssproperty {color} [--c2-reorder-list__placeholder--border-color=#2563eb] - Destination border color.
 * @cssproperty {length} [--c2-reorder-list__placeholder--border-radius=0px] - Destination corner radius.
 * @cssproperty {number} [--c2-reorder-list__dragging-item--opacity=1] - Pointer-preview opacity.
 * @cssproperty {box-shadow} [--c2-reorder-list__dragging-item--box-shadow=0 12px 28px rgb(15 23 42 / 24%)] - Pointer-preview shadow.
 * @cssproperty {length} [--c2-reorder-list__dragging-item--border-radius=0px] - Pointer-preview corner radius.
 * @cssproperty {time} [--c2-reorder-list__motion--duration=160ms] - Decorative transition duration; zero under reduced motion.
 * @cssproperty {easing-function} [--c2-reorder-list__motion--timing-function=ease] - Decorative transition easing.
 * @cssproperty {length} [--c2-reorder-list__swipe-action--width=76px] - Width of each revealed swipe action.
 * @cssproperty {color} [--c2-reorder-list__swipe-action--color=#ffffff] - Label and icon colour of the swipe actions.
 * @cssproperty {length} [--c2-reorder-list__swipe-action--font-size=12px] - Label size of the swipe actions.
 * @cssproperty {color} [--c2-reorder-list__swipe-action__danger--background-color=#dc2626] - Background of a `danger` action, such as Delete.
 * @cssproperty {color} [--c2-reorder-list__swipe-action__warning--background-color=#a16207] - Background of a `warning` action, such as Archive.
 * @cssproperty {color} [--c2-reorder-list__swipe-action__success--background-color=#15803d] - Background of a `success` action, such as Done.
 * @cssproperty {color} [--c2-reorder-list__swipe-action__accent--background-color=#0265dc] - Background of an `accent` action.
 * @cssproperty {color} [--c2-reorder-list__swipe-action__neutral--background-color=#52525b] - Background of a `neutral` action.
 * @cssproperty {color} [--c2-reorder-list__swipe-content--background-color=#ffffff] - Background of the sliding layer, which hides the actions until an item is swiped.
 * @cssproperty {color} [--c2-reorder-list__drag-handle--color=#a1a1aa] - Colour of a row's drag handle (`drag-kind`).
 * @cssproperty {color} [--c2-reorder-list__drag-handle__hover--color=#52525b] - Colour of the drag handle under the pointer.
 * @cssproperty {length} [--c2-reorder-list__drag-handle--size=16px] - Size of the drag handle's grip.
 * @cssproperty {length} [--c2-reorder-list__drag-handle--gap=8px] - Space between the drag handle and the row's content.
 * @cssproperty {string} [--c2-reorder-list__drag-handle--cursor=grab] - Cursor over the drag handle.
 * @cssproperty {length} [--c2-reorder-list__rank--min-width=24px] - Minimum width of the rank badge.
 * @cssproperty {length} [--c2-reorder-list__rank--height=24px] - Height of the rank badge.
 * @cssproperty {length} [--c2-reorder-list__rank--padding=0 6px] - Padding of the rank badge.
 * @cssproperty {length} [--c2-reorder-list__rank--margin-inline-end=12px] - Space between the rank badge and the row's content.
 * @cssproperty {length} [--c2-reorder-list__rank--border-radius=999px] - Corner radius of the rank badge.
 * @cssproperty {color} [--c2-reorder-list__rank--background-color=#f4f4f5] - Background of the rank badge.
 * @cssproperty {color} [--c2-reorder-list__rank--color=#52525b] - Text colour of the rank badge.
 * @cssproperty {length} [--c2-reorder-list__rank--font-size=12px] - Text size of the rank badge.
 * @cssproperty {number} [--c2-reorder-list__rank--font-weight=600] - Text weight of the rank badge.
 * @cssproperty {color} [--c2-reorder-list__rank__active--background-color=#0265dc] - Background of the rank badge of the row being moved by keyboard.
 * @cssproperty {color} [--c2-reorder-list__rank__active--color=#ffffff] - Text colour of the rank badge of the row being moved by keyboard.
 */
@customElement('c2-reorder-list')
export class ReorderList extends LitElement {
  static override styles = unsafeCSS(styles)
  static formAssociated = true

  // Each item's slot picks its item by hand instead of writing `slot` on it: an attribute written on a child while the
  // page upgrades is one the server never rendered, which React reports as a hydration mismatch.
  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, slotAssignment: 'manual' }

  /** Enables pointer and keyboard reordering. */
  @property({ type: Boolean, reflect: true }) editable = false

  /**
   * The kind of item payload the list takes from outside (another list, another window), as a source writes it with
   * `writeItemPayload(dataTransfer, kind, items)` from `@c2n/core/controllers/drop-zone.js` (MIME type
   * `application/x-c2n-<kind>+json`). Empty (the default) takes none. Needs `editable`. The list draws no rows of its
   * own: a drop fires `item-drop` with the place under the pointer, the application adds the rows there, and the list
   * announces how many were added. A drop not cancelled counts as taken, and a source with a `drag-kind` then lets its
   * items go. A drop whose `detail.items` no `item-drop` listener read during the event adds nothing (the list warns
   * once), so no item leaves its source for a list that never adds it: read it in the listener itself
   * (`const { items, before } = event.detail`), not later in a state updater or after an `await`.
   */
  @property({ type: String, attribute: 'drop-kind' }) dropKind = ''

  /**
   * The kind of item payload rows leave the list as, for a list, board or tree whose `drop-kind` is the same. Empty
   * (the default), rows stay in the list. Set, on an `editable` list: a pointer drag carried off the list drops the row
   * on the zone under the pointer that takes this kind; each movable row shows a drag handle (the `drag-handle` part)
   * whose drag the browser carries (dropped back on the list, it reorders the row; a drop outside c2n, in another window
   * too, is a copy); and `moveItemTo` moves a row from code, the keyboard path an
   * application wires to a command. A row is carried as `dragData` returns it, else as `{ id, label }`. The list
   * draws no rows of its own: when another place took one, `item-move-out` asks the application to remove it.
   */
  @property({ type: String, attribute: 'drag-kind' }) dragKind = ''

  /** What a row carries when it leaves the list (`drag-kind`). Unset, `{ id, label }`: its `data-reorder-key` and label. */
  @property({ attribute: false }) dragData?: ReorderListDragData

  /**
   * Minimum summed pointer movement in CSS pixels before pickup. Invalid values use 10. For a mouse, a pen,
   * and a finger on a grip: a finger on the rest of the row picks it up by holding it still for a moment, and scrolls otherwise.
   */
  @property({ type: Number, attribute: 'drag-start-threshold' }) dragStartThreshold: number = 10

  /** Prevents component-driven scrolling of the nearest eligible vertical ancestor. */
  @property({ type: Boolean, attribute: 'auto-scroll-disabled' }) autoScrollDisabled = false

  /** Lets users swipe an item sideways to reveal its swipe actions. Items with `data-swipe="false"` do not swipe. */
  @property({ type: Boolean }) swipeable = false

  /**
   * The actions a swipe reveals, as an array of `ReorderSwipeAction` (a JSON array in the attribute). The first action
   * of each side is the outermost one, which a full swipe runs. Defaults to a single red Delete on the end side.
   */
  @property({ attribute: 'swipe-actions', converter: jsonPropertyConverter }) swipeActions: ReorderSwipeAction[] = [...defaultSwipeActions]

  /** Shows each row's position, from 1, in a `rank` badge before it. */
  @property({ type: Boolean }) ranked = false

  /** Draws the content of each `rank` badge of a `ranked` list instead of the position number. */
  @property({ attribute: false }) renderRank?: ReorderListRankRenderer

  /**
   * Form field name. With a name, the list submits the `data-reorder-key` of each keyed row, in the displayed order, as
   * one entry per row under it; rows without a key are not submitted.
   */
  @property({ reflect: true }) name = ''

  /** The `data-reorder-key` of each keyed row, in the displayed order, which is what a form submits under `name`. */
  @property({ converter: arrayPropertyConverter })
  get value(): string[] {
    return this.visualOrder.length === 0 && this.pendingValue ? [...this.pendingValue] : this.keysOf(this.visualOrder)
  }

  /**
   * Puts the movable rows with these keys first, in this order, and the other movable rows after them in their current
   * order; fixed rows keep their positions and unknown keys are ignored. The light DOM is not moved. A value set before
   * the rows exist applies once they arrive. In markup, the `value` attribute lists the keys of the initial order
   * separated by `;` (`value="price;speed"`, or a JSON array when a key holds a `;`); a form reset returns to it.
   */
  set value(value: readonly string[] | string) {
    // A string assigned to the property (what a server render or a framework writing attributes hands over) is the
    // attribute's `;`-separated list.
    const keys: unknown = typeof value === 'string' ? arrayPropertyConverter.fromProperty(value) : value
    if (!Array.isArray(keys)) return
    if (this.visualOrder.length === 0) {
      this.pendingValue = [...keys]
      return
    }
    this.pendingValue = undefined
    const next = this.orderByKeys(this.visualOrder, keys)
    if (this.sameOrder(next, this.visualOrder)) return
    if (this.session) this.cancelSession(this.msg.t('canceledItemsChanged'))
    this.visualOrder = next
  }

  /** The form this list is associated with, if any. */
  get form(): HTMLFormElement | null {
    return this.internals.form
  }

  @query('.c2-reorder-list-container') private containerElement?: HTMLElement
  @query('.dragging-item') private draggingElement?: HTMLElement

  @state() private visualOrder: readonly HTMLElement[] = []
  @state() private session: ReorderSession | null = null
  @state() private announcement = ''
  @state() private placeholderSize = { width: '0px', height: '0px' }

  @state() private formDisabled = false
  private readonly internals = this.attachInternals()
  /** Names and describes the list inside a `c2-form-field`. */
  private readonly field = new FieldContextConsumer(this, { kind: 'choice' })
  private pendingValue?: string[]
  private authoredOrder: readonly HTMLElement[] = []
  private inputAfterReconcile = false
  private readonly assignmentIds = new WeakMap<HTMLElement, string>()
  private assignmentCounter = 0
  private readonly msg = new LocalizeController(this, reorderListMessages)
  private warnedUnreadDrop = false
  private warnedUnreadMoveOut = false
  private readonly dropZone = new DropZoneController(this, {
    itemKind: () => this.dropKind,
    disabled: () => !this.reorderable || !!this.session,
    onItems: (drop) => this.receiveDrop(drop),
    onOwnDrop: ({ point }) => this.dropOwnRow(point),
  })
  private dropAnnouncement = ''
  private readonly instructionsId = `c2-reorder-list-instructions-${++componentId}`
  private readonly swipeInstructionsId = `c2-reorder-list-swipe-instructions-${componentId}`
  private childListObserver?: MutationObserver
  private resizeObserver?: ResizeObserver
  private visibilityObserver?: MutationObserver
  private labelObserver?: MutationObserver
  private observedLabels: readonly HTMLElement[] = []
  private focusedItem: HTMLElement | null = null
  private pendingFocus: HTMLElement | 'host' | null = null
  private scrollContainer: HTMLElement | null = null
  private scrollFrame = 0
  private scrollDirection: -1 | 0 | 1 = 0
  private releasingCapture = false
  @state() private swipeState: SwipeState | null = null
  private suppressNextClick = false
  private swipeListening = false
  private lastInputMethod: ReorderInputMethod = 'mouse'

  /**
   * A declarative shadow root was rendered on the server, which cannot see the light DOM, so it holds no items:
   * hydrate that empty list first, or Lit finds more items than markers and throws, and only then pick them up.
   */
  private readonly hydration = new SlotReplayController(this, () => this.reconcileAuthoredOrder())

  override connectedCallback(): void {
    super.connectedCallback()
    if (!this.hydration.hydrating) this.reconcileAuthoredOrder()
    this.observeChildren()
    // Moved in the document: its labels may differ, and the observer was dropped on disconnect.
    if (this.hasUpdated) this.syncContainerName()
    if (this.hasUpdated) this.syncContainerName()
  }

  override disconnectedCallback(): void {
    this.closeSwipe()
    this.childListObserver?.disconnect()
    this.resizeObserver?.disconnect()
    this.visibilityObserver?.disconnect()
    this.labelObserver?.disconnect()
    // Dropped, not kept: a reconnected list observes again from scratch (see `connectedCallback`).
    this.labelObserver = undefined
    this.observedLabels = []
    // A browser drag from a handle ends with the list too, once it is still out of the page a task later (moved, it is
    // back by then): the drop it may still make elsewhere is a copy.
    const carried = this.nativeDrag
    if (carried)
      setTimeout(() => {
        if (this.isConnected || this.nativeDrag !== carried) return
        this.nativeDrag = null
        endItemDrag(carried.drag)
      })
    this.finishSession()
    super.disconnectedCallback()
  }

  protected override willUpdate(changedProperties: PropertyValues<this>): void {
    if (changedProperties.has('editable') && !this.editable && this.session) this.cancelSession(this.msg.t('canceledNotEditable'))
    // What the drop zone announces after a drop from outside goes through the list's one live region, clear included,
    // so the same sentence twice is read again.
    if (this.dropZone.announcement !== this.dropAnnouncement) {
      this.dropAnnouncement = this.dropZone.announcement
      this.announcement = this.dropAnnouncement
    }
    if ((changedProperties as PropertyValues).has('formDisabled') && this.formDisabled) {
      if (this.session) this.cancelSession(this.msg.t('canceledNotEditable'))
      this.closeSwipe()
    }
  }

  protected override updated(changedProperties: PropertyValues<this>): void {
    super.updated(changedProperties)
    if ((changedProperties as PropertyValues).has('visualOrder') || changedProperties.has('name')) this.syncFormValue()
    this.syncContainerName()
    this.observeRenderedSize()
    if (this.session) this.observeSessionVisibility()
    this.restorePendingFocus()
    if (this.session?.phase === 'dragging-pointer') this.positionPointerPreview()
    if (this.reorderable) {
      this.addEventListener('touchmove', this.handleTouchMove, { passive: false })
      this.addEventListener('contextmenu', this.handleContextMenu, { capture: true })
      this.addEventListener('dragstart', this.handleContentDrag)
    } else {
      this.removeEventListener('touchmove', this.handleTouchMove)
      this.removeEventListener('contextmenu', this.handleContextMenu, { capture: true })
      this.removeEventListener('dragstart', this.handleContentDrag)
    }
  }

  protected override render(): TemplateResult {
    const order = this.session?.candidateOrder ?? this.visualOrder
    const pointerItem = this.session?.phase === 'dragging-pointer' ? this.session.item : null
    const entries: Array<HTMLElement | 'placeholder'> = order.map((item) => (item === pointerItem ? 'placeholder' : item))

    return html`
      <p id=${this.instructionsId} class="visually-hidden">${this.msg.t('instructions')}</p>
      ${this.swipeable && this.swipeShortcutText ? html`<p id=${this.swipeInstructionsId} class="visually-hidden">${this.swipeShortcutText}</p>` : nothing}
      <div
        part="container"
        class=${classMap({
          'c2-reorder-list-container': true,
          'drop-target': this.dropZone.over && this.dropZone.acceptable,
          'drop-refused': this.dropZone.over && !this.dropZone.acceptable,
        })}
        role="list"
        aria-describedby=${this.field.describedBy()}
        @pointerdown=${this.handlePointerDown}
        @pointermove=${this.handlePointerMove}
        @pointerup=${this.handlePointerUp}
        @pointercancel=${this.handlePointerCancel}
        @lostpointercapture=${this.handleLostPointerCapture}
        @c2-context-menu-request=${this.handleMenuRequest}
        @pointerover=${this.handlePointerOver}
        @pointerout=${this.handlePointerOver}
        @dragenter=${this.dropZone.handleDragEnter}
        @dragover=${this.dropZone.handleDragOver}
        @dragleave=${this.dropZone.handleDragLeave}
        @drop=${this.dropZone.handleDrop}
        @dragstart=${this.handleHandleDragStart}
        @dragend=${this.handleHandleDragEnd}
      >
        ${repeat(
          entries,
          (entry) => (entry === 'placeholder' ? '__placeholder' : this.getAssignmentId(entry)),
          (entry) => (entry === 'placeholder' ? this.renderPlaceholder() : this.renderItem(entry, order)),
        )}
      </div>
      <div part="dragging-item" class=${classMap({ 'dragging-item': true, 'dragging-item--active': pointerItem !== null })} aria-hidden="true" inert>
        <slot name="dragging-item" ${assignSlot(this.getSpecialChildren('dragging-item'))}
          >${pointerItem ? html`<div class="dragging-item__fallback">${this.renderContent(pointerItem, order)}</div>` : nothing}</slot
        >
      </div>
      <p class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">${this.announcement || nothing}</p>
      ${this.field.renderDescription()}
    `
  }

  private renderItem(item: HTMLElement, order: readonly HTMLElement[]): TemplateResult {
    const index = order.indexOf(item)
    const fixed = this.isFixedItem(item)
    const active = this.session?.item === item
    const draggable = this.reorderable && !fixed
    const swipe = this.canSwipe(item)
    const tabbable = this.isKeyboardItem(item) && (this.focusedItem === item || (!this.focusedItem && this.firstKeyboardItem(order) === item))
    const describedBy = [draggable ? this.instructionsId : '', swipe && this.swipeShortcutText ? this.swipeInstructionsId : ''].filter(Boolean).join(' ')
    const slot = this.renderContent(item, order)
    return html`
      <div
        ${animate(() => this.itemMotionOptions())}
        part="item"
        class=${classMap({ 'list-item': true, 'list-item--reorderable': draggable, 'list-item--swipeable': swipe && !draggable, 'list-item--active': active })}
        data-assignment-id=${this.getAssignmentId(item)}
        role="listitem"
        aria-posinset=${index + 1}
        aria-setsize=${order.length}
        aria-describedby=${describedBy || nothing}
        .tabIndex=${tabbable ? 0 : -1}
        @focus=${() => this.handleItemFocus(item)}
        @keydown=${(event: KeyboardEvent) => this.handleKeyDown(event, item)}
      >
        ${swipe ? this.renderSwipe(item, slot) : slot}
      </div>
    `
  }

  /** The row without its place in the list: its grip, its rank and the application's element. In the hand, it is this that moves. */
  private renderContent(item: HTMLElement, order: readonly HTMLElement[]): TemplateResult {
    const assigned = html`<slot name=${this.getAssignmentId(item)} ${assignSlot([item])}></slot>`
    const ranked = this.ranked ? this.renderRanked(item, order.indexOf(item), order.length, this.session?.item === item, assigned) : assigned
    if (!this.reorderable || this.isFixedItem(item) || !this.dragKind) return ranked
    return html`<div class="handled">
      <span part="drag-handle" class="drag-handle" draggable="true" aria-hidden="true">${grip}</span>
      <div class="handled__content">${ranked}</div>
    </div>`
  }

  private renderRanked(item: HTMLElement, index: number, count: number, active: boolean, slot: TemplateResult): TemplateResult {
    const rank = index + 1
    const content = this.renderRank ? this.renderRank({ item: this.itemReference(item), rank, count, active }) : this.msg.t('rank', rank)
    return html`<div class="ranked">
      <span part="rank" class=${classMap({ rank: true, 'rank--active': active })} aria-hidden="true">${content}</span>
      <div class="ranked__content">${slot}</div>
    </div>`
  }

  private renderSwipe(item: HTMLElement, slot: TemplateResult): TemplateResult {
    const state = this.swipeState?.item === item ? this.swipeState : null
    const offset = state?.offset ?? 0
    const open = !!state && !state.dragging && offset !== 0
    const rtl = this.isRtl
    // In a right-to-left list the start edge is on the right, so a negative offset reveals the start actions.
    const startWidth = Math.max(0, rtl ? -offset : offset)
    const endWidth = Math.max(0, rtl ? offset : -offset)
    const side = (name: ReorderSwipeSide, width: number) => {
      const actions = this.actionsFor(name)
      if (actions.length === 0) return nothing
      return html`<div class="swipe-side swipe-side--${name}" style=${styleMap({ width: `${width}px` })}>
        ${(name === 'end' ? [...actions].reverse() : actions).map(
          (action) =>
            html`<button
              part="swipe-action"
              class=${classMap({ 'swipe-action': true, [`swipe-action--${action.tone ?? 'neutral'}`]: true, 'swipe-action--outermost': action === actions[0] })}
              type="button"
              tabindex=${open ? 0 : -1}
              @click=${(event: Event) => {
                event.stopPropagation()
                this.runSwipeAction(item, action, 'button', this.lastInputMethod)
              }}
            >
              ${this.renderSwipeIcon(action)}<span class="swipe-action__label">${action.label}</span>
            </button>`,
        )}
      </div>`
    }
    return html`
      <div part="swipe-actions" class="swipe-actions" ?hidden=${offset === 0} aria-hidden=${open ? nothing : 'true'}>
        ${side('start', startWidth)} ${side('end', endWidth)}
      </div>
      <div
        part="swipe-content"
        class=${classMap({ 'swipe-content': true, 'swipe-content--dragging': !!state?.dragging })}
        style=${styleMap({ transform: offset ? `translateX(${offset}px)` : '' })}
      >
        ${slot}
      </div>
    `
  }

  private renderSwipeIcon(action: ReorderSwipeAction): TemplateResult | typeof nothing {
    const icon = action.icon ?? (action.id in SWIPE_ICONS ? (action.id as ReorderSwipeIcon) : 'none')
    if (icon === 'none' || !(icon in SWIPE_ICONS)) return nothing
    return html`<svg class="swipe-action__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d=${SWIPE_ICONS[icon as Exclude<ReorderSwipeIcon, 'none'>]}></path>
    </svg>`
  }

  private itemMotionOptions(): MotionOptions {
    if (typeof getComputedStyle !== 'function') return { disabled: true }
    const style = getComputedStyle(this)
    const duration = parseMotionDuration(style.getPropertyValue('--c2-reorder-list__motion--duration') || '160ms')
    const easing = style.getPropertyValue('--c2-reorder-list__motion--timing-function').trim() || 'ease'
    return {
      disabled: duration <= 0,
      keyframeOptions: { duration, easing },
      properties: ['left', 'top'],
      skipInitial: true,
    }
  }

  private renderPlaceholder(): TemplateResult {
    return html`
      <div part="placeholder" class="list-item placeholder" style=${styleMap(this.placeholderSize)} aria-hidden="true" inert>
        <slot name="placeholder" ${assignSlot(this.getSpecialChildren('placeholder'))}><span class="dragging-placeholder"></span></slot>
      </div>
    `
  }

  private observeChildren(): void {
    this.childListObserver?.disconnect()
    this.childListObserver = new MutationObserver((records) => {
      // A child moving into or out of the `placeholder`/`dragging-item` slot changes which slot it belongs in, which
      // manual assignment does not pick up by itself. Item slot names the list writes itself (declarative shadow
      // DOM fallback) never involve those two slots and are ignored, so they cannot feed back into this observer.
      const changesItems = (record: MutationRecord) => {
        if (record.type === 'childList') return record.target === this
        const previous = record.oldValue ?? ''
        const current = (record.target as Element).slot
        return (
          record.attributeName === 'slot' &&
          record.target.parentNode === this &&
          previous !== current &&
          (SPECIAL_SLOTS.has(previous) || SPECIAL_SLOTS.has(current))
        )
      }
      if (!records.some(changesItems)) {
        // A row's key changed: what the form submits changes with it, the order does not.
        if (records.some((record) => record.attributeName === 'data-reorder-key' && record.target.parentNode === this)) this.syncFormValue()
        return
      }
      this.requestUpdate()
      const activeItem = this.session?.item ?? null
      const previousIndex = activeItem ? (this.session?.candidateIndex ?? 0) : 0
      if (this.session) this.cancelSession(this.msg.t('canceledItemsChanged'))
      // The item whose wrapper has focus: its wrapper is still rendered here, even when the item itself was removed
      // or moved into a special slot, so the next render would drop focus to the document without this.
      const previousOrder = this.visualOrder
      const focusedWrapper = (this.renderRoot as ShadowRoot | undefined)?.activeElement as HTMLElement | null | undefined
      const focusedItem = this.getItemByAssignmentId(focusedWrapper?.dataset?.assignmentId)
      this.reconcileAuthoredOrder()
      if (this.inputAfterReconcile) {
        this.inputAfterReconcile = false
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      }
      if (activeItem && !activeItem.isConnected) {
        const movable = this.visualOrder.filter((item) => !this.isFixedItem(item))
        this.pendingFocus = movable[Math.min(previousIndex, Math.max(0, movable.length - 1))] ?? 'host'
        this.requestUpdate()
      } else if (focusedItem && !this.visualOrder.includes(focusedItem)) {
        const remaining = this.visualOrder.filter((item) => this.isKeyboardItem(item))
        this.pendingFocus = remaining[Math.min(previousOrder.indexOf(focusedItem), remaining.length - 1)] ?? 'host'
        this.requestUpdate()
      }
    })
    // Attribute records on children need `subtree`; the filter above keeps only the list's own children.
    this.childListObserver.observe(this, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['slot', 'data-reorder-key'],
      attributeOldValue: true,
    })
  }

  /** Asks the application to add the rows of an item payload dropped on the list; returns how many it took. */
  private receiveDrop({ kind, items, point }: DropZoneItems): number {
    const wrappers = [...(this.containerElement?.querySelectorAll<HTMLElement>('.list-item[data-assignment-id]') ?? [])]
    // Without a point (a keyboard move from another list) the rows go to the end.
    let index = wrappers.findIndex((wrapper) => {
      const rect = wrapper.getBoundingClientRect()
      return !!point && point.y < rect.top + rect.height / 2
    })
    if (index === -1) index = wrappers.length
    // New rows keep their light-DOM position among the rows that stayed, so the row authored at `index` is the one to
    // insert before for them to show at `index`.
    const before = this.authoredOrder[index] ?? null
    const detail: ReorderItemDropEventDetail = { kind, items, index, before }
    const read = trackRead(detail, 'items')
    if (!this.dispatchEvent(new CustomEvent<ReorderItemDropEventDetail>('item-drop', { cancelable: true, detail }))) return 0
    // The list adds no row itself: a drop whose items nobody read added none, and a source with a `drag-kind` must not
    // let them go.
    if (!read()) {
      if (!this.warnedUnreadDrop)
        console.warn('c2-reorder-list: a drop of its `drop-kind` added nothing, because no `item-drop` listener read `detail.items` to add the rows.')
      this.warnedUnreadDrop = true
      return 0
    }
    return items.length
  }

  private reconcileAuthoredOrder(): void {
    const authored = this.getAuthoredItems()
    if (!this.manualSlots) for (const item of authored) item.setAttribute('slot', this.getAssignmentId(item))
    // Rows added or removed keep the order the user committed for the rows that stayed (`keepDisplayedOrder`).
    const next = this.pendingValue && authored.length ? this.orderByKeys(authored, this.pendingValue) : this.keepDisplayedOrder(authored)
    if (authored.length) this.pendingValue = undefined
    this.authoredOrder = authored
    this.visualOrder = next
    if (this.focusedItem && !authored.includes(this.focusedItem)) this.focusedItem = this.firstMovable(authored)
  }

  /**
   * Whether slots are assigned by hand. False only when the shadow root came from declarative shadow DOM (server
   * rendering), which is always in named mode; the list then falls back to writing `slot` on its items.
   */
  private get manualSlots(): boolean {
    return (this.renderRoot as ShadowRoot | undefined)?.slotAssignment === 'manual'
  }

  /** Children the author put in the `placeholder` or `dragging-item` slot, which manual assignment does not route. */
  private getSpecialChildren(name: string): Element[] {
    return Array.from(this.children ?? []).filter((child) => child.slot === name)
  }

  private getAuthoredItems(): HTMLElement[] {
    const result: HTMLElement[] = []
    for (const child of this.children ?? []) {
      if (!(child instanceof HTMLElement) || SPECIAL_SLOTS.has(child.slot)) continue
      result.push(child)
    }
    return result
  }

  private getAssignmentId(item: HTMLElement): string {
    let id = this.assignmentIds.get(item)
    if (!id) {
      id = `c2-reorder-item-${++this.assignmentCounter}`
      this.assignmentIds.set(item, id)
    }
    return id
  }

  private handlePointerDown(event: PointerEvent): void {
    this.lastInputMethod = this.pointerInputMethod(event.pointerType)
    if ((!this.reorderable && !this.swipeable) || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0) || this.session) return
    const wrapper = this.getWrapperFromEvent(event)
    const item = wrapper ? this.getItemByAssignmentId(wrapper.dataset.assignmentId) : null
    if (!item || this.hasInteractiveOrigin(event, wrapper)) return
    const canDrag = this.reorderable && !this.isFixedItem(item)
    const canSwipe = this.canSwipe(item)
    if (!canDrag && !canSwipe) return

    const point = { x: event.clientX, y: event.clientY }
    this.session = {
      phase: 'armed-pointer',
      inputMethod: this.pointerInputMethod(event.pointerType),
      item,
      originalOrder: [...this.visualOrder],
      candidateOrder: [...this.visualOrder],
      fromIndex: this.visualOrder.indexOf(item),
      candidateIndex: this.visualOrder.indexOf(item),
      pointerId: event.pointerId,
      originPoint: point,
      latestPoint: point,
      canDrag,
      canSwipe,
    }
    this.observeSessionVisibility()
    document.addEventListener('keydown', this.handleDocumentKeyDown)
    const { session } = this
    if (canDrag && event.pointerType === 'pen') {
      // One that does not hover: the browser has already chosen to scroll with it, and asks before it does.
      session.touched = event.composedPath()[0]
      session.touched?.addEventListener('touchmove', this.handleTouchMove as EventListener, { passive: false })
    }
    // The list's own grip does nothing but drag, so it starts at once.
    if (!canDrag || event.pointerType !== 'touch' || this.fromHandle(event)) return
    session.hold = setTimeout(() => {
      session.hold = undefined
      if (this.session === session && session.phase === 'armed-pointer') this.pickUp(session)
    }, TOUCH_DELAY)
    session.touched = event.composedPath()[0]
    session.roots = event.composedPath().filter((node) => node instanceof ShadowRoot || node instanceof Document)
    session.touched?.addEventListener('touchmove', this.handleTouchMove as EventListener, { passive: false })
    session.touched?.addEventListener(CONTEXT_MENU_REQUEST_EVENT, this.handleMenuRequest)
  }

  /**
   * Only a drag that has started may stop the page from scrolling under a finger; a pen on a row does nothing else. Not passive, and on the list for as long as
   * its rows move (`updated`): a browser asks who may stop a scroll when the finger lands, not later.
   */
  private readonly handleTouchMove = (event: TouchEvent): void => {
    const { phase, inputMethod, canDrag } = this.session ?? {}
    if ((phase === 'dragging-pointer' || (phase === 'armed-pointer' && inputMethod === 'pen' && canDrag)) && event.cancelable) event.preventDefault()
  }

  /** A finger or a pen rests on a row, or has it. */
  private get byHand(): boolean {
    return !!this.session?.hold || (this.session?.phase === 'dragging-pointer' && this.session.inputMethod !== 'mouse')
  }

  private askedForMenu?: Event

  /**
   * The browser asks for its menu in the middle of a hold, and at the place of the row, which is in the hand by then. The row
   * is asked instead, as long as it has not moved: one that opens a menu of its own goes back to its place, any other stays
   * in the hand.
   */
  private readonly handleContextMenu = (event: Event): void => {
    const { session } = this
    if (!session || !this.byHand || event === this.askedForMenu) return
    event.preventDefault()
    event.stopPropagation()
    const { originPoint: from, latestPoint: to, touched, item } = session
    if (!from || !to || Math.hypot(to.x - from.x, to.y - from.y) > TOUCH_SLIP) return
    const target = touched instanceof Node && touched.isConnected ? touched : item
    this.askedForMenu = new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: from.x, clientY: from.y })
    // It goes all the way up, as frameworks listen at the root of the application. What the document itself cancels is a page
    // that wants no menu of the browser anywhere, and the row stays.
    let below: boolean | undefined
    const heard = (asked: Event) => (below = asked.defaultPrevented)
    document.documentElement.addEventListener('contextmenu', heard)
    const cancelled = !target.dispatchEvent(this.askedForMenu)
    document.documentElement.removeEventListener('contextmenu', heard)
    this.askedForMenu = undefined
    if ((below ?? cancelled) && this.session === session) this.finishSession()
  }

  /**
   * A `c2-context-menu` around the list opens on a longer press than the hold. It asks what was pressed first, and tells
   * whether it opens right after, in an event that the application can cancel: only then the row goes back to its place.
   */
  private readonly handleMenuRequest = (): void => {
    const { session } = this
    if (!session?.roots || !this.byHand) return
    // On its way down, `defaultPrevented` is not known yet: read once every listener has run.
    const heard = (event: Event): void =>
      queueMicrotask(() => {
        if (!event.defaultPrevented && this.session === session) this.finishSession()
      })
    const { roots } = session
    for (const root of roots) root.addEventListener('context-menu-open', heard, { capture: true })
    queueMicrotask(() => {
      for (const root of roots) root.removeEventListener('context-menu-open', heard, { capture: true })
    })
  }

  /** A row in the hand keeps the colour of its text, so its surface is the one it stood on, unless the application or its theme names another. */
  private showSurface(): void {
    const preview = this.draggingElement
    if (!preview) return
    preview.style.removeProperty('--_surface')
    if (getComputedStyle(this).getPropertyValue('--c2-reorder-list__dragging-row--background-color')) return
    // A row that can be swiped stands on a layer of its own.
    const swiped = this.session && this.getWrapperForItem(this.session.item)?.querySelector('.swipe-content')
    const above = (node: Node): Node | null =>
      node === swiped ? this : ((node as Element).assignedSlot ?? node.parentNode ?? (node as ShadowRoot).host ?? null)
    for (let node: Node | null = swiped ?? this; node; node = above(node)) {
      if (!(node instanceof Element)) continue
      const { backgroundColor: color, backgroundImage } = getComputedStyle(node)
      const translucent = color.startsWith('rgba') || color.includes(' / ')
      if (backgroundImage === 'none' && /^rgba\(.*, 0\)$/.test(color)) continue
      // A picture, a gradient or a colour that lets something else through is no surface to copy: one the text is read on.
      if (backgroundImage !== 'none' || translucent) {
        preview.style.setProperty('--_surface', 'oklch(from currentColor clamp(0.25, (0.6 - l) * 1000, 1) 0 0)')
        return
      }
      // In the dark a shadow cannot be seen: a lighter surface lifts the row.
      preview.style.setProperty('--_surface', `oklch(from ${color} calc(l + 0.1 * clamp(0, (0.42 - l) * 1000, 1)) c h)`)
      return
    }
    preview.style.setProperty('--_surface', 'Canvas')
  }

  /** The armed row leaves its place for the pointer. Returns whether it did. */
  private pickUp(session: ReorderSession): boolean {
    const point = session.latestPoint
    const { pointerId } = session
    if (!point || pointerId === undefined) return false
    if (!this.validateKeys()) {
      this.finishSession()
      return false
    }
    const itemRect = this.getWrapperForItem(session.item)?.getBoundingClientRect()
    if (!itemRect || itemRect.width <= 0 || itemRect.height <= 0) {
      this.cancelSession(this.msg.t('canceledItemHidden'))
      return false
    }
    // A row does not go into the hand with its actions open, nor leaves another open behind it.
    this.closeSwipe()
    session.phase = 'dragging-pointer'
    session.pickupOffset = { x: point.x - itemRect.left, y: point.y - itemRect.top }
    this.placeholderSize = { width: `${itemRect.width}px`, height: `${itemRect.height}px` }
    this.scrollContainer = this.findScrollContainer()
    this.showSurface()
    this.releasingCapture = false
    this.containerElement?.setPointerCapture(pointerId)
    this.requestUpdate()
    return true
  }

  /** The row a pen hovers over. */
  private penRow: HTMLElement | null = null

  /**
   * A pen drags a row at once, as a mouse does: told apart from a finger while it hovers, before the browser decides what
   * its next move is.
   */
  private handlePointerOver(event: PointerEvent): void {
    const wrapper = this.reorderable && event.type === 'pointerover' && event.pointerType === 'pen' ? this.getWrapperFromEvent(event) : null
    const item = wrapper ? this.getItemByAssignmentId(wrapper.dataset.assignmentId) : null
    this.penRow?.style.removeProperty('touch-action')
    this.penRow = item && !this.isFixedItem(item) && !this.hasInteractiveOrigin(event, wrapper) ? wrapper : null
    if (this.penRow) this.penRow.style.touchAction = 'none'
  }

  private readonly handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || (this.session?.phase !== 'armed-pointer' && this.session?.phase !== 'dragging-pointer')) return
    event.preventDefault()
    this.cancelSession(this.msg.t('canceled'))
  }

  private handlePointerMove(event: PointerEvent): void {
    const session = this.session
    if (!session || session.pointerId !== event.pointerId || !session.originPoint) return
    session.latestPoint = { x: event.clientX, y: event.clientY }

    if (session.phase === 'swiping-pointer') {
      event.preventDefault()
      this.moveSwipe(session, event.clientX - session.originPoint.x)
      return
    }

    if (session.phase === 'armed-pointer') {
      const deltaX = event.clientX - session.originPoint.x
      const deltaY = event.clientY - session.originPoint.y
      // The first clear direction decides: sideways swipes, anything else reorders.
      if (session.canSwipe && Math.abs(deltaX) >= SWIPE_START_THRESHOLD && Math.abs(deltaX) > Math.abs(deltaY) * 2) {
        this.startSwipe(session, event)
        return
      }
      if (!session.canDrag) {
        if (Math.abs(deltaY) >= this.normalizedThreshold) this.finishSession()
        return
      }
      const distance = Math.abs(deltaX) + Math.abs(deltaY)
      if (session.hold) {
        if (distance <= TOUCH_SLIP) return
        // The finger moved before the hold ended: it scrolls, or swipes a row that can, and no longer picks the row up.
        clearTimeout(session.hold)
        session.hold = undefined
        session.canDrag = false
        if (!session.canSwipe || Math.abs(deltaX) <= Math.abs(deltaY)) this.finishSession()
        return
      }
      if (distance < this.normalizedThreshold) return
      if (!this.pickUp(session)) return
    }

    if (session.phase !== 'dragging-pointer') return
    event.preventDefault()
    this.positionPointerPreview()
    if (this.carryOut(session)) {
      // Carried off the list: it neither scrolls nor moves the row's place in it any more.
      this.stopAutoScroll()
      return
    }
    this.updatePointerDestination(event.clientY)
    this.updateAutoScroll(event.clientY)
  }

  private handlePointerUp(event: PointerEvent): void {
    const session = this.session
    if (!session || session.pointerId !== event.pointerId) return
    if (session.phase === 'swiping-pointer') {
      this.finishSession()
      this.releaseSwipe(session.item)
      return
    }
    if (session.phase === 'armed-pointer' && this.swipeState && this.swipeState.item === session.item) {
      // A tap on an open item closes it rather than activating it.
      this.finishSession()
      this.closeSwipe()
      this.swallowNextClick()
      return
    }
    if (session.phase === 'dragging-pointer') {
      const point = { x: event.clientX, y: event.clientY }
      session.latestPoint = point
      // A row that was held, and put down where it was, was not tapped.
      if (session.touched) {
        session.touched.addEventListener('touchend', preventTap, { once: true })
        const { touched } = session
        setTimeout(() => touched.removeEventListener('touchend', preventTap))
      }
      if (this.dragKind) this.carryOut(session)
      const out = session.out
      // On the list, and over no zone drawn on top of it: a reorder. The margin that keeps the drag the list's own while
      // it moves (its edge scroll) does not make a release there one, with or without a `drag-kind`.
      if (!out?.target && this.onList(point)) {
        // Back on the list with no move since it left: the place under the pointer, not the one it left from.
        if (this.dragKind) this.updatePointerDestination(point.y)
        this.commitSession()
        return
      }
      // Carried off the list onto a zone that takes it: the row moves there.
      if (out?.target) {
        this.finishSession()
        if (out.target.take(out.drag, point) > 0) this.moveOut(out.drag, [session.item], out.target.host)
        else this.announcement = this.msg.t('canceled')
        return
      }
      this.cancelSession(this.msg.t('canceled'))
      return
    }
    this.finishSession()
  }

  /** Whether a point is on the list, or within `margin` of it. */
  private onList(point: Point, margin = 0): boolean {
    const rect = this.containerElement?.getBoundingClientRect()
    return !!rect && point.x >= rect.left - margin && point.x <= rect.right + margin && point.y >= rect.top - margin && point.y <= rect.bottom + margin
  }

  /**
   * Off the list with a `drag-kind`: finds the zone under the pointer that takes the row and shows the drag over it.
   * Returns whether the drag is off the list, where the row's place in the list stays as it was. A zone under the
   * pointer wins over the list's own box, which also covers rows a scrolling ancestor hides.
   */
  private carryOut(session: ReorderSession): boolean {
    const point = session.latestPoint
    const clear = (): false => {
      if (session.out?.target) {
        session.out.target.hover(null)
        session.out.target = null
      }
      return false
    }
    if (!this.dragKind || !point) return clear()
    if (!session.out) {
      const drag = session.stays ? null : this.dragOutOf([session.item])
      // The row can no longer leave: off the list, the release returns it.
      if (!drag) {
        session.stays = true
        return !this.onList(point, EDGE_SCROLL_ZONE)
      }
      startItemDrag(drag)
      session.out = { drag, target: null }
    }
    const carried = session.out
    const target = itemDropTargetAt(point, carried.drag)
    // Just past the list's edge, still its own: the edge scroll goes on there.
    if (!target && this.onList(point, EDGE_SCROLL_ZONE)) return clear()
    if (target !== carried.target) carried.target?.hover(null)
    carried.target = target
    target?.hover(point)
    return true
  }

  /** What rows carry when they leave the list, or `null` when the list lets none leave. */
  private dragOutOf(rows: readonly HTMLElement[]): ItemDrag | null {
    if (!this.dragKind || !this.reorderable || !rows.length) return null
    let items: unknown[]
    try {
      items = rows.map((row) => {
        if (this.dragData) return this.dragData(this.itemReference(row))
        const id = row.dataset.reorderKey?.trim()
        return id ? { id, label: this.getItemLabel(row) } : { label: this.getItemLabel(row) }
      })
    } catch {
      // `dragData` threw for a row: it cannot leave, and still reorders within the list.
      return null
    }
    return { kind: this.dragKind, items, source: this }
  }

  /**
   * Moves a row to another list, board or tree whose `drop-kind` is the list's `drag-kind`, without a pointer: the
   * keyboard path to another instance, which an application wires to a command. The row lands at the target's natural
   * place (the end). Returns whether the row left the list: not when the list has no `drag-kind`, is not `editable`, no
   * row has that `data-reorder-key`, the target takes no such item, or a listener cancelled `item-move-out` (the
   * target then holds a copy). Otherwise the row has left: the application removes it on `item-move-out`.
   */
  moveItemTo(target: Element, key: string): boolean {
    // Two rows with one key: which one leaves is not knowable, as a pointer drag refuses too (`reorder-error`).
    if (this.session || !this.validateKeys()) return false
    const row = this.visualOrder.find((candidate) => candidate.dataset.reorderKey?.trim() === key && !this.isFixedItem(candidate))
    const drag = row ? this.dragOutOf([row]) : null
    const zone = drag ? itemDropTargetOf(target, drag) : null
    if (!row || !drag || !zone) return false
    // No page drag to start: the zone takes the items straight away, and a drag in flight elsewhere is left alone.
    if (zone.take(drag) === 0) return false
    return this.moveOut(drag, [row], target)
  }

  /** Tells the application which rows another place took, for it to remove them. */
  private moveOut(drag: ItemDrag, leaving: HTMLElement[], target: Element): boolean {
    // A row the application already moved into the target (the element itself, not a copy) is no longer the list's to
    // give up: removing it would take it out of the target.
    const rows = leaving.filter((row) => row.parentElement === this)
    if (!rows.length) {
      this.announcement = this.msg.t('movedOut', this.getItemLabel(leaving[0]))
      return true
    }
    const detail: ReorderItemMoveOutEventDetail = { kind: drag.kind, items: [...drag.items], rows, target }
    // Read either way: a listener removes the rows themselves, or the application's records by the items they carry.
    const readRows = trackRead(detail, 'rows')
    const readItems = trackRead(detail, 'items')
    const read = () => readRows() || readItems()
    const focused = rows.some((row) => row.matches(':focus-within'))
    const order = this.visualOrder.filter((row) => this.isKeyboardItem(row))
    // Cancelled: the rows stay, and the move is a copy.
    if (!this.dispatchEvent(new CustomEvent<ReorderItemMoveOutEventDetail>('item-move-out', { detail, cancelable: true }))) return false
    // The list removes no row itself: rows nobody read stay, and the move is a copy, said so rather than announced.
    if (!read()) {
      if (!this.warnedUnreadMoveOut)
        console.warn('c2-reorder-list: rows taken by another place stayed, because no `item-move-out` listener read `detail.rows` to remove them.')
      this.warnedUnreadMoveOut = true
      return false
    }
    this.announcement = this.msg.t('movedOut', this.getItemLabel(rows[0]))
    if (!focused) return true
    // Focus inside a row that leaves (the command that moved it) goes to the next row that stays, else the one before.
    // The application removes the rows now or on its next render (a framework's state update): wait for that.
    const gone = (row: HTMLElement) => row.parentElement !== this
    const refocus = () => {
      if (!rows.every(gone)) return false
      const at = order.indexOf(rows[0])
      const neighbour =
        order.slice(at).find((row) => !gone(row)) ??
        order
          .slice(0, at)
          .reverse()
          .find((row) => !gone(row))
      this.pendingFocus = neighbour ?? 'host'
      this.requestUpdate()
      return true
    }
    if (!refocus()) requestAnimationFrame(() => refocus() || requestAnimationFrame(refocus))
    return true
  }

  /** The row being carried by the browser from its drag handle, and what it carries. */
  private nativeDrag: { drag: ItemDrag; row: HTMLElement } | null = null

  /**
   * The browser drags a picture by itself, which would take the row's own drag away. What the list or the application made
   * draggable on purpose (`draggable="true"`) keeps its drag.
   */
  private readonly handleContentDrag = (event: DragEvent): void => {
    if (!this.session) return
    const path = event.composedPath()
    if (path.slice(0, path.indexOf(this)).some((node) => node instanceof Element && node.getAttribute('draggable') === 'true')) return
    event.preventDefault()
  }

  /** A row's drag handle: the browser carries the row, as JSON under the `drag-kind` and a line of text. */
  private readonly handleHandleDragStart = (event: DragEvent): void => {
    // The list's own grip only: an app's element of the same class in a row keeps its own drag.
    const fromHandle = event
      .composedPath()
      .some((node) => node instanceof Element && node.part.contains('drag-handle') && node.getRootNode() === this.renderRoot)
    if (!fromHandle || !event.dataTransfer) return
    const wrapper = this.getWrapperFromEvent(event)
    const row = wrapper ? this.getItemByAssignmentId(wrapper.dataset.assignmentId) : null
    const drag = row && !this.session && this.validateKeys() ? this.dragOutOf([row]) : null
    if (!drag || !row || !wrapper) {
      event.preventDefault()
      return
    }
    try {
      writeItemPayload(event.dataTransfer, drag.kind, drag.items)
    } catch {
      // A row that cannot be written as JSON (a cycle, a BigInt) does not leave by the browser's drag.
      event.preventDefault()
      return
    }
    event.dataTransfer.effectAllowed = 'copyMove'
    const rect = wrapper.getBoundingClientRect()
    event.dataTransfer.setDragImage(wrapper, event.clientX - rect.left, event.clientY - rect.top)
    const carried = { drag, row }
    this.nativeDrag = carried
    // A `dragend` that never reached the list (its row left the page): the drag is finished all the same.
    startNativeItemDrag(event, drag, () => {
      if (this.nativeDrag === carried) this.handleHandleDragEnd()
    })
  }

  private readonly handleHandleDragEnd = (): void => {
    const carried = this.nativeDrag
    if (!carried) return
    this.nativeDrag = null
    endItemDrag(carried.drag)
    // Only a c2n zone that took the row moves it, and it says so in `drag.target`; anywhere else (a text field,
    // another window) took a copy: `dropEffect` cannot tell the two apart, and WebKit reports `none` here either way.
    // A list made read-only during the drag keeps its rows: the move becomes a copy.
    if (carried.drag.target && this.reorderable) this.moveOut(carried.drag, [carried.row], carried.drag.target)
  }

  private handlePointerCancel(event: PointerEvent): void {
    if (this.session?.pointerId !== event.pointerId) return
    if (this.session.phase === 'swiping-pointer') {
      const item = this.session.item
      this.finishSession()
      if (this.swipeState?.item === item) this.closeSwipe()
      return
    }
    // The finger scrolls: no row was picked up, so there is nothing to tell.
    if (this.session.phase === 'armed-pointer') this.finishSession()
    else this.cancelSession(this.msg.t('canceled'))
  }

  private handleLostPointerCapture(event: PointerEvent): void {
    // A finger is held by the row it landed on until the list takes it: it is the row that has lost it then.
    if (event.target !== this.containerElement) return
    if (!this.releasingCapture && this.session?.phase === 'swiping-pointer' && this.session.pointerId === event.pointerId) {
      const item = this.session.item
      this.finishSession()
      this.releaseSwipe(item)
      return
    }
    if (!this.releasingCapture && this.session?.phase === 'dragging-pointer' && this.session.pointerId === event.pointerId) {
      this.cancelSession(this.msg.t('canceledPointerLost'))
    }
  }

  private updatePointerDestination(pointerY: number): void {
    const session = this.session
    if (!session || session.phase !== 'dragging-pointer') return
    const movableWithoutActive = session.candidateOrder.filter((item) => item !== session.item && !this.isFixedItem(item))
    let targetOrdinal = movableWithoutActive.length
    for (let index = 0; index < movableWithoutActive.length; index++) {
      const rect = this.getWrapperForItem(movableWithoutActive[index])?.getBoundingClientRect()
      if (rect && pointerY < rect.top + rect.height / 2) {
        targetOrdinal = index
        break
      }
    }
    const nextOrder = this.orderAtMovableOrdinal(session.originalOrder, session.item, targetOrdinal)
    const nextIndex = nextOrder.indexOf(session.item)
    if (nextIndex === session.candidateIndex && this.sameOrder(nextOrder, session.candidateOrder)) return
    session.candidateOrder = nextOrder
    session.candidateIndex = nextIndex
    this.requestUpdate()
  }

  private handleItemFocus(item: HTMLElement): void {
    if (this.isKeyboardItem(item) && this.focusedItem !== item) {
      this.focusedItem = item
      this.requestUpdate()
    }
  }

  private handleKeyDown(event: KeyboardEvent, item: HTMLElement): void {
    if (!this.session && this.canSwipe(item) && !this.hasInteractiveOrigin(event, event.currentTarget as HTMLElement)) {
      if (event.key === 'Escape' && this.swipeState?.item === item) {
        event.preventDefault()
        this.closeSwipe()
        return
      }
      const action = this.swipeActionList.find((candidate) => candidate.key && candidate.key.toLowerCase() === event.key.toLowerCase())
      if (action && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault()
        this.runSwipeAction(item, action, 'key', 'keyboard')
        return
      }
    }
    if (!this.reorderable || this.isFixedItem(item) || this.hasInteractiveOrigin(event, event.currentTarget as HTMLElement)) return
    const session = this.session
    if (!session) {
      if (event.code !== 'Space') return
      event.preventDefault()
      if (!this.validateKeys()) return
      const index = this.visualOrder.indexOf(item)
      this.session = {
        phase: 'reordering-keyboard',
        inputMethod: 'keyboard',
        item,
        originalOrder: [...this.visualOrder],
        candidateOrder: [...this.visualOrder],
        fromIndex: index,
        candidateIndex: index,
      }
      this.observeSessionVisibility()
      this.announcement = this.msg.t('pickedUp', this.getItemLabel(item), index + 1, this.visualOrder.length)
      return
    }
    if (session.phase !== 'reordering-keyboard' || session.item !== item) return

    if (event.code === 'Space') {
      event.preventDefault()
      this.commitSession()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      this.cancelSession(this.msg.t('returned', this.getItemLabel(item), session.fromIndex + 1))
      this.pendingFocus = item
      return
    }

    const movable = session.candidateOrder.filter((candidate) => !this.isFixedItem(candidate))
    const currentOrdinal = movable.indexOf(item)
    let targetOrdinal = currentOrdinal
    if (event.key === 'ArrowUp') targetOrdinal--
    else if (event.key === 'ArrowDown') targetOrdinal++
    else if (event.key === 'Home') targetOrdinal = 0
    else if (event.key === 'End') targetOrdinal = movable.length - 1
    else return
    event.preventDefault()

    const boundedOrdinal = Math.max(0, Math.min(movable.length - 1, targetOrdinal))
    if (boundedOrdinal === currentOrdinal) {
      this.announcement = this.msg.t(currentOrdinal === 0 ? 'atFirst' : 'atLast', this.getItemLabel(item))
      return
    }
    const nextOrder = this.orderAtMovableOrdinal(session.originalOrder, item, boundedOrdinal)
    session.candidateOrder = nextOrder
    session.candidateIndex = nextOrder.indexOf(item)
    this.announcement = this.msg.t('moved', this.getItemLabel(item), session.candidateIndex + 1, nextOrder.length)
    this.pendingFocus = item
    this.requestUpdate()
  }

  // Swipe ------------------------------------------------------------------------------------------------------------

  private get swipeActionList(): ReorderSwipeAction[] {
    const actions: unknown[] = Array.isArray(this.swipeActions) ? this.swipeActions : []
    return actions.filter(
      (action): action is ReorderSwipeAction =>
        typeof action === 'object' &&
        action !== null &&
        typeof (action as ReorderSwipeAction).id === 'string' &&
        !!(action as ReorderSwipeAction).id &&
        typeof (action as ReorderSwipeAction).label === 'string' &&
        !!(action as ReorderSwipeAction).label,
    )
  }

  private actionsFor(side: ReorderSwipeSide): ReorderSwipeAction[] {
    return this.swipeActionList.filter((action) => (action.side ?? 'end') === side)
  }

  private get swipeShortcutText(): string {
    const keyed = this.swipeActionList.filter((action) => action.key)
    return keyed.map((action) => this.msg.t('swipeShortcut', action.key!, action.label)).join(' ')
  }

  private get isRtl(): boolean {
    return typeof getComputedStyle === 'function' && this.isConnected && getComputedStyle(this).direction === 'rtl'
  }

  private canSwipe(item: HTMLElement): boolean {
    const value = item.getAttribute('data-swipe')
    return this.swipeable && !this.formDisabled && value !== 'false' && value !== '0' && this.swipeActionList.length > 0
  }

  private isKeyboardItem(item: HTMLElement): boolean {
    return (this.reorderable && !this.isFixedItem(item)) || this.canSwipe(item)
  }

  private firstKeyboardItem(order: readonly HTMLElement[]): HTMLElement | null {
    return order.find((item) => this.isKeyboardItem(item)) ?? null
  }

  private startSwipe(session: ReorderSession, event: PointerEvent): void {
    if (this.swipeState && this.swipeState.item !== session.item) this.closeSwipe()
    clearTimeout(session.hold)
    session.hold = undefined
    session.phase = 'swiping-pointer'
    session.swipeBase = this.swipeState?.item === session.item ? this.swipeState.offset : 0
    this.releasingCapture = false
    this.containerElement?.setPointerCapture(event.pointerId)
    this.moveSwipe(session, event.clientX - (session.originPoint?.x ?? event.clientX))
  }

  private moveSwipe(session: ReorderSession, deltaX: number): void {
    const width = this.getWrapperForItem(session.item)?.getBoundingClientRect().width ?? 0
    const rtl = this.isRtl
    // Only a side that has actions can be pulled out; the item stays put in the other direction.
    const positive = this.actionsFor(rtl ? 'end' : 'start').length > 0 ? width : 0
    const negative = this.actionsFor(rtl ? 'start' : 'end').length > 0 ? -width : 0
    const offset = Math.max(negative, Math.min(positive, (session.swipeBase ?? 0) + deltaX))
    this.swipeState = { item: session.item, offset, dragging: true }
  }

  private sideOfOffset(offset: number): ReorderSwipeSide {
    return offset > 0 !== this.isRtl ? 'start' : 'end'
  }

  private releaseSwipe(item: HTMLElement): void {
    const state = this.swipeState
    if (!state || state.item !== item) return
    const width = this.getWrapperForItem(item)?.getBoundingClientRect().width ?? 0
    const actions = this.actionsFor(this.sideOfOffset(state.offset))
    const distance = Math.abs(state.offset)
    const reveal = actions.length * this.actionWidth
    this.swallowNextClick()
    if (actions.length && distance >= Math.max(reveal + 48, width * FULL_SWIPE_RATIO)) {
      this.runSwipeAction(item, actions[0], 'full-swipe', this.lastInputMethod)
    } else if (actions.length && distance > reveal / 2) {
      this.openSwipe(item, Math.sign(state.offset) * reveal)
    } else {
      this.closeSwipe()
    }
  }

  private get actionWidth(): number {
    if (typeof getComputedStyle !== 'function') return 76
    const width = Number.parseFloat(getComputedStyle(this).getPropertyValue('--c2-reorder-list__swipe-action--width'))
    return Number.isFinite(width) && width > 0 ? width : 76
  }

  private openSwipe(item: HTMLElement, offset: number): void {
    this.swipeState = { item, offset, dragging: false }
    if (!this.swipeListening) {
      this.swipeListening = true
      document.addEventListener('pointerdown', this.handleOutsideSwipePointer, true)
      document.addEventListener('keydown', this.handleSwipeEscape)
    }
    const labels = this.actionsFor(this.sideOfOffset(offset)).map((action) => action.label)
    this.announcement = this.msg.t('swipeOpen', this.getItemLabel(item), labels.join(', '))
  }

  private closeSwipe(): void {
    if (this.swipeListening) {
      this.swipeListening = false
      document.removeEventListener('pointerdown', this.handleOutsideSwipePointer, true)
      document.removeEventListener('keydown', this.handleSwipeEscape)
    }
    if (this.swipeState) this.swipeState = null
  }

  private readonly handleOutsideSwipePointer = (event: PointerEvent): void => {
    const state = this.swipeState
    if (!state || state.dragging) return
    const wrapper = this.getWrapperForItem(state.item)
    if (wrapper && event.composedPath().includes(wrapper)) return
    this.closeSwipe()
  }

  private readonly handleSwipeEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.swipeState) return
    const item = this.swipeState.item
    this.closeSwipe()
    this.pendingFocus = item
  }

  /** A pointer that swiped or closed an item must not also click what was under it. */
  private swallowNextClick(): void {
    if (this.suppressNextClick) return
    this.suppressNextClick = true
    const swallow = (event: Event) => {
      event.stopPropagation()
      event.preventDefault()
    }
    this.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => {
      this.removeEventListener('click', swallow, { capture: true })
      this.suppressNextClick = false
    })
  }

  private runSwipeAction(
    item: HTMLElement,
    action: ReorderSwipeAction,
    trigger: ReorderSwipeActionEventDetail['trigger'],
    inputMethod: ReorderInputMethod,
  ): void {
    this.closeSwipe()
    const label = this.getItemLabel(item)
    const detail: ReorderSwipeActionEventDetail = Object.freeze({
      item: Object.freeze(this.itemReference(item)),
      action: Object.freeze({ ...action }),
      trigger,
      inputMethod,
    })
    const proceed = this.dispatchEvent(
      new CustomEvent<ReorderSwipeActionEventDetail>('swipe-action', { bubbles: true, composed: true, cancelable: true, detail }),
    )
    if (proceed && action.id === 'delete' && item.isConnected) {
      const index = this.visualOrder.indexOf(item)
      const remaining = this.visualOrder.filter((candidate) => candidate !== item && this.isKeyboardItem(candidate))
      if (trigger === 'key') this.pendingFocus = remaining[Math.min(index, remaining.length - 1)] ?? 'host'
      this.inputAfterReconcile = true
      item.remove()
      this.announcement = this.msg.t('deleted', label)
      return
    }
    this.announcement = this.msg.t('actionDone', action.label, label)
  }

  private orderAtMovableOrdinal(baseOrder: readonly HTMLElement[], item: HTMLElement, targetOrdinal: number): readonly HTMLElement[] {
    const movable = baseOrder.filter((candidate) => !this.isFixedItem(candidate) && candidate !== item)
    movable.splice(Math.max(0, Math.min(movable.length, targetOrdinal)), 0, item)
    let movableIndex = 0
    return baseOrder.map((candidate) => (this.isFixedItem(candidate) ? candidate : movable[movableIndex++]))
  }

  private commitSession(): void {
    const session = this.session
    if (!session) return
    if (session.candidateIndex === session.fromIndex || this.sameOrder(session.originalOrder, session.candidateOrder)) {
      this.finishSession()
      this.pendingFocus = session.inputMethod === 'keyboard' ? session.item : null
      return
    }

    this.finishSession()
    this.commitOrder(session.item, session.candidateOrder, session.fromIndex, session.candidateIndex, session.inputMethod)
  }

  /** Shows `nextOrder`, says so and fires `reorder`, `input` and `change`: the end of every reorder that changed it. */
  private commitOrder(item: HTMLElement, nextOrder: readonly HTMLElement[], fromIndex: number, toIndex: number, inputMethod: ReorderInputMethod): void {
    this.visualOrder = [...nextOrder]
    // Before the events: a listener reads the form with the new order in it.
    this.syncFormValue()
    const order = Object.freeze(nextOrder.map((candidate) => Object.freeze(this.itemReference(candidate))))
    const detail: ReorderEventDetail = Object.freeze({
      item: Object.freeze(this.itemReference(item)),
      fromIndex,
      toIndex,
      order,
      inputMethod,
    })
    const legacyOrder = this.getAuthoredItems().map((candidate) => nextOrder.indexOf(candidate))
    const label = this.getItemLabel(item)
    this.announcement = this.msg.t('dropped', label, detail.fromIndex + 1, detail.toIndex + 1)
    this.pendingFocus = detail.inputMethod === 'keyboard' ? detail.item.element : null
    this.dispatchEvent(new CustomEvent<ReorderEventDetail>('reorder', { bubbles: true, composed: true, detail }))
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    this.dispatchEvent(new CustomEvent<number[]>('change', { bubbles: true, cancelable: true, detail: legacyOrder }))
  }

  /** A row's drag handle dropped back on the list: the row moves to the drop point, as a pointer drag would put it. */
  private dropOwnRow(point: Point): void {
    const row = this.nativeDrag?.row
    if (!row || this.session || !this.visualOrder.includes(row) || this.isFixedItem(row) || !this.validateKeys()) return
    const original = [...this.visualOrder]
    const others = original.filter((item) => item !== row && !this.isFixedItem(item))
    let ordinal = others.findIndex((item) => {
      const rect = this.getWrapperForItem(item)?.getBoundingClientRect()
      return !!rect && point.y < rect.top + rect.height / 2
    })
    if (ordinal === -1) ordinal = others.length
    const nextOrder = this.orderAtMovableOrdinal(original, row, ordinal)
    if (this.sameOrder(original, nextOrder)) return
    this.commitOrder(row, nextOrder, original.indexOf(row), nextOrder.indexOf(row), this.lastInputMethod === 'keyboard' ? 'mouse' : this.lastInputMethod)
  }

  private cancelSession(message: string): void {
    const item = this.session?.item ?? null
    const keyboard = this.session?.phase === 'reordering-keyboard'
    this.finishSession()
    this.announcement = message
    if (keyboard && item?.isConnected) this.pendingFocus = item
  }

  private finishSession(): void {
    const out = this.session?.out
    if (out) {
      out.target?.hover(null)
      endItemDrag(out.drag)
    }
    clearTimeout(this.session?.hold)
    this.session?.touched?.removeEventListener('touchmove', this.handleTouchMove as EventListener)
    this.session?.touched?.removeEventListener(CONTEXT_MENU_REQUEST_EVENT, this.handleMenuRequest)
    document.removeEventListener('keydown', this.handleDocumentKeyDown)
    this.visibilityObserver?.disconnect()
    this.stopAutoScroll()
    const pointerId = this.session?.pointerId
    if (pointerId !== undefined && this.containerElement?.hasPointerCapture(pointerId)) {
      this.releasingCapture = true
      this.containerElement.releasePointerCapture(pointerId)
    }
    this.session = null
    this.scrollContainer = null
    if (this.draggingElement) {
      this.draggingElement.style.removeProperty('left')
      this.draggingElement.style.removeProperty('top')
      this.draggingElement.style.removeProperty('width')
      this.draggingElement.style.removeProperty('height')
    }
  }

  private validateKeys(): boolean {
    const keyed = new Map<string, HTMLElement[]>()
    for (const item of this.visualOrder) {
      const key = item.dataset.reorderKey?.trim()
      if (!key) continue
      const elements = keyed.get(key) ?? []
      elements.push(item)
      keyed.set(key, elements)
    }
    const duplicate = [...keyed].find(([, elements]) => elements.length > 1)
    if (!duplicate) return true
    const [key, elements] = duplicate
    const detail: ReorderErrorEventDetail = Object.freeze({ reason: 'duplicate-key', key, elements: Object.freeze([...elements]) })
    this.announcement = this.msg.t('duplicateKey', key)
    this.dispatchEvent(new CustomEvent<ReorderErrorEventDetail>('reorder-error', { bubbles: true, composed: true, detail }))
    return false
  }

  private itemReference(item: HTMLElement): ReorderItemReference {
    const key = item.dataset.reorderKey?.trim()
    return key ? { element: item, key } : { element: item }
  }

  private getItemLabel(item: HTMLElement): string {
    return item.dataset.reorderLabel?.trim() || item.getAttribute('aria-label')?.trim() || item.textContent?.replace(/\s+/g, ' ').trim() || this.msg.t('item')
  }

  /**
   * The elements that name the list: those `aria-labelledby` lists, else the `<label for>`s pointing at it. A label that
   * wraps the list is left out, since it would read the rows too.
   */
  private getLabelElements(): HTMLElement[] {
    const ids = this.getAttribute('aria-labelledby')?.split(/\s+/).filter(Boolean) ?? []
    const root = this.getRootNode() as Document | ShadowRoot
    if (ids.length) return ids.map((id) => root.getElementById?.(id)).filter((label): label is HTMLElement => label instanceof HTMLElement)
    return [...(this.internals.labels ?? [])].filter((label): label is HTMLElement => label instanceof HTMLElement && !label.contains(this))
  }

  /**
   * Names the `role=list` container. The label elements are referenced (`ariaLabelledByElements`), so the name follows
   * their text; a browser without element reflection gets their text as `aria-label`. Done after each render rather than
   * in the template, so a server-rendered list is named once it hydrates, and again whenever the host's naming
   * attributes or the labels' text change.
   */
  private syncContainerName(): void {
    const container = this.containerElement as LabelledElement | undefined
    if (!container) return
    const direct = this.getAttribute('aria-label')?.trim() ?? ''
    const labels = direct ? [] : this.getLabelElements()
    this.observeLabels(labels)
    const referenced = canReferenceElements && labels.length > 0
    if (canReferenceElements) {
      const current = container.ariaLabelledByElements ?? []
      if (!this.sameOrder(current, labels)) container.ariaLabelledByElements = referenced ? labels : null
    }
    const text = labels
      .map((label) => label.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .filter(Boolean)
      .join(' ')
    // With references in place, `aria-label` is only the fallback for labels that hold no text.
    const name = direct || (referenced ? '' : text) || this.field.label
    if (name) {
      if (container.getAttribute('aria-label') !== name) container.setAttribute('aria-label', name)
    } else container.removeAttribute('aria-label')
  }

  /** Watches the host's naming attributes and the label elements' text, which change the list's name. */
  private observeLabels(labels: readonly HTMLElement[]): void {
    if (this.labelObserver && this.sameOrder(this.observedLabels, labels)) return
    this.labelObserver?.disconnect()
    this.labelObserver ??= new MutationObserver(() => this.syncContainerName())
    this.observedLabels = [...labels]
    this.labelObserver.observe(this, { attributes: true, attributeFilter: LABEL_ATTRIBUTES })
    for (const label of labels) this.labelObserver.observe(label, { childList: true, characterData: true, subtree: true })
  }

  // Form control -----------------------------------------------------------------------------------------------------

  formResetCallback(): void {
    this.pendingValue = undefined
    if (this.session) this.cancelSession(this.msg.t('canceled'))
    this.closeSwipe()
    // The `value` attribute is the default order, as it is the default value of an `<input>`.
    const authored = this.getAuthoredItems()
    const initial = this.getAttribute('value')
    this.visualOrder = initial === null ? authored : this.orderByKeys(authored, arrayPropertyConverter.fromAttribute(initial))
  }

  formDisabledCallback(disabled: boolean): void {
    this.formDisabled = disabled
  }

  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state !== 'string') return
    try {
      const keys: unknown = JSON.parse(state)
      if (Array.isArray(keys)) this.value = keys.map(String)
    } catch {
      // Not a state this element wrote; keep the current order.
    }
  }

  private syncFormValue(): void {
    const keys = this.value
    const entries = this.name && keys.length ? new FormData() : null
    for (const key of entries ? keys : []) entries!.append(this.name, key)
    this.internals.setFormValue(entries, JSON.stringify(keys))
  }

  private get reorderable(): boolean {
    return this.editable && !this.formDisabled
  }

  private keysOf(order: readonly HTMLElement[]): string[] {
    return order.map((item) => item.dataset.reorderKey?.trim() ?? '').filter(Boolean)
  }

  private orderByKeys(order: readonly HTMLElement[], keys: readonly string[]): readonly HTMLElement[] {
    const movable = order.filter((item) => !this.isFixedItem(item))
    const byKey = new Map(movable.map((item) => [item.dataset.reorderKey?.trim(), item]))
    const first = new Set(keys.map((key) => byKey.get(String(key).trim())).filter((item): item is HTMLElement => !!item))
    const sorted = [...first, ...movable.filter((item) => !first.has(item))]
    return this.fillMovable(order, sorted)
  }

  /**
   * The new authored rows with the rows that stayed in the order they were displayed in, when the light DOM only gained
   * or lost rows. When the remaining rows were themselves moved in the light DOM, that order wins as before.
   */
  private keepDisplayedOrder(authored: readonly HTMLElement[]): readonly HTMLElement[] {
    const kept = new Set(authored.filter((item) => !this.isFixedItem(item) && this.visualOrder.includes(item)))
    const before = this.authoredOrder.filter((item) => kept.has(item))
    const after = authored.filter((item) => kept.has(item))
    if (!this.sameOrder(before, after)) return authored
    const displayed = this.visualOrder.filter((item) => kept.has(item))
    let index = 0
    return authored.map((item) => (kept.has(item) ? displayed[index++] : item))
  }

  /** `order` with its movable rows replaced, in turn, by `movable`; fixed rows keep their positions. */
  private fillMovable(order: readonly HTMLElement[], movable: readonly HTMLElement[]): readonly HTMLElement[] {
    let index = 0
    return order.map((item) => (this.isFixedItem(item) ? item : movable[index++]))
  }

  private isFixedItem(item: HTMLElement): boolean {
    const value = item.getAttribute('data-fixed')
    return value !== null && value !== 'false' && value !== '0'
  }

  private firstMovable(order: readonly HTMLElement[]): HTMLElement | null {
    return order.find((item) => !this.isFixedItem(item)) ?? null
  }

  private getWrapperFromEvent(event: Event): HTMLElement | null {
    return (
      (event.composedPath().find((node) => node instanceof HTMLElement && node.classList.contains('list-item') && node.dataset.assignmentId) as HTMLElement) ??
      null
    )
  }

  private getItemByAssignmentId(id?: string): HTMLElement | null {
    if (!id) return null
    return this.visualOrder.find((item) => this.getAssignmentId(item) === id) ?? null
  }

  private getWrapperForItem(item: HTMLElement): HTMLElement | null {
    const id = this.getAssignmentId(item)
    return this.renderRoot.querySelector<HTMLElement>(`.list-item[data-assignment-id="${id}"]`)
  }

  private hasInteractiveOrigin(event: Event, wrapper: HTMLElement | null): boolean {
    // A finger or a pen on the list's own grip starts the list's drag, which carries the row off it too: few touch browsers run
    // the browser's drag, and the grip neither scrolls nor would do anything else.
    const byHand = event instanceof PointerEvent && event.pointerType !== 'mouse'
    for (const node of event.composedPath()) {
      if (node === wrapper) return false
      if (byHand && node instanceof Element && node.part.contains('drag-handle') && node.getRootNode() === this.renderRoot) continue
      if (node instanceof Element && node.matches(INTERACTIVE_SELECTOR)) return true
    }
    return false
  }

  /** Whether a press is on the list's own grip, or on one of the application: what does not scroll under a finger is there to be dragged. */
  private fromHandle(event: Event): boolean {
    const path = event.composedPath()
    return path.slice(0, path.indexOf(this)).some((node) => {
      if (!(node instanceof Element)) return false
      return node.getRootNode() === this.renderRoot ? node.part.contains('drag-handle') : getComputedStyle(node).touchAction === 'none'
    })
  }

  private pointerInputMethod(pointerType: string): ReorderInputMethod {
    if (pointerType === 'touch' || pointerType === 'pen') return pointerType
    return 'mouse'
  }

  private get normalizedThreshold(): number {
    return Number.isFinite(this.dragStartThreshold) && this.dragStartThreshold >= 0 ? this.dragStartThreshold : DEFAULT_DRAG_THRESHOLD
  }

  private sameOrder(left: readonly Element[], right: readonly Element[]): boolean {
    return left.length === right.length && left.every((item, index) => item === right[index])
  }

  private positionPointerPreview(): void {
    const session = this.session
    const preview = this.draggingElement
    const point = session?.latestPoint
    const offset = session?.pickupOffset
    if (!session || session.phase !== 'dragging-pointer' || !preview || !point || !offset) return
    const x = Math.round(point.x - offset.x)
    const y = Math.round(point.y - offset.y)
    preview.style.left = `${x}px`
    preview.style.top = `${y}px`
    preview.style.width = this.placeholderSize.width
    // modern-web-ignore: js-autosize the drag preview copies the dragged item's measured box, not a field fitting its text
    preview.style.height = this.placeholderSize.height
    // `position: fixed` is only viewport-relative while no ancestor contains it: a `transform`, `filter` or `contain`
    // ancestor (and, in Safari, a size container) moves the preview by its own offset. Measure and shift it back.
    const rect = preview.getBoundingClientRect()
    if (rect.width <= 0 && rect.height <= 0) return
    const driftX = Math.round(rect.left - x)
    const driftY = Math.round(rect.top - y)
    if (driftX) preview.style.left = `${x - driftX}px`
    if (driftY) preview.style.top = `${y - driftY}px`
  }

  private findScrollContainer(): HTMLElement | null {
    let ancestor = this.parentElement
    while (ancestor) {
      const overflowY = getComputedStyle(ancestor).overflowY
      if ((overflowY === 'auto' || overflowY === 'scroll') && ancestor.scrollHeight > ancestor.clientHeight) return ancestor
      ancestor = ancestor.parentElement
    }
    return null
  }

  private updateAutoScroll(pointerY: number): void {
    if (this.autoScrollDisabled || !this.scrollContainer) {
      this.stopAutoScroll()
      return
    }
    const rect = this.scrollContainer.getBoundingClientRect()
    const nextDirection: -1 | 0 | 1 = pointerY < rect.top + EDGE_SCROLL_ZONE ? -1 : pointerY > rect.bottom - EDGE_SCROLL_ZONE ? 1 : 0
    if (nextDirection === this.scrollDirection && (nextDirection === 0 || this.scrollFrame)) return
    this.scrollDirection = nextDirection
    if (nextDirection === 0) this.stopAutoScroll()
    else this.startAutoScroll()
  }

  private startAutoScroll(): void {
    if (this.scrollFrame || !this.scrollDirection || !this.scrollContainer) return
    const step = () => {
      this.scrollFrame = 0
      const container = this.scrollContainer
      const session = this.session
      if (!container || session?.phase !== 'dragging-pointer' || !this.scrollDirection) return
      const before = container.scrollTop
      container.scrollBy(0, this.scrollDirection * EDGE_SCROLL_STEP)
      if (container.scrollTop === before) {
        this.stopAutoScroll()
        return
      }
      if (session.latestPoint) this.updatePointerDestination(session.latestPoint.y)
      this.scrollFrame = requestAnimationFrame(step)
    }
    this.scrollFrame = requestAnimationFrame(step)
  }

  private stopAutoScroll(): void {
    if (this.scrollFrame) cancelAnimationFrame(this.scrollFrame)
    this.scrollFrame = 0
    this.scrollDirection = 0
  }

  private observeRenderedSize(): void {
    if (typeof ResizeObserver === 'undefined' || !this.containerElement) return
    this.resizeObserver ??= new ResizeObserver(() => {
      if (!this.cancelInvalidVisibility()) return
      const point = this.session?.latestPoint
      if (this.session?.phase === 'dragging-pointer' && point) this.updatePointerDestination(point.y)
    })
    this.resizeObserver.disconnect()
    this.resizeObserver.observe(this.containerElement)
    for (const wrapper of this.renderRoot.querySelectorAll<HTMLElement>('.list-item[data-assignment-id]')) this.resizeObserver.observe(wrapper)
  }

  private observeSessionVisibility(): void {
    this.visibilityObserver?.disconnect()
    this.visibilityObserver ??= new MutationObserver(() => this.cancelInvalidVisibility())
    this.visibilityObserver.observe(this, { attributes: true, subtree: true, attributeFilter: ['class', 'hidden', 'style'] })
    if (this.containerElement) this.visibilityObserver.observe(this.containerElement, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] })
    if (this.session) this.visibilityObserver.observe(this.session.item, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] })
    const activeWrapper =
      this.session?.phase === 'dragging-pointer'
        ? this.renderRoot.querySelector<HTMLElement>('[part="placeholder"]')
        : this.session
          ? this.getWrapperForItem(this.session.item)
          : null
    if (activeWrapper) this.visibilityObserver.observe(activeWrapper, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] })
    let ancestor = this.parentElement
    while (ancestor) {
      this.visibilityObserver.observe(ancestor, { attributes: true, attributeFilter: ['class', 'hidden', 'style'] })
      ancestor = ancestor.parentElement
    }
  }

  private cancelInvalidVisibility(): boolean {
    const session = this.session
    if (!session) return true
    const wrapper =
      session.phase === 'dragging-pointer' ? this.renderRoot.querySelector<HTMLElement>('[part="placeholder"]') : this.getWrapperForItem(session.item)
    const requiredSizedElements =
      session.phase === 'dragging-pointer' ? [this, this.containerElement, wrapper] : [this, this.containerElement, session.item, wrapper]
    const visibleElements = [this, this.containerElement, session.item, ...(wrapper ? [wrapper] : [])]
    const visiblyStyled = visibleElements.every((element) => {
      if (!element?.isConnected) return false
      const style = getComputedStyle(element)
      return (
        !element.hidden &&
        element.style.display !== 'none' &&
        element.style.visibility !== 'hidden' &&
        element.style.visibility !== 'collapse' &&
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        style.visibility !== 'collapse'
      )
    })
    // modern-web-ignore: js-autosize reads whether the dragged item was collapsed to 0×0, no field is sized here
    const pointerItemExplicitlyZeroSized = session.phase === 'dragging-pointer' && session.item.style.width === '0px' && session.item.style.height === '0px'
    const sized = requiredSizedElements.every((element) => {
      if (!element?.isConnected) return false
      const rect = element.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    })
    if (visiblyStyled && sized && !pointerItemExplicitlyZeroSized) return true
    this.cancelSession(this.msg.t('canceledListHidden'))
    return false
  }

  private restorePendingFocus(): void {
    const target = this.pendingFocus
    if (!target) return
    this.pendingFocus = null
    if (target === 'host') {
      if (!this.hasAttribute('tabindex')) this.tabIndex = -1
      this.focus()
      return
    }
    this.focusedItem = target
    this.getWrapperForItem(target)?.focus()
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-reorder-list': ReorderList
  }
}
