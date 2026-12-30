import type { FlowPoint, FlowSide } from './flow-types.js'

/**
 * `node-add`: the user asked for a new node. The editor does not create it: append a node with
 * `position` to `nodes` (and, when `source` is set, an edge from `source` to it to `edges`).
 */
export interface FlowNodeAddDetail {
  /** Top-left corner for the new node, in canvas pixels, ready to use as its `position`. */
  position: FlowPoint
  /** Set when the node was asked for by dropping a connection on empty canvas: the node the connection started from. */
  source?: string
  /** Set with `source`: the side of `source` the connection was drawn from, for the new edge's `sourceSide`. */
  sourceSide?: FlowSide
  /** Set with `source` when the connection was drawn from a row: the row, for the new edge's `sourcePort`. */
  sourcePort?: string
  /**
   * Set with `source`: the side of the new node that `position` puts on the drop point, facing the source (the side
   * opposite `sourceSide`), for the new edge's `targetSide`.
   */
  targetSide?: FlowSide
}

/**
 * `row-move`: the user moved row `row` of node `id` from index `from` to index `to` of its `rows`. The editor
 * does not reorder them: move the row in the node's `rows`.
 */
export interface FlowRowMoveDetail {
  id: string
  row: string
  /** Its index in `rows` before the move. */
  from: number
  /** Its index in `rows` after the move, counted once the row is taken out and put back. */
  to: number
}

/** `node-edit`: the user renamed a node with the inline editor. Update the node's `label`. */
export interface FlowNodeEditDetail {
  id: string
  /** The new label, trimmed. Never empty and never the current label. */
  label: string
}

/** `node-delete`: the user asked to delete a node. Remove it, and the edges that touch it. */
export interface FlowNodeDeleteDetail {
  id: string
}

/**
 * `edge-delete`: the user asked to delete the edge from `source` to `target` (between those rows, when it has ports).
 * Also the base of `edge-add`, which never names an edge that already exists, nor the same node twice unless between
 * two different rows of it (a table referencing itself).
 */
export interface FlowEdgeEventDetail {
  source: string
  target: string
  /** The edge's `sourcePort`, when it has one. */
  sourcePort?: string
  /** The edge's `targetPort`, when it has one. */
  targetPort?: string
}

/**
 * `edge-add`: the user connected `source` to `target`. Add an edge with these four fields to `edges`; the sides make
 * it leave and arrive where the user drew it.
 */
export interface FlowEdgeAddDetail extends FlowEdgeEventDetail {
  /**
   * The side of `source` whose handle the connection was dragged from; for a keyboard connection (`C`), the
   * outgoing side of the `direction`. Left out when the connection starts on a row (`sourcePort`): that end faces the
   * target by itself, wherever the nodes move.
   */
  sourceSide?: FlowSide
  /**
   * The side of `target` it arrives by: the handle it was dropped on, else the side of the target nearest the
   * pointer; for a keyboard connection, the incoming side of the `direction`. Left out when the connection ends on a
   * row (`targetPort`).
   */
  targetSide?: FlowSide
  /** Set when the connection was dragged from a row's handle: that row. */
  sourcePort?: string
  /** Set when the connection was dropped on a row of the target: that row. */
  targetPort?: string
}

/**
 * `edge-edit`: the user changed the label of the edge from `source` to `target` with the inline editor. Set the
 * edge's `label`, or remove it when `label` is empty.
 */
export interface FlowEdgeEditDetail {
  source: string
  target: string
  sourcePort?: string
  targetPort?: string
  /** The new label, trimmed. Empty when the user cleared it; never the current label. */
  label: string
}
