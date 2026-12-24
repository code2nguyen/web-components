import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    cascader: {
      placeholder: 'Sélectionner',
      panel: 'Options',
      level: 'Niveau {0}',
      empty: 'Aucune option disponible.',
      valueMissing: 'Veuillez sélectionner une option.',
    },
  },
  // An entry left untranslated, as a translation file may hold.
  es: {
    cascader: {
      valueMissing: '',
    },
  },
})
