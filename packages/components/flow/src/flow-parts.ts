// What `c2-flow` and `c2-flow-editor` both read from the data, and how they place rows.
import { FLOW_SIDES } from './flow-geometry.js'
import type { FlowEdge, FlowNode, FlowNodeRow, FlowSide, FlowSize } from './flow-types.js'

/** How far a press moves, in pixels, before it is a drag. */
export const DRAG_THRESHOLD = 4
/** The size of a node that is not measured yet. */
export const ESTIMATED_SIZE: FlowSize = { width: 200, height: 56 }

/** The well-formed rows of a node. */
export const rowsOf = (node: FlowNode): FlowNodeRow[] =>
  Array.isArray(node.rows) ? node.rows.filter((row) => !!row && typeof row.id === 'string' && !!row.id) : []

export const pairKey = (source: string, target: string) => `${source}\u0000${target}`

/** A port id, or `undefined` for anything else (an empty string included). */
export const portId = (value: unknown): string | undefined => (typeof value === 'string' && value ? value : undefined)

export type EdgeIdentity = Pick<FlowEdge, 'source' | 'target' | 'sourcePort' | 'targetPort'>

/** Identity of an edge: its two nodes, and its two rows when it has any, since two tables can be linked by several columns. */
export const edgeKey = (edge: EdgeIdentity) => {
  const [sourcePort, targetPort] = [portId(edge.sourcePort), portId(edge.targetPort)]
  const pair = pairKey(edge.source, edge.target)
  return sourcePort || targetPort ? `${pair}\u0000${sourcePort ?? ''}\u0000${targetPort ?? ''}` : pair
}

export const isSide = (value: unknown): value is FlowSide => typeof value === 'string' && (FLOW_SIDES as readonly string[]).includes(value)

/** Where a row sits in its node, in canvas pixels from the top of the node's border box; `inset` is its top border. */
export interface PortBox {
  top: number
  height: number
  inset: number
}

/** Places a handle level with a row: `inset` turns the row's offset in the node's border box into one in its padding box. */
export const rowTop = (box: PortBox) => `top: ${box.top + box.height / 2 - box.inset}px`
