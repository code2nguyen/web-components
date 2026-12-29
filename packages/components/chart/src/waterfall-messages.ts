import { defineMessages } from '@c2n/core/localize.js'

const en = {
  increase: 'Increase',
  decrease: 'Decrease',
  total: 'Total',
  change: 'Change',
  runningTotal: 'Running total',
  step: 'Step',
  summary: (series: string, count: string) => `Waterfall chart of ${series}, ${count} bars`,
}

/** The waterfall chart's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const waterfallMessages = defineMessages('waterfall-chart', en)
