import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of code that scrolls, when it has no title. */
  code: 'Code',
  /** Accessible name of the copy button. */
  copy: 'Copy code',
  /** Accessible name of the copy button just after copying. */
  copied: 'Copied',
}

/** The code viewer's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const codeViewerMessages = defineMessages('code-viewer', en)
