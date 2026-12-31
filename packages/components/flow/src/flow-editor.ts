import { html, nothing, svg, unsafeCSS, type PropertyValues } from 'lit'
import { state } from 'lit/decorators.js'
import { keyed } from 'lit/directives/keyed.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { provideContextMenuData } from '@c2n/core/context-menu-helper.js'
import { isComposingKey } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type { ContextMenuContext, ContextMenuSelectEventDetail } from '@c2n/context-menu'
import { Flow, type FlowEventMap } from './flow.js'
import { EDIT_ICONS } from './flow-editor-icons.js'
import { FLOW_SIDES, defaultSides, routeBetween, rowPoint, sidePoint, type EdgeAnchors, type Rect } from './flow-geometry.js'
import { avoidOverlap } from './flow-layout.js'
import { DRAG_THRESHOLD, ESTIMATED_SIZE, edgeKey, isSide, portId, rowTop, rowsOf, type EdgeIdentity } from './flow-parts.js'
import { flowEditorMessages } from './flow-editor-messages.js'
import type { FlowEdge, FlowLayout, FlowNode, FlowNodeRow, FlowPoint, FlowSide, FlowSize } from './flow-types.js'
import type {
  FlowEdgeAddDetail,
  FlowEdgeEditDetail,
  FlowEdgeEventDetail,
  FlowNodeAddDetail,
  FlowNodeDeleteDetail,
  FlowNodeEditDetail,
  FlowRowMoveDetail,
} from './flow-editor-types.js'
import styles from './flow-editor.scss?inline'

export type * from './flow-editor-types.js'

/** Events fired by {@link FlowEditor}, keyed for `addEventListener`. */
export interface FlowEditorEventMap extends FlowEventMap {
  'node-add': CustomEvent<FlowNodeAddDetail>
  'node-edit': CustomEvent<FlowNodeEditDetail>
  'node-delete': CustomEvent<FlowNodeDeleteDetail>
  'edge-add': CustomEvent<FlowEdgeAddDetail>
  'edge-delete': CustomEvent<FlowEdgeEventDetail>
  'edge-edit': CustomEvent<FlowEdgeEditDetail>
  'row-move': CustomEvent<FlowRowMoveDetail>
}

export interface FlowEditor {
  addEventListener: TypedAddEventListener<FlowEditor, FlowEditorEventMap>
  removeEventListener: TypedRemoveEventListener<FlowEditor, FlowEditorEventMap>
}

/** The ports of an edge, for the detail of an event about it: only those it has. */
const portsOf = (edge: EdgeIdentity): Pick<FlowEdge, 'sourcePort' | 'targetPort'> => {
  const ports: Pick<FlowEdge, 'sourcePort' | 'targetPort'> = {}
  const [sourcePort, targetPort] = [portId(edge.sourcePort), portId(edge.targetPort)]
  if (sourcePort) ports.sourcePort = sourcePort
  if (targetPort) ports.targetPort = targetPort
  return ports
}

/** A key press without Ctrl, ⌘ or Alt: the single-letter editing shortcuts must not shadow browser or app chords. */
const plainKey = (event: KeyboardEvent, key: string) => !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === key

/** A connection being drawn from `source`: by the pointer (`point` follows it) or by the keyboard (`target` is chosen). */
interface Connection {
  source: string
  /** The side of `source` it leaves by: the handle the drag started on, or the outgoing side for the keyboard. */
  sourceSide: FlowSide
  /** Pointer position in canvas pixels; `null` while the keyboard chooses. */
  point: FlowPoint | null
  /** The row of `source` it was dragged from, when it started on a row's handle. */
  sourcePort?: string
  /** The node under the pointer, or the keyboard's candidate. */
  target: string | null
  /** The row of `target` under the pointer, if any. */
  targetPort?: string
  /** The side of `target` it would arrive by; `null` without a target. */
  targetSide: FlowSide | null
  keyboard: boolean
}

/** Two presses this close in time (ms) and space (px) on the same thing are a double click, or a double tap. */
const DOUBLE_TAP_TIME = 500
const DOUBLE_TAP_DISTANCE = 8

/** The side facing the other way. */
const oppositeSide = (side: FlowSide): FlowSide => ({ top: 'bottom', right: 'left', bottom: 'top', left: 'right' } as const)[side]

/**
 * The side of `rect` nearest `p`. Ties go to the earlier side of `order`, so a point exactly as near two sides picks
 * the one the caller prefers.
 */
function nearestSide(rect: Rect, p: FlowPoint, order: readonly FlowSide[] = FLOW_SIDES): FlowSide {
  const distance: Record<FlowSide, number> = {
    top: Math.abs(p.y - rect.y),
    bottom: Math.abs(rect.y + rect.height - p.y),
    left: Math.abs(p.x - rect.x),
    right: Math.abs(rect.x + rect.width - p.x),
  }
  return order.reduce((best, side) => (distance[side] < distance[best] ? side : best), order[0])
}

/**
 * A `c2-flow` the user can draw: they add, rename, connect and delete nodes, label and delete edges, and reorder the
 * rows of a node. It stays controlled: it never changes `nodes` or `edges` itself, it fires an event and the
 * application updates the properties. Everything else is `c2-flow`, with its variables.
 *
 * - *Add a node*: double-click (or double-tap) empty canvas (unless `no-double-click-add`), choose **Add node** in
 *   the canvas menu, press `N` or Enter on the empty canvas, or call `addNode()`: `node-add` with the `position` to
 *   give the new node. `N` and `addNode()` place it where it is easy to find: connected after the selected node (`N`:
 *   the focused node, when it is the selected one), else beside the focused node, else in the middle of the view;
 *   always in a spot no node covers, and the view pans to show it once the application has added it.
 * - *Rename*: double-click a node, press Enter on the selected node or F2 on the focused one, or choose **Rename**:
 *   an inline field opens over the label. Enter or leaving the field commits (`node-edit`), Escape cancels. A node
 *   drawn by `renderNode` or a `node:<id>` slot gets the field over its whole body and the same event, but must
 *   render `label` itself to show the change. `editLabel(id)` opens the field from script, e.g. on a new node.
 * - *Connect*: a hovered, focused or selected node shows a handle in the middle of each of its four sides; drag one.
 *   Released on another node it fires `edge-add` (never a self-loop or a duplicate) with the `sourceSide` it was
 *   dragged from and the `targetSide` it arrives by: the handle it was dropped on, else the side of the target nearest
 *   the pointer. Store both on the edge and it is drawn between those sides. Released on empty canvas it fires
 *   `node-add` with `source` and `sourceSide`, for a connected new node. From the keyboard, `C` on the focused node
 *   starts a connection, the arrow keys or Tab choose the target, Enter connects and Escape cancels; it connects the
 *   outgoing side of the `direction` to the incoming one (`right` to `left` in `LR`, `bottom` to `top` in `TB`).
 * - *Connect rows*: a node with rows is connected row to row. Each row has a handle on both sides, and `edge-add` names
 *   the rows (`node-add`, `edge-delete` and `edge-edit` too); the keyboard still connects whole nodes.
 * - *Label an edge*: double-click an edge or its label, press Enter or F2 on the selected edge, or choose **Edit
 *   label** in its menu: the same inline field opens halfway along the edge. Enter or leaving the field commits
 *   (`edge-edit`, with an empty `label` when the user cleared it), Escape cancels. `editEdgeLabel()` opens it from script.
 * - *Save while editing*: `commitEdit()` saves the label being typed, a node's or an edge's, as Enter does, and
 *   `commitEdit({ keepOpen: true })` leaves the field open to go on typing: call it from the app's save shortcut.
 * - *Delete*: Delete or Backspace on the focused node fires `node-delete`. An edge is selected by a click, or by `E`
 *   on a focused node (repeat to step through its edges); Delete then fires `edge-delete`. The node and edge
 *   context menus have a **Delete** row.
 * - *Reorder rows*: a hovered row shows a grip. Dragging it moves the row among the node's shown rows, live, with its
 *   edges, and fires `row-move` on release (Escape puts it back). `R` on a focused node does the same from the keyboard
 *   (arrows pick a row, Alt+arrows move it, Enter or Escape ends), and a row's context menu has **Move row up** and
 *   **Move row down**.
 *
 * A change to the graph never moves the nodes already on the canvas: the current positions are pinned as a custom layout
 * (`layout-change` with reason `edit`) and the view keeps its pan and zoom.
 *
 * **Actions.** Wire the buttons in the `actions` slot to the public methods: `addNode()` asks for a node as `N` does
 * (with `no-double-click-add`, it is the way a pointer adds one), and `dragNewNode(event)`, called from the same button's
 * `pointerdown`, lets the user drag the new node onto the canvas as a design tool drags a shape.
 *
 * A press on an edge selects it, so `message-click` only comes from the label of a passing message.
 *
 * @tag c2-flow-editor
 *
 * @event {CustomEvent<FlowNodeAddDetail>} node-add - The user asked for a node at `detail.position` (canvas pixels, the node's top-left corner), connected from `detail.source` (by its side `detail.sourceSide`, into the new node's `detail.targetSide`) when it came from a connection dropped on empty canvas. Append it to `nodes`. Does not bubble.
 * @event {CustomEvent<FlowNodeEditDetail>} node-edit - The user renamed node `detail.id` to `detail.label` with the inline editor. Does not bubble.
 * @event {CustomEvent<FlowNodeDeleteDetail>} node-delete - The user asked to delete node `detail.id`. Does not bubble.
 * @event {CustomEvent<FlowEdgeAddDetail>} edge-add - The user connected `detail.source` to `detail.target`, from side `detail.sourceSide` of the source to side `detail.targetSide` of the target, or between rows `detail.sourcePort` and `detail.targetPort` (an end on a row has no side: it faces the other end). Never an existing edge, nor a self-loop except between two different rows of one node. Does not bubble.
 * @event {CustomEvent<FlowEdgeEventDetail>} edge-delete - The user asked to delete the edge from `detail.source` to `detail.target`. Does not bubble.
 * @event {CustomEvent<FlowRowMoveDetail>} row-move - The user moved row `detail.row` of node `detail.id` from index `detail.from` to `detail.to` of its `rows`, by its grip, the keyboard (`R`) or the row's context menu. Move it in `rows`. Does not bubble.
 * @event {CustomEvent<FlowEdgeEditDetail>} edge-edit - The user changed the label of the edge from `detail.source` to `detail.target` to `detail.label` with the inline editor; an empty `label` removes it. Does not bubble.
 *
 * @csspart row-grip - The grip at the start of a hovered row. Hide it with `::part(row-grip) { display: none }`: the row's label moves to the row's padding, and rows are still moved with `R` or the context menu.
 *
 * @internalcomponent c2-context-menu
 * @internalcomponent c2-kbd
 *
 * @cssproperty {outline} [--c2-flow__canvas__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Focus ring of the empty canvas, the one place that takes focus when there is no node.
 * @cssproperty {pixel} [--c2-flow__connector--size=12px] - Diameter of the connection handles in the middle of each side of a hovered, focused or selected node.
 * @cssproperty {color} [--c2-flow__connector--background-color=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-flow__connector--border-color=#ffffff]
 * @cssproperty {color} [--c2-flow__node__connect-target--border-color=rgb(2, 101, 220)] - Border of the node a connection would be made to.
 * @cssproperty {border} [--c2-flow__ghost--border=1.5px dashed rgb(2, 101, 220)] - Outline of the placeholder that follows the pointer while `dragNewNode()` drags a new node onto the canvas.
 * @cssproperty {color} [--c2-flow__ghost--background-color=rgba(2, 101, 220, 0.06)]
 * @cssproperty {box-shadow} [--c2-flow__node__connect-target--box-shadow=0 0 0 3px rgba(2, 101, 220, 0.2)]
 * @cssproperty {color} [--c2-flow__edge__draft--color=rgb(2, 101, 220)] - The edge drawn while a connection is being made.
 * @cssproperty {color} [--c2-flow__edge__selected--color=rgb(2, 101, 220)] - The selected edge.
 * @cssproperty {pixel} [--c2-flow__edge__selected--width=2.5px]
 * @cssproperty {color} [--c2-flow__editor--background-color=#ffffff] - Inline label editor.
 * @cssproperty {color} [--c2-flow__editor--color=#18181b]
 * @cssproperty {border} [--c2-flow__editor--border=1px solid #bcbcc6]
 * @cssproperty {border-radius} [--c2-flow__editor--border-radius=4px]
 * @cssproperty {outline} [--c2-flow__editor__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {color} [--c2-flow__row-grip--color=#a1a1aa] - The grip on a hovered row, which reorders the rows.
 * @cssproperty {color} [--c2-flow__row__moving--background-color=rgba(2, 101, 220, 0.12)] - The row being moved, by its grip or the keyboard.
 */
