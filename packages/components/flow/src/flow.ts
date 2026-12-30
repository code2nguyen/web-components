import { LitElement, html, nothing, svg, unsafeCSS, isServer, type CSSResultGroup, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { repeat } from 'lit/directives/repeat.js'
import { styleMap } from 'lit/directives/style-map.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { provideContextMenuData } from '@c2n/core/context-menu-helper.js'
import { SlotPresenceController } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { ariaKeyShortcuts, isApplePlatform, matchesStroke, parseShortcut } from '@c2n/core/shortcut-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type { ContextMenuContext, ContextMenuSelectEventDetail } from '@c2n/context-menu'
import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom'
import {
  buildGraph,
  groupRects,
  groupTree,
  layoutGraph,
  layoutGroups,
  mergeLayout,
  type Graph,
  type GroupSpace,
  type GroupTree,
  type LayoutOptions,
} from './flow-layout.js'
import { defaultSides, facingSides, routeBetween, spreadLabel, rowPoint, type EdgeAnchors, type EdgeRoute, type Rect } from './flow-geometry.js'
import { ESTIMATED_SIZE, DRAG_THRESHOLD, edgeKey, isSide, pairKey, portId, rowTop, rowsOf, type PortBox } from './flow-parts.js'
import { FlowPlayback } from './flow-playback.js'
import { FlowFlight, chipOf, rateOf, trafficGap, type FlowChip } from './flow-flight.js'
import { MENU_ICONS, STATUS_ICONS } from './flow-icons.js'
import { flowMessages } from './messages.js'
import type {
  FlowActionsPlacement,
  FlowContextMenuRenderer,
  FlowDirection,
  FlowEdge,
  FlowEdgeMarker,
  FlowEdgeType,
  FlowLayout,
  FlowLayoutChangeDetail,
  FlowLayoutChangeReason,
  FlowMenuSelectDetail,
  FlowMessage,
  FlowMessageClickDetail,
  FlowMessageEventDetail,
  FlowMessageRenderer,
  FlowNode,
  FlowNodeEventDetail,
  FlowNodeRow,
  FlowNodeShape,
  FlowPoint,
  FlowRenderContext,
  FlowRenderer,
  FlowGroup,
  FlowPlaybackChangeDetail,
  FlowPlaybackReason,
  FlowPlaybackState,
  FlowRecordedMessage,
  FlowRowsToggleDetail,
  FlowSelectionChangeDetail,
  FlowSide,
  FlowSize,
  FlowStatus,
} from './flow-types.js'
import styles from './flow.scss?inline'

import '@c2n/context-menu'
import '@c2n/kbd'

export type * from './flow-types.js'
export { buildGraph, layoutGraph, mergeLayout } from './flow-layout.js'
export { edgePath } from './flow-geometry.js'

/** Events fired by {@link Flow}, keyed for `addEventListener`. */
export interface FlowEventMap {
  'node-click': CustomEvent<FlowNodeEventDetail>
  'selection-change': CustomEvent<FlowSelectionChangeDetail>
  'layout-change': CustomEvent<FlowLayoutChangeDetail>
  'flow-menu-select': CustomEvent<FlowMenuSelectDetail>
  'rows-toggle': CustomEvent<FlowRowsToggleDetail>
  'message-arrive': CustomEvent<FlowMessageEventDetail>
  'message-click': CustomEvent<FlowMessageClickDetail>
  'playback-change': CustomEvent<FlowPlaybackChangeDetail>
}

export interface Flow {
  addEventListener: TypedAddEventListener<Flow, FlowEventMap>
  removeEventListener: TypedRemoveEventListener<Flow, FlowEventMap>
}

interface StoredLayout {
  v: 1
  direction?: FlowDirection
  positions?: FlowLayout | null
  /** Nodes whose rows past the limit are shown. */
  expanded?: string[]
}

/** The card key of a node's "+ N more" row, which lists the rows it folds. Not a row id: it carries no edges. */
const MORE_ROWS = '\u0000more'

const STORAGE_VERSION = 1
const MIN_ZOOM = 0.25
const DEFAULT_FIT_MIN_ZOOM = MIN_ZOOM
const MAX_ZOOM = 2
const ZOOM_STEP = 1.2
const FIT_PADDING = 24
const NUDGE = 8
const NUDGE_LARGE = 24
const TWEEN_DURATION = 320

const SHAPES = new Set<FlowNodeShape>(['rect', 'pill', 'diamond', 'circle', 'note', 'slanted', 'database', 'queue', 'cloud'])
/** A colour from the data, unless it would end its declaration and start another one. */
const colourOf = (value: unknown) => (typeof value === 'string' && value && !/[;{}]/.test(value) ? value : undefined)
const LINES = new Set<unknown>(['solid', 'dashed', 'dotted'])

/**
 * The outlines CSS cannot draw with a border, in a 100×100 box stretched over the node; the stroke keeps its width
 * however the box is stretched. A pill, a note, a database and a queue are the node's own border.
 */
const OUTLINES: Partial<Record<FlowNodeShape, unknown>> = {
  diamond: svg`<polygon points="50,0.5 99.5,50 50,99.5 0.5,50" vector-effect="non-scaling-stroke"></polygon>`,
  circle: svg`<ellipse cx="50" cy="50" rx="49.5" ry="49.5" vector-effect="non-scaling-stroke"></ellipse>`,
  // Its sides lean out past the box at the corners, so their middles, where the edges arrive, are the box's sides.
  slanted: svg`<polygon points="5,0.5 105,0.5 95,99.5 -5,99.5" vector-effect="non-scaling-stroke"></polygon>`,
  cloud: svg`<path d="M21 99.5C8 99.5 .5 80 .5 56C.5 42 7 31 18 30C22 12 35 .5 50 .5C64 .5 75 9 80 25C92 24 99.5 38 99.5 55C99.5 80 92 99.5 79 99.5Z" vector-effect="non-scaling-stroke"></path>`,
}
const ACTIONS_PLACEMENTS: readonly FlowActionsPlacement[] = ['top', 'right', 'bottom', 'left']

/** The zoom shortcuts every canvas app uses: ⌘ on Apple platforms, Ctrl elsewhere. `=` is the unshifted `+` key. */
const ZOOM_IN_KEYS = 'mod+plus, mod+='
const ZOOM_OUT_KEYS = 'mod+minus'
const FIT_KEYS = 'mod+0'

function matchesKeys(keys: string, event: KeyboardEvent) {
  return parseShortcut(keys).some(({ strokes }) => strokes.length === 1 && matchesStroke(strokes[0], event))
}

type EdgeState = 'idle' | 'done' | 'active' | 'failed' | 'blocked'

const finished = (status: FlowStatus) => status === 'success' || status === 'warning'

function edgeState(source: FlowStatus, target: FlowStatus): EdgeState {
  if (source === 'error') return 'failed'
  if (source === 'skipped' || target === 'skipped') return 'blocked'
  if (finished(source)) return target === 'running' || target === 'current' ? 'active' : 'done'
  return 'idle'
}

function detailRows(details: FlowNode['details']): [string, string][] {
  if (!details) return []
  return Array.isArray(details) ? details : Object.entries(details)
}

/** See `edgeEnds()`. */
type NodeEnds = Map<string, Map<string, { in: boolean; out: boolean }>>

const statusOf = (node: FlowNode): FlowStatus => (node.status && node.status in STATUS_ICONS ? node.status : 'pending')

/** The message a screen reader reads for each status, since the marker is a glyph. */
const STATUS_MESSAGES = {
  pending: 'statusPending',
  current: 'statusCurrent',
  running: 'statusRunning',
  success: 'statusSuccess',
  error: 'statusError',
  warning: 'statusWarning',
  skipped: 'statusSkipped',
} as const satisfies Record<FlowStatus, string>

const MARKERS = new Set<FlowEdgeMarker>(['arrow', 'none', 'one', 'zero-one', 'many', 'one-many', 'zero-many'])

/**
 * The crow's-foot ends, drawn in a 20×12 box whose right edge touches the node: the crow's foot spreads to the full
 * height there, bars stand across the line, and a circle (filled with the canvas) sits further out.
 */
const MARKER_PATHS: Partial<Record<FlowEdgeMarker, unknown>> = {
  one: svg`<path d="M-4 -5V5M-8 -5V5"></path>`,
  'zero-one': svg`<path d="M-4 -5V5"></path><circle class="marker-ring" cx="-11" cy="0" r="3"></circle>`,
  many: svg`<path d="M-12 0L0 -6M-12 0L0 6"></path>`,
  'one-many': svg`<path d="M-12 0L0 -6M-12 0L0 6M-15 -5V5"></path>`,
  'zero-many': svg`<path d="M-12 0L0 -6M-12 0L0 6"></path><circle class="marker-ring" cx="-16" cy="0" r="3"></circle>`,
}

const markerOf = (value: unknown, fallback: FlowEdgeMarker): FlowEdgeMarker => (MARKERS.has(value as FlowEdgeMarker) ? (value as FlowEdgeMarker) : fallback)

/** The geometry of an edge's two ends: the nodes it joins, the sides it uses and, for rows, where on those sides. */
interface EdgeEnds {
  a: Rect
  b: Rect
  sides: { source: FlowSide; target: FlowSide }
  anchors: EdgeAnchors
  /** Whether either end is on a row. */
  ported: boolean
}

/**
 * A pipeline or dependency graph drawn as nodes and smooth edges on a pannable, zoomable canvas, in the spirit of
 * React Flow: the graph comes from the `nodes` and `edges` properties, each node carries a {@link FlowStatus}, and
 * edges take their style from the statuses at both ends (an edge into a running step animates, one out of a failed
 * step turns red, one touching a skipped step is dotted). Every edge ends in an arrowhead at its target, in the edge's
 * own colour; `--c2-flow__arrow--display: none` turns them off. An edge with a `label` shows it halfway along, as a
 * small pill (the "yes" and "no" of a decision), and screen readers hear it with the relations of both nodes.
 *
 * **Status marker.** The default node body starts with a marker for its status. A plain diagram, where the status
 * means nothing, hides it with `--c2-flow__marker--display: none`; the label then starts flush with the padding.
 *
 * **Sides.** An edge leaves its source by the outgoing side of the `direction` and arrives by the incoming side,
 * unless it names a `sourceSide` or `targetSide` (`top`, `right`, `bottom`, `left`): it then runs from the middle of
 * that side, leaving and arriving perpendicular to it, in either edge type. The dots where edges meet a node sit on
 * the sides they use. The auto layout does not read the sides. An edge between the default sides goes round the nodes
 * in between, such as those of a step it skips, where there is a way.
 *
 * **Layout.** Nodes are placed by a built-in layered layout: one column (`direction="LR"`) or row (`"TB"`) per
 * dependency depth, siblings ordered to reduce crossings. Cycles are allowed; the edges that close them are routed
 * round the outside of the nodes. Dragging a node (or Alt+arrow on a focused one) switches the flow to a custom
 * layout, saved in `localStorage` under `storage-key` and restored on the next visit. When the graph has changed
 * since, the saved layout is merged: kept nodes stay where they were, new nodes are placed relative to their
 * already-placed neighbours, removed ones are dropped. **Auto layout** in the context menu, or `resetLayout()`,
 * goes back to the computed layout.
 *
 * **Context menu.** Right-click, long-press, or Shift+F10 / the context-menu key on the canvas opens a
 * `c2-context-menu` with the view controls: zoom in, zoom out, fit view, layout direction, auto layout and lock
 * layout. A node has no menu of its own until `renderContextMenu` returns rows for it; the canvas rows never open on
 * a node. `renderContextMenu` replaces or extends the canvas rows; rows it adds fire `flow-menu-select`, except
 * `value="flow:details"`, which selects the node and fires `node-click`.
 *
 * **Hover card.** Hovering or focusing a node opens a card next to it after `open-delay` milliseconds, with its
 * status, description and `details`. The pointer can move into the card, so it can hold links and buttons.
 * `renderCard`, or a `card:<id>` slot, replaces its content; `no-card` turns it off.
 *
 * **Shapes and colours.** A node's `shape` draws it as a pill, a diamond, a circle, a folded note, a slanted
 * box, a database, a queue or a cloud instead of a rounded rectangle; `background` and `color` paint that one node, and `icon` puts an icon before its
 * label. Edges still meet the middle of a side, which is where each shape's outline is.
 *
 * **Groups (architecture diagrams).** `groups` draws a labelled frame round the nodes that name it as their `group`: a
 * network, a cluster, a team. Groups nest. The auto layout keeps the nodes of a group together, and a frame follows its
 * nodes when the user moves them. Screen readers hear the groups with each node ("In Services, in Cloud."). A group
 * without nodes is not drawn. `line` draws an edge `dashed` or `dotted`, such as an asynchronous call.
 *
 * **Custom nodes.** `renderNode` returns the body of each node (a Lit template, a DOM node or a string), or a
 * framework renders it into the `node:<id>` slot. Handles, dragging, edges and the card still come from the flow.
 *
 * **Rows and ports (schema diagrams).** A node's `rows` are drawn as a list under its label (a table's columns, with
 * the column type as `meta` and a key icon as `icon`), and each row is a port: an edge with `sourcePort` or
 * `targetPort` leaves or arrives at that row, on its left or right side, whichever faces the other end unless the
 * edge names one. Several edges may join the same two nodes through different rows, and a node may be joined to
 * itself between two of its rows. A custom body marks its own ports with `data-flow-port="<id>"`. Hovering a row
 * highlights its edges and the rows at their far ends; a row with `details` opens its own hover card. Screen readers
 * hear the rows and the rows each edge joins ("After customers.id through customer_id."). Past `row-limit` (or a
 * node's `rowLimit`) the other rows fold into a "+ N more" row, whose card lists them: a click on it, Shift+Enter on
 * the node or its context menu shows them all (`rows-toggle`). Rows an edge meets always show. `sourceMarker` and
 * `targetMarker` draw an end as an `arrow` (the target's default), `none` (the source's) or a crow's-foot cardinality:
 * `one`, `zero-one`, `many`, `one-many`, `zero-many`. With `edge-type="step"`, `direction="LR"`,
 * `--c2-flow__marker--display: none` and a monospace `--c2-flow__row--font-family`, a flow is an entity-relationship
 * diagram.
 *
 * **Keyboard.** One node is in the tab order; arrow keys follow the edges (forward to the next step, back to the
 * previous one, across to a sibling of the same rank), Enter selects, Alt+arrow moves the node (8px, 24px with
 * Shift), Ctrl/⌘ + `+` and Ctrl/⌘ + `-` zoom and Ctrl/⌘ + `0` fits the view, while focus is in the flow (the
 * browser's page zoom keeps those keys everywhere else). Ctrl/⌘ + wheel zooms; a plain wheel keeps scrolling the page.
 *
 * **Editing.** To let the user draw the graph (add, rename, connect and delete nodes, label edges, reorder rows), use
 * `c2-flow-editor`, which extends this element.
 *
 * **Actions.** Buttons slotted into `actions` sit in a toolbar over the canvas, at the top by default;
 * `actions-placement` moves it to the `right`, `bottom` or `left` edge, where it stacks vertically. Wire them to the
 * public methods: `resetLayout()` goes back to the auto layout, `fitView()`, `zoomIn()` and `zoomOut()` move the view.
 * The toolbar's look and its alignment along the edge are CSS variables.
 *
 * **Movement.** `send()` makes a message travel along the edge between two nodes as a beam of light, backwards when the
 * only edge runs the other way (the response to a request). Its `kind` (`event`, `request`, `response`, `error`) gives
 * it a colour, its `label` shows at the middle of the edge while it passes, and the promise resolves when it arrives
 * (`message-arrive`), so awaiting one `send()` after another walks a message through a system. Messages alike sent at
 * the same moment share one beam with a count. A press on the edge or the label fires
 * `message-click` with its messages. `renderMessage` draws the label. For steady traffic, an edge's `rate` draws a stream of short beams, denser
 * the higher the rate. With reduced motion a message lights its whole edge instead of travelling, and the stream stands
 * still. Messages are not read out, nor reachable by keyboard, since they pass: list the ones that matter next to the
 * flow (`c2-log-viewer`, `c2-timeline`).
 *
 * **Playback.** `recording` is a run to replay: messages with the time each leaves (`at`) and a `note` about it. The flow
 * plays it like a media element: `play()`, `pause()`, `seek(time)`, `playbackRate`, and `playback` for where it stands,
 * with `playback-change` at every step. The nodes the run touches take their state from it (waiting, holding a
 * message, done, failed) in place of their own `status`. `follow` keeps the message in view on a large canvas.
 * `c2-flow-player` is the control bar.
 *
 * @tag c2-flow
 *
 * @slot node:{id} - Body of the node whose `id` is `{id}`, e.g. `slot="node:build"`. Replaces `renderNode` and the default body for that node.
 * @slot card:{id} - Content of the hover card of node `{id}`. Replaces `renderCard` and the default card for that node.
 * @slot actions - Buttons drawn over the canvas, along the edge `actions-placement` names, e.g. auto layout (`resetLayout()`) or fit view (`fitView()`). They form a toolbar: the arrow keys move between them.
 *
 * @event {CustomEvent<FlowNodeEventDetail>} node-click - A node was clicked, activated with Enter or Space, or chosen with a `flow:details` context-menu row. Does not bubble.
 * @event {CustomEvent<FlowSelectionChangeDetail>} selection-change - The selected node changed through the user. `detail.selected` is its id, or `null`. Does not bubble.
 * @event {CustomEvent<FlowLayoutChangeDetail>} layout-change - The user moved a node, switched direction or went back to auto layout, or `setLayout()` was called. Does not bubble.
 * @event {CustomEvent<FlowMenuSelectDetail>} flow-menu-select - A context-menu row added by `renderContextMenu` was activated, with the node it was opened on. Does not bubble.
 * @event {CustomEvent<FlowRowsToggleDetail>} rows-toggle - The user showed or folded the rows of node `detail.id` past the `row-limit` (the "+ N more" row, Shift+Enter or the context menu). Does not bubble.
 * @event {CustomEvent<FlowMessageEventDetail>} message-arrive - A message given to `send()`, or one of the `recording` being played, reached its target (not when `seek()` jumps past it). `detail.message` is the object that was sent. Does not bubble.
 * @event {CustomEvent<FlowMessageClickDetail>} message-click - A passing message was pressed, on its edge or its label: `detail.message`, and `detail.messages` for a beam that carries several. Does not bubble.
 * @event {CustomEvent<FlowPlaybackChangeDetail>} playback-change - The playback of the `recording` started, stopped, moved, changed speed, ended, or a message left or arrived (`detail.reason`). `detail` also holds the state of `playback`. Does not bubble.
 *
 * @csspart message - What shows halfway along the edge while a message passes: its label and count, or what `renderMessage` returns.
 * @csspart actions - The toolbar around the `actions` slot.
 * @csspart menu-icon - The icon before a row of the built-in context menu. Hide them with `::part(menu-icon) { display: none }`: the rows keep no space for them.
 * @csspart card-marker - The status marker at the head of the default hover card. Hide it with `::part(card-marker) { display: none }`.
 *
 * @internalcomponent c2-context-menu
 * @internalcomponent c2-kbd
 *
 * @cssproperty {pixel} [--c2-flow--height=480px] - Height of the canvas.
 * @cssproperty {justify-content} [--c2-flow__actions--align=flex-start] - Where the actions toolbar sits along its edge: `flex-start`, `center` or `flex-end`.
 * @cssproperty {pixel} [--c2-flow__actions--offset=12px] - Distance between the actions toolbar and the edge of the canvas.
 * @cssproperty {pixel} [--c2-flow__actions--gap=4px] - Space between two action buttons.
 * @cssproperty {padding} [--c2-flow__actions--padding=4px]
 * @cssproperty {color} [--c2-flow__actions--background-color=#ffffff]
 * @cssproperty {border} [--c2-flow__actions--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-flow__actions--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-flow__actions--box-shadow=0 1px 2px rgba(24, 24, 27, 0.06)]
 * @cssproperty {color} [--c2-flow--background-color=#fafafa] - Canvas background.
 * @cssproperty {border} [--c2-flow--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-flow--border-radius=8px]
 * @cssproperty {font-family} --c2-flow--font-family
 * @cssproperty {color} [--c2-flow__dot--color=#ebebed] - Colour of the canvas dot grid.
 * @cssproperty {pixel} [--c2-flow__dot--size=1px] - Radius of one grid dot.
 * @cssproperty {pixel} [--c2-flow__dot--gap=20px] - Spacing of the dot grid at 100% zoom; it scales with the zoom, within the two bounds below.
 * @cssproperty {pixel} [--c2-flow__dot--min-gap=14px] - Smallest dot spacing, reached when zoomed out.
 * @cssproperty {pixel} [--c2-flow__dot--max-gap=32px] - Largest dot spacing, reached when zoomed in.
 * @cssproperty {pixel} [--c2-flow__rank--gap=72px] - Space between two ranks of the auto layout.
 * @cssproperty {pixel} [--c2-flow__node--gap=20px] - Space between two nodes of the same rank.
 * @cssproperty {pixel} [--c2-flow__node--width=200px]
 * @cssproperty {padding} [--c2-flow__node--padding-top=10px]
 * @cssproperty {padding} [--c2-flow__node--padding-right=12px]
 * @cssproperty {padding} [--c2-flow__node--padding-bottom=10px]
 * @cssproperty {padding} [--c2-flow__node--padding-left=12px]
 * @cssproperty {color} [--c2-flow__node--background-color=#ffffff]
 * @cssproperty {color} [--c2-flow__node--color=#18181b]
 * @cssproperty {border} [--c2-flow__node--border=1px solid #bcbcc6]
 * @cssproperty {border-radius} [--c2-flow__node--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-flow__node--box-shadow=0 1px 2px rgba(24, 24, 27, 0.06)]
 * @cssproperty {cursor} [--c2-flow__node--cursor=default] - Pointer over a node that can be moved, its label and rows included; `grab` shows the hand there. In a `c2-flow-editor` a row's grip shows `grab`; a node being dragged shows `grabbing`, a node of a `locked` flow `pointer`.
 * @cssproperty {color} [--c2-flow__node__hover--border-color=#a1a1aa]
 * @cssproperty {color} [--c2-flow__node__selected--border-color=rgb(2, 101, 220)]
 * @cssproperty {box-shadow} [--c2-flow__node__selected--box-shadow=0 0 0 3px rgba(2, 101, 220, 0.2)]
 * @cssproperty {outline} [--c2-flow__node__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {box-shadow} [--c2-flow__node__dragging--box-shadow=0 10px 28px rgba(24, 24, 27, 0.14)] - Shadow of a node while it is dragged.
 * @cssproperty {number} [--c2-flow__node__skipped--opacity=0.6] - Opacity of the body of a skipped node.
 * @cssproperty {font-size} [--c2-flow__label--font-size=14px]
 * @cssproperty {font-weight} [--c2-flow__label--font-weight=500]
 * @cssproperty {font-size} [--c2-flow__description--font-size=12px] - Size of the description and the meta value.
 * @cssproperty {color} [--c2-flow__description--color=#71717a]
 * @cssproperty {pixel} [--c2-flow__handle--size=7px] - Diameter of the dots on the sides of a node that edges leave or arrive by.
 * @cssproperty {color} [--c2-flow__handle--background-color=#ffffff]
 * @cssproperty {color} [--c2-flow__handle--border-color=#a1a1aa]
 * @cssproperty {color} [--c2-flow__edge--color=#d4d4d8] - Edge between steps that have not run yet.
 * @cssproperty {pixel} [--c2-flow__edge--width=1.5px]
 * @cssproperty {color} [--c2-flow__edge__done--color=#a1a1aa] - Edge out of a finished step.
 * @cssproperty {color} [--c2-flow__edge__active--color=rgb(2, 101, 220)] - Animated edge into a running or waiting step.
 * @cssproperty {color} [--c2-flow__edge__failed--color=#dc2626] - Edge out of a failed step.
 * @cssproperty {pixel} [--c2-flow__edge__highlighted--width=2.5px] - Edges of the hovered or selected node.
 * @cssproperty {time} [--c2-flow__edge--animation-duration=600ms] - One cycle of the active edge's dash animation.
 * @cssproperty {color} [--c2-flow__traffic--color=rgb(2, 101, 220)] - Stream of light along an edge with a `rate`.
 * @cssproperty {pixel} [--c2-flow__traffic--width=2.5px] - Thickness of that stream.
 * @cssproperty {pixel} [--c2-flow__traffic--length=28px] - Length of each beam of the stream, its tail included; at most 80% of the distance between two beams, 44px on the busiest edge.
 * @cssproperty {time} [--c2-flow__traffic--animation-duration=1.5s] - Time the stream takes to cover 100 canvas pixels.
 * @cssproperty {pixel} [--c2-flow__beam--width=2.5px] - Thickness of the light of a message.
 * @cssproperty {number} [--c2-flow__beam--length=45] - Length of that light, its tail included, as a share of the edge from 0 to 100.
 * @cssproperty {number} [--c2-flow__beam-glow--opacity=0.25] - Strength of the glow around it; 0 turns it off.
 * @cssproperty {transition-timing-function} [--c2-flow__beam--animation-timing-function=ease-in-out] - Pace of a message along its edge.
 * @cssproperty {color} [--c2-flow__message__event--color=rgb(2, 101, 220)] - Light and label border of a message of kind `event`.
 * @cssproperty {color} [--c2-flow__message__request--color=#7c3aed] - A message of kind `request`.
 * @cssproperty {color} [--c2-flow__message__response--color=#16a34a] - A message of kind `response`.
 * @cssproperty {color} [--c2-flow__message__error--color=#dc2626] - A message of kind `error`.
 * @cssproperty {color} [--c2-flow__message-label--background-color=#ffffff] - Background of the label of a passing message; its border takes the message's colour.
 * @cssproperty {color} [--c2-flow__message-label--color=#18181b]
 * @cssproperty {font-size} [--c2-flow__message-label--font-size=12px]
 * @cssproperty {font-weight} [--c2-flow__message-label--font-weight=500]
 * @cssproperty {padding} [--c2-flow__message-label--padding=1px 8px]
 * @cssproperty {border-width} [--c2-flow__message-label--border-width=1px]
 * @cssproperty {border-radius} [--c2-flow__message-label--border-radius=999px]
 * @cssproperty {pixel} [--c2-flow__arrow--size=8px] - Length and width of the arrowhead at the target end of every edge. It takes the edge's colour.
 * @cssproperty {display} [--c2-flow__arrow--display=block] - `none` draws the edges without arrowheads.
 * @cssproperty {pixel} [--c2-flow__edge-marker--size=12px] - Height of a crow's-foot end (`one`, `many`…); it is 5/3 as long. It takes the edge's colour and width.
 * @cssproperty {color} [--c2-flow__edge-label--background-color=#ffffff] - Background of the pill an edge's `label` is drawn in, so it stays readable over the line and the dot grid.
 * @cssproperty {color} [--c2-flow__edge-label--color=#71717a]
 * @cssproperty {font-size} [--c2-flow__edge-label--font-size=12px]
 * @cssproperty {font-weight} [--c2-flow__edge-label--font-weight=500]
 * @cssproperty {padding} [--c2-flow__edge-label--padding=1px 8px]
 * @cssproperty {border} [--c2-flow__edge-label--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-flow__edge-label--border-radius=999px]
 * @cssproperty {display} [--c2-flow__marker--display=inline-flex] - The status marker of the default node body. `none` hides it and the label sits flush with the padding.
 * @cssproperty {color} [--c2-flow__success--color=#16a34a]
 * @cssproperty {color} [--c2-flow__error--color=#dc2626]
 * @cssproperty {color} [--c2-flow__warning--color=#d97706]
 * @cssproperty {color} [--c2-flow__running--color=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-flow__current--color=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-flow__pending--color=#a1a1aa]
 * @cssproperty {color} [--c2-flow__skipped--color=#a1a1aa]
 * @cssproperty {pixel} [--c2-flow__card--width=300px]
 * @cssproperty {padding} [--c2-flow__card--padding=14px]
 * @cssproperty {color} [--c2-flow__card--background-color=#ffffff]
 * @cssproperty {color} [--c2-flow__card--color=#18181b]
 * @cssproperty {border} [--c2-flow__card--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-flow__card--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-flow__card--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {font-size} [--c2-flow__card--font-size=14px]
 * @cssproperty {pixel} [--c2-flow__card--offset=8px] - Distance between the node and its hover card.
 * @cssproperty {color} [--c2-flow__card__term--color=#71717a] - The card's status line and the labels of its detail rows.
 * @cssproperty {time} [--c2-flow__card--transition-duration=150ms]
 * @cssproperty {pixel} [--c2-flow__edge-hit--width=12px] - Width of the invisible band round an edge where a press reaches it: a passing message, or the edge itself in `c2-flow-editor`.
 *
 * @cssproperty {pixel} [--c2-flow__icon--size=16px] - Size of a node's `icon` and of a row's.
 * @cssproperty {color} [--c2-flow__icon--color=currentColor] - Colour of a node's `icon`; the node's text colour by default.
 * @cssproperty {border} [--c2-flow__rows--border-top=1px solid #e4e4e7] - Line between a node's header and its rows.
 * @cssproperty {pixel} [--c2-flow__row--min-height=32px]
 * @cssproperty {padding} [--c2-flow__row--padding=0 12px]
 * @cssproperty {pixel} [--c2-flow__row--gap=8px] - Space between a row's icon, label and meta.
 * @cssproperty {font-family} --c2-flow__row--font-family - Font of the rows, e.g. a monospace one for a schema.
 * @cssproperty {font-size} [--c2-flow__row--font-size=13px]
 * @cssproperty {border} [--c2-flow__row--border-top=1px solid #f4f4f5] - Line between two rows.
 * @cssproperty {color} [--c2-flow__row__highlighted--background-color=rgba(2, 101, 220, 0.08)] - The hovered row and the rows at the far end of its edges, and, in a `c2-flow-editor`, the row a connection would arrive at.
 * @cssproperty {color} [--c2-flow__row-meta--color=#71717a] - A row's `meta`, such as a column type.
 * @cssproperty {font-size} [--c2-flow__row-meta--font-size=12px]
 * @cssproperty {color} [--c2-flow__row-more--color=rgb(2, 101, 220)] - The "+ N more" row of a node past its `row-limit`.
 * @cssproperty {font-size} [--c2-flow__row-more--font-size=12px]
 * @cssproperty {color} [--c2-flow__shape--border-color=#bcbcc6] - Outline of a diamond, circle, slanted or cloud node, and the fold of a note.
 * @cssproperty {pixel} [--c2-flow__shape--border-width=1px] - Width of that outline.
 * @cssproperty {pixel} [--c2-flow__shape__diamond--min-height=88px] - A diamond's least height, so its middle has room for the label.
 * @cssproperty {pixel} [--c2-flow__shape__circle--size=128px] - Width and height of a circle node.
 * @cssproperty {pixel} [--c2-flow__shape__note--fold-size=14px] - Size of a note's folded corner.
 * @cssproperty {pixel} [--c2-flow__shape--cap-size=16px] - Height of a database's lid, and width of a queue's open end.
 * @cssproperty {pixel} [--c2-flow__shape__cloud--min-height=84px] - A cloud's least height, so its middle has room for the label.
 * @cssproperty {color} [--c2-flow__group--background-color=rgba(24, 24, 27, 0.03)] - Fill of a group's frame; a group's own `background` or `color` replaces it.
 * @cssproperty {color} [--c2-flow__group--border-color=#d4d4d8]
 * @cssproperty {border-style} [--c2-flow__group--border-style=dashed]
 * @cssproperty {pixel} [--c2-flow__group--border-width=1px]
 * @cssproperty {border-radius} [--c2-flow__group--border-radius=12px]
 * @cssproperty {pixel} [--c2-flow__group--padding=16px] - Space between a group's frame and its nodes, in pixels, on every side but the top.
 * @cssproperty {pixel} [--c2-flow__group-label--height=36px] - Space above the nodes of a group, in pixels, where its label is.
 * @cssproperty {color} [--c2-flow__group-label--color=#71717a]
 * @cssproperty {font-size} [--c2-flow__group-label--font-size=12px]
 * @cssproperty {font-weight} [--c2-flow__group-label--font-weight=600]
 * @cssproperty {color} [--c2-flow__shape__focus--color=rgba(2, 101, 220, 0.6)] - Focus ring of a diamond, circle, slanted or cloud node, drawn along its outline in place of `--c2-flow__node__focus--outline`.
 * @cssproperty {pixel} [--c2-flow__shape__focus--width=2px] - How much wider than the outline that ring is.
 */
@customElement('c2-flow')
export class Flow extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** The steps. A property, or a JSON attribute. */
  @property({ converter: jsonPropertyConverter }) nodes: FlowNode[] = []

  /** The dependencies between steps. A property, or a JSON attribute. */
  @property({ converter: jsonPropertyConverter }) edges: FlowEdge[] = []

  /**
   * Frames round nodes: a network, a cluster, a team. A node, or another group, names the one it is in as its `group`,
   * and the auto layout keeps the nodes of a group together. A property, or a JSON attribute.
   */
  @property({ converter: jsonPropertyConverter }) groups: FlowGroup[] = []

  /** Main axis of the auto layout. The user can switch it from the context menu; the choice is saved with the layout. */
  @property() direction: FlowDirection = 'LR'

  /** Edge shape: smooth curves or rounded orthogonal segments. */
  @property({ attribute: 'edge-type' }) edgeType: FlowEdgeType = 'bezier'

  /** `localStorage` key the custom layout and direction are saved under. Empty disables persistence. */
  @property({ attribute: 'storage-key' }) storageKey = ''

  /** Edge of the canvas the `actions` toolbar sits on: `top` or `bottom` lay the buttons out in a row, `left` or `right` in a column (and the arrow keys follow). */
  @property({ attribute: 'actions-placement' }) actionsPlacement: FlowActionsPlacement = 'top'

  /**
   * Least zoom fitting the view may choose (`fitView()`, the first render, a resize or new data while the user has
   * not panned or zoomed), from 0.25 to 1. A flow too large for its box at this zoom shows its start instead of its
   * middle: the first rank sits at the left edge (`LR`) or the top edge (`TB`), centred across if it fits that way.
   * Raise it for a small preview whose labels must stay readable. Zooming by hand still goes down to 25%.
   */
  @property({ type: Number, attribute: 'fit-min-zoom' }) fitMinZoom: number = DEFAULT_FIT_MIN_ZOOM

  /**
   * How many rows a node shows before the rest fold into a "+ N more" row the user clicks to show them (Shift+Enter or
   * the context menu from the keyboard); a node's own `rowLimit` wins. Rows an edge meets always show. 0 shows every
   * row. Which nodes are open is saved with the layout under `storage-key`.
   */
  @property({ type: Number, attribute: 'row-limit' }) rowLimit = 0

  /** Turns off moving nodes; panning, zooming, selection and the hover card still work. */
  @property({ type: Boolean }) locked = false

  /** Id of the selected node, or `null`. */
  @property() selected: string | null = null

  /** Turns off the hover card. */
  @property({ type: Boolean, attribute: 'no-card' }) noCard = false

  /** Turns off the context menu, so the browser shows its own. */
  @property({ type: Boolean, attribute: 'no-context-menu' }) noContextMenu = false

  /** Delay before the hover card opens, in milliseconds. */
  @property({ type: Number, attribute: 'open-delay' }) openDelay = 400

  /** Delay before the hover card closes once the pointer or focus has left the node and the card, in milliseconds. */
  @property({ type: Number, attribute: 'close-delay' }) closeDelay = 200

  /** Body of each node; see {@link FlowRenderer}. A property only, since it holds a function. */
  @property({ attribute: false }) renderNode: FlowRenderer | undefined = undefined

  /** Content of the hover card; see {@link FlowRenderer}. A property only. */
  @property({ attribute: false }) renderCard: FlowRenderer | undefined = undefined

  /** Draws what shows halfway along the edge while a message passes, in place of its label; see {@link FlowMessageRenderer}. */
  @property({ attribute: false }) renderMessage: FlowMessageRenderer | undefined = undefined

  /**
   * A run to replay with `play()`: the messages, each leaving at its `at` or after the one before it. As a property or
   * a JSON attribute. A new array rewinds to its start, paused; an empty one gives the nodes their own `status` back.
   */
  @property({ converter: jsonPropertyConverter }) recording: FlowRecordedMessage[] = []

  /** Speed of the playback, from 0.1 to 16; 1 is the recorded one. */
  @property({ type: Number, attribute: 'playback-rate' }) playbackRate = 1

  /** Pans the canvas, when needed, so both ends of the message being played are in view. */
  @property({ type: Boolean }) follow = false

  /** Rows of the context menu; see {@link FlowContextMenuRenderer}. A property only. */
  @property({ attribute: false }) renderContextMenu: FlowContextMenuRenderer | undefined = undefined

  /** Whether the flow is scrolled out of the window, where its endless animations rest. */
  @state() private outOfView = false
  @state() private tx = 0
  @state() private ty = 0
  @state() private zoom = 1
  /** @internal */
  @state() protected cardId: string | null = null
  /** The row of `cardId` whose own card is open, or `null` for the node's card. */
  @state() private cardPort: string | null = null
  @state() private highlightId: string | null = null
  /** The row under the pointer: its edges and the rows at their far ends are highlighted. @internal */
  @state() protected highlightPort: { node: string; port: string } | null = null
  /** Nodes whose rows past the limit are shown. @internal */
  @state() protected expanded = new Set<string>()
  /** @internal */
  @state() protected focusId: string | null = null
  @state() private draggingId: string | null = null
  @state() private panning = false
  /** @internal */
  @state() protected custom = false

  private readonly msg = new LocalizeController(this, flowMessages)

  /** @internal */
  @query('.stage') protected stage?: HTMLElement
  @query('.card') private card?: HTMLElement

  private readonly internals = isServer ? undefined : this.attachInternals()

  /** @internal */
  protected graph: Graph = buildGraph([], [])
  private tree: GroupTree = groupTree([], [])
  private groupSpace: GroupSpace = { padding: 0, header: 0 }
  private layers: string[][] = []
  private rank = new Map<string, number>()
  /** @internal */
  protected positions = new Map<string, FlowPoint>()
  /** @internal */
  protected sizes = new Map<string, FlowSize>()
  /** Every port of every node, as measured: rows of the default body and `data-flow-port` elements of custom ones. @internal */
  protected ports = new Map<string, Map<string, PortBox>>()
  /** The nodes' content may have changed, so the ports are measured again after the next render. @internal */
  protected portsDirty = true
  /** The rows each node's edges meet, by node id: those always show past the row limit. */
  private linkedPorts = new Map<string, Set<string>>()
  /** What each node slot had assigned when it last changed; see `handleNodeSlotChange`. */
  private slotted = new WeakMap<HTMLSlotElement, Node[]>()
  /** Rows to highlight in this render, as `node\0port`: the hovered row and the rows at the far end of its edges. */
  private litRows = new Set<string>()
  /** Positions the user chose (or that were restored): the input of the merge on every re-layout. @internal */
  protected pinned: FlowLayout = {}
  /** @internal */
  protected byId = new Map<string, FlowNode>()
  /** The trimmed `label` of every labelled edge, by edge key. */
  private edgeLabels = new Map<string, string>()
  private topologyKey = ''
  private layoutDirection: FlowDirection | null = null
  private storageLoaded = false
  /** The user panned or zoomed, so a resize no longer refits the view. @internal */
  protected viewTouched = false
  private fitted = false

  /** A press on a node; `more` when it was on the node's "+ N more" row, which a click toggles. */
  private drag: { id: string; startX: number; startY: number; origin: FlowPoint; moved: boolean; pointerId: number; more: boolean } | null = null
  /** A press on empty canvas, until it moves far enough to pan. */
  private pan: {
    startX: number
    startY: number
    tx: number
    ty: number
    moved: boolean
    pointerId: number
    messages: FlowMessage[]
  } | null = null
  private tween = 0
  /** @internal */
  protected menuNode: FlowNode | null = null
  /** @internal */
  protected menuEdge: FlowEdge | null = null
  /** The position each node's own `position` field was last applied with, so an unchanged value does not undo a drag. */
  private appliedPositions = new Map<string, string>()
  /** The messages on their way. */
  private readonly flight = new FlowFlight(
    () => this.requestUpdate(),
    (message) => this.dispatchEvent(new CustomEvent<FlowMessageEventDetail>('message-arrive', { detail: { message } })),
  )
  private readonly run = new FlowPlayback(
    (reason) => {
      // Going back to a step, or playing it again, brings it back into view.
      if (reason === 'play' || reason === 'seek') this.followed = -1
      this.requestUpdate()
      this.emitPlayback(reason)
    },
    (message) => {
      // Like `send()`: a message no edge carries does not arrive.
      if (this.wayOf(message)) this.dispatchEvent(new CustomEvent<FlowMessageEventDetail>('message-arrive', { detail: { message } }))
    },
  )
  /** The state the run gives each node it touches, as of this render. */
  private runStatuses = new Map<string, FlowStatus>()
  /** The `recording` that `run` holds. */
  private loaded: FlowRecordedMessage[] | null = null
  /** The step `follow` last brought into view. */
  private followed = -1
  /** The route of each edge as last drawn, by key, for the messages to follow. @internal */
  protected paths = new Map<string, EdgeRoute>()
  /** What shows on each edge while a message passes, as last drawn. @internal */
  protected names = new Map<string, { chip: FlowChip; custom: boolean; content: unknown }>()
  private visibilityObserver: IntersectionObserver | null = null
  private readonly slotPresence = new SlotPresenceController(this, ['actions'])
  private openTimer: ReturnType<typeof setTimeout> | undefined
  /** The card `openTimer` opens, as `node\0port`. */
  private pendingCard: string | null = null
  private closeTimer: ReturnType<typeof setTimeout> | undefined
  private cleanupCard: (() => void) | null = null
  private stageObserver: ResizeObserver | null = null
  private nodeObserver: ResizeObserver | null = null

  constructor() {
    super()
    if (this.internals) {
      this.internals.role = 'group'
      this.internals.ariaRoleDescription = 'flow diagram'
    }
  }

  override connectedCallback() {
    super.connectedCallback()
    if (isServer) return
    this.stageObserver = new ResizeObserver(() => {
      if (!this.viewTouched) this.fitView()
    })
    this.nodeObserver = new ResizeObserver(() => {
      this.portsDirty = true
      this.measure()
    })
    // The endless animations (active edges, traffic) rest while the flow is out of view.
    this.visibilityObserver = new IntersectionObserver((entries) => {
      const out = !entries[entries.length - 1].isIntersecting
      // Before the first render of a flow the server drew, it would be lost: hydration writes no attribute.
      if (this.hasUpdated) this.outOfView = out
      else void this.updateComplete.then(() => (this.outOfView = out))
    })
    this.visibilityObserver.observe(this)
    if (this.hasUpdated) this.observe()
    // Put back in the page, a light starts over: this holds it where the playback stands.
    if (this.hasUpdated && this.run.steps.length) this.requestUpdate()
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.stageObserver?.disconnect()
    this.nodeObserver?.disconnect()
    this.stageObserver = this.nodeObserver = null
    this.visibilityObserver?.disconnect()
    this.visibilityObserver = null
    this.flight.clear()
    this.run.pause()
    cancelAnimationFrame(this.tween)
    this.clearCardTimers()
    this.stopCardPositioning()
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Public API

  /**
   * Scales and centres the view so every node is visible, never above 100% nor below `fit-min-zoom`. A flow that
   * does not fit at `fit-min-zoom` is aligned to its start instead.
   */
  fitView(): void {
    const view = this.fitFor(this.positions)
    if (!view) return
    this.tx = view.tx
    this.ty = view.ty
    this.zoom = view.zoom
    this.fitted = true
  }

  /**
   * Shows (`expanded` true) or folds (false) the rows of node `id` past its row limit; toggles them when `expanded` is
   * left out. Saved under `storage-key`. Does nothing for a node with no rows past its limit.
   */
  toggleRows(id: string, expanded?: boolean): void {
    if (!this.foldsRows(id)) return
    const open = expanded ?? !this.expanded.has(id)
    if (open === this.expanded.has(id)) return
    const next = new Set(this.expanded)
    if (open) next.add(id)
    else next.delete(id)
    this.expanded = next
    this.save()
  }

  /** Zooms in one step, around the centre of the viewport. */
  zoomIn(): void {
    this.zoomAround(ZOOM_STEP)
  }

  /** Zooms out one step, around the centre of the viewport. */
  zoomOut(): void {
    this.zoomAround(1 / ZOOM_STEP)
  }

  /**
   * Makes `message` travel along the edge from its `source` to its `target`, or back along the edge that joins them the
   * other way. The promise resolves to `true` on arrival, right after `message-arrive`, and to `false` when the message
   * could not arrive: no edge joins the two nodes, or the edge or the flow was removed on the way.
   */
  send(message: FlowMessage): Promise<boolean> {
    const way = this.isConnected ? this.wayOf(message) : null
    if (!way) return Promise.resolve(false)
    // A flow the server drew is not hydrated yet: its first render has to match that markup, so the light waits for it.
    if (!this.hasUpdated) void this.updateComplete.then(() => this.requestUpdate())
    return this.flight.send(message, edgeKey(way.edge), way.back)
  }

  /** Plays the `recording` from where it stands, or from its start once it has ended. Does nothing without one. */
  play(): void {
    this.loadRecording()
    if (this.isConnected) this.run.play()
  }

  /** Pauses the playback: the messages on their way stop where they are. */
  pause(): void {
    this.run.pause()
  }

  /** Moves the playback to `time`, in milliseconds from the start of the run; it goes on playing if it was. */
  seek(time: number): void {
    this.loadRecording()
    this.run.seek(time)
  }

  /** Where the playback of the `recording` stands: its time, its length, whether it is paused, and its steps. */
  get playback(): FlowPlaybackState {
    this.loadRecording()
    const { time, duration, paused, step, steps } = this.run
    return { time, duration, paused, playbackRate: this.usableRate(), step, steps }
  }

  /** Loads a new `recording` once: at the next render, or sooner when the application goes on to play it. */
  private loadRecording() {
    if (this.loaded === this.recording) return
    this.loaded = this.recording
    this.run.load(Array.isArray(this.recording) ? this.recording : [])
    this.followed = -1
  }

  private usableRate(): number {
    const rate = Number(this.playbackRate)
    return Number.isFinite(rate) && rate > 0 ? Math.min(16, Math.max(0.1, rate)) : 1
  }

  private emitPlayback(reason: FlowPlaybackReason) {
    // Nothing is drawn before the first render, which reports `load`; a server fires no events.
    if (!this.hasUpdated) return
    this.dispatchEvent(new CustomEvent<FlowPlaybackChangeDetail>('playback-change', { detail: { ...this.playback, reason } }))
  }

  /** The beams of the playback, whose keys are below 0. */
  private get playedChips(): FlowChip[] {
    return this.run.active().flatMap(({ index, message }) => {
      const way = this.wayOf(message)
      return way ? [chipOf(message, -1 - index, edgeKey(way.edge), way.back)] : []
    })
  }

  /** The beams to draw: those of the playback, then those of `send()`. */
  private get chips(): FlowChip[] {
    return this.hasUpdated ? [...this.playedChips, ...this.flight.chips] : []
  }

  /** Puts the light of each message of the playback where its time says, moving or still. */
  private syncBeams() {
    const { time, paused, steps } = this.run
    for (const beam of this.renderRoot.querySelectorAll<SVGGElement>('.beam[data-step]')) {
      const { start, end } = steps[Number(beam.dataset.step)] ?? {}
      if (start === undefined || end === undefined) continue
      for (const path of beam.children) {
        for (const animation of path.getAnimations()) {
          animation.playbackRate = this.usableRate()
          animation.currentTime = Math.min(end - start, Math.max(0, time - start))
          if (paused) animation.pause()
          // Played at its end, a light would start over.
          else if (time < end) {
            animation.play()
            // `play()` alone starts it at the next frame, which on a busy page leaves the light behind the clock for good.
            animation.startTime = performance.now() - (time - start) / this.usableRate()
          }
        }
      }
    }
  }

  private followStep() {
    const { step, steps } = this.run
    // Not before the view is fitted, which would undo it. A view panned already, by the user or by this, is not fitted again.
    if (!this.follow || (!this.fitted && !this.viewTouched) || step === this.followed) return
    this.followed = step
    const message = steps[step]?.message
    if (!message) return
    // The end it goes to comes last: it wins when the view cannot hold both.
    this.reveal(message.source)
    this.reveal(message.target)
  }

  /** The state a node shows: the run's, for a node the run touches, else its own. */
  private statusFor(node: FlowNode): FlowStatus {
    return this.runStatuses.get(node.id) ?? statusOf(node)
  }

  /** The message under a press: the one named halfway along the edge, or the one whose light is nearest to the press. */
  private chipFromEvent(event: PointerEvent): FlowChip | undefined {
    const chips = this.chips
    const chipOf = (part: Element | null) => chips.find(({ key }) => String(key) === (part as HTMLElement | SVGElement | null)?.dataset.messageKey)
    // Found by its place, not a class name: what `renderMessage` draws may use any.
    const layer = this.renderRoot.querySelector('.viewport > .messages')
    const named = event.composedPath().find((target): target is Element => target instanceof Element && target.parentElement === layer)
    if (named) return chipOf(named)
    // The hit bands of the messages on an edge cover one another, so the topmost says only which edge it is.
    const band = this.fromPart(event, 'beam-hit') as SVGPathElement | null
    const pressed = chipOf(band)
    if (!band || !pressed) return undefined
    const point = this.toCanvas(event.clientX, event.clientY)
    const total = band.getTotalLength()
    let at = 0
    let closest = Infinity
    for (let step = 0; step <= 100; step++) {
      const { x, y } = band.getPointAtLength((total * step) / 100)
      const distance = Math.hypot(x - point.x, y - point.y)
      if (distance < closest) [closest, at] = [distance, step]
    }
    let nearest = pressed
    let gap = Infinity
    for (const other of this.renderRoot.querySelectorAll<SVGPathElement>('.beam-hit')) {
      const chip = chipOf(other)
      if (chip?.edge !== pressed.edge) continue
      const { strokeDashoffset, strokeDasharray } = getComputedStyle(other.parentElement!.querySelector('.beam-tail')!)
      // With reduced motion the whole edge is lit: every message is as near, and the last one sent is taken.
      const centre = (parseFloat(strokeDasharray) || 0) / 2 - parseFloat(strokeDashoffset)
      const distance = Math.abs(centre - at)
      if (distance <= gap) [gap, nearest] = [distance, chip]
    }
    return nearest
  }

  /** The edge a message takes: one towards its target if there is one, else one from it. */
  private wayOf({ source, target, sourcePort, targetPort }: FlowMessage): { edge: FlowEdge; back: boolean } | null {
    if (!Array.isArray(this.nodes) || !Array.isArray(this.edges)) return null
    const known = new Set(this.nodes.map((node) => node.id))
    if (!known.has(source) || !known.has(target)) return null
    const fits = (port: string | undefined, wanted: string | undefined) => !portId(wanted) || port === wanted
    const there = this.edges.find((e) => e.source === source && e.target === target && fits(e.sourcePort, sourcePort) && fits(e.targetPort, targetPort))
    if (there) return { edge: there, back: false }
    const back = this.edges.find((e) => e.source === target && e.target === source && fits(e.sourcePort, targetPort) && fits(e.targetPort, sourcePort))
    return back ? { edge: back, back: true } : null
  }

  /** The current position of every node, rounded to whole pixels. */
  getLayout(): FlowLayout {
    return Object.fromEntries([...this.positions].map(([id, p]) => [id, { x: Math.round(p.x), y: Math.round(p.y) }]))
  }

  /** Applies a custom layout (merged like a restored one) and saves it under `storage-key`. */
  setLayout(positions: FlowLayout): void {
    this.pinned = { ...positions }
    this.custom = Object.keys(this.pinned).length > 0
    this.relayout()
    this.save()
    this.emitLayout('api')
  }

  /** Discards the custom layout, clears it from storage and animates back to the auto layout. */
  resetLayout(): void {
    this.pinned = {}
    this.custom = false
    const from = new Map(this.positions)
    this.relayout()
    this.save()
    this.animateFrom(from)
    this.emitLayout('reset')
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Layout

  /** @internal */
  protected readPixels(name: string, fallback: number) {
    // The first render has to match what a server drew, which knows no style; measuring the nodes then lays them out again.
    if (isServer || !this.hasUpdated) return fallback
    const value = Number.parseFloat(getComputedStyle(this).getPropertyValue(name))
    return Number.isFinite(value) ? value : fallback
  }

  /** @internal */
  protected layoutOptions(): LayoutOptions {
    const tb = this.direction === 'TB'
    const rankGap = this.readPixels('--c2-flow__rank--gap', 72)
    const nodeGap = this.readPixels('--c2-flow__node--gap', 20)
    // Rows are shorter than columns are wide, so a top-to-bottom flow packs its ranks tighter.
    return { direction: this.direction, rankGap: tb ? rankGap * 0.7 : rankGap, nodeGap }
  }

  /** @internal */
  protected sizeOf = (id: string): FlowSize => this.sizes.get(id) ?? ESTIMATED_SIZE

  /** @internal */
  protected relayout() {
    const ids = this.nodes.map((node) => node.id)
    this.graph = buildGraph(ids, this.edges)
    const options = this.layoutOptions()
    const result = layoutGraph(this.graph, this.sizeOf, options)
    this.layers = result.layers
    this.rank = result.rank
    let auto = result.positions
    let first = this.layers.flat()[0] ?? null
    if (this.tree.ofNode.size) {
      this.groupSpace = { padding: this.readPixels('--c2-flow__group--padding', 16), header: this.readPixels('--c2-flow__group-label--height', 36) }
      const grouped = layoutGroups(ids, this.edges, this.tree, result, this.sizeOf, options, this.groupSpace)
      auto = grouped.positions
      // The first one on screen, along the axis and then across it.
      const [main, cross] = this.direction === 'LR' ? (['x', 'y'] as const) : (['y', 'x'] as const)
      first = [...auto].reduce((a, b) => ((b[1][main] - a[1][main] || b[1][cross] - a[1][cross]) < 0 ? b : a))[0]
      // Which edges run back is a matter of where the groups stand.
      this.graph = { ...this.graph, backEdges: grouped.backEdges }
    }
    this.positions = this.custom ? mergeLayout(auto, this.pinned, this.graph, this.edges, this.sizeOf, options) : auto
    this.layoutDirection = this.direction
    if (this.focusId === null || !this.byId.has(this.focusId)) this.focusId = first
    this.requestUpdate()
  }

  private loadStorage() {
    this.storageLoaded = true
    this.appliedPositions.clear()
    const stored = this.readStorage()
    this.pinned = stored?.positions ?? {}
    this.custom = Object.keys(this.pinned).length > 0
    this.expanded = new Set(Array.isArray(stored?.expanded) ? stored.expanded.filter((id) => typeof id === 'string') : [])
    if (stored?.direction === 'LR' || stored?.direction === 'TB') this.direction = stored.direction
  }

  private readStorage(): StoredLayout | null {
    if (!this.storageKey || isServer) return null
    try {
      const stored = JSON.parse(localStorage.getItem(this.storageKey) ?? 'null') as StoredLayout | null
      return stored && stored.v === STORAGE_VERSION ? stored : null
    } catch {
      return null
    }
  }

  /** @internal */
  protected save() {
    if (!this.storageKey || isServer) return
    try {
      const stored: StoredLayout = { v: STORAGE_VERSION, direction: this.direction, positions: this.custom ? this.getLayout() : null }
      if (this.expanded.size) stored.expanded = [...this.expanded]
      localStorage.setItem(this.storageKey, JSON.stringify(stored))
    } catch {
      // Storage full or blocked: the layout still applies for this visit.
    }
  }

  /** @internal */
  protected emitLayout(reason: FlowLayoutChangeReason) {
    this.dispatchEvent(
      new CustomEvent<FlowLayoutChangeDetail>('layout-change', {
        detail: { positions: this.custom ? this.getLayout() : null, direction: this.direction, reason },
      }),
    )
  }

  /**
   * Measures every node, and its ports when its content may have changed; a size that changed re-runs the layout, so
   * custom bodies and late fonts are accounted for, and a port that moved redraws the edges.
   */
  private measure() {
    const root = this.renderRoot as ShadowRoot | undefined
    if (!root) return
    let changed = false
    const measurePorts = this.portsDirty
    let portsChanged = false
    const seen = new Set<string>()
    for (const element of root.querySelectorAll<HTMLElement>('.node')) {
      const id = element.dataset.nodeId!
      const size = { width: element.offsetWidth, height: element.offsetHeight }
      if (!size.width && !size.height) continue
      seen.add(id)
      const previous = this.sizes.get(id)
      const resized = !previous || previous.width !== size.width || previous.height !== size.height
      if (resized) {
        this.sizes.set(id, size)
        changed = true
      }
      if (measurePorts || resized) portsChanged = this.measurePorts(element, id) || portsChanged
    }
    if (measurePorts) {
      this.portsDirty = false
      for (const id of this.ports.keys()) {
        if (seen.has(id)) continue
        this.ports.delete(id)
        portsChanged = true
      }
    }
    if (!changed) {
      if (portsChanged) this.requestUpdate()
      return
    }
    this.relayout()
    if (!this.viewTouched) this.fitView()
  }

  /** The elements in node `id` that carry `data-flow-port`, in its shadow body or in the light DOM slotted into it. */
  private portElements(element: HTMLElement, id: string, port?: string) {
    const selector = port === undefined ? '[data-flow-port]' : `[data-flow-port="${CSS.escape(port)}"]`
    const slotted = [...this.querySelectorAll<HTMLElement>(`:scope > [slot="node:${CSS.escape(id)}"]`)]
    return [
      ...element.querySelectorAll<HTMLElement>(selector),
      ...slotted.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll<HTMLElement>(selector)]),
      // The fallback body of a slot that has content is in the DOM but not drawn.
    ].filter((el) => el.getClientRects().length > 0)
  }

  /** Measures the ports of node `id`; returns whether any moved, appeared or went away. */
  private measurePorts(element: HTMLElement, id: string) {
    const nodeRect = element.getBoundingClientRect()
    // The viewport is scaled by the zoom; the ports are kept in canvas pixels.
    const scale = element.offsetHeight ? nodeRect.height / element.offsetHeight : 0
    const boxes = new Map<string, PortBox>()
    if (scale > 0) {
      for (const el of this.portElements(element, id)) {
        const port = el.getAttribute('data-flow-port')
        if (!port || boxes.has(port)) continue
        const rect = el.getBoundingClientRect()
        const top = Math.round(((rect.top - nodeRect.top) / scale) * 10) / 10
        boxes.set(port, { top, height: Math.round((rect.height / scale) * 10) / 10, inset: element.clientTop })
      }
    }
    const previous = this.ports.get(id)
    const same =
      (previous?.size ?? 0) === boxes.size &&
      [...boxes].every(([port, box]) => {
        const old = previous?.get(port)
        return !!old && old.top === box.top && old.height === box.height && old.inset === box.inset
      })
    if (same) return false
    if (boxes.size) this.ports.set(id, boxes)
    else this.ports.delete(id)
    return true
  }

  private observe() {
    if (this.stage) this.stageObserver?.observe(this.stage)
    this.nodeObserver?.disconnect()
    for (const element of this.renderRoot.querySelectorAll('.node')) this.nodeObserver?.observe(element)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // View

  private fitFor(positions: Map<string, FlowPoint>) {
    const stage = this.stage
    if (!stage || !positions.size) return null
    const width = stage.clientWidth
    const height = stage.clientHeight
    if (!width || !height) return null
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const [id, p] of positions) {
      const size = this.sizeOf(id)
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x + size.width)
      y1 = Math.max(y1, p.y + size.height)
    }
    const rects = this.nodeRects(positions)
    for (const frame of groupRects(this.tree, rects, this.groupSpace).values()) {
      x0 = Math.min(x0, frame.x)
      y0 = Math.min(y0, frame.y)
      x1 = Math.max(x1, frame.x + frame.width)
      y1 = Math.max(y1, frame.y + frame.height)
    }
    // Leave room for back edges looping below or beside the nodes.
    if (this.graph.backEdges.size) {
      if (this.direction === 'LR') y1 += 36
      else x1 += 36
    }
    // And for the edges between chosen sides, or going round a node, which can run out past the nodes.
    this.edges.forEach((edge, index) => {
      const bounds = this.routeOf(edge, index, positions, rects)?.bounds
      if (!bounds) return
      x0 = Math.min(x0, bounds.x)
      y0 = Math.min(y0, bounds.y)
      x1 = Math.max(x1, bounds.x + bounds.width)
      y1 = Math.max(y1, bounds.y + bounds.height)
    })
    const minZoom = this.resolvedFitMinZoom()
    const fit = Math.min(1, (width - FIT_PADDING * 2) / (x1 - x0), (height - FIT_PADDING * 2) / (y1 - y0))
    const zoom = Math.max(minZoom, fit)
    const centre = { tx: (width - (x1 - x0) * zoom) / 2 - x0 * zoom, ty: (height - (y1 - y0) * zoom) / 2 - y0 * zoom }
    // The default keeps the view centred even when 25% is too small to fit, as it always was.
    if (minZoom === DEFAULT_FIT_MIN_ZOOM || fit >= minZoom) return { zoom, ...centre }
    // Too large for the box at the least zoom: show where the flow starts, centred across if it fits that way.
    const start = { tx: FIT_PADDING - x0 * zoom, ty: FIT_PADDING - y0 * zoom }
    const fitsX = (x1 - x0) * zoom <= width - FIT_PADDING * 2
    const fitsY = (y1 - y0) * zoom <= height - FIT_PADDING * 2
    return this.direction === 'LR' ? { zoom, tx: start.tx, ty: fitsY ? centre.ty : start.ty } : { zoom, tx: fitsX ? centre.tx : start.tx, ty: start.ty }
  }

  /** `fitMinZoom` held to [0.25, 1]; anything but a finite number counts as the default. */
  private resolvedFitMinZoom() {
    const value = Number(this.fitMinZoom)
    if (this.fitMinZoom === null || this.fitMinZoom === undefined || !Number.isFinite(value)) return DEFAULT_FIT_MIN_ZOOM
    return Math.min(1, Math.max(MIN_ZOOM, value))
  }

  private zoomAround(factor: number, cx?: number, cy?: number) {
    const stage = this.stage
    if (!stage) return
    const x = cx ?? stage.clientWidth / 2
    const y = cy ?? stage.clientHeight / 2
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor))
    this.tx = x - ((x - this.tx) * zoom) / this.zoom
    this.ty = y - ((y - this.ty) * zoom) / this.zoom
    this.zoom = zoom
    this.viewTouched = true
    this.hideCard()
  }

  /** Moves every node from `from` to its current position, and the view to the fit of the new layout. */
  private animateFrom(from: Map<string, FlowPoint>) {
    cancelAnimationFrame(this.tween)
    const target = new Map(this.positions)
    const view = this.fitFor(target)
    this.viewTouched = false
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !view) {
      if (view) this.fitView()
      return
    }
    const start = performance.now()
    const startView = { tx: this.tx, ty: this.ty, zoom: this.zoom }
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TWEEN_DURATION)
      const e = 1 - Math.pow(1 - t, 3)
      for (const [id, p] of target) {
        const f = from.get(id) ?? p
        this.positions.set(id, { x: f.x + (p.x - f.x) * e, y: f.y + (p.y - f.y) * e })
      }
      this.tx = startView.tx + (view.tx - startView.tx) * e
      this.ty = startView.ty + (view.ty - startView.ty) * e
      this.zoom = startView.zoom + (view.zoom - startView.zoom) * e
      this.requestUpdate()
      if (t < 1) this.tween = requestAnimationFrame(step)
      else this.positions = target
    }
    this.tween = requestAnimationFrame(step)
  }

  private setDirection(direction: FlowDirection) {
    if (direction === this.direction) return
    const from = new Map(this.positions)
    this.direction = direction
    this.pinned = {}
    this.custom = false
    this.relayout()
    this.save()
    this.animateFrom(from)
    this.emitLayout('direction')
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Selection

  /** Selects node `id`, or nothing; `click` also reports a click on it. @internal */
  protected select(id: string | null, click = false) {
    const node = id ? (this.byId.get(id) ?? null) : null
    if (id !== this.selected) {
      this.selected = id
      this.dispatchEvent(new CustomEvent<FlowSelectionChangeDetail>('selection-change', { detail: { selected: id, node } }))
    }
    if (click && node) this.dispatchEvent(new CustomEvent<FlowNodeEventDetail>('node-click', { detail: { node } }))
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Pointer

  /** @internal */
  protected nodeIdFromEvent(event: Event): string | null {
    for (const target of event.composedPath()) {
      if (target === this) break
      if (target instanceof HTMLElement && target.dataset.nodeId !== undefined && target.classList.contains('node')) return target.dataset.nodeId
    }
    return null
  }

  /** Whether the event comes from (or through) an element of the shadow root carrying `className`. @internal */
  protected fromPart(event: Event, className: string) {
    for (const target of event.composedPath()) {
      if (target === this) break
      if (target instanceof Element && target.classList.contains(className)) return target
    }
    return null
  }

  /** Viewport coordinates to canvas pixels. @internal */
  protected toCanvas(clientX: number, clientY: number): FlowPoint {
    const stage = this.stage
    if (!stage) return { x: 0, y: 0 }
    const rect = stage.getBoundingClientRect()
    return { x: (clientX - rect.left - stage.clientLeft - this.tx) / this.zoom, y: (clientY - rect.top - stage.clientTop - this.ty) / this.zoom }
  }

  /** The rectangle node `id` takes, in canvas pixels. @internal */
  protected rectOf(id: string, positions: Map<string, FlowPoint> = this.positions) {
    const p = positions.get(id)
    return p ? { ...p, ...this.sizeOf(id) } : null
  }

  /** @internal */
  protected handlePointerDown(event: PointerEvent) {
    if (event.button !== 0 || !this.stage) return
    const id = this.nodeIdFromEvent(event)
    if (id) {
      // A locked flow still tracks the press on a node, so it can tell a click from a pan.
      const more = !!this.fromPart(event, 'row-more')
      this.drag = { id, startX: event.clientX, startY: event.clientY, origin: { ...this.positions.get(id)! }, moved: false, pointerId: event.pointerId, more }
    } else {
      // Copied with the press: the message moves on, or arrives and leaves its beam, before the release.
      const messages = [...(this.chipFromEvent(event)?.messages ?? [])]
      this.pan = { startX: event.clientX, startY: event.clientY, tx: this.tx, ty: this.ty, moved: false, pointerId: event.pointerId, messages }
    }
    this.stage.setPointerCapture(event.pointerId)
  }

  /** @internal */
  protected handlePointerMove(event: PointerEvent) {
    if (this.drag && event.pointerId === this.drag.pointerId) {
      const dx = event.clientX - this.drag.startX
      const dy = event.clientY - this.drag.startY
      if (!this.drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      if (this.locked) return
      if (!this.drag.moved) {
        this.drag.moved = true
        this.draggingId = this.drag.id
        this.hideCard(true)
      }
      this.positions.set(this.drag.id, { x: this.drag.origin.x + dx / this.zoom, y: this.drag.origin.y + dy / this.zoom })
      this.requestUpdate()
    } else if (this.pan && event.pointerId === this.pan.pointerId) {
      const dx = event.clientX - this.pan.startX
      const dy = event.clientY - this.pan.startY
      if (!this.pan.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      if (!this.pan.moved) {
        this.pan.moved = true
        this.panning = true
        this.viewTouched = true
        this.hideCard(true)
      }
      this.tx = this.pan.tx + dx
      this.ty = this.pan.ty + dy
    }
  }

  /** @internal */
  protected handlePointerUp(event: PointerEvent) {
    const released = event.type === 'pointerup'
    if (this.drag && event.pointerId === this.drag.pointerId) {
      const { id, moved, more } = this.drag
      this.drag = null
      this.draggingId = null
      if (moved) this.commitCustomLayout()
      else if (released && more) this.userToggleRows(id)
      else if (released) this.clickNode(id, event)
    }
    if (this.pan && event.pointerId === this.pan.pointerId) {
      const { moved, messages } = this.pan
      this.pan = null
      this.panning = false
      if (moved || !released) return
      if (messages.length) this.dispatchEvent(new CustomEvent<FlowMessageClickDetail>('message-click', { detail: { message: messages[0], messages } }))
      else this.clickCanvas(event)
    }
  }

  /** @internal */
  protected clickNode(id: string, _event: PointerEvent) {
    this.select(id, true)
  }

  /** @internal */
  protected clickCanvas(_event: PointerEvent) {
    this.select(null)
  }

  private commitCustomLayout() {
    this.pinned = this.getLayout()
    this.custom = true
    this.save()
    this.emitLayout('drag')
  }

  /**
   * The stage clips its content but is still a scroll container: focusing a node out of sight (a click on one cut by
   * the edge, the keyboard, a node just added) makes the browser scroll it, which shifts the drawing without the pan
   * the pointer maths use. Fold any such scroll into the pan, so the node stays in sight and drags stay under the pointer.
   */
  private handleStageScroll = () => {
    const stage = this.stage
    if (!stage || (!stage.scrollLeft && !stage.scrollTop)) return
    this.tx -= stage.scrollLeft
    this.ty -= stage.scrollTop
    stage.scrollLeft = 0
    stage.scrollTop = 0
    this.viewTouched = true
  }

  private handleWheel = (event: WheelEvent) => {
    // A plain wheel scrolls the page; Ctrl/⌘ (and a trackpad pinch, which reports ctrlKey) zooms.
    if (!(event.ctrlKey || event.metaKey) || !this.stage) return
    event.preventDefault()
    const rect = this.stage.getBoundingClientRect()
    this.zoomAround(Math.exp(-event.deltaY * 0.0022), event.clientX - rect.left, event.clientY - rect.top)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Labels and rows

  /** @internal */
  protected labelOf = (id: string) => this.byId.get(id)?.label ?? id

  /** The label of a row: its `label` in `rows`, else its id (a port of a custom body). @internal */
  protected rowLabel(id: string, port: string) {
    return this.rowOf(id, port)?.label ?? port
  }

  /** @internal */
  protected rowOf(id: string, port: string): FlowNodeRow | undefined {
    const rows = this.byId.get(id)?.rows
    return Array.isArray(rows) ? rows.find((row) => row?.id === port) : undefined
  }

  /** The row limit of node `id`: its own `rowLimit`, else the flow's; 0 for none. */
  private limitOf(node: FlowNode) {
    const limit = Number(node.rowLimit ?? this.rowLimit)
    return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0
  }

  /**
   * The rows of `node` that show and those folded into its "+ N more" row: past its limit, only the rows an edge meets
   * show, unless the user opened the node.
   * @internal
   */
  protected visibleRows(node: FlowNode): { shown: FlowNodeRow[]; hidden: FlowNodeRow[] } {
    const rows = rowsOf(node)
    const limit = this.limitOf(node)
    if (!limit || rows.length <= limit || this.expanded.has(node.id)) return { shown: rows, hidden: [] }
    const linked = this.linkedPorts.get(node.id) ?? new Set<string>()
    const shown: FlowNodeRow[] = []
    const hidden: FlowNodeRow[] = []
    rows.forEach((row, index) => (index < limit || linked.has(row.id) ? shown : hidden).push(row))
    return { shown, hidden }
  }

  /** Whether node `id` has rows past its limit to show or fold, open or not. @internal */
  protected foldsRows(id: string) {
    const node = this.byId.get(id)
    if (!node) return false
    const limit = this.limitOf(node)
    return !!limit && rowsOf(node).length > limit && (this.expanded.has(id) || this.visibleRows(node).hidden.length > 0)
  }

  /** The user toggled the rows of node `id`: as `toggleRows`, and reported. @internal */
  protected userToggleRows(id: string) {
    if (!this.foldsRows(id)) return
    this.toggleRows(id)
    const expanded = this.expanded.has(id)
    this.hideCard(true)
    this.dispatchEvent(new CustomEvent<FlowRowsToggleDetail>('rows-toggle', { detail: { id, expanded } }))
  }

  /** "orders.customer_id" for an end on a row, else the node's label. @internal */
  protected endLabel(id: string, port?: string) {
    return port ? `${this.labelOf(id)}.${this.rowLabel(id, port)}` : this.labelOf(id)
  }

  /** Pans the view, if needed, so node `id` is in sight with a margin; the zoom stays as it is. @internal */
  protected reveal(id: string) {
    const stage = this.stage
    const p = this.positions.get(id)
    if (!stage || !p) return
    const size = this.sizeOf(id)
    const shift = (start: number, length: number, room: number) => {
      const end = start + length
      // Too big to fit: show its start.
      if (length > room - FIT_PADDING * 2 || start < FIT_PADDING) return FIT_PADDING - start
      return end > room - FIT_PADDING ? room - FIT_PADDING - end : 0
    }
    const dx = shift(p.x * this.zoom + this.tx, size.width * this.zoom, stage.clientWidth)
    const dy = shift(p.y * this.zoom + this.ty, size.height * this.zoom, stage.clientHeight)
    // A fitted view puts a node right on the margin, give or take a rounding error.
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return
    this.tx += dx
    this.ty += dy
    this.viewTouched = true
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Keyboard

  /** @internal */
  protected handleKeydown(event: KeyboardEvent) {
    const id = this.nodeIdFromEvent(event)
    if (event.key === 'Escape') {
      if (this.cardId) {
        this.hideCard(true)
        event.stopPropagation()
      } else if (this.selected) this.select(null)
      return
    }
    if (matchesKeys(ZOOM_IN_KEYS, event)) return this.keyZoom(event, ZOOM_STEP)
    if (matchesKeys(ZOOM_OUT_KEYS, event)) return this.keyZoom(event, 1 / ZOOM_STEP)
    if (matchesKeys(FIT_KEYS, event)) {
      event.preventDefault()
      this.viewTouched = false
      this.fitView()
      return
    }
    if (id && event.key === 'Enter' && event.shiftKey && this.foldsRows(id)) {
      event.preventDefault()
      this.userToggleRows(id)
      return
    }
    if (!id) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      this.select(id, true)
      return
    }
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[event.key]
    if (!arrow) return
    event.preventDefault()
    if (event.altKey) {
      if (this.locked) return
      const step = event.shiftKey ? NUDGE_LARGE : NUDGE
      const p = this.positions.get(id)!
      this.positions.set(id, { x: p.x + arrow[0] * step, y: p.y + arrow[1] * step })
      this.commitCustomLayout()
      this.requestUpdate()
      return
    }
    const horizontal = this.direction === 'LR'
    const along = horizontal ? arrow[0] : arrow[1]
    const across = horizontal ? arrow[1] : arrow[0]
    let next: string | undefined
    if (along > 0) next = this.nearest(id, this.graph.successors.get(id) ?? [])
    else if (along < 0) next = this.nearest(id, this.graph.predecessors.get(id) ?? [])
    else if (this.tree.ofNode.size) next = this.beside(id, across)
    else {
      const layer = [...(this.layers[this.rank.get(id) ?? 0] ?? [])]
      const axis = horizontal ? 'y' : 'x'
      layer.sort((a, b) => this.positions.get(a)![axis] - this.positions.get(b)![axis])
      next = layer[layer.indexOf(id) + across]
    }
    if (next) void this.focusNode(next)
  }

  /** Of `candidates`, the one closest to `id` on the cross axis: arrowing forward goes straight ahead first. */
  private nearest(id: string, candidates: string[]) {
    const axis = this.direction === 'LR' ? 'y' : 'x'
    const from = this.positions.get(id)![axis]
    return [...candidates].sort((a, b) => Math.abs(this.positions.get(a)![axis] - from) - Math.abs(this.positions.get(b)![axis] - from))[0]
  }

  /**
   * With groups the ranks are not what is drawn: the closest node before (`way` -1) or after `id` on the cross axis,
   * one level with it along the main axis first.
   */
  private beside(id: string, way: number) {
    const [main, cross, length] = this.direction === 'LR' ? (['x', 'y', 'width'] as const) : (['y', 'x', 'height'] as const)
    const rects = this.nodeRects()
    const own = rects.get(id)!
    let best: string | undefined
    let least = Infinity
    for (const [other, rect] of rects) {
      const distance = (rect[cross] - own[cross]) * way
      if (other === id || distance <= 0) continue
      const aside = Math.max(0, rect[main] - own[main] - own[length], own[main] - rect[main] - rect[length])
      const score = distance + aside * 4
      if (score < least) [best, least] = [other, score]
    }
    return best
  }

  private keyZoom(event: KeyboardEvent, factor: number) {
    event.preventDefault()
    this.zoomAround(factor)
  }

  /** @internal */
  protected async focusNode(id: string) {
    this.focusId = id
    await this.updateComplete
    this.renderRoot.querySelector<HTMLElement>(`.node[data-node-id="${CSS.escape(id)}"]`)?.focus()
  }

  /** @internal */
  protected handleFocusIn(event: FocusEvent) {
    const id = this.nodeIdFromEvent(event)
    if (!id) return
    this.focusId = id
    this.highlightId = id
    this.scheduleCard(id)
  }

  /** @internal */
  protected handleFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null
    if (next && (this.card?.contains(next) || this.contains(next))) return
    this.highlightId = null
    this.scheduleCardClose()
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Hover card

  private handleNodeEnter = (event: PointerEvent) => {
    const id = (event.currentTarget as HTMLElement).dataset.nodeId!
    if (this.drag || this.pan?.moved) return
    this.highlightId = id
    // The card opens from `handleNodeOver` (`pointerover` comes first), which knows the row under the pointer.
  }

  private handleNodeLeave = (event: PointerEvent) => {
    this.highlightId = null
    this.highlightPort = null
    if (event.pointerType !== 'touch') this.scheduleCardClose()
  }

  /** The `data-flow-port` of the row the event comes from, inside the node it reached. @internal */
  protected portFromEvent(event: Event): string | null {
    for (const target of event.composedPath()) {
      if (target === this || (target instanceof HTMLElement && target.classList.contains('node'))) break
      if (!(target instanceof HTMLElement)) continue
      if (target.dataset.flowPort) return target.dataset.flowPort
      if (target.classList.contains('row-more')) return MORE_ROWS
    }
    return null
  }

  /** The pointer moved onto another part of a node: a row lights its edges, and a row with `details` opens its own card. @internal */
  protected handleNodeOver(event: PointerEvent) {
    if (this.drag || this.pan?.moved) return
    const id = (event.currentTarget as HTMLElement).dataset.nodeId!
    const port = this.portFromEvent(event)
    if (port === MORE_ROWS) {
      if (this.highlightPort) this.highlightPort = null
      if (event.pointerType !== 'touch') this.scheduleCard(id, MORE_ROWS)
      return
    }
    const current = this.highlightPort
    if (port === null) {
      if (current) this.highlightPort = null
    } else if (current?.node !== id || current.port !== port) this.highlightPort = { node: id, port }
    if (event.pointerType === 'touch') return
    const row = port === null ? undefined : this.rowOf(id, port)
    this.scheduleCard(id, row?.details ? port : null)
  }

  /** @internal */
  protected scheduleCard(id: string, port: string | null = null) {
    clearTimeout(this.closeTimer)
    this.closeTimer = undefined
    if (this.noCard || this.draggingId) return
    if (this.cardId === id && this.cardPort === port) {
      // Back on the card that is open: a switch to another one that was about to happen is off.
      this.cancelPendingCard()
      return
    }
    const key = `${id}\u0000${port ?? ''}`
    if (this.openTimer !== undefined && this.pendingCard === key) return
    clearTimeout(this.openTimer)
    // Moving from one node's card to the next node's (or a row's) opens it at once, like a menu bar.
    const delay = this.cardId ? 0 : this.openDelay
    this.pendingCard = key
    this.openTimer = setTimeout(() => {
      this.openTimer = undefined
      this.pendingCard = null
      this.cardId = id
      this.cardPort = port
    }, delay)
  }

  private cancelPendingCard() {
    clearTimeout(this.openTimer)
    this.openTimer = undefined
    this.pendingCard = null
  }

  private scheduleCardClose() {
    this.cancelPendingCard()
    if (!this.cardId || this.closeTimer) return
    this.closeTimer = setTimeout(() => {
      this.closeTimer = undefined
      this.cardId = null
      this.cardPort = null
    }, this.closeDelay)
  }

  /** @internal */
  protected hideCard(now = false) {
    this.cancelPendingCard()
    if (now) {
      clearTimeout(this.closeTimer)
      this.closeTimer = undefined
      this.cardId = null
      this.cardPort = null
    } else this.scheduleCardClose()
  }

  private clearCardTimers() {
    this.cancelPendingCard()
    clearTimeout(this.closeTimer)
    this.closeTimer = undefined
  }

  private handleCardEnter = () => {
    clearTimeout(this.closeTimer)
    this.closeTimer = undefined
  }

  private handleCardKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    const id = this.cardId
    this.hideCard(true)
    if (id) void this.focusNode(id)
  }

  private handleCardLeave = () => {
    if (this.card?.matches(':focus-within')) return
    this.scheduleCardClose()
  }

  private stopCardPositioning() {
    this.cleanupCard?.()
    this.cleanupCard = null
  }

  private syncCard() {
    const card = this.card
    if (!card) return
    const node = this.cardId ? this.renderRoot.querySelector<HTMLElement>(`.node[data-node-id="${CSS.escape(this.cardId)}"]`) : null
    // A row's card sits next to the row.
    const row =
      node && this.cardId && this.cardPort !== null
        ? this.cardPort === MORE_ROWS
          ? node.querySelector<HTMLElement>('.row-more')
          : this.portElements(node, this.cardId, this.cardPort)[0]
        : null
    const anchor = row ?? node
    this.stopCardPositioning()
    if (!anchor) {
      if (card.matches(':popover-open')) card.hidePopover()
      return
    }
    try {
      if (!card.matches(':popover-open')) card.showPopover()
    } catch {
      return
    }
    const gap = this.readPixels('--c2-flow__card--offset', 8)
    // A row's card goes beside its node, where it does not cover the rows below.
    const placement = this.direction === 'LR' && this.cardPort === null ? 'bottom' : 'right'
    this.cleanupCard = autoUpdate(anchor, card, async () => {
      const { x, y } = await computePosition(anchor, card, {
        placement,
        strategy: 'fixed',
        middleware: [offset(gap), flip({ padding: 8 }), shift({ padding: 8 })],
      })
      card.style.left = `${x}px`
      card.style.top = `${y}px`
    })
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Context menu

  /** @internal */
  protected buildMenu(context: ContextMenuContext) {
    const { node = null, edge = null } = (context.data ?? {}) as { node?: FlowNode | null; edge?: FlowEdge | null }
    const defaultItems = this.menuItems(node, edge)
    const custom = this.renderContextMenu?.({ node, edge, defaultItems, x: context.x, y: context.y })
    const rows = custom === undefined ? (defaultItems === nothing ? null : defaultItems) : custom
    if (rows !== null && rows !== undefined && rows !== nothing && rows !== false) {
      this.menuNode = node
      this.menuEdge = edge
      this.hideCard(true)
    }
    return rows
  }

  private readonly renderMenu = (context: ContextMenuContext) => this.buildMenu(context)

  /** Tells the menu what it opens on. @internal */
  protected handleMenuRequest(event: Event) {
    const node = this.byId.get(this.nodeIdFromEvent(event) ?? '')
    if (node) provideContextMenuData(event, this, { node })
  }

  /**
   * The built-in rows for a node, an edge or the canvas. The view controls belong to the canvas: a node only has a row
   * when some of its rows are folded, to show them.
   * @internal
   */
  protected menuItems(node: FlowNode | null, edge: FlowEdge | null): unknown {
    if (!node) return edge ? nothing : this.viewItems()
    if (!this.foldsRows(node.id)) return nothing
    const open = this.expanded.has(node.id)
    return html`<c2-menu-item value="flow:toggle-rows" aria-keyshortcuts="Shift+Enter"
      >${this.menuIcon(open ? MENU_ICONS.hideRows : MENU_ICONS.showRows)}${this.msg.t(open ? 'showFewerRows' : 'showAllRows')}<c2-kbd slot="shortcut"
        >⇧↵</c2-kbd
      ></c2-menu-item
    >`
  }

  /** @internal */
  protected menuIcon(icon: unknown) {
    return html`<svg
      slot="prefix-icon"
      part="menu-icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      ${icon}
    </svg>`
  }

  private viewItems() {
    const lr = this.direction === 'LR'
    // Written the way each platform's own menus do: ⌘+ on Apple platforms, Ctrl + + elsewhere.
    const mod = isApplePlatform() ? '⌘' : 'Ctrl '
    return html`
      <c2-menu-item value="flow:zoom-in" keep-open aria-keyshortcuts=${ariaKeyShortcuts(ZOOM_IN_KEYS)}
        >${this.menuIcon(MENU_ICONS.zoomIn)}${this.msg.t('zoomIn')}<c2-kbd slot="shortcut">${mod}+</c2-kbd></c2-menu-item
      >
      <c2-menu-item value="flow:zoom-out" keep-open aria-keyshortcuts=${ariaKeyShortcuts(ZOOM_OUT_KEYS)}
        >${this.menuIcon(MENU_ICONS.zoomOut)}${this.msg.t('zoomOut')}<c2-kbd slot="shortcut">${mod}−</c2-kbd></c2-menu-item
      >
      <c2-menu-item value="flow:fit" aria-keyshortcuts=${ariaKeyShortcuts(FIT_KEYS)}
        >${this.menuIcon(MENU_ICONS.fit)}${this.msg.t('fitView')}<c2-kbd slot="shortcut">${mod}0</c2-kbd></c2-menu-item
      >
      <hr />
      <h6>${this.msg.t('layout')}</h6>
      <c2-menu-item type="radio" name="flow-direction" value="flow:direction-lr" .checked=${lr}>${this.msg.t('leftToRight')}</c2-menu-item>
      <c2-menu-item type="radio" name="flow-direction" value="flow:direction-tb" .checked=${!lr}>${this.msg.t('topToBottom')}</c2-menu-item>
      <c2-menu-item value="flow:auto-layout" ?disabled=${!this.custom}>${this.menuIcon(MENU_ICONS.layout)}${this.msg.t('autoLayout')}</c2-menu-item>
      <c2-menu-item type="checkbox" value="flow:lock" .checked=${this.locked}>${this.msg.t('lockLayout')}</c2-menu-item>
    `
  }

  /** @internal */
  protected handleMenuSelect(event: CustomEvent<ContextMenuSelectEventDetail>) {
    const { value, checked, data } = event.detail
    const node = this.menuNode
    const edge = this.menuEdge
    switch (value) {
      case 'flow:toggle-rows':
        if (node) this.userToggleRows(node.id)
        return
      case 'flow:details':
        if (node) this.select(node.id, true)
        return
      case 'flow:zoom-in':
        return this.zoomIn()
      case 'flow:zoom-out':
        return this.zoomOut()
      case 'flow:fit':
        this.viewTouched = false
        return this.fitView()
      case 'flow:direction-lr':
        return this.setDirection('LR')
      case 'flow:direction-tb':
        return this.setDirection('TB')
      case 'flow:auto-layout':
        return this.resetLayout()
      case 'flow:lock':
        this.locked = checked
        return
    }
    this.dispatchEvent(new CustomEvent<FlowMenuSelectDetail>('flow-menu-select', { detail: { value, checked, data, node, edge } }))
  }

  /** The rows' own `menu-select` bubbles out of the menu; the flow reports it as `flow-menu-select` instead. */
  private stopMenuSelect = (event: Event) => event.stopPropagation()

  // ---------------------------------------------------------------------------------------------------------------
  // Lifecycle

  /**
   * Pins the `position` a node arrived with, or changed to. A node's first position does not override a saved one,
   * and a value seen before is not applied again, so it never undoes the user's drag. Returns the ids it pinned.
   */
  private applyNodePositions(nodes: FlowNode[]) {
    const applied = new Set<string>()
    for (const node of nodes) {
      const p = node.position
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
      const signature = `${p.x},${p.y}`
      const previous = this.appliedPositions.get(node.id)
      if (previous === signature) continue
      this.appliedPositions.set(node.id, signature)
      if (previous === undefined && this.pinned[node.id]) continue
      this.pinned[node.id] = { x: p.x, y: p.y }
      this.custom = true
      applied.add(node.id)
    }
    return applied
  }

  override willUpdate(changed: PropertyValues<this>) {
    if (changed.has('playbackRate')) this.run.setRate(this.usableRate())
    if (changed.has('recording')) {
      this.loadRecording()
      // The first message is not in the markup a server drew; see `send()`.
      if (!this.hasUpdated && !isServer && this.run.steps.length) void this.updateComplete.then(() => this.requestUpdate())
    }
    // The first render draws the start of the run, as the server did, wherever the application has moved it since.
    this.runStatuses = this.hasUpdated ? this.run.statuses() : this.run.statuses(0)
    if (!isServer && (!this.storageLoaded || (changed.has('storageKey') && this.hasUpdated))) this.loadStorage()
    let applied = new Set<string>()
    if (changed.has('nodes')) {
      const nodes = Array.isArray(this.nodes) ? this.nodes : []
      if (nodes !== this.nodes) this.nodes = nodes
      this.byId = new Map(nodes.map((node) => [node.id, node]))
      applied = this.applyNodePositions(nodes)
    }
    if (changed.has('edges')) {
      if (!Array.isArray(this.edges)) this.edges = []
      this.edgeLabels = new Map()
      for (const edge of this.edges) {
        // An edge between rows is read with its own label (`relation()`), not as the label of its pair of nodes.
        if (portId(edge.sourcePort) || portId(edge.targetPort)) continue
        const key = pairKey(edge.source, edge.target)
        if (!this.edgeLabels.has(key) && edge.label?.trim()) this.edgeLabels.set(key, edge.label.trim())
      }
    }
    if (changed.has('nodes') || changed.has('edges')) {
      const joined = this.edges.filter((edge) => this.byId.has(edge.source) && this.byId.has(edge.target))
      this.flight.keepOnly(new Set(joined.map(edgeKey)))
    }
    // Which rows show depends on the edges, the limit and the open nodes as well as on the rows.
    const own = changed as Map<PropertyKey, unknown>
    if (
      changed.has('nodes') ||
      changed.has('renderNode') ||
      changed.has('direction') ||
      changed.has('edges') ||
      changed.has('rowLimit') ||
      own.has('expanded')
    ) {
      this.portsDirty = true
    }
    if (changed.has('edges')) {
      this.linkedPorts = new Map()
      for (const edge of this.edges) {
        for (const [id, port] of [
          [edge.source, portId(edge.sourcePort)],
          [edge.target, portId(edge.targetPort)],
        ] as const) {
          if (!port) continue
          let ports = this.linkedPorts.get(id)
          if (!ports) this.linkedPorts.set(id, (ports = new Set()))
          ports.add(port)
        }
      }
    }
    if (this.highlightPort && !this.byId.has(this.highlightPort.node)) this.highlightPort = null
    if (changed.has('nodes') || changed.has('groups')) this.tree = groupTree(this.nodes, Array.isArray(this.groups) ? this.groups.filter(Boolean) : [])
    const ids = this.nodes.map((node) => node.id).join('\u0000')
    const key = `${ids}\u0001${this.edges.map((edge) => `${edge.source}\u0000${edge.target}`).join('\u0001')}\u0002${[...this.tree.ofNode].map(([id, path]) => [id, ...path].join('\u0000')).join('\u0001')}`
    if (this.layoutDirection !== null && this.direction !== this.layoutDirection && !changed.has('storageKey')) {
      // The direction was set from outside: a custom layout drawn for the other axis no longer applies.
      this.pinned = {}
      this.custom = false
    }
    const topologyChanged = key !== this.topologyKey
    // Other groups round the same graph are not an edit: an automatic layout is made again for them.
    const graphChanged = key.slice(0, key.indexOf('\u0002')) !== this.topologyKey.slice(0, this.topologyKey.indexOf('\u0002'))
    if (topologyChanged || this.direction !== this.layoutDirection || changed.has('storageKey')) {
      const edited =
        graphChanged && this.hasUpdated && this.positions.size > 0 && this.direction === this.layoutDirection && !changed.has('storageKey') ? applied : null
      const nodesChanged = ids !== this.topologyKey.slice(0, this.topologyKey.indexOf('\u0001'))
      this.topologyKey = key
      this.placeNodes(edited, nodesChanged)
    } else if (applied.size) this.relayout()
    // A new least zoom refits a view the user has not panned or zoomed.
    if (changed.has('fitMinZoom') && this.hasUpdated && !this.viewTouched) this.fitted = false
  }

  /**
   * Lays out a new graph, or a new direction. `edited`, when only the graph changed, holds the nodes placed by their own
   * `position`; `nodesChanged` tells a change of the nodes from one of the edges alone.
   * @internal
   */
  protected placeNodes(_edited: Set<string> | null, _nodesChanged: boolean) {
    this.relayout()
    this.fitted = false
    this.followed = -1
  }

  override firstUpdated() {
    this.observe()
  }

  override updated(changed: PropertyValues<this>) {
    if (isServer) return
    if (changed.has('nodes')) {
      this.observe()
      const previous = changed.get('nodes') as FlowNode[] | undefined
      if (this.selected !== null && !this.byId.has(this.selected) && previous?.some((node) => node.id === this.selected)) this.select(null)
    }
    this.measure()
    if (!this.fitted && !this.viewTouched) this.fitView()
    if (this.run.steps.length) {
      this.syncBeams()
      this.followStep()
    }
    if (changed.has('recording') && (this.run.steps.length || changed.get('recording')?.length)) this.emitPlayback('load')
    else if (changed.has('playbackRate') && this.run.steps.length) this.emitPlayback('rate')
    const own = changed as Map<PropertyKey, unknown>
    if (own.has('cardId') || own.has('cardPort') || changed.has('nodes') || changed.has('direction')) this.syncCard()
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Render

  private context(node: FlowNode): FlowRenderContext {
    return { node, status: this.statusFor(node), selected: node.id === this.selected, direction: this.direction }
  }

  private icon(status: FlowStatus, part?: string) {
    return html`<span class="status status--${status}" part=${part ?? nothing} aria-hidden="true"><svg viewBox="0 0 16 16">${STATUS_ICONS[status]}</svg></span>`
  }

  private defaultNode(node: FlowNode) {
    const status = this.statusFor(node)
    return html`<div class="body">
        ${this.icon(status)} ${node.icon ? html`<span class="node-icon" aria-hidden="true">${node.icon}</span>` : nothing}
        <span class="text"> ${this.renderLabel(node)} ${node.description ? html`<span class="description">${node.description}</span>` : nothing} </span>
        ${node.meta ? html`<span class="meta">${node.meta}</span>` : nothing}
      </div>
      ${this.renderRows(node)}`
  }

  /** The label in the default body. @internal */
  protected renderLabel(node: FlowNode): unknown {
    return html`<span class="label">${node.label}</span>`
  }

  /** The order the shown rows of `node` are drawn in. @internal */
  protected orderRows(_node: FlowNode, rows: FlowNodeRow[]): FlowNodeRow[] {
    return rows
  }

  /** What a variant adds to row `row`: classes, and what it draws at the start. @internal */
  protected rowExtras(_node: FlowNode, _row: FlowNodeRow, _shown: number): { classes?: string; start?: unknown } {
    return {}
  }

  /** What a variant adds to `node`: classes, another role, and what it draws over it. @internal */
  protected nodeExtras(_node: FlowNode): { classes?: string; role?: string; over?: unknown } {
    return {}
  }

  /** What a variant adds to the canvas: classes, a tab stop, and its name when it takes focus. @internal */
  protected canvasExtras(): { classes?: string; tabindex?: number; label?: string } {
    return {}
  }

  /** The classes a variant adds to the line, the ends and the label of the edge with key `key`. @internal */
  protected edgeClasses(_key: string): string {
    return ''
  }

  /** The rows of the default body; see {@link FlowNodeRow}. */
  private renderRows(node: FlowNode) {
    const { shown, hidden } = this.visibleRows(node)
    if (!shown.length) return nothing
    const rows = this.orderRows(node, shown)
    // A row without an icon keeps the icon's room when another row has one, so the labels line up.
    const icons = rows.some((row) => row.icon)
    return html`<div class="rows">
      ${rows.map((row) => {
        const { classes, start } = this.rowExtras(node, row, shown.length)
        const highlighted = this.litRows.has(`${node.id}\u0000${row.id}`)
        return html`<div class=${`row${highlighted ? ' is-highlighted' : ''}${classes ? ` ${classes}` : ''}`} data-flow-port=${row.id}>
          ${start ?? nothing} ${icons ? html`<span class="row-icon" aria-hidden="true">${row.icon ?? nothing}</span>` : nothing}
          <span class="row-label">${row.label}</span>
          ${row.meta ? html`<span class="row-meta">${row.meta}</span>` : nothing}
        </div>`
      })}
      ${
        this.foldsRows(node.id)
          ? html`<div class="row row-more" aria-hidden="true">${hidden.length ? this.msg.t('moreRows', hidden.length) : this.msg.t('fewerRows')}</div>`
          : nothing
      }
    </div>`
  }

  private defaultCard(node: FlowNode) {
    const status = this.statusFor(node)
    const rows = [...(node.meta ? [[this.msg.t('duration'), node.meta] as [string, string]] : []), ...detailRows(node.details)]
    return html`<div class="card-content status--${status}">
      <div class="card-head">
        ${this.icon(status, 'card-marker')}
        <span class="text">
          <span class="card-title">${node.label}</span>
          ${node.description ? html`<span class="description">${node.description}</span>` : nothing}
        </span>
      </div>
      <div class="card-status">${this.msg.t(STATUS_MESSAGES[status])}</div>
      ${
        rows.length
          ? html`<dl class="card-details">
              ${rows.map(
                ([term, value]) =>
                  html`<dt>${term}</dt>
                    <dd>${value}</dd>`,
              )}
            </dl>`
          : nothing
      }
    </div>`
  }

  /** The card of a row with `details`: the row's name and `meta`, then its details. */
  private defaultRowCard(node: FlowNode, row: FlowNodeRow, qualified = true) {
    const rows = detailRows(row.details)
    return html`<div class="card-content">
      <div class="card-head">
        <span class="text">
          <span class="card-title">${qualified ? `${node.label}.${row.label}` : row.label}</span>
          ${row.meta ? html`<span class="description">${row.meta}</span>` : nothing}
        </span>
      </div>
      ${
        rows.length
          ? html`<dl class="card-details">
              ${rows.map(
                ([term, value]) =>
                  html`<dt>${term}</dt>
                    <dd>${value}</dd>`,
              )}
            </dl>`
          : nothing
      }
    </div>`
  }

  /** An arrowhead at the end of an edge, pointing into the target through the side the edge arrives by. @internal */
  protected arrow(classes: string, end: FlowPoint, angle: number) {
    return html`<span
      class=${`arrow ${classes}`}
      style=${`transform: translate(${end.x}px, ${end.y}px) rotate(${angle}deg) translate(var(--_arrow-offset), -50%)`}
    ></span>`
  }

  /** The end of an edge drawn as `marker`, at `at`, pointing into its node by `angle`. */
  private marker(marker: FlowEdgeMarker, classes: string, at: FlowPoint, angle: number) {
    if (marker === 'arrow') return this.arrow(classes, at, angle)
    const paths = MARKER_PATHS[marker]
    if (!paths) return nothing
    return html`<span
      class=${`marker ${classes}`}
      style=${`transform: translate(${at.x}px, ${at.y}px) rotate(${angle}deg) translate(var(--_arrow-offset), -50%)`}
      ><svg viewBox="-20 -6 20 12">${paths}</svg></span
    >`
  }

  /** Whether `edge` leaves or arrives at row `port` of node `node`. */
  private touchesPort(edge: FlowEdge, { node, port }: { node: string; port: string }) {
    return (edge.source === node && portId(edge.sourcePort) === port) || (edge.target === node && portId(edge.targetPort) === port)
  }

  /**
   * The hovered row, when edges meet it: those edges are then the highlighted ones (rather than every edge of its node),
   * and the rows at both of their ends light up.
   */
  private activePort() {
    const port = this.highlightPort
    if (!port || port.node !== this.highlightId) return null
    return this.edges.some((edge) => this.touchesPort(edge, port)) ? port : null
  }

  private groupLabel(id: string) {
    return this.tree.groups.find((group) => group.id === id)?.label ?? ''
  }

  /** The frames of the groups, behind the edges and the nodes. Each node says which it is in, so they are not read. */
  private renderGroups() {
    if (!this.tree.ofNode.size) return nothing
    const frames = groupRects(this.tree, this.nodeRects(), this.groupSpace)
    return html`<div class="groups" aria-hidden="true">
      ${repeat(
        this.tree.groups.filter(({ id }) => frames.has(id)),
        ({ id }) => id,
        ({ id, label, icon, color, background }) => {
          const { x, y, width, height } = frames.get(id)!
          return html`<div
            class=${`group${colourOf(color) ? ' is-coloured' : ''}`}
            data-group-id=${id}
            style=${styleMap({
              transform: `translate(${x}px, ${y}px)`,
              width: `${width}px`,
              height: `${height}px`,
              '--_group-color': colourOf(color),
              '--_group-background': colourOf(background),
            })}
          >
            <div class="group-label">${icon ? html`<span class="node-icon">${icon}</span>` : nothing}<span class="group-name">${label}</span></div>
          </div>`
        },
      )}
    </div>`
  }

  /** @internal */
  protected renderEdges(port: { node: string; port: string } | null) {
    const highlight = this.highlightId ?? this.selected
    const paths: unknown[] = []
    const marks: unknown[] = []
    const rects = this.nodeRects()
    const busiest = this.edges.reduce((max, edge) => (this.byId.has(edge.source) && this.byId.has(edge.target) ? Math.max(max, rateOf(edge.rate)) : max), 0)
    const chips = this.chips
    this.names = this.namesOf(chips.length > 1 ? [...this.playedChips, ...this.flight.chipsByLastSend] : chips)
    this.paths = new Map()
    const spots: FlowPoint[] = []
    const labels: FlowPoint[] = []
    this.edges.forEach((edge, index) => {
      const own = this.routeOf(edge, index, this.positions, rects)
      if (!own) return
      const route = spreadLabel(own, spots, labels)
      spots.push(route.mid)
      if (edge.label?.trim()) labels.push(route.mid)
      const back = this.graph.backEdges.has(index) && !this.sidedEdge(edge)
      const edgeClass = edgeState(this.statusFor(this.byId.get(edge.source)!), this.statusFor(this.byId.get(edge.target)!))
      const on = port ? this.touchesPort(edge, port) : highlight !== null && (edge.source === highlight || edge.target === highlight)
      const key = edgeKey(edge)
      if (!this.paths.has(key)) this.paths.set(key, route)
      const line = LINES.has(edge.line) ? ` line--${edge.line}` : ''
      const states = `${on ? ' is-highlighted' : ''}${this.edgeClasses(key)}`
      paths.push(svg`<path class=${`edge edge--${edgeClass}${back ? ' edge--back' : ''}${line}${states}`} d=${route.d}></path>`)
      const rate = rateOf(edge.rate)
      // A tail, then the bright head over it. An edge without a rate keeps their places in the list: the streams after it
      // would otherwise move to other elements, and restart, when its rate starts or stops.
      for (const layer of ['tail', 'head']) {
        paths.push(
          rate
            ? svg`<path class=${`traffic traffic--${layer}${on ? ' is-highlighted' : ''}`} style=${`--_gap: ${trafficGap(rate, busiest)}`} d=${route.d}></path>`
            : nothing,
        )
      }
      // The arrowhead and the label take the edge's colour from a `mark--<state>` class of their own.
      const classes = `mark--${edgeClass}${states}`
      marks.push(this.marker(markerOf(edge.targetMarker, 'arrow'), classes, route.end, route.angle))
      marks.push(this.marker(markerOf(edge.sourceMarker, 'none'), classes, route.start, route.startAngle))
      const label = edge.label?.trim()
      if (label && !this.names.has(key)) marks.push(this.renderEdgeLabel(label, key, route.mid, `edge-label ${classes}`))
    })
    const dim = highlight !== null && this.byId.has(highlight)
    return html`<svg class="edges${dim ? ' has-highlight' : ''}" aria-hidden="true">${paths}${this.renderBeams(chips)}</svg>
      <div class="edge-marks${dim ? ' has-highlight' : ''}" aria-hidden="true">${marks}</div>`
  }

  /** @internal */
  protected renderEdgeLabel(label: string, _key: string, at: FlowPoint, classes: string): unknown {
    return html`<span class=${classes} style=${`transform: translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`}>${label}</span>`
  }

  /**
   * The light of each message on its way: a glow, a tail and a bright head, strokes of the edge's own path that the
   * style sheet moves along it. The hit band over them takes a press anywhere on the edge.
   */
  private renderBeams(chips: FlowChip[]) {
    return svg`<g>${repeat(
      chips.filter((chip) => this.paths.has(chip.edge)),
      (chip) => chip.key,
      ({ key, edge, back, kind, color, duration }) => {
        const { d } = this.paths.get(edge)!
        return svg`<g
          class=${`beam message--${kind}${back ? ' is-back' : ''}`}
          data-step=${key < 0 ? -1 - key : nothing}
          style=${`--_duration: ${duration}ms${color ? `; --_message-color: ${color}` : ''}`}
        >
          <path class="beam-glow" pathLength="100" d=${d}></path>
          <path class="beam-tail" pathLength="100" d=${d}></path>
          <path class="beam-head" pathLength="100" d=${d}></path>
          <path class="beam-hit" data-message-key=${key} d=${d}></path>
        </g>`
      },
    )}</g>`
  }

  /** What shows on each edge while a message passes, in place of the edge's own label: the name of the last one sent that has one. */
  private namesOf(chips: FlowChip[]): Map<string, { chip: FlowChip; custom: boolean; content: unknown }> {
    const names = new Map<string, { chip: FlowChip; custom: boolean; content: unknown }>()
    for (const chip of chips) {
      const { kind, messages } = chip
      const own = this.renderMessage?.({ message: messages[0], messages: [...messages], kind })
      const custom = own !== undefined
      const content = custom ? own : this.messageText(messages)
      if (content !== null && content !== nothing && content !== '') names.set(chip.edge, { chip, custom, content })
    }
    return names
  }

  /** The names of the messages of one beam, unless they are too many to read, and how many the messages are. */
  private messageText(messages: FlowMessage[]): string {
    // A label may come from data, whatever its declared type.
    const labels = [...new Set(messages.map(({ label }) => (typeof label === 'string' || typeof label === 'number' ? String(label).trim() : '')))]
    const named = labels.length <= 2 && (labels.length === 1 || !labels.includes('')) ? labels.filter(Boolean) : []
    const count = messages.length > Math.max(1, named.length) ? this.msg.t('messageCount', messages.length) : ''
    return [named.join(' · '), count].filter(Boolean).join(' ')
  }

  /**
   * The name of the last message on each edge, still, halfway along it: above an edge that runs across, where it would
   * hide the light on a short one, and over the nodes, which could cut its ends.
   */
  private renderMessages() {
    if (!this.names.size) return nothing
    const rects = [...this.nodeRects().values()]
    return repeat(
      this.names.values(),
      ({ chip }) => chip.key,
      ({ chip: { key, edge, kind, color }, custom, content }) => {
        const route = this.paths.get(edge)
        if (!route) return nothing
        const { mid, start, end } = route
        const across = Math.abs(end.x - start.x) > Math.abs(end.y - start.y)
        const lift = across ? 'calc(-100% - 8px)' : '-50%'
        // The name can lie over nodes, at the ends of a short edge or on the way of a long one: only the part clear of
        // them takes a press.
        const top = across ? mid.y - 32 : mid.y - 12
        const beside = rects.filter((rect) => rect.y < top + 24 && rect.y + rect.height > top)
        const clear = Math.min(...beside.map((rect) => Math.max(0, rect.x - mid.x, mid.x - rect.x - rect.width)))
        const room = `min(100%, ${Number.isFinite(clear) ? Math.round(clear * 2) : 9999}px)`
        return html`<div
          class=${`message--${kind} ${custom ? 'message-custom' : 'message-label'}`}
          part="message"
          data-message-key=${key}
          style=${`transform: translate(${mid.x}px, ${mid.y}px) translate(-50%, ${lift})${color ? `; --_message-color: ${color}` : ''}`}
        >
          ${content}<span class="message-press" style=${`width: ${room}${across ? '' : '; bottom: 50%; transform: translate(-50%, 50%)'}`}></span>
        </div>`
      },
    )
  }

  /**
   * Where edge `edge` meets its nodes, with the nodes at `positions`; null when an end is missing. An end on a row
   * (a measured port) uses the row's `left` or `right` side: the one the edge names, else the one facing the other
   * end. Any other end uses its own side, else the default of the direction.
   */
  private endsOf(edge: FlowEdge, positions: Map<string, FlowPoint> = this.positions, rects?: Map<string, Rect>): EdgeEnds | null {
    const a = rects?.get(edge.source) ?? this.rectOf(edge.source, positions)
    const b = rects?.get(edge.target) ?? this.rectOf(edge.target, positions)
    if (!a || !b) return null
    const sourcePort = portId(edge.sourcePort)
    const targetPort = portId(edge.targetPort)
    const sp = sourcePort ? this.ports.get(edge.source)?.get(sourcePort) : undefined
    const tp = targetPort ? this.ports.get(edge.target)?.get(targetPort) : undefined
    const defaults = defaultSides(this.direction)
    const facing = facingSides(a, b)
    const rowSide = (side: unknown, auto: 'left' | 'right') => (side === 'left' || side === 'right' ? side : auto)
    const source = sp ? rowSide(edge.sourceSide, facing.source) : isSide(edge.sourceSide) ? edge.sourceSide : defaults.source
    const target = tp ? rowSide(edge.targetSide, facing.target) : isSide(edge.targetSide) ? edge.targetSide : defaults.target
    const anchors: EdgeAnchors = {}
    if (sp) anchors.start = rowPoint(a, source as 'left' | 'right', sp.top, sp.height)
    if (tp) anchors.end = rowPoint(b, target as 'left' | 'right', tp.top, tp.height)
    const ported = !!(sp || tp)
    // A foreign key between two tables a rank apart would otherwise run behind the table between them. Only the route
    // needs them, so only a caller drawing it passes the node rectangles.
    if (rects) {
      anchors.nodes = rects
      // A label is wider than it is high, so it needs room beside a line that runs down. Its width is a guess: it is
      // not drawn yet.
      const label = edge.label?.trim().length ?? 0
      if (label && this.direction === 'TB') anchors.room = Math.min(80, label * 3.5 + 10) + 8
    }
    if (ported && rects) anchors.obstacles = [...rects].filter(([id]) => id !== edge.source && id !== edge.target).map(([, rect]) => rect)
    return { a, b, sides: { source, target }, anchors, ported }
  }

  /** The rectangle of every node at `positions`, once per drawing, for the routes between rows to go round. @internal */
  protected nodeRects(positions: Map<string, FlowPoint> = this.positions) {
    const rects = new Map<string, Rect>()
    for (const id of positions.keys()) {
      const rect = this.rectOf(id, positions)
      if (rect) rects.set(id, rect)
    }
    return rects
  }

  /**
   * Whether edge `edge` meets a row or uses a side other than the default, so it is routed between sides rather than
   * along the axis.
   */
  private sidedEdge(edge: FlowEdge) {
    const ends = this.endsOf(edge)
    if (!ends) return false
    const defaults = defaultSides(this.direction)
    return ends.ported || ends.sides.source !== defaults.source || ends.sides.target !== defaults.target
  }

  /** The route of edge `edge` (number `index` of `edges`), with the nodes at `positions`; null when an end is missing. */
  private routeOf(edge: FlowEdge, index: number, positions: Map<string, FlowPoint> = this.positions, rects?: Map<string, Rect>): EdgeRoute | null {
    const ends = this.endsOf(edge, positions, rects ?? this.nodeRects(positions))
    if (!ends) return null
    const { a, b, sides, anchors } = ends
    return routeBetween(a, b, this.direction, this.edgeType, this.graph.backEdges.has(index), sides.source, sides.target, anchors)
  }

  /**
   * Where edges leave (`out`) or arrive (`in`) at each node, keyed by node id, then by side, or by `port\0side` for an
   * end on a row.
   */
  private edgeEnds(): NodeEnds {
    const ends: NodeEnds = new Map()
    const mark = (id: string, key: string, way: 'in' | 'out') => {
      let sides = ends.get(id)
      if (!sides) ends.set(id, (sides = new Map()))
      const entry = sides.get(key) ?? { in: false, out: false }
      entry[way] = true
      sides.set(key, entry)
    }
    for (const edge of this.edges) {
      const at = this.endsOf(edge)
      if (!at) continue
      mark(edge.source, at.anchors.start ? `${portId(edge.sourcePort)}\u0000${at.sides.source}` : at.sides.source, 'out')
      mark(edge.target, at.anchors.end ? `${portId(edge.targetPort)}\u0000${at.sides.target}` : at.sides.target, 'in')
    }
    return ends
  }

  /**
   * "After Idea." or, when an edge has a label, "Before Book the night bus, yes; Walk home, no." An edge between rows
   * names the rows: "After customers.id through customer_id." on `orders`.
   */
  private relation(word: 'after' | 'before', self: string, ids: string[]) {
    if (!ids.length) return ''
    const incoming = word === 'after'
    const parts: string[] = []
    let labelled = false
    // Two edges to one neighbour (through two rows) list it once, with both rows.
    for (const id of new Set(ids)) {
      const [source, target] = incoming ? [id, self] : [self, id]
      const between = this.edges.filter((edge) => edge.source === source && edge.target === target)
      const ported = between.filter((edge) => portId(edge.sourcePort) || portId(edge.targetPort))
      for (const edge of ported) {
        const [other, own] = incoming ? [portId(edge.sourcePort), portId(edge.targetPort)] : [portId(edge.targetPort), portId(edge.sourcePort)]
        const end = this.endLabel(id, other)
        const label = edge.label?.trim()
        labelled ||= !!label
        const part = own ? this.msg.t('throughRow', end, this.rowLabel(self, own)) : end
        parts.push(label ? `${part}, ${label}` : part)
      }
      if (ported.length === between.length && ported.length) continue
      const label = this.edgeLabels.get(pairKey(source, target))
      labelled ||= !!label
      parts.push(label ? `${this.labelOf(id)}, ${label}` : this.labelOf(id))
    }
    return this.msg.t(word, parts, labelled)
  }

  private renderNodeElement(node: FlowNode, index: number, ends: NodeEnds) {
    const status = this.statusFor(node)
    const p = this.positions.get(node.id) ?? { x: 0, y: 0 }
    const before = this.graph.predecessors.get(node.id) ?? []
    const after = this.graph.successors.get(node.id) ?? []
    const { shown, hidden } = this.visibleRows(node)
    // The node is one button to assistive technology, so its rows are read with its relations.
    const rowsText = [
      shown.length
        ? this.msg.t(
            'rows',
            shown.map((row) => (row.meta ? `${row.label} ${row.meta}` : row.label)),
          )
        : '',
      hidden.length ? this.msg.t('rowsHidden', hidden.length) : '',
    ]
      .filter(Boolean)
      .join(' ')
    const groups = (this.tree.ofNode.get(node.id) ?? []).map((id) => this.groupLabel(id)).reverse()
    const relations = [
      groups.length ? this.msg.t('inGroup', groups) : '',
      this.relation('after', node.id, before),
      this.relation('before', node.id, after),
      rowsText,
    ]
      .filter(Boolean)
      .join(' ')
    const context = this.context(node)
    const body = this.renderNode ? this.renderNode(context) : this.defaultNode(node)
    const extras = this.nodeExtras(node)
    const shape = node.shape && node.shape !== 'rect' && SHAPES.has(node.shape) ? node.shape : null
    const classes = [
      'node',
      `status--${status}`,
      shape ? `shape--${shape}` : '',
      shape && OUTLINES[shape] ? 'is-drawn' : '',
      node.id === this.selected ? 'is-selected' : '',
      node.id === this.draggingId ? 'is-dragging' : '',
      extras.classes ?? '',
    ]
    const sides = ends.get(node.id)
    const ports = this.ports.get(node.id)
    // A dot on every side an edge leaves or arrives by, or on the side of the row it meets; one place can take both.
    const handles = [...(sides ?? [])].flatMap(([key, end]) => {
      const [port, side] = key.includes('\u0000') ? key.split('\u0000') : [null, key]
      const box = port === null ? null : ports?.get(port)
      if (port !== null && !box) return []
      const classes = `handle handle--${side}${box ? ' handle--port' : ''}${end.in ? ' handle--in' : ''}${end.out ? ' handle--out' : ''}`
      return [html`<span class=${classes} style=${box ? rowTop(box) : nothing}></span>`]
    })
    return html`<div
      class=${classes.filter(Boolean).join(' ')}
      data-node-id=${node.id}
      role=${extras.role ?? 'button'}
      tabindex=${node.id === this.focusId ? 0 : -1}
      aria-label=${`${node.label}, ${this.msg.t(STATUS_MESSAGES[status]).toLowerCase()}${node.meta ? `, ${node.meta}` : ''}`}
      aria-describedby=${relations ? `relations-${index}` : nothing}
      style=${styleMap({
        transform: `translate(${p.x}px, ${p.y}px)`,
        '--_node-background': colourOf(node.background),
        '--_node-color': colourOf(node.color),
      })}
      @pointerenter=${this.handleNodeEnter}
      @pointerover=${this.handleNodeOver}
      @pointerleave=${this.handleNodeLeave}
    >
      ${shape && OUTLINES[shape] ? html`<svg class="shape" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${OUTLINES[shape]}</svg>` : nothing}
      <slot name=${`node:${node.id}`} @slotchange=${this.handleNodeSlotChange}>${body}</slot>
      ${handles} ${extras.over ?? nothing} ${relations ? html`<span id=${`relations-${index}`} class="visually-hidden">${relations}</span>` : nothing}
    </div>`
  }

  /**
   * Slotted content of a node changed: its ports are measured again. A slot with nothing assigned also fires
   * `slotchange` when its fallback (the body we render) changes, which must not start another render.
   */
  private handleNodeSlotChange = (event: Event) => {
    const slot = event.target as HTMLSlotElement
    const assigned = slot.assignedNodes()
    const previous = this.slotted.get(slot) ?? []
    this.slotted.set(slot, assigned)
    if (assigned.length === previous.length && assigned.every((node, i) => node === previous[i])) return
    this.portsDirty = true
    this.requestUpdate()
  }

  private renderCardContent() {
    const node = this.cardId ? this.byId.get(this.cardId) : undefined
    if (!node) return nothing
    if (this.cardPort === MORE_ROWS && !this.renderCard) {
      // The folded rows, by name and type.
      const hidden = this.visibleRows(node).hidden
      const more: FlowNodeRow = {
        id: MORE_ROWS,
        label: this.msg.t('moreRows', hidden.length),
        details: hidden.map((row): [string, string] => [row.label, row.meta ?? '']),
      }
      if (hidden.length) return this.defaultRowCard(node, more, false)
    }
    const row = this.cardPort !== null ? this.rowOf(node.id, this.cardPort) : undefined
    if (row) return this.renderCard ? this.renderCard({ ...this.context(node), row }) : this.defaultRowCard(node, row)
    const body = this.renderCard ? this.renderCard(this.context(node)) : this.defaultCard(node)
    return html`<slot name=${`card:${node.id}`}>${body}</slot>`
  }

  private renderActions() {
    const placement = ACTIONS_PLACEMENTS.includes(this.actionsPlacement) ? this.actionsPlacement : 'top'
    const vertical = placement === 'left' || placement === 'right'
    return html`<div
      class=${`actions actions--${placement}`}
      part="actions"
      role="toolbar"
      aria-label=${this.msg.t('flowActions')}
      aria-orientation=${vertical ? 'vertical' : 'horizontal'}
      ?hidden=${!this.slotPresence.has('actions')}
      @keydown=${this.handleActionsKeydown}
    >
      <slot name="actions" @slotchange=${this.slotPresence.handleSlotChange}></slot>
    </div>`
  }

  /** Arrow keys (along the toolbar's orientation), Home and End move focus between the enabled action buttons. */
  private handleActionsKeydown = (event: KeyboardEvent) => {
    const vertical = this.actionsPlacement === 'left' || this.actionsPlacement === 'right'
    const [prev, next] = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
    if (![prev, next, 'Home', 'End'].includes(event.key)) return
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('slot[name="actions"]')
    const items = (slot?.assignedElements({ flatten: true }) ?? []).filter(
      (el): el is HTMLElement => el instanceof HTMLElement && !el.hasAttribute('disabled') && !el.hidden,
    )
    if (!items.length) return
    const current = items.findIndex((el) => el === event.target || el.contains(event.target as Node))
    const last = items.length - 1
    const index =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : event.key === next
            ? current < 0 || current === last
              ? 0
              : current + 1
            : current <= 0
              ? last
              : current - 1
    event.preventDefault()
    items[index].focus()
  }

  override render() {
    const direction = this.direction === 'TB' ? 'tb' : 'lr'
    const extras = this.canvasExtras()
    const stageClasses = [
      'stage',
      `direction--${direction}`,
      this.panning ? 'is-panning' : '',
      this.locked ? 'is-locked' : '',
      this.outOfView ? 'is-out-of-view' : '',
      extras.classes ?? '',
    ]
    const ends = this.edgeEnds()
    const port = this.activePort()
    this.litRows = new Set(
      port
        ? this.edges
            .filter((edge) => this.touchesPort(edge, port))
            .flatMap((edge) => [`${edge.source}\u0000${portId(edge.sourcePort) ?? ''}`, `${edge.target}\u0000${portId(edge.targetPort) ?? ''}`])
        : [],
    )
    return html`
      <c2-context-menu
        exportparts="menu-icon"
        menu-label=${this.msg.t('flowMenu')}
        ?disabled=${this.noContextMenu}
        .renderContextMenu=${this.renderMenu}
        @context-menu-select=${this.handleMenuSelect}
        @menu-select=${this.stopMenuSelect}
      >
        <div
          class=${stageClasses.filter(Boolean).join(' ')}
          style=${`--_zoom: ${this.zoom}; background-position: ${this.tx}px ${this.ty}px`}
          tabindex=${extras.tabindex ?? nothing}
          role=${extras.label ? 'group' : nothing}
          aria-label=${extras.label ?? nothing}
          aria-describedby=${extras.label ? 'canvas-hint' : nothing}
          @pointerdown=${this.handlePointerDown}
          @pointermove=${this.handlePointerMove}
          @pointerup=${this.handlePointerUp}
          @pointercancel=${this.handlePointerUp}
          @wheel=${this.handleWheel}
          @scroll=${this.handleStageScroll}
          @keydown=${this.handleKeydown}
          @focusin=${this.handleFocusIn}
          @focusout=${this.handleFocusOut}
        >
          <div
            class="viewport"
            style=${`transform: translate(${this.tx}px, ${this.ty}px) scale(${this.zoom})`}
            @c2-context-menu-request=${this.handleMenuRequest}
          >
            ${this.renderGroups()} ${this.renderEdges(port)}
            ${repeat(
              this.nodes,
              (node) => node.id,
              (node, index) => this.renderNodeElement(node, index, ends),
            )}
            <div class="messages" aria-hidden="true">${this.renderMessages()}</div>
          </div>
        </div>
      </c2-context-menu>
      ${this.renderActions()}
      <div class="card" popover="manual" @pointerenter=${this.handleCardEnter} @pointerleave=${this.handleCardLeave} @keydown=${this.handleCardKeydown}>
        ${this.renderCardContent()}
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-flow': Flow
  }
}
