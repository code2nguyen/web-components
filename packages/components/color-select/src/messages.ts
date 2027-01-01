import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of the swatch when nothing else names it. */
  label: 'Color',
  /** Accessible name of the slider for the hue, and of its field. */
  hue: 'Hue',
  /** Accessible name of the slider for the opacity, and of its field. */
  opacity: 'Opacity',
  /** Accessible name of the list that chooses how the color is written. */
  format: 'Color format',
  hex: 'Hex',
  red: 'Red',
  green: 'Green',
  blue: 'Blue',
  saturation: 'Saturation',
  lightness: 'Lightness',
}

/** The color select's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const colorSelectMessages = defineMessages('color-select', en)
