import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    'range-slider': {
      start: 'Minimum',
      end: 'Maximum',
      thumb: '{0} : {1}',
    },
  },
})
