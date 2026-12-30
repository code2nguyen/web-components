import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** The host's description of the keys. */
  keyHelp: 'Tab adds a subtopic, Enter a sibling, F2 edits, Delete removes. Escape, then Tab, leaves the map.',
  /** Name of the canvas, which holds focus after Escape so Tab leaves the map. */
  canvas: 'Mind map canvas',
  /** Accessible name of the inline editor. */
  editTopic: 'Edit topic',
  /** Label of a new topic. */
  newTopic: 'New topic',
  /** Tooltip of the round "+" on the selected topic. */
  addSubtopic: 'Add subtopic',
  ctrlKey: 'Ctrl',
  added: (parent: string) => `Added a subtopic of ${parent}`,
  addedSibling: (sibling: string) => `Added a topic next to ${sibling}`,
  edited: (label: string) => `Renamed to ${label}`,
  deleted: (label: string, count: number, mod: string) =>
    count === 0
      ? `Deleted ${label}. ${mod}+Z to undo`
      : count === 1
        ? `Deleted ${label} and 1 subtopic. ${mod}+Z to undo`
        : `Deleted ${label} and ${count} subtopics. ${mod}+Z to undo`,
  movedInto: (label: string, parent: string) => `Moved ${label} into ${parent}`,
  movedTo: (label: string, position: number, total: number) => `Moved ${label} to position ${position} of ${total}`,
  recoloured: (label: string) => `Changed the colour of ${label}`,
  pasted: (count: number, parent: string) => (count === 1 ? `Pasted 1 topic into ${parent}` : `Pasted ${count} topics into ${parent}`),
  undone: 'Undone',
  redone: 'Redone',
  nothingToUndo: 'Nothing to undo',
  nothingToRedo: 'Nothing to redo',
  cancelled: 'Move cancelled',
}

/** What the mind map editor says on top of `mindMapMessages`, in English. An app adds its languages with `addTranslations`. */
export const mindMapEditorMessages = defineMessages('mind-map-editor', en)
