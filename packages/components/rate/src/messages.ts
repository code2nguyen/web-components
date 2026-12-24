import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of the rating when nothing else names it. */
  label: 'Rating',
  /** What a screen reader says for the value: the stars given, out of how many. */
  valueText: (value: string, max: string) => `${value} out of ${max}`,
  /** A required rating with no value. */
  valueMissing: 'Please choose a rating.',
}

/** The rate's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const rateMessages = defineMessages('rate', en)
