import { defineMessages } from '@c2n/core/localize.js'

const en = {
  name: 'Name',
  group: 'Group',
  value: 'Value',
  share: 'Share of total',
  shareOf: (group: string) => `Share of ${group}`,
  path: (parent: string, name: string) => `${parent} › ${name}`,
  summary: (series: string, count: string) => `Treemap of ${series}, ${count} tiles`,
}

/** The treemap chart's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const treemapMessages = defineMessages('treemap-chart', en)
