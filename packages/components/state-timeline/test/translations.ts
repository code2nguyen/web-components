import { addTranslations } from '@c2n/core/localize.js'

// The French an app would add: the library ships its text in English only.
addTranslations({
  fr: {
    'state-timeline': {
      label: "Chronologie d'états",
      noData: 'Aucune donnée',
      segment: '{0}, {1}, {2}',
      inSeries: '{0} : {1}',
      now: 'actuellement {0}',
      outside: '{0} hors {1}',
      noTime: 'aucun temps',
      left: 'encore {0}',
      days: '{1} j',
      hours: { one: '{1} heure', other: '{1} heures' },
      minutes: '{1} min',
      seconds: '{1} s',
      milliseconds: '{1} ms',
      lessThan: 'moins de {0}',
      pair: '{0} et {1}',
    },
  },
})
