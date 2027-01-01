/**
 * Keeps the dates of an example current. A calendar in a gallery is written with plain dates and says which day they were
 * written for; on the page, every date in it moves to now, so today is always among them.
 *
 * - `data-example-today="2026-10-07"`: by whole weeks, so a Monday stays a Monday, to the week of the visitor.
 *   A scheduler that shows one day moves to the day itself (to the Monday after a weekend, when nobody works).
 *   A strip of days and a checklist with dates to come move by days, to today.
 * - `data-example-month="2026-10"`: counted from the first Monday of the month, to the month of the visitor.
 * - `data-example-ahead="2026-10"`: the same for a choice still to come: to the month of the visitor, or to the next one
 *   when what is chosen would be over. Keep the chosen days between the 7th and the 21st, so they stay in one month.
 * - `data-example-behind="2026-10"`: the same for what is over: to the last month.
 *
 * A script that reads or adds dates waits for `datesMoved(element)`.
 *
 * The code a reader copies keeps the plain dates.
 */

const DAY = 86_400_000

/** What holds dates in the planners, the scheduler, the gantt chart (and its tasks), the calendars and the date fields. */
const DATED = [
  ...['events', 'ranges', 'bands', 'proposal', 'tasks', 'date', 'start', 'end'],
  ...['value', 'from', 'to', 'min', 'max', 'marked', 'markers', 'disabledDates', 'slots', 'requirements'],
] as const
const MODES = '[data-example-today], [data-example-month], [data-example-ahead], [data-example-behind]'

const moved = new WeakMap<Element, Promise<void>>()

const parse = (date: string) => Date.parse(`${date}T00:00Z`)
const format = (time: number) => new Date(time).toISOString().slice(0, 10)
/** Days since Monday, 0 to 6. */
const weekday = (time: number) => (new Date(time).getUTCDay() + 6) % 7
const monday = (time: number) => time - weekday(time) * DAY
const firstMonday = (month: string) => monday(parse(`${month}-07`))

/** The visitor's day, as `YYYY-MM-DD`. */
function today(): string {
  const now = new Date()
  return format(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

/** `value` with every date in it `shift` milliseconds later: a date, a date and time, or an object that holds some. */
function shifted<T>(value: T, shift: number): T {
  // A list of dates or a range in one text: every one of them. A date in a sentence stays.
  if (typeof value === 'string')
    return value.replace(/^[\d\s:;,./T+Z-]+$/.test(value) ? /\d{4}-\d{2}-\d{2}/g : /^\d{4}-\d{2}-\d{2}(?=$|T)/, (date) => format(parse(date) + shift)) as T
  if (Array.isArray(value)) return value.map((entry) => shifted(entry, shift)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, shifted(entry, shift)])) as T
  return value
}

/** The day a scheduler shows: today, or Monday on a weekend. */
const workday = (time: number) => (weekday(time) > 4 ? monday(time) + 7 * DAY : time)

type Dated = HTMLElement & { updateComplete?: Promise<unknown>; month?: string; today?: string; view?: string; value?: unknown; from?: unknown }

/** How far the dates of an element move, in milliseconds. */
function distance(element: Dated, now: string): number {
  const { exampleToday, exampleMonth, exampleAhead, exampleBehind } = element.dataset
  const month = firstMonday(now.slice(0, 7))
  if (exampleMonth) return month - firstMonday(exampleMonth)
  if (exampleBehind) return firstMonday(format(parse(`${now.slice(0, 7)}-01`) - DAY).slice(0, 7)) - firstMonday(exampleBehind)
  if (exampleAhead) {
    const shift = month - firstMonday(exampleAhead)
    const chosen = /\d{4}-\d{2}-\d{2}/.exec(String(element.from || element.value || ''))?.[0]
    if (!chosen || parse(chosen) + shift >= parse(now)) return shift
    return firstMonday(format(parse(`${now.slice(0, 7)}-28`) + 7 * DAY).slice(0, 7)) - firstMonday(exampleAhead)
  }
  if (element.localName === 'c2-date-strip' || element.localName === 'c2-document-checklist') return parse(now) - parse(exampleToday!)
  const oneDay = element.localName === 'c2-scheduler' && element.view === 'day'
  return oneDay ? workday(parse(now)) - parse(exampleToday!) : monday(parse(now)) - monday(parse(exampleToday!))
}

async function move(element: Dated) {
  await customElements.whenDefined(element.localName)
  // Once it has taken over what the server drew: that has the dates as they are written.
  await element.updateComplete
  const now = today()
  const shift = distance(element, now)
  if (element.dataset.exampleMonth && element.month) element.month = now.slice(0, 7)
  // What is inside first: a gantt chart scrolls to today once, and must have its tasks by then.
  if (shift)
    for (const target of [...element.querySelectorAll('*'), element] as unknown as Record<string, unknown>[])
      for (const name of DATED) {
        if (!target[name]) continue
        const next = shifted(target[name], shift)
        if (JSON.stringify(next) !== JSON.stringify(target[name])) target[name] = next
      }
  // The line of a gantt chart is on the day itself, not on the same weekday.
  if ((element.localName === 'c2-gantt' || element.localName === 'c2-document-checklist') && element.today) element.today = now
  await element.updateComplete
}

/** Resolves once the dates of an element, or of what it is in, have moved. At once when none of them does. */
export function datesMoved(element: Element): Promise<void> {
  const dated = element.closest<HTMLElement>(MODES)
  if (!dated) return Promise.resolve()
  if (!moved.has(dated)) moved.set(dated, move(dated))
  return moved.get(dated)!
}

function moveAll() {
  for (const element of document.querySelectorAll(MODES)) void datesMoved(element)
}

moveAll()
new MutationObserver(moveAll).observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener('astro:page-load', moveAll)
