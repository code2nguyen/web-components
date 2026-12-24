import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only. `es` holds an entry left untranslated, as a
// translation file may.
addTranslations({ fr: { 'tag-input': { invalid: '« {0} » n’est pas valide.' } }, es: { 'tag-input': { invalid: '' } } })
