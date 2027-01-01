/**
 * The application's part in the examples of dates and times. `data/example-dates.ts` moves the dates that are written in
 * them; what is here runs after it.
 *
 * - `data-min-days`, `data-max-days`, `data-value-days`: `min`, `max` and `value` as days from today (`-1` is yesterday).
 *   A time after the date stays.
 * - `data-example-error` on a `c2-form-field`: its mistake shows at once, without a visit.
 * - `data-date-example`: one of `SETUP`, which plays the app for that card.
 *
 * A native field shows its time as the browser of the visitor does, so those fields take a `lang` with the same clock.
 */
import type { Button } from '@c2n/components/button'
import type { DateFields } from '@c2n/components/date-input/date-fields'
import type { DateInput } from '@c2n/components/date-input'
import type { DateSelector, DateSelectorDisabledDate } from '@c2n/components/date-selector'
import type { DateStrip } from '@c2n/components/date-strip'
import type { DateTimePicker } from '@c2n/components/date-time-picker'
import type { FormField } from '@c2n/components/form-field'
import type { LineChart } from '@c2n/components/chart/line-chart'
import type { MonthPicker } from '@c2n/components/month-picker'
import type { Switch } from '@c2n/components/switch'
import type { TimeInput } from '@c2n/components/time-input'
import type { TimeRangePicker } from '@c2n/components/time-range-picker'
import '@c2n/feather-icons/icons/check.js'
import { datesMoved } from './example-dates'

const DAY = 86_400_000
const HOUR = 3_600_000

// ---- dates and words --------------------------------------------------------------------------------------------------

