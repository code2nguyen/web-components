import { defineMessages } from '@c2n/core/localize.js'

const en = {
  rename: 'Rename',
  editLabel: 'Edit label',
  delete: 'Delete',
  /** The Delete key as the menu's shortcut hint shows it. */
  deleteKey: 'Del',
  addNode: 'Add node',
  alreadyConnected: (node: string) => `${node} is already connected to every other node.`,
  connectPrompt: (source: string, target: string) => `Connect ${source} to ${target}. Arrow keys or Tab choose another node, Enter connects, Escape cancels.`,
  connectTarget: (node: string, position: number, total: number) => `${node}, ${position} of ${total}`,
  connected: (source: string, target: string) => `Connected ${source} to ${target}.`,
  connectionCancelled: 'Connection cancelled.',
  /** `label` is empty for an unlabelled edge; `total` is 0 when the edge is not one of several being stepped through. */
  edgeSelected: (source: string, target: string, label: string, position: number, total: number) =>
    `Edge from ${source} to ${target}${label ? `, labelled ${label}` : ''}${total ? `, ${position} of ${total},` : ''} selected. Delete removes it, F2 edits its label.`,
  noEdges: (node: string) => `${node} has no edges.`,
  renameNode: (node: string) => `Rename ${node}`,
  edgeLabelField: (source: string, target: string) => `Label of the edge from ${source} to ${target}`,
  rowsShown: (node: string) => `All rows of ${node} shown.`,
  rowsFolded: (node: string) => `Rows of ${node} folded.`,
  dragToReorder: 'Drag to reorder',
  moveRowUp: 'Move row up',
  moveRowDown: 'Move row down',
  /** `R` on a node: the row picked first, its position and how many rows can move. */
  rowMovePrompt: (node: string, row: string, position: number, total: number) =>
    `Reordering the rows of ${node}. ${row}, ${position} of ${total}. Up and down arrows pick a row, Alt with an arrow moves it, Enter or Escape ends.`,
  rowPicked: (row: string, position: number, total: number) => `${row}, ${position} of ${total}`,
  rowMoved: (row: string, position: number, total: number) => `${row} moved to ${position} of ${total}.`,
  rowMoveEnded: 'Done reordering rows.',
  dragToConnect: 'Drag to connect',
  emptyFlow: 'Empty flow',
  emptyHint: 'Press N or Enter to add a node.',
}

/** The text only `c2-flow-editor` shows; the rest of its text is the flow's. */
export const flowEditorMessages = defineMessages('flow-editor', en)
