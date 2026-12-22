import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of the rating when nothing else names it. */
  label: 'Rating',
  /** A required rating with no value. */
  valueMissing: 'Please choose a rating.',
}

/** The rate's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const rateMessages = defineMessages('rate', en)
