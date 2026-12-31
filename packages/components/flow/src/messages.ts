import { defineMessages } from '@c2n/core/localize.js'

const en = {
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fitView: 'Fit view',
  layout: 'Layout',
  leftToRight: 'Left to right',
  topToBottom: 'Top to bottom',
  autoLayout: 'Auto layout',
  lockLayout: 'Lock layout',
  /** The nodes before or after a node; `labelled` when an edge carries a label, so its items hold a comma. */
  after: (items: string[], labelled: boolean) => `After ${items.join(labelled ? '; ' : ', ')}.`,
  before: (items: string[], labelled: boolean) => `Before ${items.join(labelled ? '; ' : ', ')}.`,
  /** An edge between rows, read on one of its nodes: the far end (`customers.id`), then this node's own row. */
  throughRow: (end: string, row: string) => `${end} through ${row}`,
  /** The rows of a node, each its label and its `meta`. */
  rows: (items: string[]) => `Rows: ${items.join(', ')}.`,
  /** The row a node's folded rows collapse into, and its label once they show. */
  moreRows: (count: number) => `+ ${count} more`,
  fewerRows: 'Show fewer',
  showAllRows: 'Show all rows',
  showFewerRows: 'Show fewer rows',
  rowsHidden: (count: number) => `${count} more ${count === 1 ? 'row' : 'rows'}, Shift+Enter shows ${count === 1 ? 'it' : 'them'}.`,
  /** The groups a node is in, from the innermost out. */
  inGroup: (groups: string[]) => `In ${groups.join(', in ')}.`,
  duration: 'Duration',
  /** How many messages one passing beam stands for. */
  messageCount: (count: number) => `×${count}`,
  flowActions: 'Flow actions',
  flowMenu: 'Flow',
  statusPending: 'Pending',
  statusCurrent: 'Waiting',
  statusRunning: 'Running',
  statusSuccess: 'Succeeded',
  statusError: 'Failed',
  statusWarning: 'Succeeded with warnings',
  statusSkipped: 'Skipped',
}

/** The flow's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const flowMessages = defineMessages('flow', en)