@customElement('c2-flow-editor')
export class FlowEditor extends Flow {
  static override styles = [Flow.styles, unsafeCSS(styles)]

  /**
   * Turns off adding a node by double-clicking (or double-tapping) empty canvas, for an application whose `actions`
   * toolbar has an add button calling `addNode()`: a double-click then only selects nothing, and no node appears
   * where the user merely meant to deselect or zoom. The canvas menu's **Add node**, `N` and Enter still add one.
   */
  @property({ type: Boolean, attribute: 'no-double-click-add' }) noDoubleClickAdd = false

  /**
   * A row being moved: by its grip (`pointer`) or the keyboard (`R`). While it moves, its node draws it at `to` among
   * its other shown rows, so the edges follow it.
   */
  @state() private rowMove: { node: string; row: string; to: number; pointer: boolean } | null = null

  /** Where the placeholder of a node dragged in by `dragNewNode()` is, in canvas pixels; null when not over the canvas. */
  @state() private ghost: FlowPoint | null = null

  @state() private editingId: string | null = null

  /** Key of the edge whose label is being edited. */
  @state() private editingEdge: string | null = null

  /** The text of the open editor: the label it started with, then what the user types, whatever the application saves or changes. */
  private editingText = ''

  /** Counts the editors opened, so that one never takes over the field, or the typed text, of another. */
  private editSession = 0

  /** Whether the user has typed in the open editor since it opened, or since its last save. */
  private editTyped = false

  /**
   * The label the open editor last saved and the application's label then; `null` until it saves with `keepOpen`.
   * `answered` once the application's label has changed since.
   */
  private savedEdit: { label: string; before: string; answered: boolean } | null = null

  @state() private selectedEdge: string | null = null

  @state() private connection: Connection | null = null

  @state() private announcement = ''

  private menuPoint: FlowPoint | null = null

  /** A press on a row's grip, until it moves far enough to start moving the row. */
  private rowDrag: { node: string; row: string; startY: number; moved: boolean; pointerId: number } | null = null

  /** The row under the pointer when the context menu opened on a node. */
  private menuRow: string | null = null

  /** A press on a node's connection handle, until it moves far enough to become a connection. */
  private connectDrag: { source: string; side: FlowSide; port?: string; startX: number; startY: number; moved: boolean; pointerId: number } | null = null

  private lastTap: { target: string; time: number; x: number; y: number } | null = null

  /** The graph changed: save and report the pinned layout once rendered. */
  private editedLayout = false

  /** A keyboard `N`: focus the node the application adds in answer. */
  private focusAdded: Set<string> | null = null

  /** The node that last had focus, while focus stays in the flow or its toolbar; see `lastFocusedNode()`. */
  private lastFocusedId: string | null = null

  /** A `mousedown` on the toolbar (a light-DOM child) is moving focus: see `handleHostFocusOut`. */
  private pressOnChild = false

  /** A toolbar press blurred `lastFocusedId` without focusing anything (Safari): see `keepUntilFocusMoves()`. */
  private keepLastFocused: AbortController | null = null

  private newNodeDrag: { pointerId: number; startX: number; startY: number; moved: boolean } | null = null

  /** A keyboard delete: where focus goes once the application has removed the node. */
  private refocus: { removed: string; next: string | null } | null = null

  /** The edge under the last press on the canvas. */
  private pressedEdge: string | null = null

  private readonly editorMsg = new LocalizeController(this, flowEditorMessages)

  constructor() {
    super()
    // On the host, not the stage: focus can also leave from the slotted toolbar, which the stage never hears about.
    this.addEventListener('focusout', this.handleHostFocusOut)
    this.addEventListener('focusin', this.handleHostFocusIn)
    this.addEventListener('mousedown', this.handleHostMouseDown, { capture: true })
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    // A kept node is one focus has already left: removed, the flow has nothing to keep it for.
    if (this.keepLastFocused) this.lastFocusedId = null
    this.keepLastFocused?.abort()
    this.keepLastFocused = null
    this.endNewNodeDrag()
  }

  // ---------------------------------------------------------------------------------------------------------------
  // What the flow does, and an editor does otherwise

  protected override select(id: string | null, click = false) {
    this.selectedEdge = null
    super.select(id, click)
  }

  protected override handlePointerDown(event: PointerEvent) {
    if (event.button !== 0 || !this.stage || this.fromPart(event, 'label-editor')) return
    const id = this.nodeIdFromEvent(event)
    const connector = id && (this.fromPart(event, 'connector') as HTMLElement | null)
    const grip = id && this.fromPart(event, 'row-grip')
    if (!grip && !connector) {
      this.pressedEdge = id ? null : this.edgeKeyFromEvent(event)
      super.handlePointerDown(event)
      return
    }
    if (grip) {
      const row = grip.closest<HTMLElement>('[data-flow-port]')?.dataset.flowPort
      if (row) this.rowDrag = { node: id, row, startY: event.clientY, moved: false, pointerId: event.pointerId }
    } else if (connector) {
      const side = isSide(connector.dataset.side) ? connector.dataset.side : defaultSides(this.direction).source
      const port = portId(connector.dataset.port)
      this.connectDrag = { source: id!, side, port, startX: event.clientX, startY: event.clientY, moved: false, pointerId: event.pointerId }
    }
    this.stage.setPointerCapture(event.pointerId)
  }

