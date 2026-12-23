import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    rate: {
      label: 'Note',
      valueText: '{0} sur {1}',
      valueMissing: 'Veuillez choisir une note.',
    },
  },
  // An entry left untranslated, as a translation file may hold.
  de: {
    rate: {
      valueMissing: '',
    },
  },
})
