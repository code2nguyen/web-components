/**
 * A recurrence rule read from and written to a five-field cron expression, the value of `c2-cron-editor`. DOM-free, so
 * tables and servers can use it too.
 */
import { inRange, integer } from './number.js'
import { WEEKDAYS, type RecurrenceRule, type Weekday } from './recurrence.js'

/** The intervals a cron step can express for each frequency: a step must divide the field's range evenly. */
export const CRON_INTERVALS: Readonly<Partial<Record<RecurrenceRule['freq'], readonly number[]>>> = {
  minutely: [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30],
  hourly: [1, 2, 3, 4, 6, 8, 12],
  daily: [1],
  weekly: [1],
  monthly: [1, 2, 3, 4, 6],
  yearly: [1],
}

const CRON_DAYS: Record<Weekday, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }

/** Sorted numbers as a cron list, runs of three or more as ranges: `1-5`, `0,6`, `1,3-5`. */
function cronList(values: number[]): string {
  const sorted = [...new Set(values)].sort((a, b) => a - b)
  const pieces: string[] = []
  for (let index = 0; index < sorted.length;) {
    let end = index
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end++
    if (end - index >= 2) pieces.push(`${sorted[index]}-${sorted[end]}`)
    else pieces.push(...sorted.slice(index, end + 1).map(String))
    index = end + 1
  }
  return pieces.join(',')
}

/**
 * Writes a rule as a five-field cron expression (`minute hour day month weekday`), or returns `null` when cron cannot
 * say it: an end (`COUNT`, `UNTIL`), "the third Tuesday", the last day of the month, every 2 weeks, or a step that does
 * not divide its range. Every N months counts from January, as cron does.
 */
export function formatCron(rule: RecurrenceRule): string | null {
  if (rule.extra?.length || rule.count !== undefined || rule.until || rule.byWeekday) return null
  if (!(CRON_INTERVALS[rule.freq] ?? []).includes(rule.interval)) return null
  // An hour on an hourly or minutely rule narrows it to that hour, which a step in the hour field cannot say.
  if ((rule.freq === 'minutely' || rule.freq === 'hourly') && rule.hour !== undefined) return null
  if (rule.freq === 'minutely' && rule.minute !== undefined) return null
  const minute = rule.minute ?? 0
  const hour = rule.hour ?? 0
  const step = (n: number) => (n === 1 ? '*' : `*/${n}`)
  switch (rule.freq) {
    case 'minutely':
      return `${step(rule.interval)} * * * *`
    case 'hourly':
      return `${minute} ${step(rule.interval)} * * *`
    case 'daily':
      return `${minute} ${hour} * * *`
    case 'weekly':
      if (!rule.byDay?.length) return null
      return `${minute} ${hour} * * ${cronList(rule.byDay.map((day) => CRON_DAYS[day]))}`
    case 'monthly':
      if (rule.byMonthDay === undefined || rule.byMonthDay < 1) return null
      return `${minute} ${hour} ${rule.byMonthDay} ${step(rule.interval)} *`
    case 'yearly':
      if (rule.byMonthDay === undefined || rule.byMonthDay < 1 || rule.byMonth === undefined) return null
      return `${minute} ${hour} ${rule.byMonthDay} ${rule.byMonth} *`
  }
}

const CRON_MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
}

const CRON_DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
const CRON_MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** A cron weekday field (`1,3`, `MON-FRI`, `0,6`) as RRULE days, or `null`. */
function cronDays(field: string): Weekday[] | null {
  const days = new Set<number>()
  const read = (text: string) => {
    const name = CRON_DAY_NAMES.indexOf(text.toUpperCase())
    if (name >= 0) return name
    const number = integer(text)
    return inRange(number, 0, 7) ? number! % 7 : null
  }
  for (const piece of field.split(',')) {
    const [from, to] = piece.split('-')
    const start = read(from)
    const end = to === undefined ? start : read(to)
    if (start === null || end === null) return null
    // `5-0` is not a range cron reads; `1-7` ends on Sunday.
    const last = to !== undefined && end === 0 && start > 0 ? 7 : end
    if (last < start) return null
    for (let day = start; day <= last; day++) days.add(day % 7)
  }
  const byDay = WEEKDAYS.filter((day) => days.has(CRON_DAYS[day]))
  return byDay.length ? byDay : null
}

/**
 * Reads a five-field cron expression of the shapes {@link formatCron} writes (`*\/15 * * * *`, `30 9 * * 1-5`,
 * `0 9 1 *\/3 *`, `0 0 25 12 *`) and the `@daily`-style macros. Returns `null` for any other expression.
 */
export function parseCron(text: string | null | undefined): RecurrenceRule | null {
  if (!text) return null
  const macro = text.trim().toLowerCase()
  const source = (Object.prototype.hasOwnProperty.call(CRON_MACROS, macro) ? CRON_MACROS[macro] : undefined) ?? text.trim()
  const fields = source.split(/\s+/)
  if (fields.length !== 5) return null
  const [minuteField, hourField, dayField, monthField, weekdayField] = fields
  const stepOf = (field: string): number | null => {
    if (field === '*') return 1
    const match = /^(?:\*|0)\/(\d+)$/.exec(field)
    return match ? Number(match[1]) : null
  }
  const minute = integer(minuteField)
  const hour = integer(hourField)
  const day = integer(dayField)
  const monthName = CRON_MONTH_NAMES.indexOf(monthField.toUpperCase())
  const month = monthName >= 0 ? monthName + 1 : integer(monthField)
  const valid = (rule: RecurrenceRule) => ((CRON_INTERVALS[rule.freq] ?? []).includes(rule.interval) ? rule : null)

  if (dayField === '*' && monthField === '*' && weekdayField === '*') {
    const minuteStep = stepOf(minuteField)
    if (minuteStep !== null && hourField === '*') return valid({ freq: 'minutely', interval: minuteStep })
    if (!inRange(minute, 0, 59)) return null
    const hourStep = hour === undefined ? stepOf(hourField) : null
    if (hourStep !== null) return valid({ freq: 'hourly', interval: hourStep, minute })
    if (!inRange(hour, 0, 23)) return null
    return { freq: 'daily', interval: 1, hour, minute }
  }
  if (!inRange(minute, 0, 59) || !inRange(hour, 0, 23)) return null
  if (dayField === '*' && monthField === '*') {
    const byDay = cronDays(weekdayField)
    return byDay ? { freq: 'weekly', interval: 1, byDay, hour, minute } : null
  }
  if (weekdayField !== '*' || !inRange(day, 1, 31)) return null
  const monthStep = stepOf(monthField)
  if (monthStep !== null) return valid({ freq: 'monthly', interval: monthStep, byMonthDay: day, hour, minute })
  if (!inRange(month, 1, 12)) return null
  return { freq: 'yearly', interval: 1, byMonth: month, byMonthDay: day, hour, minute }
}