const at = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00Z`)
const iso = (time: number) => new Date(time).toISOString().slice(0, 10)
const addDays = (date: string, days: number) => iso(at(date) + days * DAY)
/** 0 is Sunday. */
const weekday = (date: string) => new Date(at(date)).getUTCDay()
/** The visitor's day, `days` from today. */
function fromToday(days = 0): string {
  const now = new Date()
  return iso(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days))
}
const nightsOf = (from: string, to: string) => Math.round((at(to) - at(from)) / DAY)

const words = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(at(date))
/** "Thursday 17 June". */
const longDay = (date: string) => words(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
/** "Thu 17 June". */
const shortDay = (date: string) => words(date, { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '')
/** "10 to 16 May", with the year when asked. */
function span(from: string, to: string, year = false): string {
  const end = words(to, { day: 'numeric', month: 'long', year: year ? 'numeric' : undefined })
  if (from === to) return end
  const sameYear = from.slice(0, 4) === to.slice(0, 4)
  const start = from.slice(0, 7) === to.slice(0, 7) ? { day: 'numeric' as const } : { day: 'numeric' as const, month: 'long' as const }
  return `${words(from, { ...start, year: year && !sameYear ? 'numeric' : undefined })} to ${end}`
}
const count = (amount: number, name: string) => `${amount} ${name}${amount === 1 ? '' : 's'}`
const number = new Intl.NumberFormat('en-GB')

// ---- the card ---------------------------------------------------------------------------------------------------------

const cardOf = (element: Element) => element.closest<HTMLElement>('.example__canvas, .usage__canvas')!

/** The line that tells what was chosen. */
function say(element: Element, text: string) {
  const output = cardOf(element).querySelector('output')
  if (output && output.textContent !== text) output.textContent = text
}

/** Runs `tell` now and after each choice. */
function onChange(element: HTMLElement, tell: () => void) {
  element.addEventListener('change', tell)
  tell()
}

// ---- date selector ----------------------------------------------------------------------------------------------------

function setUpStay(calendar: DateSelector) {
  // Over the end of a month, so that both months hold a part of it.
  while (calendar.from.slice(0, 7) === calendar.to.slice(0, 7)) Object.assign(calendar, { from: addDays(calendar.from, 7), to: addDays(calendar.to, 7) })
  onChange(calendar, () => {
    const { from, to } = calendar
    say(calendar, to ? `${longDay(from)} to ${longDay(to)}, ${count(nightsOf(from, to), 'night')}.` : 'Choose the day you leave.')
  })
}

const priceOf = (night: string) => (weekday(night) === 5 || weekday(night) === 6 ? 160 : 140)
const dayOf = (entry: DateSelectorDisabledDate | string) => (typeof entry === 'string' ? entry : entry.date)

function setUpPrices(calendar: DateSelector) {
  const card = cardOf(calendar)
  const button = card.querySelector<Button>('c2-button')!
  const [arrive, leave, total] = card.querySelectorAll('dd')
  const line = total.previousElementSibling as HTMLElement
  calendar.renderDay = ({ date, disabled }) => (disabled ? undefined : `€${priceOf(date)}`)
  const put = (element: HTMLElement, text: string, small = '') => {
    element.textContent = text
    if (small) element.append(Object.assign(document.createElement('small'), { textContent: small }))
  }
  onChange(calendar, () => {
    const { from, to } = calendar
    const taken = calendar.disabledDates.map(dayOf).find((day) => day > from && day < to)
    const nights = to ? Array.from({ length: nightsOf(from, to) }, (_, night) => priceOf(addDays(from, night))) : []
    put(arrive, shortDay(from), 'from 15:00')
    put(leave, to ? shortDay(to) : 'Choose a day', to && 'by 11:00')
    const one = nights.every((price) => price === nights[0])
    line.textContent = taken
      ? `${words(taken, { day: 'numeric', month: 'long' })} is taken. Choose other dates.`
      : to
        ? `${count(nights.length, 'night')}${one ? ` at €${nights[0]}` : ''}`
        : ''
    total.textContent = taken || !to ? '' : `€${number.format(nights.reduce((sum, price) => sum + price, 0))}`
    button.disabled = !to || !!taken
    button.textContent = 'Book these dates'
  })
  button.addEventListener('click', () => {
    button.textContent = 'Booked'
    const tick = document.createElement('c2-feather-check') as unknown as HTMLElement
    tick.slot = 'prefix-icon'
    button.prepend(tick)
  })
}

function setUpDelivery(calendar: DateSelector) {
  calendar.isDateDisabled = (date) => [0, 6].includes(weekday(date))
  const day = cardOf(calendar).querySelector('output b')!
  onChange(calendar, () => (day.textContent = longDay(calendar.value)))
}

function setUpDays(calendar: DateSelector) {
  const card = cardOf(calendar)
  const output = card.querySelector('output')!
  const button = card.querySelector<Button>('c2-button')!
  const tell = () => {
    const days = calendar.value.split(',').filter(Boolean).length
    button.disabled = !days
    output.replaceChildren(Object.assign(document.createElement('b'), { textContent: days ? count(days, 'day') : 'No days' }), ' in the workshop')
  }
  onChange(calendar, tell)
  button.addEventListener('click', () => {
    calendar.value = ''
    tell()
  })
}

type Row = [time: string, title: string, note: string]

/** The list of a day under or beside its calendar. */
function fillRows(list: Element, rows: Row[] | undefined) {
  list.replaceChildren(
    ...(rows ?? [['', 'Nothing on this day.', '']]).map(([time, title, note]) => {
      const row = document.createElement('li')
      const part = (text: string) => Object.assign(document.createElement('span'), { textContent: text })
      row.append(...(time ? [part(time), ` ${title} `, part(note)] : [part(title)]))
      return row
    }),
  )
}

/** What is on each of the marked days, in their order. */
const WORKSHOP: Row[][] = [
  [['10:00', 'Open workshop', 'Everyone']],
  [['18:00', 'First steps on the wheel', 'Full']],
  [
    ['10:00', 'Glazing for beginners', '2 places left'],
    ['14:00', 'Kiln opening', 'Everyone'],
  ],
  [['17:00', 'Cups with a handle', '4 places left']],
  [['10:00', 'Clay for children', '1 place left']],
  [['19:00', 'Evening of the members', 'Members']],
]

function setUpAgenda(calendar: DateSelector) {
  const list = cardOf(calendar).querySelector('ul')!
  const marked = [...calendar.marked]
  onChange(calendar, () => fillRows(list, WORKSHOP[marked.indexOf(calendar.value)]))
}

function setUpCompare(calendar: DateSelector) {
  const card = cardOf(calendar)
  const output = card.querySelector('output')!
  const select = card.querySelector<HTMLElement & { value: string | string[] }>('c2-select')!
  const tell = async () => {
    await calendar.updateComplete
    const { from, to, compareFrom, compareTo } = calendar
    const key = document.createElement('i')
    if (!to) output.replaceChildren('Choose the last day.')
    else if (compareTo) output.replaceChildren(key, span(compareFrom, compareTo, compareTo.slice(0, 4) !== from.slice(0, 4)))
    else output.replaceChildren(`Only ${span(from, to)}`)
  }
  onChange(calendar, () => void tell())
  select.addEventListener('change', () => {
    const [compare] = [select.value].flat()
    if (compare === 'none') Object.assign(calendar, { compare: '', compareFrom: '', compareTo: '' })
    else calendar.compare = compare as DateSelector['compare']
    void tell()
  })
}

// ---- date input -------------------------------------------------------------------------------------------------------

/** Preset buttons in a calendar popover: `data-days` is a day offset from today. */
document.addEventListener('click', (event) => {
  const preset = (event.target as Element | null)?.closest<HTMLElement>('c2-date-input [data-days]')
  const field = preset?.closest<DateInput>('c2-date-input')
  if (preset && field) field.pick(fromToday(Number(preset.dataset.days)))
})

/** Two fields: a later arrival takes the leaving day with it, for as many nights. */
function setUpFromTo(card: HTMLElement) {
  const [arrive, leave] = card.querySelectorAll<DateInput>('c2-date-input')
  let nights = 3
  const tell = () => {
    if (!arrive.value) return say(card, 'Choose the day you arrive.')
    leave.min = addDays(arrive.value, 1)
    const chosen = leave.value ? nightsOf(arrive.value, leave.value) : 0
    if (chosen > 0) nights = chosen
    say(card, chosen > 0 ? `${count(chosen, 'night')}.` : 'Choose the day you leave.')
  }
  leave.value = addDays(arrive.value, nights)
  arrive.addEventListener('change', () => {
    if (arrive.value && (!leave.value || leave.value <= arrive.value)) leave.value = addDays(arrive.value, nights)
    tell()
  })
  onChange(leave, tell)
}

// ---- date fields ------------------------------------------------------------------------------------------------------

function setUpGuest(form: HTMLElement) {
  form.addEventListener('valid-submit', () => say(form, 'Saved.'))
  form.addEventListener('input', () => say(form, ''))
}

// ---- date strip -------------------------------------------------------------------------------------------------------

const setUpStrip = (strip: DateStrip) => onChange(strip, () => say(strip, `${longDay(strip.value)}.`))

function setUpDeliveryStrip(strip: DateStrip) {
  const today = fromToday()
  const open = Array.from({ length: 60 }, (_, day) => addDays(today, day + 1)).filter((date) => weekday(date) !== 0)
  strip.disabledDates = [
    { date: today, label: 'Too late for today' },
    { date: open[1], label: 'Full' },
    ...Array.from({ length: 60 }, (_, day) => addDays(today, day + 1))
      .filter((date) => weekday(date) === 0)
      .map((date) => ({ date, label: 'Closed on Sundays' })),
  ]
  strip.max = open[open.length - 1]
  strip.value = open[2]
  onChange(strip, () => {
    const saturday = weekday(strip.value) === 6
    say(strip, `${longDay(strip.value)}, ${saturday ? '10:00 to 14:00, €4' : '09:00 to 18:00, free'}.`)
  })
}

/** What happens at Quay House, by days from today. */
const HOUSE: Record<number, Row[]> = {
  0: [
    ['11:00', 'Mira Olsen leaves', '3 nights'],
    ['11:30', 'Cleaning', 'Sofia Iversen'],
    ['15:00', 'Jonas Reyes arrives', '2 nights'],
  ],
  2: [
    ['11:00', 'Jonas Reyes leaves', '2 nights'],
    ['11:30', 'Cleaning', 'Sofia Iversen'],
  ],
  3: [['15:00', 'Amara Lind arrives', '5 nights']],
  5: [['09:00', 'Window on the stairs', 'Repair']],
  8: [
    ['11:00', 'Amara Lind leaves', '5 nights'],
    ['11:30', 'Cleaning', 'Sofia Iversen'],
  ],
  10: [['15:00', 'Theo Marsh arrives', '4 nights']],
}

function setUpHouse(strip: DateStrip) {
  const today = fromToday()
  strip.markers = Object.entries(HOUSE).map(([day, rows]) => ({
    date: addDays(today, Number(day)),
    label: rows.length === 1 ? '1 entry' : `${rows.length} entries`,
  }))
  const list = cardOf(strip).querySelector('ul')!
  onChange(strip, () => fillRows(list, HOUSE[nightsOf(today, strip.value)]))
}

const setUpWeeks = (strip: DateStrip) =>
  onChange(strip, () => {
    const days = nightsOf(fromToday(), strip.value)
    say(strip, `${longDay(strip.value)}, ${days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`}.`)
  })

