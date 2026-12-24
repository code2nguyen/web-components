/**
 * Shared `Intl` formatters, one per locale and set of options for the whole page.
 *
 * Building a formatter costs tens of microseconds, formatting with one well under a microsecond. A chart formats
 * every axis tick on every redraw, and every cell of its hidden data table on every update, so a formatter built per
 * value was the largest single cost of most charts: a treemap of 1500 tiles spent over half its update on it.
 */
const numberFormats = new Map<string, Intl.NumberFormat>()
const dateFormats = new Map<string, Intl.DateTimeFormat>()

/** The shared number formatter for `locale` (`undefined` is the browser's) and `options`. */
export function numberFormat(locale: string | undefined, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${locale ?? ''}|${JSON.stringify(options)}`
  let format = numberFormats.get(key)
  if (!format) numberFormats.set(key, (format = new Intl.NumberFormat(locale, options)))
  return format
}

/** The shared date formatter for `locale` (`undefined` is the browser's) and `options`. */
export function dateTimeFormat(locale: string | undefined, options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const key = `${locale ?? ''}|${JSON.stringify(options)}`
  let format = dateFormats.get(key)
  if (!format) dateFormats.set(key, (format = new Intl.DateTimeFormat(locale, options)))
  return format
}
