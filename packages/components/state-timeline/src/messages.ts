import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of the timeline when it has no `aria-label`. */
  label: 'State timeline',
  /** The state of a stretch with no data. */
  noData: 'No data',
  /** A segment's accessible name: its state, its time range and its duration. */
  segment: (state: string, range: string, duration: string) => `${state}, ${range}, ${duration}`,
  /** A segment's accessible name prefixed with its series' label. */
  inSeries: (series: string, segment: string) => `${series}: ${segment}`,
  /** Read after a band's label: its current state. */
  now: (state: string) => `now ${state}`,
  /** Read after a band's label: its time outside the baseline state. */
  outside: (duration: string, baseline: string) => `${duration} outside ${baseline}`,
  /** The duration above when the band never left the baseline. */
  noTime: 'no time',
  /** Tooltip: how long the hovered exception still lasts. */
  left: (duration: string) => `${duration} left`,
  /**
   * A duration's days, as in "2 d 3 h". Each unit takes the amount twice: `{0}` the number, which a translation picks
   * its plural by (`{ "one": "{1} jour", "other": "{1} jours" }`), and `{1}` the number written in the language.
   */
  days: (_amount: number, text: string) => `${text} d`,
  /** A duration's hours, as in "1 h 15 min": `{0}` the number, `{1}` the number written in the language. */
  hours: (_amount: number, text: string) => `${text} h`,
  /** A duration's minutes, as in "1 h 15 min": `{0}` the number, `{1}` the number written in the language. */
  minutes: (_amount: number, text: string) => `${text} min`,
  /** A duration's seconds, as in "45 s": `{0}` the number, `{1}` the number written in the language. */
  seconds: (_amount: number, text: string) => `${text} s`,
  /** A duration under a second, as in "250 ms": `{0}` the number, `{1}` the number written in the language. */
  milliseconds: (_amount: number, text: string) => `${text} ms`,
  /** A duration's two units together, as in "1 h 15 min": `{0}` the larger and `{1}` the smaller, each already written. */
  pair: (larger: string, smaller: string) => `${larger} ${smaller}`,
  /** A duration shorter than the smallest unit shown, as in "< 1 min". */
  lessThan: (duration: string) => `< ${duration}`,
}

/** The state timeline's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const stateTimelineMessages = defineMessages('state-timeline', en)