  protected override handlePointerMove(event: PointerEvent) {
    if (this.rowDrag && event.pointerId === this.rowDrag.pointerId) {
      const drag = this.rowDrag
      if (!drag.moved && Math.abs(event.clientY - drag.startY) < DRAG_THRESHOLD) return
      if (!drag.moved) {
        drag.moved = true
        this.hideCard(true)
      }
      const node = this.byId.get(drag.node)
      const p = this.positions.get(drag.node)
      if (!node || !p) return
      // The slot among the other shown rows the pointer is past the middle of.
      const y = this.toCanvas(event.clientX, event.clientY).y - p.y
      const ports = this.ports.get(drag.node)
      const others = this.visibleRows(node).shown.filter((row) => row.id !== drag.row)
      const to = others.filter((row) => {
        const box = ports?.get(row.id)
        return !!box && box.top + box.height / 2 < y
      }).length
      if (this.rowMove?.to !== to || this.rowMove.row !== drag.row) {
        this.rowMove = { node: drag.node, row: drag.row, to, pointer: true }
        this.portsDirty = true
      }
      return
    }
    if (this.connectDrag && event.pointerId === this.connectDrag.pointerId) {
      const { source, side, port, startX, startY } = this.connectDrag
      if (!this.connectDrag.moved && Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_THRESHOLD) return
      if (!this.connectDrag.moved) {
        this.connectDrag.moved = true
        this.hideCard(true)
      }
      const point = this.toCanvas(event.clientX, event.clientY)
      const { target, side: targetSide, port: targetPort } = this.dropTarget(point, source, port)
      this.connection = { source, sourceSide: side, sourcePort: port, point, target, targetPort, targetSide, keyboard: false }
      return
    }
    super.handlePointerMove(event)
  }

  protected override handlePointerUp(event: PointerEvent) {
    const released = event.type === 'pointerup'
    if (this.rowDrag && event.pointerId === this.rowDrag.pointerId) {
      const { moved } = this.rowDrag
      const move = this.rowMove
      this.rowDrag = null
      this.endRowMove()
      if (moved && released && move) this.moveRow(move.node, move.row, move.to)
      return
    }
    if (this.connectDrag && event.pointerId === this.connectDrag.pointerId) {
      const { source, moved } = this.connectDrag
      const connection = this.connection
      this.connectDrag = null
      this.connection = null
      if (!moved) {
        if (released) this.select(source, true)
      } else if (released && connection?.point) this.finishConnection(connection)
      return
    }
    super.handlePointerUp(event)
  }

  protected override clickNode(id: string, event: PointerEvent) {
    super.clickNode(id, event)
    if (this.isDoubleTap(`node:${id}`, event)) void this.editLabel(id)
  }

  protected override clickCanvas(event: PointerEvent) {
    const edge = this.pressedEdge
    if (edge === null) {
      super.clickCanvas(event)
      if (!this.noDoubleClickAdd && this.isDoubleTap('canvas', event)) this.requestNode(this.centred(this.toCanvas(event.clientX, event.clientY)))
      return
    }
    this.selectEdge(edge)
    // Delete and F2 act on the selected edge from wherever focus is in the flow; when it is outside (a click on an
    // edge, unlike one on a node, focuses nothing), the canvas takes it while the edge is selected, so they reach the
    // flow at all.
    if (!(this.renderRoot as ShadowRoot).activeElement) void this.updateComplete.then(() => this.stage?.focus({ preventScroll: true }))
    if (this.edgeByKey(edge) && this.isDoubleTap(`edge:${edge}`, event)) void this.openEdgeEditor(edge)
  }

  protected override userToggleRows(id: string) {
    if (!this.foldsRows(id)) return
    super.userToggleRows(id)
    this.announce(this.editorMsg.t(this.expanded.has(id) ? 'rowsShown' : 'rowsFolded', this.labelOf(id)))
  }

  protected override handleKeydown(event: KeyboardEvent) {
    // The label editor handles its own keys.
    if (this.fromPart(event, 'label-editor')) return
    if (this.connection?.keyboard) return this.handleConnectionKey(event, this.connection)
    if (this.rowMove && !this.rowMove.pointer) return this.handleRowKey(event, this.rowMove)
    if (event.key === 'Escape') {
      if (this.rowDrag?.moved) {
        // Escape while dragging a row puts it back.
        event.stopPropagation()
        this.rowDrag = null
        this.endRowMove()
        return
      }
      if (this.connection) {
        event.stopPropagation()
        this.cancelConnection()
        return
      }
      if (this.selectedEdge !== null && !this.cardId) {
        event.stopPropagation()
        this.selectedEdge = null
        return
      }
    }
    if (this.handleEditKey(event, this.nodeIdFromEvent(event))) return
    const from = this.focusId
    super.handleKeydown(event)
    // The arrow keys went to another node.
    if (this.focusId !== from) this.selectedEdge = null
  }

  protected override handleFocusIn(event: FocusEvent) {
    const id = this.nodeIdFromEvent(event)
    if (id) {
      // Reordering from the keyboard belongs to the node it started on.
      if (this.rowMove && !this.rowMove.pointer && this.rowMove.node !== id) this.rowMove = null
      this.lastFocusedId = id
    }
    super.handleFocusIn(event)
  }

