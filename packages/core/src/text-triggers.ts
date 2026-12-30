/**
 * The text side of `triggers` (`@`, `#`, `/`, `{{` typed at the start of a word), without a DOM: finding the trigger
 * before the caret and matching suggestions to the word after it. `controllers/text-triggers.js` puts it in a field.
 */

/** Something a field offers under a trigger. */
export interface TextSuggestion {
  /** The text written in place of the trigger and the word after it, such as `@maya` or `#bug`. */
  value: string
  /** What the row shows. Defaults to `value`. */
  label?: string
  /** A second, quieter line, such as an email address or what a command does. */
  description?: string
  /** The trigger that offers it. Offered by every trigger when it is not given. */
  trigger?: string
  /** Shown, but cannot be chosen. */
  disabled?: boolean
}

/** A trigger found before the caret. */
export interface TextTriggerMatch {
  /** The trigger, as listed in `triggers`. */
  char: string
  /** The word typed after it so far. */
  query: string
  /** Where the trigger starts in the text. */
  from: number
}

/** How far before the caret a trigger is looked for: a longer word is not a name being searched. */
const LOOKBEHIND = 64

/** The trigger whose word the caret is in, or `null`. `triggers` is a space-separated list, such as `"@ #"`. */
export function findTextTrigger(text: string, caret: number, triggers: string): TextTriggerMatch | null {
  // Longest first, so `{{` is not read as `{` followed by a query that starts with `{`.
  const chars = triggers
    .split(/\s+/)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
  if (!chars.length) return null
  const word = /\S*$/.exec(text.slice(Math.max(0, caret - LOOKBEHIND), caret))![0]
  // The word fills the window: it starts further back, so its start is not known to be a trigger.
  if (word.length === LOOKBEHIND && caret > LOOKBEHIND && !/\s/.test(text[caret - LOOKBEHIND - 1])) return null
  const char = chars.find((entry) => word.startsWith(entry))
  if (!char) return null
  return { char, query: word.slice(char.length), from: caret - word.length }
}

/** Whether a suggestion belongs to a trigger. */
export function offeredBy(suggestion: TextSuggestion, char: string): boolean {
  return !suggestion.trigger || suggestion.trigger === char
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()

/**
 * The suggestions of a trigger that match its query, best first: those whose label, value or one of their words starts
 * with it, then those that contain it, description included. Case and accents do not count. Order is kept otherwise.
 */
export function matchSuggestions(suggestions: readonly TextSuggestion[], char: string, query: string, limit = Infinity): TextSuggestion[] {
  const offered = suggestions.filter((suggestion) => offeredBy(suggestion, char))
  const needle = fold(query)
  if (!needle) return offered.slice(0, limit)
  const starts: TextSuggestion[] = []
  const contains: TextSuggestion[] = []
  for (const suggestion of offered) {
    const value = fold(suggestion.value)
    const names = [fold(suggestion.label ?? ''), value.startsWith(fold(char)) ? value.slice(fold(char).length) : value]
    if (names.some((name) => name.startsWith(needle) || name.split(/[\s\-_/.]+/).some((word) => word.startsWith(needle)))) starts.push(suggestion)
    else if (names.some((name) => name.includes(needle)) || fold(suggestion.description ?? '').includes(needle)) contains.push(suggestion)
  }
  return [...starts, ...contains].slice(0, limit)
}
