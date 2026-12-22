import { addTranslations } from '@c2n/core/localize.js'
import { flowPlayerMessages } from '../src/messages.js'

// The French an app would add: the library ships its text in English only.
const fr: typeof flowPlayerMessages.en = {
  label: 'Lecture',
  play: 'Lire',
  pause: 'Pause',
  replay: 'Relire',
  previous: 'Étape précédente',
  next: 'Étape suivante',
  seek: 'Position dans le parcours',
  speed: (speed) => `Vitesse ${speed}`,
  rate: (rate) => `${rate}×`,
  count: (step, total) => `${step} / ${total}`,
  position: (step, total) => `Étape ${step} sur ${total}`,
  drawnRoute: (source, target) => `${source} → ${target}`,
  route: (source, target) => `${source} vers ${target}`,
}

addTranslations({ fr: { 'flow-player': fr } })
