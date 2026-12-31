import { defineMessages } from '@c2n/core/localize.js'

const en = {
  recent: 'Recent searches',
  clear: 'Clear',
  clearRecent: 'Clear recent searches',
}

/** The text `c2-recent-search-field` adds to the search field's own, in English. An app adds its languages with `addTranslations`. */
export const recentSearchFieldMessages = defineMessages('recent-search-field', en)
