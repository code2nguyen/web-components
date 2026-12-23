import { addTranslations } from '@c2n/core/localize.js'
import { radioMessages } from '../src/messages.js'

// The French and Vietnamese an app would add: the library ships its text in English only.

const fr: typeof radioMessages.en = { valueMissing: 'Veuillez sélectionner une option.' }

const vi: typeof radioMessages.en = { valueMissing: 'Vui lòng chọn một mục.' }

// `es` holds an entry left untranslated, as a translation file may.
addTranslations({ fr: { radio: fr }, vi: { radio: vi }, es: { radio: { valueMissing: '' } } })
