import type { MindMapNode, MindMapSide } from './mind-map-types'

/** Where a topic sits in the map, worked out once per change of the document. */
export interface TopicEntry {
  node: MindMapNode
  parent: MindMapNode | null
  /** 0 for the central topic. */
  level: number
  /** Position among its parent's children, in data order. */
  index: number
  /** 1-based position among its siblings in drawing order (right side, then left side, for first-level topics). */
  posInSet: number
  setSize: number
  side: MindMapSide | 'center'
  /** 0-based index of its first-level ancestor among the central topic's children; -1 for the central topic. */
  branch: number
  /** The branch colour set on its first-level ancestor, if any. */
  color: string | null
  /** Drawn: no folded ancestor. */
  visible: boolean
  /** Topics below it, at any depth. */
  descendants: number
}