// ---- date time picker -------------------------------------------------------------------------------------------------

/** Does the browser of the visitor write 3 pm or 15:00? Its native fields follow it, whatever the page says. */
const twelveHours = () => new Intl.DateTimeFormat(navigator.language, { hour: 'numeric' }).resolvedOptions().hour12 === true
const clockLanguage = () => (twelveHours() ? 'en-US' : 'en-GB')
const clock = (time: Date, timeZone?: string) =>
  new Intl.DateTimeFormat(clockLanguage(), { hour: twelveHours() ? 'numeric' : '2-digit', minute: '2-digit', timeZone }).format(time)
/** A sentence with its times as the fields beside it show them. */
const inClock = (text: string) =>
  twelveHours() ? text.replace(/\b(\d\d):(\d\d)\b/g, (_, hour, minute) => clock(new Date(2027, 0, 1, Number(hour), Number(minute)))) : text

const CITIES: Record<string, string> = { 'Europe/Berlin': 'Berlin', 'America/New_York': 'New York', 'Asia/Singapore': 'Singapore' }

function setUpZones(picker: DateTimePicker) {
  onChange(picker, () => {
    const moment = picker.valueAsDate
    if (!moment) return say(picker, 'Choose a day and a time.')
    const day = (zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(moment)
    const here = picker.resolvedTimeZone
    const there = here === 'Europe/Berlin' ? 'America/New_York' : 'Europe/Berlin'
    const shift = at(day(there)) - at(day(here))
    const other = shift > 0 ? ' the next day' : shift < 0 ? ' the day before' : ''
    say(picker, `${clock(moment, here)} in ${CITIES[here] ?? 'your zone'} is ${clock(moment, there)} in ${CITIES[there]}${other}.`)
  })
}

/** From this minute on. */
const setUpPublish = (picker: DateTimePicker) => {
  const now = new Date()
  picker.min = `${fromToday()}T${[now.getHours(), now.getMinutes()].map((part) => String(part).padStart(2, '0')).join(':')}`
}

// ---- month picker -----------------------------------------------------------------------------------------------------

/** The period of now, as the value of the picker. */
function currentPeriod({ granularity, fiscalStart }: MonthPicker): string {
  const [year, month] = fromToday().split('-').map(Number)
  if (granularity === 'month') return fromToday().slice(0, 7)
  const since = year * 12 + month - fiscalStart
  const named = Math.floor(since / 12) + (fiscalStart > 1 ? 1 : 0)
  if (granularity === 'year') return String(named)
  const inYear = since % 12
  return granularity === 'quarter' ? `${named}-Q${Math.floor(inYear / 3) + 1}` : `${named}-H${Math.floor(inYear / 6) + 1}`
}

function setUpPeriod(picker: MonthPicker) {
  picker.value = currentPeriod(picker)
  if (picker.max) picker.max = picker.value
  onChange(picker, () => {
    const { granularity, value } = picker
    // `from` and `to` are read from the value, so they are right at once.
    const { from, to } = picker
    if (granularity === 'year') return say(picker, `All of ${value}.`)
    if (granularity !== 'half-year') return say(picker, `${span(from, to, true)}.`)
    const month = (date: string, year: boolean) => words(date, { month: 'long', year: year ? 'numeric' : undefined })
    const half = value.endsWith('H1') ? 'first' : 'second'
    say(picker, `${month(from, from.slice(0, 4) !== to.slice(0, 4))} to ${month(to, true)}, the ${half} half of ${value.slice(0, 4)}.`)
  })
}

/** A shop that sells more before Christmas, and a little more each year. */
function reportOf(month: string): string[] {
  const [year, index] = month.split('-').map(Number)
  const orders = 120 + [22, 14, 30, 41, 52, 66, 48, 37, 58, 74, 118, 167][index - 1] + (year - 2026) * 9 + ((year * 7 + index * 13) % 11)
  const cents = 3180 + ((year * 31 + index * 97) % 240)
  return [number.format(orders), `€${number.format(Math.round((orders * cents) / 100))}`, String(2 + ((year + index * 5) % 6))]
}

function setUpReport(picker: MonthPicker) {
  picker.max = currentPeriod(picker)
  picker.value = addDays(`${picker.max}-01`, -1).slice(0, 7)
  const figures = cardOf(picker).querySelectorAll('dd')
  onChange(picker, () => reportOf(picker.value).forEach((text, index) => (figures[index].textContent = text)))
}

// ---- time input -------------------------------------------------------------------------------------------------------

/** From one time to another, over midnight when the second comes first. */
function hoursBetween(from: TimeInput, to: TimeInput): number {
  const hours = (to.valueAsNumber - from.valueAsNumber) / HOUR
  return Number.isNaN(hours) ? 0 : hours < 0 ? hours + 24 : hours
}
const inHours = (hours: number) => {
  const minutes = Math.round((hours % 1) * 60)
  return [hours >= 1 || !minutes ? count(Math.floor(hours), 'hour') : '', minutes ? count(minutes, 'minute') : ''].filter(Boolean).join(' ')
}

function setUpHours(list: HTMLElement) {
  const tell = () => {
    let hours = 0
    for (const row of list.querySelectorAll<HTMLElement>('li')) {
      const open = row.querySelector<Switch>('c2-switch')!.checked
      const [from, to] = row.querySelectorAll<TimeInput>('c2-time-input')
      const [times, closed] = row.querySelectorAll<HTMLElement>(':scope > div, :scope > em')
      times.hidden = !open
      closed.hidden = open
      if (open) hours += hoursBetween(from, to) * Number(row.dataset.days ?? 1)
    }
    say(list, hours ? `Open ${inHours(hours)} a week.` : 'Closed all week.')
  }
  onChange(list, tell)
}

function setUpQuiet(list: HTMLElement) {
  const quiet = list.querySelector<Switch>('c2-switch')!
  const [from, to] = list.querySelectorAll<TimeInput>('c2-time-input')
  onChange(list, () => {
    from.disabled = to.disabled = !quiet.checked
    say(list, quiet.checked ? `Quiet for ${inHours(hoursBetween(from, to))}.` : 'Messages come at any time.')
  })
}

// ---- time range picker ------------------------------------------------------------------------------------------------

const moment = (date: Date, options: Intl.DateTimeFormatOptions, timeZone?: string) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timeZone || undefined }).format(date).replace(',', '')
const MINUTES: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
const DAYS: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }

