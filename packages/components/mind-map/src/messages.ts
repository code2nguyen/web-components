import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of the map when `label` is not set. */
  label: 'Mind map',
  roleDescription: 'mind map',
  topicRoleDescription: 'topic',
  /** The host's description of the keys. */
  keyHelpReadOnly: 'Arrow keys follow the drawing, Space folds, Home goes to the central topic.',
  /** Tooltip of the fold dot of an expanded topic. */
  fold: 'Fold',
  /** Tooltip of the fold dot of a folded topic, which shows the count. */
  unfold: (count: number) => (count === 1 ? 'Unfold 1 hidden topic' : `Unfold ${count} hidden topics`),
  folded: (count: number) => (count === 1 ? 'Folded, 1 topic hidden' : `Folded, ${count} topics hidden`),
  unfolded: (count: number) => (count === 1 ? 'Unfolded, 1 topic shown' : `Unfolded, ${count} topics shown`),
  copied: (count: number) => (count === 1 ? 'Copied 1 topic' : `Copied ${count} topics`),
}

/** The mind map's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const mindMapMessages = defineMessages('mind-map', en)
