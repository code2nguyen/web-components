import { childrenOf, pathTo, updateNode } from './tree.ts'
import type { MindMapNode } from './mind-map-types'

// The edits only the editor makes, apart from `tree.ts` so that a map to read does not carry them. Immutable like the
// others: each returns a new root, or the same one when nothing changed.

/** Every node below `node`, at any depth. */
export function countDescendants(node: MindMapNode): number {
  return childrenOf(node).reduce((sum, child) => sum + 1 + countDescendants(child), 0)
}

/** A new root without the node `id` and its subtree. */
export function removeNode(root: MindMapNode, id: string): MindMapNode {
  const path = pathTo(root, id)
  if (!path || path.length < 2) return root
  const parent = path[path.length - 2]
  return updateNode(root, parent.id, (node) => ({ ...node, children: childrenOf(node).filter((child) => child.id !== id) }))
}

/** A new root with `nodes` inserted into the children of `parentId` at `index` (clamped). */
export function insertNodes(root: MindMapNode, parentId: string, index: number, nodes: MindMapNode[]): MindMapNode {
  return updateNode(root, parentId, (parent) => {
    const children = [...childrenOf(parent)]
    const at = Math.max(0, Math.min(index, children.length))
    children.splice(at, 0, ...nodes)
    return { ...parent, children }
  })
}

/**
 * A new root with the node `id` moved under `parentId` at `index`, counted in the children as they are before the
 * move. Moving a node into its own subtree returns the root unchanged.
 */
export function moveNode(root: MindMapNode, id: string, parentId: string, index: number): MindMapNode {
  const path = pathTo(root, id)
  if (!path || path.length < 2) return root
  const node = path[path.length - 1]
  if (pathTo(node, parentId)) return root
  const oldParent = path[path.length - 2]
  const oldIndex = childrenOf(oldParent).indexOf(node)
  const at = oldParent.id === parentId && oldIndex < index ? index - 1 : index
  return insertNodes(removeNode(root, id), parentId, at, [node])
}
