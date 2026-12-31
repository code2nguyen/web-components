import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Names the bar of rows without their `label-field`, on a date or a number that has several names. A short text fits its bar. */
  noName: 'No name',
  /** Names a bar in full: its name, and the date or the number it shares with others. */
  nameAt: (name: string, at: string) => `${name}, ${at}`,
}

/** The bar chart's own interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const barMessages = defineMessages('bar-chart', en)
