import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** The player's accessible name when the author sets no `label`. */
  label: 'Playback',
  /** The play button while the run is paused. */
  play: 'Play',
  /** The play button while the run plays. */
  pause: 'Pause',
  /** The play button once the run has ended. */
  replay: 'Play again',
  /** The button that goes back one step. */
  previous: 'Previous step',
  /** The button that goes on one step. */
  next: 'Next step',
  /** The name of the seek bar. */
  seek: 'Position in the run',
  /** The speed button: `{0}` is the speed as shown, such as `2×`. */
  speed: (speed: string) => `Speed ${speed}`,
  /** The speed as drawn: `{0}` is the number, such as `1.5`. */
  rate: (rate: string) => `${rate}×`,
  /** The step count as drawn: `{0}` is the current step, `{1}` how many there are. */
  count: (step: number, total: number) => `${step} / ${total}`,
  /** The seek bar's spoken value, and the start of a step's announcement: `{0}` is the current step, `{1}` how many there are. */
  position: (step: number, total: number) => `Step ${step} of ${total}`,
  /** Where a message goes, as drawn: `{0}` is the node it leaves, `{1}` the node it reaches. */
  drawnRoute: (source: string, target: string) => `${source} → ${target}`,
  /** Where a message goes, as read out: `{0}` is the node it leaves, `{1}` the node it reaches. */
  route: (source: string, target: string) => `${source} to ${target}`,
}

/** The flow player's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const flowPlayerMessages = defineMessages('flow-player', en)
