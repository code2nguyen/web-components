import type { MonthPlanner, MonthPlannerEvent } from '@c2n/components/month-planner'
import type { Scheduler } from '@c2n/components/scheduler'
import type { WeekPlanner, WeekPlannerEvent, WeekPlannerRange } from '@c2n/components/week-planner'

/**
 * Makes the editable planner examples live. `c2-month-planner`, `c2-week-planner` and `c2-scheduler` with
 * `data-planner-demo="editable"` play the application: the planners never rewrite `events` (nor a week planner's
 * painted `ranges`), so each add, move, resize and stroke is applied here, and what happened is told in a sentence in the
 * `output` next to the planner.
 */

const seeded = new WeakSet<Element>()
let next = 1

function outputFor(planner: Element): (text: string) => void {
  // An MDX example renders the planner as an Astro island: the `output` is next to the island, not inside it.
  const output = (planner.closest('astro-island') ?? planner).parentElement?.querySelector('output')
  return (text) => {
    if (output) output.textContent = text
  }
}

/** "Thursday 8 October". */
const longDay = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${date.slice(0, 10)}T00:00Z`))
/** "8 October", or "8 to 10 October". */
const days = (start: string, end = start) => (start === end ? longDay(start) : `${longDay(start)} to ${longDay(end)}`)
const WEEKDAYS: Record<string, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }

/** What a stroke changed: "Tuesday to Friday: 09:00 to 12:00, 13:00 to 18:00.", with the days that changed only. */
function painted(before: WeekPlannerRange[], after: WeekPlannerRange[]): string {
  const told = (ranges: WeekPlannerRange[], day: string) =>
    ranges
      .filter((range) => range.day === day)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map(({ start, end, value }) => `${value ? `${value} ` : ''}${start} to ${end}`)
      .join(', ')
  const order = Object.keys(WEEKDAYS)
  const changed = order.filter((day) => told(before, day) !== told(after, day))
  if (!changed.length) return 'Nothing changed.'
  const first = changed[0]
  const last = changed[changed.length - 1]
  const inARow = order.indexOf(last) - order.indexOf(first) === changed.length - 1
  const names = inARow && changed.length > 2 ? `${WEEKDAYS[first]} to ${WEEKDAYS[last]}` : changed.map((day) => WEEKDAYS[day]).join(', ')
  const same = changed.every((day) => told(after, day) === told(after, first))
  return same ? `${names}: ${told(after, first) || 'nothing'}.` : `${names} changed.`
}

function wireMonth(planner: MonthPlanner): void {
  const say = outputFor(planner)
  const add = (entry: MonthPlannerEvent) => {
    planner.events = [...planner.events, entry]
  }
  planner.addEventListener('day-click', ({ detail }) => {
    add({ id: `new-${next++}`, title: 'New event', start: detail.date })
    say(`New event on ${longDay(detail.date)}.`)
  })
  planner.addEventListener('range-select', ({ detail }) => {
    add({ id: `new-${next++}`, title: 'New event', start: detail.start, end: detail.end })
    say(`New event, ${days(detail.start, detail.end)}.`)
  })
  planner.addEventListener('event-change', ({ detail }) => {
    planner.events = planner.events.map((entry) => (entry === detail.event ? { ...entry, ...detail.changes } : entry))
    say(`${detail.event.title}: now ${days(detail.changes.start, detail.changes.end)}.`)
  })
  planner.addEventListener('event-click', ({ detail }) => say(`${detail.event.title} was clicked.`))
}

function wireWeek(planner: WeekPlanner): void {
  const say = outputFor(planner)
  const dayOf = ({ day, date }: { day?: string; date?: string }) => (date ? longDay(date) : (WEEKDAYS[day ?? ''] ?? day ?? ''))
  planner.addEventListener('slot-click', ({ detail }) => {
    const entry: WeekPlannerEvent = { id: `new-${next++}`, title: 'New event', start: detail.start, end: detail.end }
    planner.events = [...planner.events, detail.date ? { ...entry, date: detail.date } : { ...entry, day: detail.day }]
    say(`New event on ${dayOf(detail)}, ${detail.start} to ${detail.end}.`)
  })
  planner.addEventListener('event-change', ({ detail }) => {
    planner.events = planner.events.map((entry) => (entry === detail.event ? { ...entry, ...detail.changes } : entry))
    const { day, date, start, end } = detail.changes
    say(`${detail.event.title}: now ${dayOf({ day, date })}, ${start} to ${end}.`)
  })
  // A planner with `paint` reports the whole painted schedule; the app keeps it.
  planner.addEventListener('ranges-change', ({ detail }) => {
    say(painted(planner.ranges, detail.ranges))
    planner.ranges = detail.ranges
  })
  planner.addEventListener('event-click', ({ detail }) => say(`${detail.event.title} was clicked.`))
}

function wireScheduler(scheduler: Scheduler): void {
  const say = outputFor(scheduler)
  const time = (value: string) => value.slice(11)
  const name = (id: string) => scheduler.resources.find((resource) => resource.id === id)?.label ?? id
  const names = (ids: string[]) => ids.map(name).join(', ')
  scheduler.addEventListener('range-select', ({ detail }) => {
    scheduler.events = [...scheduler.events, { id: `new-${next++}`, resource: detail.resource, start: detail.start, end: detail.end, title: 'New booking' }]
    say(`New booking for ${name(detail.resource)}, ${time(detail.start)} to ${time(detail.end)}.`)
  })
  scheduler.addEventListener('event-change', ({ detail }) => {
    const { start, end, resource } = detail
    scheduler.events = scheduler.events.map((entry) => (entry === detail.event ? { ...entry, start, end, resource } : entry))
    say(`${detail.event.title}: now ${name(resource)}, ${time(start)} to ${time(end)}.`)
  })
  scheduler.addEventListener('event-click', ({ detail }) => say(`${detail.event.title} was clicked.`))
  scheduler.addEventListener('proposal-change', ({ detail }) => {
    scheduler.proposal = { ...scheduler.proposal, start: detail.start, end: detail.end }
    const busy = detail.busy.length ? ` ${names(detail.busy)}: busy.` : ''
    const tentative = detail.tentative.length ? ` ${names(detail.tentative)}: not sure yet.` : ''
    // A band on one person's row is a time that person does not work.
    const away = scheduler.bands.flatMap(({ resource, start, end }) => (resource && start < detail.end && end > detail.start ? [resource] : []))
    const outside = away.length ? ` ${names(away)}: outside working hours.` : ''
    say(`${time(detail.start)} to ${time(detail.end)}.${busy + tentative + outside || ' Everyone is free.'}`)
  })
}

function seedExamples(): void {
  document.querySelectorAll<MonthPlanner | WeekPlanner | Scheduler>('[data-planner-demo="editable"]').forEach((planner) => {
    // Not upgraded yet: its module loads independently of this one, and its whenDefined below seeds it.
    if (seeded.has(planner) || !planner.matches(':defined')) return
    if (planner.localName === 'c2-month-planner') wireMonth(planner as MonthPlanner)
    else if (planner.localName === 'c2-week-planner') wireWeek(planner as WeekPlanner)
    else if (planner.localName === 'c2-scheduler') wireScheduler(planner as Scheduler)
    else return
    seeded.add(planner)
  })
}

seedExamples()
for (const tag of ['c2-month-planner', 'c2-week-planner', 'c2-scheduler']) void customElements.whenDefined(tag).then(seedExamples)
new MutationObserver(seedExamples).observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener('astro:page-load', seedExamples)