  protected override handleFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null
    if (!next || !this.renderRoot.contains(next)) {
      // A keyboard connection, or a row picked with `R`, lasts while focus stays in the flow.
      if (this.connection?.keyboard) this.cancelConnection()
      if (this.rowMove && !this.rowMove.pointer) this.rowMove = null
    }
    super.handleFocusOut(event)
  }

  /** A row's handle counts as the row. */
  protected override portFromEvent(event: Event): string | null {
    const connector = this.fromPart(event, 'connector') as HTMLElement | null
    return connector?.dataset.port || super.portFromEvent(event)
  }

  protected override handleNodeOver(event: PointerEvent) {
    if (!this.connection) super.handleNodeOver(event)
  }

  protected override scheduleCard(id: string, port: string | null = null) {
    if (this.editingId === null && this.editingEdge === null && !this.connection) super.scheduleCard(id, port)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Context menu

  protected override handleMenuRequest(event: Event) {
    const message = this.fromPart(event, 'message-press')?.parentElement?.dataset.messageKey
    const passing = message && [...this.names.values()].find(({ chip }) => String(chip.key) === message)?.chip.edge
    const edge = this.edgeByKey(passing || this.edgeKeyFromEvent(event))
    if (edge) provideContextMenuData(event, this, { edge })
    else super.handleMenuRequest(event)
  }

  protected override buildMenu(context: ContextMenuContext) {
    const rows = super.buildMenu(context)
    this.menuRow = this.highlightPort?.port ?? null
    this.menuPoint = this.toCanvas(context.x, context.y)
    this.cancelConnection()
    return rows
  }

  protected override menuItems(node: FlowNode | null, edge: FlowEdge | null): unknown {
    const items = super.menuItems(node, edge)
    if (!node && !edge) {
      return html`${this.menuItem('flow:add-node', EDIT_ICONS.add, this.editorMsg.t('addNode'), 'N')}
        <hr />
        ${items}`
    }
    // The row under the pointer can move up or down among the node's shown rows.
    const slot = node && this.highlightPort?.node === node.id ? this.rowSlot(node.id, this.highlightPort.port) : null
    const moves = slot && slot.index >= 0 && slot.total > 1
    return html`
      ${
        moves
          ? html`<c2-menu-item value="flow:row-up" ?disabled=${slot.index === 0}
                >${this.menuIcon(EDIT_ICONS.rowUp)}${this.editorMsg.t('moveRowUp')}</c2-menu-item
              >
              <c2-menu-item value="flow:row-down" ?disabled=${slot.index === slot.total - 1}
                >${this.menuIcon(EDIT_ICONS.rowDown)}${this.editorMsg.t('moveRowDown')}</c2-menu-item
              >
              <hr />`
          : nothing
      }${
        items === nothing
          ? nothing
          : html`${items}
              <hr />`
      }
      ${
        node
          ? this.menuItem('flow:rename', EDIT_ICONS.rename, this.editorMsg.t('rename'), 'F2')
          : this.menuItem('flow:edit-label', EDIT_ICONS.rename, this.editorMsg.t('editLabel'), 'F2')
      }
      ${this.menuItem('flow:delete', EDIT_ICONS.remove, this.editorMsg.t('delete'), 'Delete', this.editorMsg.t('deleteKey'))}
    `
  }

  private menuItem(value: string, icon: unknown, label: string, key: string, shown = key) {
    return html`<c2-menu-item value=${value} aria-keyshortcuts=${key}>${this.menuIcon(icon)}${label}<c2-kbd slot="shortcut">${shown}</c2-kbd></c2-menu-item>`
  }

  protected override handleMenuSelect(event: CustomEvent<ContextMenuSelectEventDetail>) {
    const { value } = event.detail
    const node = this.menuNode
    const edge = this.menuEdge
    switch (value) {
      case 'flow:add-node':
        return this.requestNode(this.centred(this.menuPoint ?? { x: 0, y: 0 }))
      case 'flow:rename':
        // After the menu has closed and handed focus back, or the editor would lose it at once and commit.
        if (node) setTimeout(() => void this.editLabel(node.id))
        return
      case 'flow:edit-label':
        if (edge) setTimeout(() => void this.openEdgeEditor(edgeKey(edge)))
        return
      case 'flow:delete':
        if (node) this.deleteNode(node.id)
        else if (edge) this.deleteEdge(edge)
        return
      case 'flow:row-up':
      case 'flow:row-down':
        if (node && this.menuRow) this.moveRow(node.id, this.menuRow, this.rowSlot(node.id, this.menuRow).index + (value === 'flow:row-up' ? -1 : 1))
        return
    }
    super.handleMenuSelect(event)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Lifecycle

  override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed)
    if (this.editingId !== null && !this.byId.has(this.editingId)) this.editingId = null
    if (this.editingEdge !== null && !this.edgeByKey(this.editingEdge)) this.editingEdge = null
    if (this.selectedEdge !== null && !this.edgeByKey(this.selectedEdge)) this.selectedEdge = null
    const { connection, rowMove, savedEdit } = this
    if (connection && (!this.byId.has(connection.source) || (connection.target !== null && !this.byId.has(connection.target)))) this.cancelConnection()
    if (rowMove) {
      if (!this.rowOf(rowMove.node, rowMove.row)) this.rowMove = null
      if (changed.has('nodes')) this.portsDirty = true
    }
    if (savedEdit && (changed.has('nodes') || changed.has('edges'))) {
      const label = this.editingEdge === null ? this.byId.get(this.editingId ?? '')?.label : this.edgeByKey(this.editingEdge)?.label
      if ((label ?? '') !== savedEdit.before) savedEdit.answered = true
    }
  }

  /** The user is drawing: a node or edge added or removed must not move the others. */
  protected override placeNodes(edited: Set<string> | null, nodesChanged: boolean) {
    if (!edited) return super.placeNodes(edited, nodesChanged)
    const wasCustom = this.custom
    this.pinCurrentLayout(edited)
    this.relayout()
    for (const [id, p] of this.positions) this.pinned[id] ??= { x: Math.round(p.x), y: Math.round(p.y) }
    this.editedLayout ||= nodesChanged || !wasCustom
    // Keep the user's pan and zoom: refitting would move the canvas under the pointer.
    this.viewTouched = true
  }

  override updated(changed: PropertyValues<this>) {
    if (changed.has('nodes')) this.followNodeChanges()
    if (this.editedLayout) {
      this.editedLayout = false
      this.save()
      this.emitLayout('edit')
    }
    super.updated(changed)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Render

  protected override renderLabel(node: FlowNode) {
    return node.id === this.editingId && !this.isCustom(node) ? this.labelEditor(node, false) : super.renderLabel(node)
  }

  /** A row dragged by its grip is drawn in the slot it would land in. */
  protected override orderRows(node: FlowNode, shown: FlowNodeRow[]): FlowNodeRow[] {
    const move = this.rowMove
    const moving = move?.pointer && move.node === node.id ? shown.find((row) => row.id === move.row) : undefined
    if (!move || !moving) return shown
    const rows = shown.filter((row) => row !== moving)
    rows.splice(Math.min(move.to, rows.length), 0, moving)
    return rows
  }

  protected override rowExtras(node: FlowNode, row: FlowNodeRow, shown: number) {
    const move = this.rowMove
    const classes = [
      this.connection?.targetPort === row.id && this.isConnectTarget(node.id) ? 'is-connect-target' : '',
      move?.node === node.id && move.row === row.id ? (move.pointer ? 'is-moving' : 'is-picked') : '',
    ]
    return {
      classes: classes.filter(Boolean).join(' '),
      start: shown > 1 ? html`<span class="row-grip" part="row-grip" title=${this.editorMsg.t('dragToReorder')} aria-hidden="true"></span>` : nothing,
    }
  }

  /** Whether the connection being made would be to node `id`. */
  private isConnectTarget(id: string) {
    const connection = this.connection
    return !!connection && connection.target === id && this.canConnect(connection.source, id, connection.sourcePort, connection.targetPort)
  }

  /** Whether the application draws node `node`: it has no label of ours to swap, so the editor covers its whole body. */
  private isCustom(node: FlowNode) {
    return !!this.renderNode || !!this.querySelector(`:scope > [slot="node:${CSS.escape(node.id)}"]`)
  }

  protected override nodeExtras(node: FlowNode) {
    const connection = this.connection
    const editing = node.id === this.editingId
    const classes = [connection?.source === node.id ? 'is-connect-source' : '', this.isConnectTarget(node.id) ? 'is-connect-target' : '']
    return {
      classes: classes.filter(Boolean).join(' '),
      role: editing ? 'group' : undefined,
      over: html`${editing && this.isCustom(node) ? this.labelEditor(node, true) : nothing} ${this.renderConnectors(node)}`,
    }
  }

  private renderConnectors(node: FlowNode) {
    const connection = this.connection
    const ports = this.ports.get(node.id)
    const title = this.editorMsg.t('dragToConnect')
    const connectSide = connection && !connection.keyboard && connection.target === node.id ? connection.targetSide : null
    if (!ports) {
      return FLOW_SIDES.map(
        (side) => html`<span class=${`connector connector--${side}${side === connectSide ? ' is-connect-side' : ''}`} data-side=${side} title=${title}></span>`,
      )
    }
    const connectPort = connectSide ? (connection?.targetPort ?? null) : null
    const activeRow = this.highlightPort?.node === node.id ? this.highlightPort.port : null
    const sourceRow = connection?.source === node.id ? (connection.sourcePort ?? null) : null
    // A node with rows is connected row to row: a pair of handles on each row, instead of one on each side.
    return [...ports].flatMap(([port, box]) =>
      (['left', 'right'] as const).map((side) => {
        const classes = [
          `connector connector--${side} connector--port`,
          port === activeRow || port === sourceRow ? 'is-row-active' : '',
          port === connectPort && side === connectSide ? 'is-connect-side' : '',
        ]
        return html`<span class=${classes.filter(Boolean).join(' ')} style=${rowTop(box)} data-side=${side} data-port=${port} title=${title}></span>`
      }),
    )
  }

  protected override edgeClasses(key: string) {
    return key === this.selectedEdge ? ' is-selected' : ''
  }

  protected override renderEdgeLabel(label: string, key: string, at: FlowPoint, classes: string) {
    if (key === this.editingEdge) return nothing
    return html`<span class=${classes} data-edge-key=${encodeURIComponent(key)} style=${`transform: translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`}
      >${label}</span
    >`
  }

  /** Under the edges, a wide transparent stroke along each, so a press does not need to hit a 1.5px line; over them, what is being drawn. */
  protected override renderEdges(port: { node: string; port: string } | null) {
    const lines = super.renderEdges(port)
    const edge = this.edgeByKey(this.editingEdge)
    const at = this.editingEdge === null ? undefined : this.paths.get(this.editingEdge)?.mid
    const draft = this.draftRoute()
    return html`<svg class="edge-hits" aria-hidden="true">
        ${[...this.paths].map(([key, { d }]) => svg`<path class="edge-hit" data-edge-key=${encodeURIComponent(key)} d=${d}></path>`)}
      </svg>
      ${lines}
      ${
        draft
          ? html`<svg class="edges" aria-hidden="true"><path class="edge edge--draft" d=${draft.d}></path></svg>
              <div class="edge-marks" aria-hidden="true">${this.arrow('mark--draft', draft.end, draft.angle)}</div>`
          : nothing
      }
      ${edge && at ? this.edgeLabelEditor(edge, at) : nothing} ${this.ghost ? this.renderGhost(this.ghost) : nothing}`
  }

  private renderGhost(at: FlowPoint) {
    const { width, height } = this.typicalSize()
    return html`<div class="ghost" aria-hidden="true" style=${`transform: translate(${at.x}px, ${at.y}px); width: ${width}px; height: ${height}px`}></div>`
  }

  protected override canvasExtras() {
    // With no node to focus, the empty canvas takes focus, so `N` and Enter can add the first one.
    const empty = !this.nodes.length
    return {
      classes: this.connection && !this.connection.keyboard ? 'is-connecting' : '',
      tabindex: empty ? 0 : this.selectedEdge !== null ? -1 : undefined,
      label: empty ? this.editorMsg.t('emptyFlow') : undefined,
    }
  }

  override render() {
    return html`${super.render()} ${this.nodes.length ? nothing : html`<span id="canvas-hint" class="visually-hidden">${this.editorMsg.t('emptyHint')}</span>`}
      <div class="visually-hidden" role="status">${this.announcement || nothing}</div>`
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Editing

  /**
   * Asks for a new node as `N` does: connected after the selected node, else beside the node that last had focus in the
   * flow (a toolbar button calling this has taken focus by then), else in the middle of the view, in a spot no node
   * covers. Fires `node-add`; once the application has added the node, it is selected and focused, and the view pans
   * to show it if it is out of sight.
   */
  addNode(): void {
    const selected = this.selected !== null && this.byId.has(this.selected) ? this.selected : null
    this.requestNodeNearby(selected ?? this.focusedNodeId() ?? this.lastFocusedNode(), selected !== null)
  }

  /**
   * Opens the inline label editor on node `id`, as a double-click would; for example on the node an application has
   * just added for `node-add`. Does nothing when there is no such node.
   */
  async editLabel(id: string): Promise<void> {
    if (!this.byId.has(id)) return
    // Open already: the typed text stays.
    if (id === this.editingId && this.editorInput) return this.focusEditor()
    this.saveEdit(false)
    this.hideCard(true)
    this.cancelConnection()
    this.focusId = id
    this.editingEdge = null
    this.editingText = this.currentLabel(id)
    this.savedEdit = null
    this.editTyped = false
    this.editSession++
    this.editingId = id
    await this.updateComplete
    this.focusEditor()
  }

  private focusEditor() {
    const input = this.editorInput
    input?.focus()
    input?.select()
  }

  /**
   * Opens the inline label editor on the edge from `source` to `target` (between rows `sourcePort` and `targetPort`,
   * for an edge between rows), as a double-click would; for example on the branch an application has just added to a
   * decision. Does nothing when there is no such edge.
   */
  async editEdgeLabel(source: string, target: string, sourcePort?: string, targetPort?: string): Promise<void> {
    await this.openEdgeEditor(edgeKey({ source, target, sourcePort, targetPort }))
  }

  /**
   * Saves the label being typed in the open inline editor, a node's or an edge's, as Enter does: `node-edit` or
   * `edge-edit` fires when it changed. `keepOpen` leaves the field open with the caret where it is, so a save shortcut
   * can save the diagram and let the user go on typing. Does nothing when no editor is open.
   */
  commitEdit({ keepOpen = false }: { keepOpen?: boolean } = {}): void {
    this.saveEdit(true, keepOpen)
  }

  private async openEdgeEditor(key: string) {
    const edge = this.edgeByKey(key)
    if (!edge || !this.positions.has(edge.source) || !this.positions.has(edge.target)) return
    if (key === this.editingEdge && this.editorInput) return this.focusEditor()
    this.saveEdit(false)
    this.hideCard(true)
    this.cancelConnection()
    this.editingId = null
    this.editingText = edge.label ?? ''
    this.savedEdit = null
    this.editTyped = false
    this.editSession++
    this.editingEdge = key
    await this.updateComplete
    this.focusEditor()
  }

  /** The edge under the event: its hit band or its label. */
  private edgeKeyFromEvent(event: Event): string | null {
    const part = (this.fromPart(event, 'edge-hit') ?? this.fromPart(event, 'edge-label')) as HTMLElement | SVGElement | null
    // Encoded: the zero bytes that join a key do not survive the HTML of a server.
    return part ? decodeURIComponent(part.dataset.edgeKey ?? '') : null
  }

  /** The topmost node under a point in canvas pixels. */
  private nodeAt(point: FlowPoint): string | null {
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const id = this.nodes[i].id
      const p = this.positions.get(id)
      const size = this.sizeOf(id)
      if (p && point.x >= p.x && point.x <= p.x + size.width && point.y >= p.y && point.y <= p.y + size.height) return id
    }
    return null
  }

  /**
   * Where a connection from `source` dragged to `point` would arrive: the node whose side handle is under the point
   * (handles reach past the node's box), else the topmost node under the point, by its side nearest the point. Ties
   * go to the incoming side of the direction. On a node with rows, the handles are those of its rows and the point
   * picks the row it is level with, by its left or right side; a connection from a row may end on another row of its
   * own node.
   */
  private dropTarget(point: FlowPoint, source: string, sourcePort?: string): { target: string | null; side: FlowSide | null; port?: string } {
    // The handle's visible radius plus the 6px of hit area round it (`.connector::before`).
    const reach = this.readPixels('--c2-flow__connector--size', 12) / 2 + 6
    const near = (handle: FlowPoint) => Math.hypot(point.x - handle.x, point.y - handle.y) <= reach
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const id = this.nodes[i].id
      const rect = this.rectOf(id)
      const ports = this.ports.get(id)
      if (!rect || (id === source && !(sourcePort && ports))) continue
      if (ports) {
        for (const [port, box] of ports) {
          if (id === source && port === sourcePort) continue
          for (const side of ['left', 'right'] as const) if (near(rowPoint(rect, side, box.top, box.height))) return { target: id, side, port }
        }
        continue
      }
      for (const side of FLOW_SIDES) if (near(sidePoint(rect, side))) return { target: id, side }
    }
    const target = this.nodeAt(point)
    const rect = target === null ? null : this.rectOf(target)
    if (target === null || !rect) return { target: null, side: null }
    const side: FlowSide = point.x < rect.x + rect.width / 2 ? 'left' : 'right'
    for (const [port, box] of this.ports.get(target) ?? []) {
      if (point.y >= rect.y + box.top && point.y <= rect.y + box.top + box.height) {
        return target === source && (!sourcePort || port === sourcePort) ? { target: null, side: null } : { target, side, port }
      }
    }
    const incoming = defaultSides(this.direction).target
    return { target, side: nearestSide(rect, point, [incoming, ...FLOW_SIDES.filter((side) => side !== incoming)]) }
  }

  /** A second press on the same thing, soon after and close to the first: a double click, or a double tap. */
  private isDoubleTap(target: string, event: PointerEvent) {
    const last = this.lastTap
    const tap = { target, time: event.timeStamp, x: event.clientX, y: event.clientY }
    const double =
      !!last && last.target === target && tap.time - last.time < DOUBLE_TAP_TIME && Math.hypot(tap.x - last.x, tap.y - last.y) < DOUBLE_TAP_DISTANCE
    this.lastTap = double ? null : tap
    return double
  }

  /** Stops showing a row being moved anywhere but in its own place. */
  private endRowMove() {
    if (!this.rowMove) return
    this.rowMove = null
    this.portsDirty = true
  }

  /**
   * Asks for row `row` of node `id` to go to slot `to` among the node's other shown rows (its folded rows keep their
   * place): fires `row-move` with its indices in `rows`. Returns whether it moved.
   */
  private moveRow(id: string, row: string, to: number) {
    const node = this.byId.get(id)
    if (!node) return false
    // Indices into the node's own `rows`, malformed entries included, since that is the array the application moves in.
    const raw = Array.isArray(node.rows) ? node.rows : []
    const moving = rowsOf(node).find((r) => r.id === row)
    const from = moving ? raw.indexOf(moving) : -1
    if (!moving || from < 0) return false
    const rest = raw.filter((r) => r !== moving)
    const others = this.visibleRows(node).shown.filter((r) => r !== moving)
    const slot = Math.max(0, Math.min(to, others.length))
    // Before the shown row now in that slot, or just after the last shown row.
    const index = slot < others.length ? rest.indexOf(others[slot]) : rest.indexOf(others[others.length - 1]) + 1
    if (index === from) return false
    this.dispatchEvent(new CustomEvent<FlowRowMoveDetail>('row-move', { detail: { id, row, from, to: index } }))
    return true
  }

  /** The slot of row `row` among the shown rows of node `id`, and how many there are. */
  private rowSlot(id: string, row: string) {
    const node = this.byId.get(id)
    const shown = node ? this.visibleRows(node).shown : []
    return { index: shown.findIndex((r) => r.id === row), total: shown.length }
  }

  /** `R` on a node with rows: picks its first row to move, until Enter or Escape. */
  private startRowKeyboard(id: string) {
    const node = this.byId.get(id)
    const shown = node ? this.visibleRows(node).shown : []
    if (!node || shown.length < 2) return false
    this.hideCard(true)
    const row = shown[0]
    this.rowMove = { node: id, row: row.id, to: 0, pointer: false }
    this.announce(this.editorMsg.t('rowMovePrompt', node.label, row.label, 1, shown.length))
    return true
  }

  private handleRowKey(event: KeyboardEvent, move: { node: string; row: string; to: number; pointer: boolean }) {
    const step = ({ ArrowDown: 1, ArrowUp: -1 } as Record<string, number>)[event.key]
    if (step) {
      event.preventDefault()
      const node = this.byId.get(move.node)
      const shown = node ? this.visibleRows(node).shown : []
      const { index } = this.rowSlot(move.node, move.row)
      if (event.altKey) {
        // Alt moves the row; the application reorders `rows`, and the row stays the one picked.
        if (this.moveRow(move.node, move.row, index + step)) {
          const at = Math.max(0, Math.min(shown.length - 1, index + step))
          this.announce(this.editorMsg.t('rowMoved', this.rowLabel(move.node, move.row), at + 1, shown.length))
        }
        return
      }
      const next = shown[Math.max(0, Math.min(shown.length - 1, index + step))]
      if (next && next.id !== move.row) {
        this.rowMove = { ...move, row: next.id }
        this.announce(this.editorMsg.t('rowPicked', next.label, shown.indexOf(next) + 1, shown.length))
      }
    } else if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.rowMove = null
      this.announce(this.editorMsg.t('rowMoveEnded'))
    }
  }

  private hasEdge(source: string, target: string, sourcePort?: string, targetPort?: string) {
    const key = edgeKey({ source, target, sourcePort, targetPort })
    return this.edges.some((edge) => edgeKey(edge) === key)
  }

  /**
   * Whether connecting `source` to `target` would make a new edge: no duplicate, and no self-loop except between two
   * different rows of one node (a table referencing itself).
   */
  private canConnect(source: string, target: string | null, sourcePort?: string, targetPort?: string): target is string {
    if (target === null || !this.byId.has(target)) return false
    if (target === source && !(sourcePort && targetPort && sourcePort !== targetPort)) return false
    return !this.hasEdge(source, target, sourcePort, targetPort)
  }

  private edgeByKey(key: string | null): FlowEdge | null {
    return key === null ? null : (this.edges.find((edge) => edgeKey(edge) === key) ?? null)
  }

  private announce(text: string) {
    this.announcement = text
  }

  /** The size a new node is expected to take: that of a measured node, or the estimate. */
  private typicalSize(): FlowSize {
    return this.sizes.values().next().value ?? ESTIMATED_SIZE
  }

  /** Top-left corner that centres a typical node on `point`. */
  private centred(point: FlowPoint): FlowPoint {
    const size = this.typicalSize()
    return { x: point.x - size.width / 2, y: point.y - size.height / 2 }
  }

  /** Top-left corner for a node dropped at `point` at the end of a connection: the middle of its side `side` on the point. */
  private sideAt(point: FlowPoint, side: FlowSide): FlowPoint {
    const size = this.typicalSize()
    const offset = sidePoint({ x: 0, y: 0, ...size }, side)
    return { x: point.x - offset.x, y: point.y - offset.y }
  }

  /** A spot near `start` that no node covers, for the nodes the keyboard asks for. */
  private freeSpot(start: FlowPoint): FlowPoint {
    const id = '\u0000new'
    const size = this.typicalSize()
    return avoidOverlap(id, start, [...this.positions.keys()], this.positions, (key) => (key === id ? size : this.sizeOf(key)), this.layoutOptions())
  }

  private requestNode(position: FlowPoint, source?: string, fromKeyboard = false, sides?: { source: FlowSide; target: FlowSide }, sourcePort?: string) {
    if (fromKeyboard) this.focusAdded = new Set(this.byId.keys())
    const detail: FlowNodeAddDetail = { position: { x: Math.round(position.x), y: Math.round(position.y) } }
    if (source !== undefined) detail.source = source
    if (source !== undefined && sides) {
      detail.sourceSide = sides.source
      detail.targetSide = sides.target
    }
    if (source !== undefined && sourcePort) detail.sourcePort = sourcePort
    this.dispatchEvent(new CustomEvent<FlowNodeAddDetail>('node-add', { detail }))
  }

  /**
   * The node that last had focus while focus is still in the flow: a toolbar button takes focus before its `click`
   * calls `addNode()`, and the node the user was on should still count.
   */
  private lastFocusedNode(): string | null {
    const id = this.lastFocusedId
    return id !== null && this.byId.has(id) ? id : null
  }

  /** The node that has focus, if focus is on one. */
  private focusedNodeId(): string | null {
    const active = (this.renderRoot as ShadowRoot).activeElement
    const id = active instanceof HTMLElement ? (active.closest<HTMLElement>('.node')?.dataset.nodeId ?? null) : null
    return id !== null && this.byId.has(id) ? id : null
  }

  /**
   * `N` and `addNode()`: a node next to `id`, connected after it when `connect` (the next rank along the layout's
   * axis), else beside it (the next spot across the axis); without `id`, one in the middle of the view. Always in a
   * spot no node covers.
   */
  private requestNodeNearby(id: string | null, connect: boolean) {
    const p = id !== null ? this.positions.get(id) : undefined
    if (id !== null && p) {
      const size = this.sizeOf(id)
      const { rankGap, nodeGap } = this.layoutOptions()
      const lr = this.direction === 'LR'
      const start = connect
        ? lr
          ? { x: p.x + size.width + rankGap, y: p.y }
          : { x: p.x, y: p.y + size.height + rankGap }
        : lr
          ? { x: p.x, y: p.y + size.height + nodeGap }
          : { x: p.x + size.width + nodeGap, y: p.y }
      this.requestNode(this.freeSpot(start), connect ? id : undefined, true)
      return
    }
    const stage = this.stage
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    this.requestNode(this.freeSpot(this.centred(this.toCanvas(rect.left + rect.width / 2, rect.top + rect.height / 2))), undefined, true)
  }

  /**
   * Starts dragging a new node onto the canvas from outside it, the way a design tool drags a shape from its toolbar:
   * call it from the `pointerdown` of a button in the `actions` slot. While the pointer is over the canvas a
   * placeholder follows it; releasing there fires `node-add` at that spot (moved aside if it would cover a node), and
   * the node is then selected and focused like one `addNode()` asked for. Released elsewhere (the toolbar included),
   * or Escape, cancels. A press that does not move, or comes back to the button, adds nothing here, so the same
   * button can call `addNode()` on `click`. On a touch screen,
   * give the button `touch-action: none` so the drag is not taken as a page scroll.
   */
  dragNewNode(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    this.endNewNodeDrag()
    this.newNodeDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false }
    // The press starts on the application's own button in the actions slot and ends over the canvas, so it is followed on
    // the window: capturing it on that button would retarget every move and the release away from the canvas.
    // modern-web-ignore: document-pointer-drag the drag starts on an app-owned button and drops on the canvas
    window.addEventListener('pointermove', this.handleNewNodeMove)
    window.addEventListener('pointerup', this.handleNewNodeUp)
    window.addEventListener('pointercancel', this.endNewNodeDrag)
    window.addEventListener('keydown', this.handleNewNodeKey, true)
  }

  /**
   * Canvas position of a new node centred on a viewport point, or null when the point is outside the canvas or over
   * the actions toolbar: a press that wanders a few pixels and is released back on the add button is that button's
   * click, not a drop under the toolbar as well. The toolbar is the visible panel (the slot's box), not the `.actions`
   * strip that positions it along the whole edge: canvas beside the panel still takes a drop.
   */
  private dropPoint(clientX: number, clientY: number): FlowPoint | null {
    const inside = (rect: DOMRect | undefined) => !!rect && clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
    if (!inside(this.stage?.getBoundingClientRect())) return null
    const actions = this.renderRoot.querySelector<HTMLElement>('.actions')
    const panel = actions?.querySelector('slot')
    if (actions && !actions.hidden && panel && inside(panel.getBoundingClientRect())) return null
    return this.centred(this.toCanvas(clientX, clientY))
  }

  private handleNewNodeMove = (event: PointerEvent) => {
    const drag = this.newNodeDrag
    if (!drag || event.pointerId !== drag.pointerId) return
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return
    drag.moved = true
    event.preventDefault()
    this.ghost = this.dropPoint(event.clientX, event.clientY)
  }

  private handleNewNodeUp = (event: PointerEvent) => {
    const drag = this.newNodeDrag
    if (!drag || event.pointerId !== drag.pointerId) return
    const point = drag.moved ? this.dropPoint(event.clientX, event.clientY) : null
    this.endNewNodeDrag()
    if (point) this.requestNode(this.freeSpot(point), undefined, true)
  }

  private handleNewNodeKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !this.newNodeDrag) return
    event.preventDefault()
    event.stopPropagation()
    this.endNewNodeDrag()
  }

  private endNewNodeDrag = () => {
    this.newNodeDrag = null
    this.ghost = null
    window.removeEventListener('pointermove', this.handleNewNodeMove)
    window.removeEventListener('pointerup', this.handleNewNodeUp)
    window.removeEventListener('pointercancel', this.endNewNodeDrag)
    window.removeEventListener('keydown', this.handleNewNodeKey, true)
  }

  /**
   * Ends a connection: an edge to its target, or a new connected node at its point when there is no target, placed
   * with the side facing the source (opposite the source side) on the point.
   */
  private finishConnection({ source, sourceSide, sourcePort, target, targetSide, targetPort, point }: Connection) {
    if (target === null) {
      const side = oppositeSide(sourceSide)
      if (point) this.requestNode(this.sideAt(point, side), source, false, { source: sourceSide, target: side }, sourcePort)
      return
    }
    if (!this.canConnect(source, target, sourcePort, targetPort)) return
    const detail: FlowEdgeAddDetail = { source, target, ...portsOf({ source, target, sourcePort, targetPort }) }
    // An end on a row faces the other end by itself, wherever the nodes later move: its side is left out, so an
    // application storing the detail does not pin it.
    if (!detail.sourcePort) detail.sourceSide = sourceSide
    if (!detail.targetPort) detail.targetSide = targetSide ?? defaultSides(this.direction).target
    this.dispatchEvent(new CustomEvent<FlowEdgeAddDetail>('edge-add', { detail }))
  }

  private cancelConnection() {
    this.connection = null
    this.connectDrag = null
  }

  /** The nodes a connection from `source` can go to, in reading order: along the layout's main axis, then across. */
  private connectionTargets(source: string) {
    const [main, cross] = this.direction === 'LR' ? (['x', 'y'] as const) : (['y', 'x'] as const)
    const at = (id: string) => this.positions.get(id) ?? { x: 0, y: 0 }
    return this.nodes
      .map((node) => node.id)
      .filter((id) => this.canConnect(source, id))
      .sort((a, b) => at(a)[main] - at(b)[main] || at(a)[cross] - at(b)[cross])
  }

  private startKeyboardConnection(source: string) {
    const targets = this.connectionTargets(source)
    if (!targets.length) {
      this.announce(this.editorMsg.t('alreadyConnected', this.labelOf(source)))
      return
    }
    this.hideCard(true)
    const main = this.direction === 'LR' ? 'x' : 'y'
    const from = this.positions.get(source)![main]
    const target = targets.find((id) => this.positions.get(id)![main] > from) ?? targets[0]
    const sides = defaultSides(this.direction)
    this.connection = { source, sourceSide: sides.source, point: null, target, targetSide: sides.target, keyboard: true }
    this.announce(this.editorMsg.t('connectPrompt', this.labelOf(source), this.labelOf(target)))
  }

  private handleConnectionKey(event: KeyboardEvent, connection: Connection) {
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Tab: event.shiftKey ? -1 : 1 } as Record<string, number>)[event.key]
    if (step) {
      event.preventDefault()
      const targets = this.connectionTargets(connection.source)
      if (!targets.length) return
      const index = targets.indexOf(connection.target ?? '')
      const next = index < 0 ? 0 : (index + step + targets.length) % targets.length
      this.connection = { ...connection, target: targets[next] }
      this.announce(this.editorMsg.t('connectTarget', this.labelOf(targets[next]), next + 1, targets.length))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      this.connection = null
      if (this.canConnect(connection.source, connection.target)) {
        this.finishConnection({ ...connection, point: null })
        this.announce(this.editorMsg.t('connected', this.labelOf(connection.source), this.labelOf(connection.target)))
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.cancelConnection()
      this.announce(this.editorMsg.t('connectionCancelled'))
    }
  }

  /** `position` of `total` when `E` steps through several edges of a node; `total` 0 otherwise. */
  private selectEdge(key: string, position = 0, total = 0) {
    const edge = this.edgeByKey(key)
    if (!edge) return
    this.select(null)
    this.selectedEdge = key
    this.hideCard(true)
    const [source, target] = [this.endLabel(edge.source, portId(edge.sourcePort)), this.endLabel(edge.target, portId(edge.targetPort))]
    this.announce(this.editorMsg.t('edgeSelected', source, target, edge.label?.trim() ?? '', position, total))
  }

  /** `E` on a node: selects its edges one after the other. */
  private stepEdges(id: string) {
    const keys = [...new Set(this.edges.filter((edge) => edge.source === id || edge.target === id).map((edge) => edgeKey(edge)))]
    if (!keys.length) {
      this.announce(this.editorMsg.t('noEdges', this.labelOf(id)))
      return
    }
    const index = (keys.indexOf(this.selectedEdge ?? '') + 1) % keys.length
    this.selectEdge(keys[index], index + 1, keys.length > 1 ? keys.length : 0)
  }

  private deleteNode(id: string, fromKeyboard = false) {
    if (fromKeyboard) {
      const index = this.nodes.findIndex((node) => node.id === id)
      const next = this.graph.predecessors.get(id)?.[0] ?? this.graph.successors.get(id)?.[0] ?? this.nodes[index + 1]?.id ?? this.nodes[index - 1]?.id ?? null
      this.refocus = { removed: id, next }
    }
    this.dispatchEvent(new CustomEvent<FlowNodeDeleteDetail>('node-delete', { detail: { id } }))
  }

  private deleteEdge(edge: FlowEdge) {
    this.dispatchEvent(new CustomEvent<FlowEdgeEventDetail>('edge-delete', { detail: { source: edge.source, target: edge.target, ...portsOf(edge) } }))
  }

  /** The application's label of node `id`, from `nodes`: `byId` is only read again at the next update. */
  private currentLabel(id: string): string {
    const nodes = Array.isArray(this.nodes) ? this.nodes : []
    return (nodes.find((node) => node.id === id) ?? this.byId.get(id))?.label ?? ''
  }

  /** The field of the open editor; null while it is not drawn yet, even if the field of the previous one still is. */
  private get editorInput(): HTMLInputElement | null {
    return this.renderRoot.querySelector<HTMLInputElement>(`.label-editor[data-session="${this.editSession}"]`)
  }

  /**
   * Whether the label in the open editor is an edit to report, given the application's label now; it is then
   * remembered as saved. An untouched field is not an edit, whatever the application did to the label meanwhile, except
   * to `retry` a save the application has not answered, as Enter closes the field; a save that keeps it open, such as an
   * autosave, does not repeat itself. After a save, any other label typed is an edit, even the application's own: that
   * one may only be the late answer to an earlier save.
   */
  private isNewLabel(label: string, current: string, retry: boolean): boolean {
    const saved = this.savedEdit
    const differs = label !== current.trim()
    const isNew = this.editTyped ? differs || (saved !== null && label !== saved.label) : differs && retry && saved !== null && !saved.answered
    this.editTyped = false
    if (isNew) this.savedEdit = { label, before: current, answered: false }
    return isNew
  }

  private saveEdgeEdit(refocus: boolean, keepOpen: boolean) {
    const key = this.editingEdge
    if (key === null) return
    const input = this.editorInput
    // Opened but not drawn yet: there is nothing typed to save.
    if (!input) return
    const label = input.value.trim()
    if (!keepOpen) this.editingEdge = null
    const edge = this.edgeByKey(key)
    if (edge && this.isNewLabel(label, edge.label ?? '', refocus && !keepOpen)) {
      this.dispatchEvent(new CustomEvent<FlowEdgeEditDetail>('edge-edit', { detail: { source: edge.source, target: edge.target, ...portsOf(edge), label } }))
    }
    if (refocus && !keepOpen) this.refocusAfterEdgeEdit()
  }

  /** Back to the node keyboard focus was on, or to the canvas. */
  private refocusAfterEdgeEdit() {
    if (this.focusId !== null && this.byId.has(this.focusId)) void this.focusNode(this.focusId)
    else void this.updateComplete.then(() => this.stage?.focus())
  }

  private saveEdit(refocus: boolean, keepOpen = false) {
    if (this.editingEdge !== null) return this.saveEdgeEdit(refocus, keepOpen)
    const id = this.editingId
    if (id === null) return
    const input = this.editorInput
    if (!input) return
    const label = input.value.trim()
    if (!keepOpen) this.editingId = null
    const node = this.byId.get(id)
    if (node && label && this.isNewLabel(label, this.currentLabel(id), refocus && !keepOpen)) {
      this.dispatchEvent(new CustomEvent<FlowNodeEditDetail>('node-edit', { detail: { id, label } }))
    }
    if (refocus && !keepOpen) void this.focusNode(id)
  }

  private handleEditorKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !isComposingKey(event)) {
      event.preventDefault()
      event.stopPropagation()
      this.saveEdit(true)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      if (this.editingEdge !== null) {
        this.editingEdge = null
        this.refocusAfterEdgeEdit()
        return
      }
      const id = this.editingId
      this.editingId = null
      if (id !== null) void this.focusNode(id)
    }
  }

  private handleEditorInput = (event: Event) => {
    this.editTyped = true
    // A node the application starts or stops drawing itself gets another field: it goes on with the same text.
    this.editingText = (event.target as HTMLInputElement).value
  }

  /** A field replaced by the one of another editor loses focus as it goes: the text it held is not that editor's. */
  private handleEditorBlur = (event: FocusEvent) => {
    if (event.target === this.editorInput) this.saveEdit(false)
  }

  /** The editing shortcuts. Returns whether the key was one of them. */
  private handleEditKey(event: KeyboardEvent, id: string | null): boolean {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      const edge = this.edgeByKey(this.selectedEdge)
      if (edge) this.deleteEdge(edge)
      else if (id !== null) this.deleteNode(id, true)
      else return false
      event.preventDefault()
      return true
    }
    if (this.selectedEdge !== null && this.edgeByKey(this.selectedEdge) && (event.key === 'F2' || (event.key === 'Enter' && !event.shiftKey))) {
      event.preventDefault()
      void this.openEdgeEditor(this.selectedEdge)
      return true
    }
    if (plainKey(event, 'n')) {
      event.preventDefault()
      this.requestNodeNearby(id, id !== null && id === this.selected)
      return true
    }
    if (id === null) {
      // The empty canvas, the only place that takes focus when there is no node.
      if (event.key !== 'Enter' || this.nodes.length) return false
      event.preventDefault()
      this.requestNodeNearby(null, false)
      return true
    }
    if (event.key === 'F2' || (event.key === 'Enter' && id === this.selected && !event.shiftKey)) {
      event.preventDefault()
      this.select(id)
      void this.editLabel(id)
      return true
    }
    if (plainKey(event, 'c')) {
      event.preventDefault()
      this.startKeyboardConnection(id)
      return true
    }
    if (plainKey(event, 'r') && this.startRowKeyboard(id)) {
      event.preventDefault()
      return true
    }
    if (plainKey(event, 'e')) {
      event.preventDefault()
      this.stepEdges(id)
      return true
    }
    return false
  }

  /**
   * Focus left the flow altogether, from a node or from the toolbar (which counts as inside): a later `addNode()` no
   * longer goes beside the node it was last on. A target in the shadow root is retargeted to the host here.
   */
  private handleHostFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null
    if (next && (next === this || this.contains(next) || this.renderRoot.contains(next))) return
    if (!next && this.pressOnChild) this.keepUntilFocusMoves()
    else this.lastFocusedId = null
  }

  /** Focus is back in the flow or its toolbar: a toolbar press that had sent it nowhere has nothing left to forget. */
  private handleHostFocusIn = () => {
    this.keepLastFocused?.abort()
    this.keepLastFocused = null
  }

  /**
   * Marks a press on the toolbar while the browser moves focus, its default action. `mousedown`, not `pointerdown`: on
   * a touch screen the browser moves focus at the compatibility `mousedown` that follows `pointerup`. Only a control in
   * the toolbar counts: not its padding or labels, the shadow canvas, slotted node bodies or cards.
   */
  private handleHostMouseDown = (event: MouseEvent) => {
    if (!this.pressesToolbarControl(event)) return
    this.pressOnChild = true
    setTimeout(() => (this.pressOnChild = false))
  }

  /**
   * Where the event's path enters the flow's own `actions` toolbar (the slotted child), or -1. The composed path, not
   * the target: a listener on the document, in an app whose own shadow root holds the flow, gets the app as target.
   */
  private toolbarIndex(event: Event): number {
    return event.composedPath().findIndex((node) => node instanceof Element && node.parentElement === this && node.slot === 'actions')
  }

  /** The press lands on a control of the toolbar (a button, which Safari does not focus), not on its padding or text. */
  private pressesToolbarControl(event: Event): boolean {
    const toolbar = this.toolbarIndex(event)
    if (toolbar < 0) return false
    const path = event.composedPath()
    // The slotted element is a control only as one itself: a focusable wrapper (`role="toolbar" tabindex="-1"`) is not.
    if ((path[toolbar] as Element).matches('button, a[href], input, select, textarea, summary, [role="button"]')) return true
    return path
      .slice(0, toolbar)
      .some((node) => node instanceof Element && node.matches('button, a[href], input, select, textarea, summary, [role="button"], [tabindex]'))
  }

  /**
   * Safari does not focus a clicked button: a press on a toolbar button blurs the node without focusing anything, and
   * the node should still count for what the button does, an `addNode()` in its `click` or after a menu it opens took
   * focus. It counts until focus goes somewhere else: into the page outside the flow, to a press anywhere but the
   * toolbar, or away with the window. Focus back in the flow or the toolbar keeps it (`handleHostFocusIn`).
   */
  private keepUntilFocusMoves() {
    this.keepLastFocused?.abort()
    const keep = (this.keepLastFocused = new AbortController())
    const forget = () => {
      keep.abort()
      if (this.keepLastFocused !== keep) return
      this.keepLastFocused = null
      this.lastFocusedId = null
    }
    const options = { capture: true, signal: keep.signal }
    // Through the composed path: the document hears an event from a shadow root retargeted to its host.
    this.ownerDocument.addEventListener('focusin', (event) => !event.composedPath().includes(this) && forget(), options)
    this.ownerDocument.addEventListener('mousedown', (event) => this.toolbarIndex(event) < 0 && forget(), options)
    // Not captured: a capturing listener on the window would also hear every element's `blur`.
    this.ownerDocument.defaultView?.addEventListener('blur', forget, { signal: keep.signal })
  }

  /** Pins every node at the position it is drawn at, except those whose `position` was just applied. */
  private pinCurrentLayout(applied: Set<string>) {
    const pinned: FlowLayout = {}
    for (const node of this.nodes) {
      const p = applied.has(node.id) ? this.pinned[node.id] : (this.positions.get(node.id) ?? this.pinned[node.id])
      if (p) pinned[node.id] = { x: Math.round(p.x), y: Math.round(p.y) }
    }
    this.pinned = pinned
    this.custom = true
  }

  /** After the application answered an edit: focus the node the keyboard added, or a neighbour of the one it deleted. */
  private followNodeChanges() {
    const added = this.focusAdded
    const refocus = this.refocus
    this.focusAdded = null
    this.refocus = null
    if (added) {
      const fresh = this.nodes.filter((node) => !added.has(node.id))
      if (fresh.length === 1) {
        this.select(fresh[0].id)
        this.reveal(fresh[0].id)
        void this.focusNode(fresh[0].id)
      }
    }
    if (refocus && !this.byId.has(refocus.removed)) {
      const next = refocus.next !== null && this.byId.has(refocus.next) ? refocus.next : (this.nodes[0]?.id ?? null)
      if (next !== null) void this.focusNode(next)
      else void this.updateComplete.then(() => this.stage?.focus())
    }
  }

  private labelEditor(node: FlowNode, overlay: boolean) {
    return keyed(
      this.editSession,
      html`<input
        class=${overlay ? 'label-editor label-editor--overlay' : 'label-editor'}
        .value=${this.editingText}
        aria-label=${this.editorMsg.t('renameNode', node.label)}
        autocomplete="off"
        enterkeyhint="done"
        data-session=${this.editSession}
        @keydown=${this.handleEditorKeydown}
        @input=${this.handleEditorInput}
        @blur=${this.handleEditorBlur}
      />`,
    )
  }

  private edgeLabelEditor(edge: FlowEdge, mid: FlowPoint) {
    return keyed(
      this.editSession,
      html`<input
        class="label-editor label-editor--edge"
        style=${`transform: translate(${mid.x}px, ${mid.y}px) translate(-50%, -50%)`}
        .value=${this.editingText}
        aria-label=${this.editorMsg.t('edgeLabelField', this.endLabel(edge.source, portId(edge.sourcePort)), this.endLabel(edge.target, portId(edge.targetPort)))}
        autocomplete="off"
        enterkeyhint="done"
        data-session=${this.editSession}
        @keydown=${this.handleEditorKeydown}
        @input=${this.handleEditorInput}
        @blur=${this.handleEditorBlur}
      />`,
    )
  }

  /**
   * The route of the edge following the pointer, or pointing at the keyboard's candidate, while a connection is made.
   * It leaves by the connection's side; over no target, it ends on the pointer, arriving as an edge from the default
   * side does (along the axis) or, from any other side, through the side of the pointer facing back to the source.
   */
  private draftRoute() {
    const connection = this.connection
    const rects = connection ? this.nodeRects() : undefined
    const a = connection && rects?.get(connection.source)
    if (!connection || !a) return null
    const target = this.canConnect(connection.source, connection.target, connection.sourcePort, connection.targetPort) ? connection.target : null
    const b = target === null ? undefined : rects?.get(target)
    const defaults = defaultSides(this.direction)
    // Out of the row it was dragged from, and into the row under the pointer.
    const anchors: EdgeAnchors = { nodes: rects }
    const sp = connection.sourcePort ? this.ports.get(connection.source)?.get(connection.sourcePort) : undefined
    if (sp && (connection.sourceSide === 'left' || connection.sourceSide === 'right')) anchors.start = rowPoint(a, connection.sourceSide, sp.top, sp.height)
    if (anchors.start) {
      anchors.obstacles = [...rects!].filter(([id]) => id !== connection.source && id !== target).map(([, rect]) => rect)
    }
    if (b && target !== null) {
      const side = connection.targetSide ?? defaults.target
      const tp = connection.targetPort ? this.ports.get(target)?.get(connection.targetPort) : undefined
      if (tp && (side === 'left' || side === 'right')) anchors.end = rowPoint(b, side, tp.top, tp.height)
      return routeBetween(a, b, this.direction, this.edgeType, false, connection.sourceSide, side, anchors)
    }
    const point = connection.point
    if (!point) return null
    const end = { ...point, width: 0, height: 0 }
    if (connection.sourceSide === defaults.source && !anchors.start) return routeBetween(a, end, this.direction, this.edgeType, false)
    const start = anchors.start ?? sidePoint(a, connection.sourceSide)
    const [dx, dy] = [start.x - point.x, start.y - point.y]
    const facing: FlowSide = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'top' : 'bottom'
    return routeBetween(a, end, this.direction, this.edgeType, false, connection.sourceSide, facing, anchors)
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-flow-editor': FlowEditor
  }
}