/** "31 Dec 10:31 to 1 Jan 10:31", or "10:31 to 11:31" on one day. */
function ends({ from, to }: { from: Date; to: Date }): string {
  const day = (date: Date) => moment(date, DAYS)
  const start = `${day(from) === day(to) ? '' : `${day(from)} `}${moment(from, MINUTES)}`
  return `${start} to ${day(from) === day(to) ? '' : `${day(to)} `}${moment(to, MINUTES)}`
}

const setUpRange = (picker: TimeRangePicker) =>
  onChange(picker, () => {
    const range = picker.resolve()
    if (range) say(picker, ends(range))
  })

function setUpLive(picker: TimeRangePicker) {
  const tell = () => say(picker, `Updated at ${moment(new Date(), { ...MINUTES, second: '2-digit' })}`)
  picker.addEventListener('refresh', tell)
  onChange(picker, tell)
}

const setUpOwnRanges = (picker: TimeRangePicker) =>
  onChange(picker, () => {
    const range = picker.resolve()
    if (!range) return
    const day = (date: Date) => iso(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
    // A month ends at midnight, when the next one starts.
    say(picker, span(day(range.from), day(new Date(range.to.getTime() - 1))))
  })

function setUpIncident(picker: TimeRangePicker) {
  const today = fromToday()
  // The last Tuesday that is over.
  const tuesday = addDays(today, -(((weekday(today) + 4) % 7) + 1))
  Object.assign(picker, { from: `${tuesday}T10:04`, to: `${tuesday}T11:00` })
  onChange(picker, () => {
    const range = picker.resolve()
    if (!range) return
    const minutes = Math.round((range.to.getTime() - range.from.getTime()) / 60_000)
    say(picker, minutes < 120 ? count(minutes, 'minute') : minutes < 2880 ? inHours(minutes / 60) : count(Math.round(minutes / 1440), 'day'))
  })
}

/** Between 0 and 1, the same for the same number. */
const chance = (seed: number) => Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1

/** Visits in an hour: few at night, most in the afternoon, more on a weekend, and the same each time the page asks. */
function visitsAt(time: number): number {
  const date = new Date(time)
  const hour = date.getHours() + date.getMinutes() / 60
  const inADay = 90 + 510 * Math.max(0, Math.sin(((hour - 6) / 17) * Math.PI)) ** 1.3
  const day = Math.floor((time - date.getTimezoneOffset() * 60_000) / DAY)
  return inADay * (date.getDay() % 6 === 0 ? 1.25 : 1) * (0.84 + chance(day) * 0.32) * (0.9 + chance(Math.floor(time / 60_000)) * 0.2)
}

/** Hours between two points of the chart. */
const STEPS = [1 / 60, 1 / 30, 1 / 12, 0.25, 0.5, 1, 2, 3, 6, 12, 24, 72, 168, 720, 2160]

/** One point for each minute, hour or day of the range, on the full minute, hour or day of the visitor. */
function visitsIn({ from, to }: { from: Date; to: Date }): { time: string; visits: number }[] {
  const [start, end] = [from.getTime(), to.getTime()]
  const days = (end - start) / DAY
  const step = (STEPS.find((hours) => (end - start) / (hours * HOUR) <= 31 && (days < 5 || hours >= 24)) ?? 8760) * HOUR
  const offset = from.getTimezoneOffset() * 60_000
  const rows = []
  for (let time = Math.ceil((start - offset - step / 2) / step) * step + offset; time < end - step / 3; time += step) {
    const parts = Math.max(1, Math.min(24, step / HOUR))
    let visits = 0
    for (let part = 0; part < parts; part++) visits += (visitsAt(time + (part * step) / parts) * step) / HOUR / parts
    const date = new Date(time)
    rows.push({
      time: moment(date, step >= DAY ? DAYS : days > 1 ? { weekday: 'short', ...MINUTES } : MINUTES),
      visits: Math.round(visits),
    })
  }
  return rows
}

function setUpVisits(picker: TimeRangePicker) {
  const chart = cardOf(picker).querySelector<LineChart>('c2-line-chart')!
  const draw = () => {
    const range = picker.resolve()
    if (!range) return
    const rows = visitsIn(range)
    chart.data = rows
    say(picker, number.format(rows.reduce((sum, { visits }) => sum + visits, 0)))
  }
  picker.addEventListener('refresh', draw)
  onChange(picker, draw)
}

// ---- start ------------------------------------------------------------------------------------------------------------

// Each entry gets the element it is written for.
const SETUP: Record<string, (element: never) => void> = {
  stay: setUpStay,
  prices: setUpPrices,
  delivery: setUpDelivery,
  days: setUpDays,
  agenda: setUpAgenda,
  compare: setUpCompare,
  'from-to': setUpFromTo,
  guest: setUpGuest,
  strip: setUpStrip,
  'delivery-strip': setUpDeliveryStrip,
  house: setUpHouse,
  weeks: setUpWeeks,
  zones: setUpZones,
  publish: setUpPublish,
  period: setUpPeriod,
  report: setUpReport,
  hours: setUpHours,
  quiet: setUpQuiet,
  range: setUpRange,
  live: setUpLive,
  'own-ranges': setUpOwnRanges,
  incident: setUpIncident,
  visits: setUpVisits,
}

type Control = HTMLElement & { value: string; min: string; max: string; updateComplete: Promise<unknown>; error?: boolean; errorText?: string } & Pick<
    DateInput,
    'checkValidity' | 'validationMessage'
  >
const CONTROLS = ['date-input', 'date-fields', 'date-selector', 'date-strip', 'date-time-picker', 'month-picker', 'time-input', 'time-range-picker']
  .concat('form-field', 'form', 'button', 'select', 'switch', 'line-chart')
  .map((name) => `c2-${name}`)
  .join()

const started = new WeakSet<Element>()

async function play(card: HTMLElement) {
  const controls = [...card.querySelectorAll<Control>(CONTROLS)]
  await Promise.all(controls.map((control) => customElements.whenDefined(control.localName)))
  // Once they have taken over what the server drew.
  await Promise.all(controls.map((control) => control.updateComplete))
  await Promise.all(controls.map(datesMoved))
  for (const control of controls) {
    if (control.matches('c2-time-input, c2-date-time-picker') && !control.lang) control.lang = clockLanguage()
    for (const name of ['min', 'max', 'value'] as const) {
      const days = control.dataset[`${name}Days`]
      if (days !== undefined) control[name] = fromToday(Number(days)) + (control.getAttribute(name) ?? '').slice(10)
    }
    if ((control.dataset.minDays ?? control.dataset.maxDays) !== undefined && control.localName === 'c2-date-input' && !control.closest('c2-form-field')) {
      control.addEventListener('change', async () => {
        // Validity is synced in the element's update, after the redispatched event.
        await control.updateComplete
        control.error = !control.checkValidity()
        control.errorText = control.validationMessage
      })
    }
  }
  for (const field of card.querySelectorAll<FormField>('c2-form-field:has(c2-time-input, c2-date-time-picker)')) {
    field.hint = inClock(field.hint)
    for (const error of field.querySelectorAll('[slot="error"]')) if (!error.children.length) error.textContent = inClock(error.textContent ?? '')
  }
  await Promise.all(controls.map((control) => control.updateComplete))
  for (const element of card.querySelectorAll<HTMLElement>('[data-date-example]')) SETUP[element.dataset.dateExample!]?.(element as never)
  await Promise.all(controls.map((control) => control.updateComplete))
  for (const field of card.querySelectorAll<FormField>('[data-example-error]')) {
    // Date fields mark only the part that is wrong once somebody was in them, or when they are told.
    const fields = field.querySelector<DateFields>('c2-date-fields')
    if (fields) {
      fields.error = true
      fields.addEventListener('input', () => (fields.error = false), { once: true })
    }
    field.validate()
  }
}

function playAll() {
  for (const element of document.querySelectorAll(
    '[data-date-example], [data-min-days], [data-max-days], [data-value-days], [data-example-error], c2-time-input',
  )) {
    const card = cardOf(element)
    if (!card || started.has(card)) continue
    started.add(card)
    void play(card)
  }
}

playAll()
document.addEventListener('astro:page-load', playAll)
