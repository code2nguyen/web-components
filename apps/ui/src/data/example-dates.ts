/**
 * Keeps the dates of an example current. A calendar in a gallery is written with plain dates and says which day they were
 * written for; on the page, every date in it moves to now, so today is always among them.
 *
 * - `data-example-today="2026-10-07"`: by whole weeks, so a Monday stays a Monday, to the week of the visitor.
 *   A scheduler that shows one day moves to the day itself (to the Monday after a weekend, when nobody works).
 * - `data-example-month="2026-10"`: counted from the first Monday of the month, to the month of the visitor.
 *
 * The code a reader copies keeps the plain dates.
 */

const DAY = 86_400_000

/** What holds dates in the planners, the scheduler and the gantt chart (and its tasks). */
const DATED = ['events', 'ranges', 'bands', 'proposal', 'tasks', 'date', 'start', 'end'] as const

const moved = new WeakSet<Element>()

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
  if (typeof value === 'string') return value.replace(/^\d{4}-\d{2}-\d{2}(?=$|T)/, (date) => format(parse(date) + shift)) as T
  if (Array.isArray(value)) return value.map((entry) => shifted(entry, shift)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, shifted(entry, shift)])) as T
  return value
}

/** The day a scheduler shows: today, or Monday on a weekend. */
const workday = (time: number) => (weekday(time) > 4 ? monday(time) + 7 * DAY : time)

async function move(element: HTMLElement & { updateComplete?: Promise<unknown>; month?: string; today?: string; view?: string }) {
  moved.add(element)
  const { exampleToday, exampleMonth } = element.dataset
  await customElements.whenDefined(element.localName)
  // Once it has taken over what the server drew: that has the dates as they are written.
  await element.updateComplete
  const now = today()
  const oneDay = element.localName === 'c2-scheduler' && element.view === 'day'
  const shift = exampleMonth
    ? firstMonday(now.slice(0, 7)) - firstMonday(exampleMonth)
    : oneDay
      ? workday(parse(now)) - parse(exampleToday!)
      : monday(parse(now)) - monday(parse(exampleToday!))
  if (exampleMonth && element.month) element.month = now.slice(0, 7)
  // What is inside first: a gantt chart scrolls to today once, and must have its tasks by then.
  if (shift)
    for (const target of [...element.querySelectorAll('*'), element] as unknown as Record<string, unknown>[])
      for (const name of DATED) if (target[name]) target[name] = shifted(target[name], shift)
  // The line of a gantt chart is on the day itself, not on the same weekday.
  if (element.localName === 'c2-gantt' && element.today) element.today = now
}

function moveAll() {
  for (const element of document.querySelectorAll<HTMLElement>('[data-example-today], [data-example-month]')) if (!moved.has(element)) void move(element)
}

moveAll()
new MutationObserver(moveAll).observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener('astro:page-load', moveAll)
