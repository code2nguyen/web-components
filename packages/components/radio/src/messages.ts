import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** A required `c2-radio` or `c2-radio-group` with no option selected. */
  valueMissing: 'Please select an option.',
}

/** The radio's and radio group's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const radioMessages = defineMessages('radio', en)
