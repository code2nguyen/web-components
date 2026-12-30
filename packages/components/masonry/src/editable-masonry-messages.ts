import { defineMessages } from '@c2n/core/localize.js'

type Kind = 'move' | 'resize'

const en = {
  // The controls on each tile
  move: (label: string) => `Move ${label}`,
  resize: (label: string) => `Resize ${label}`,
  instructions: 'Press Enter or Space, use arrow keys, then press Enter to save or Escape to cancel.',
  // The live region
  started: (label: string, kind: Kind) => `${label} ${kind} started. Use arrow keys; Enter saves and Escape cancels.`,
  position: (label: string, position: number, count: number) => `${label}: position ${position} of ${count}.`,
  size: (label: string, columns: number, rows: number, atMinimum: boolean) =>
    `${label}: ${columns} columns, ${rows} rows.${atMinimum ? ' Smallest size reached.' : ''}`,
  noChange: 'No layout change.',
  saved: (label: string, kind: Kind) => `${label} ${kind} saved.`,
  canceled: (label: string) => `${label} edit canceled.`,
}

/** The interface text of an editable masonry in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const editableMasonryMessages = defineMessages('editable-masonry', en)
