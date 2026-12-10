import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Accessible name of the span tree. */
  label: 'Trace',
  /** Shown while there are no spans (the `empty` slot's default). */
  empty: 'No spans',
  /** Accessible name of the mark of a failed span. */
  error: 'Error',
  /**
   * Header of the span column: how many spans the trace has, `{0}` as a number and `{1}` written in the language. A
   * translation can pick by plural: `{ "one": "{1} span", "other": "{1} spans" }`.
   */
  spans: (count: number, text: string) => `${text} ${count === 1 ? 'span' : 'spans'}`,
  /** After a span's duration: when it started, from the trace's start ("12ms at 4.5ms"). */
  offset: (duration: string) => `at ${duration}`,
  /**
   * A duration in microseconds, as in "850µs". Each unit takes the amount twice: `{0}` the number, which a translation
   * picks its plural by (`{ "one": "{1} microseconde", "other": "{1} microsecondes" }`), and `{1}` the number written in the language.
   */
  microseconds: (_amount: number, text: string) => `${text}µs`,
  /** A duration in milliseconds, as in "12.4ms": `{0}` the number, `{1}` the number written in the language. */
  milliseconds: (_amount: number, text: string) => `${text}ms`,
  /** A duration in seconds, as in "1.25s" or the "5s" of "2m 5s": `{0}` the number, `{1}` the number written in the language. */
  seconds: (_amount: number, text: string) => `${text}s`,
  /** A duration's minutes, as in the "2m" of "2m 5s": `{0}` the number, `{1}` the number written in the language. */
  minutes: (_amount: number, text: string) => `${text}m`,
  /** A duration's minutes and seconds together, as in "2m 5s": `{0}` the minutes and `{1}` the seconds, each already written. */
  pair: (minutes: string, seconds: string) => `${minutes} ${seconds}`,
}

/** The trace waterfall's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const traceWaterfallMessages = defineMessages('trace-waterfall', en)
