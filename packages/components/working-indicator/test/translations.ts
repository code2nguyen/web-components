import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    'working-indicator': {
      label: 'En cours',
      elapsedSeconds: '{1} s',
      elapsedMinutes: '{1} min {2} s',
      elapsedHours: '{1} h {2}',
    },
  },
})
