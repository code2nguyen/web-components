import { defineMessages } from '@c2n/core/localize.js'

const en = {
  tile: 'Tile',
  content: (label: string) => `${label} content`,
}

/** The names of a masonry's tiles in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const masonryMessages = defineMessages('masonry', en)
