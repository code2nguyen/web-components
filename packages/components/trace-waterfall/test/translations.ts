import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    'trace-waterfall': {
      label: 'Trace',
      empty: 'Aucun span',
      error: 'Erreur',
      spans: { one: '{1} opération', other: '{1} opérations' },
      offset: 'à {0}',
      microseconds: '{1} µs',
      milliseconds: '{1} ms',
      seconds: '{1} s',
      minutes: { one: '{1} minute', other: '{1} minutes' },
      pair: '{0} et {1}',
    },
  },
})
