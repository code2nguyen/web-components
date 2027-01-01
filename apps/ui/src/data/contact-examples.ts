/**
 * The application's part in the examples of free times, repeats and contact details. `data/example-dates.ts` moves the
 * dates that are written in them; what is here runs after it.
 *
 * - `data-min-days`: `min` as days from today.
 * - `data-example-error` on a `c2-form-field`: its mistake shows at once, without a visit.
 * - `data-contact-example`: one of `SETUP`, which plays the app for that card.
 */
import type { Button } from '@c2n/components/button'
import type { FormField } from '@c2n/components/form-field'
import type { TimeSlot, TimeSlotPicker } from '@c2n/components/time-slot-picker'
import '@c2n/feather-icons/icons/check.js'
import { datesMoved } from './example-dates'

const DAY = 86_400_000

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
const words = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(at(date))
/** "Thursday 17 June". */
const longDay = (date: string) => words(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
/** "14 to 20 June". */
const span = (from: string, to: string) =>
  `${words(from, from.slice(0, 7) === to.slice(0, 7) ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} to ${words(to, { day: 'numeric', month: 'long' })}`

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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

/** The button says that it is done, with a tick. */
function done(button: Button, text: string) {
  const tick = document.createElement('c2-feather-check') as unknown as HTMLElement
  tick.slot = 'prefix-icon'
  button.replaceChildren(tick, text)
}

// ---- time slot picker -------------------------------------------------------------------------------------------------

// The times have no offset, so 10:00 is 10:00 for every visitor, and the text says it as it is.
const timeOf = (moment: string) => moment.slice(11, 16)

const setUpSlots = (picker: TimeSlotPicker) =>
  onChange(picker, () => say(picker, picker.value ? `${longDay(picker.value)}, ${timeOf(picker.value)}.` : 'Choose a time.'))

function setUpBooking(picker: TimeSlotPicker) {
  const card = cardOf(picker)
  const [when, note] = card.querySelectorAll<HTMLElement>('[data-booking]')
  const button = card.querySelector<Button>('c2-button')!
  let booked = false
  const show = () => {
    const slot = picker.slots.find(({ start }) => start === picker.value)
    when.textContent = slot ? longDay(slot.start) : 'Choose a time'
    when.append(Object.assign(document.createElement('small'), { textContent: slot ? `${timeOf(slot.start)} to ${timeOf(slot.end!)}` : '' }))
    note.textContent = booked ? 'Booked. Maya is looking forward to your visit.' : 'Free to cancel until the day before.'
    picker.disabled = booked
    button.disabled = !slot
    button.toggleAttribute('data-quiet', booked)
    button.textContent = booked ? 'Change' : 'Book'
  }
  onChange(picker, show)
  button.addEventListener('click', () => {
    booked = !booked
    show()
  })
}

/** What a calendar answers for a week: some times of each weekday, none that are over. */
function timesBetween(from: string, to: string): TimeSlot[] {
  const slots: TimeSlot[] = []
  const today = fromToday()
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (day <= today || weekday(day) % 6 === 0) continue
    const number = Math.round(at(day) / DAY)
    if (number % 4 === 1) continue
    const times = ['09:00', '10:30', '11:30', '13:00', '14:30', '16:00'].filter((_, index) => (number * 3 + index * 5) % 7 > 1)
    slots.push(...times.map((time) => ({ start: `${day}T${time}` })))
  }
  return slots
}

function setUpLoading(picker: TimeSlotPicker) {
  let asked = 0
  const load = async (start: string, end: string) => {
    const question = ++asked
    picker.loading = true
    say(picker, 'Looking for free times.')
    await wait(700)
    // The reader went on to another week in the meantime.
    if (question !== asked) return
    picker.slots = timesBetween(start, end)
    picker.loading = false
    const first = picker.slots[0]?.start.slice(0, 10)
    if (first) picker.date = first
    const count = picker.slots.length
    say(picker, `${count ? `${count} free times` : 'No free times'}, ${span(start, end)}.`)
  }
  picker.addEventListener('range-change', ({ detail }) => void load(detail.start, detail.end))
  const monday = addDays(fromToday(), 7 - ((weekday(fromToday()) + 6) % 7))
  picker.slots = timesBetween(monday, addDays(monday, 6))
  picker.date = picker.slots[0].start.slice(0, 10)
  say(picker, `${picker.slots.length} free times, ${span(monday, addDays(monday, 6))}.`)
}

// ---- start ------------------------------------------------------------------------------------------------------------

// Each entry gets the element it is written for.
const SETUP: Record<string, (element: never) => void> = {
  slots: setUpSlots,
  booking: setUpBooking,
  loading: setUpLoading,
}

type Control = HTMLElement & { min?: string; updateComplete?: Promise<unknown> }

/** Every element of the card has taken over what the server drew, and has its first value. */
async function settled(card: HTMLElement): Promise<Control[]> {
  const controls = [...card.querySelectorAll<Control>('*')].filter((element) => element.localName.startsWith('c2-'))
  await Promise.all(controls.map((control) => customElements.whenDefined(control.localName)))
  await Promise.all(controls.map((control) => control.updateComplete))
  return controls
}

const started = new WeakSet<Element>()

async function play(card: HTMLElement) {
  const controls = await settled(card)
  await Promise.all(controls.map(datesMoved))
  for (const control of controls) if (control.dataset.minDays) control.min = fromToday(Number(control.dataset.minDays))
  await settled(card)
  for (const element of card.querySelectorAll<HTMLElement>('[data-contact-example]')) SETUP[element.dataset.contactExample!]?.(element as never)
  await settled(card)
  for (const field of card.querySelectorAll<FormField>('[data-example-error]')) field.validate()
}

function playAll() {
  for (const element of document.querySelectorAll('[data-contact-example], [data-min-days], [data-example-error]')) {
    const card = cardOf(element)
    if (!card || started.has(card)) continue
    started.add(card)
    void play(card)
  }
}

playAll()
document.addEventListener('astro:page-load', playAll)
