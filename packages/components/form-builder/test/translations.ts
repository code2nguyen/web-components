import { addTranslations } from '@c2n/core/localize.js'

// Some of the French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    'form-builder': {
      label: 'Éditeur de formulaire',
      addField: 'Ajouter un champ',
      shortText: 'Texte court',
      multipleChoice: 'Choix multiple',
      // The answer comes first here: the words in bold follow the sentence.
      ruleIs: 'Si la réponse est {1} à {0}',
    },
  },
})
