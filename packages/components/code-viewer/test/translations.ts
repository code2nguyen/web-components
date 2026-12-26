import { addTranslations } from '@c2n/core/localize.js'
import { codeViewerMessages } from '../src/messages.js'

// The French an app would add: the library ships its text in English only.

const fr: typeof codeViewerMessages.en = {
  code: 'Code source',
  copy: 'Copier le code',
  copied: 'Copié',
}

addTranslations({ fr: { 'code-viewer': fr } })
