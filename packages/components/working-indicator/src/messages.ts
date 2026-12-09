import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** The label, and what is announced, when neither `label` nor `messages` gives one. */
  label: 'Working',
  /**
   * The elapsed counter under a minute, as in "12s": `{0}` the seconds as a number, which a translation can pick its
   * plural by, and `{1}` written in the language.
   */
  elapsedSeconds: (_seconds: number, seconds: string) => `${seconds}s`,
  /** The elapsed counter under an hour, as in "1m 05s": `{0}` the minutes as a number, `{1}` written in the language, `{2}` the seconds on two digits. */
  elapsedMinutes: (_minutes: number, minutes: string, seconds: string) => `${minutes}m ${seconds}s`,
  /** The elapsed counter from an hour, as in "1h 02m": `{0}` the hours as a number, `{1}` written in the language, `{2}` the minutes on two digits. */
  elapsedHours: (_hours: number, hours: string, minutes: string) => `${hours}h ${minutes}m`,
}

/** The working indicator's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const workingIndicatorMessages = defineMessages('working-indicator', en)
