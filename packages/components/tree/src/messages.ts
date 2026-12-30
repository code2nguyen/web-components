import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Shown instead of the rows when the tree holds nothing (the `empty` slot's default). */
  empty: 'No items',
}

/** The tree's interface text in English. An app adds its languages with `addTranslations`. */
export const treeMessages = defineMessages('tree', en)
