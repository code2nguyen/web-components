import '@c2n/components/theme.css'
import './style.css'

import '@c2n/components/button'
import '@c2n/components/card'
import '@c2n/components/form'
import '@c2n/components/form-field'
import '@c2n/components/radio'
import '@c2n/components/steps'
import '@c2n/components/text-field'
import '@c2n/components/textarea'
import '@c2n/components/time-slot-picker'
import { type Form } from '@c2n/components/form'
import { type RadioGroup } from '@c2n/components/radio'
import { type TextField } from '@c2n/components/text-field'
import { type TimeSlotPicker } from '@c2n/components/time-slot-picker'

type ServiceId = 'clarity' | 'deep-dive' | 'workshop'
type Step = 0 | 1 | 2

const services: Record<ServiceId, { label: string; minutes: number }> = {
  clarity: { label: 'Clarity call', minutes: 30 },
  'deep-dive': { label: 'Design deep dive', minutes: 60 },
  workshop: { label: 'Strategy workshop', minutes: 90 },
}

const service = document.querySelector<RadioGroup>('#service')!
const slots = document.querySelector<TimeSlotPicker>('#slots')!
const detailsForm = document.querySelector<Form>('#details-form')!
const continueButton = document.querySelector<HTMLElement>('#continue')!
const summaryService = document.querySelector<HTMLElement>('#summary-service')!
const summaryDate = document.querySelector<HTMLElement>('#summary-date')!
const themeButton = document.querySelector<HTMLElement>('#theme-toggle')!

// The seed query makes a video take reproducible while the live app always starts with upcoming weekdays.
const parisToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const requestedSeed = new URLSearchParams(location.search).get('seed')
const seed = requestedSeed && /^\d{4}-\d{2}-\d{2}$/.test(requestedSeed) && !Number.isNaN(Date.parse(requestedSeed)) ? requestedSeed : parisToday

function datesFrom(start: string, count: number): string[] {
  const result: string[] = []
  const date = new Date(`${start}T12:00:00Z`)
  while (result.length < count) {
    if (date.getUTCDay() !== 0 && date.getUTCDay() !== 6) result.push(date.toISOString().slice(0, 10))
    date.setUTCDate(date.getUTCDate() + 1)
  }
  return result
}

function parisOffset(date: string): string {
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'shortOffset' })
    .formatToParts(new Date(`${date}T12:00:00Z`))
    .find((part) => part.type === 'timeZoneName')?.value
  return offset === 'GMT+2' ? '+02:00' : '+01:00'
}

const availableDates = datesFrom(seed, 8)
slots.slots = availableDates.flatMap((date, dayIndex) =>
  ['09:30', '11:00', '14:00', '16:00'].map((time, slotIndex) => {
    const start = `${date}T${time}:00${parisOffset(date)}`
    return { start, available: (dayIndex + slotIndex) % 5 !== 0 && (requestedSeed !== null || Date.parse(start) > Date.now()) }
  }),
)
slots.date = slots.slots.find((slot) => slot.available)?.start.slice(0, 10) ?? availableDates[0]

function selectedService(): { label: string; minutes: number } {
  return services[service.value as ServiceId] ?? services.clarity
}

function formatSlot(value: string): string {
  if (!value) return 'Select a time'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function updateSummary(): void {
  summaryService.textContent = `${selectedService().label} · ${selectedService().minutes} min`
  summaryDate.textContent = formatSlot(slots.value)
  continueButton.toggleAttribute('disabled', !slots.value)
}

function showStep(step: Step): void {
  document.querySelector<HTMLElement>('#step-session')!.hidden = step !== 0
  document.querySelector<HTMLElement>('#step-details')!.hidden = step !== 1
  document.querySelector<HTMLElement>('#step-confirmed')!.hidden = step !== 2
  document.querySelector<HTMLElement>('#booking-summary')!.hidden = step === 2
  const progress = document.querySelector<HTMLElement>('#progress')!
  progress.setAttribute('current', String(step))
  document.querySelector<HTMLElement>('.booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

service.addEventListener('change', updateSummary)
slots.addEventListener('change', updateSummary)
document.querySelector('#continue')?.addEventListener('click', () => {
  if (slots.value) showStep(1)
})
document.querySelector('#back')?.addEventListener('click', () => showStep(0))

detailsForm.addEventListener('valid-submit', (event) => {
  const name = document.querySelector<TextField>('#full-name')!.value.trim()
  const email = document.querySelector<TextField>('#email')!.value.trim()
  document.querySelector<HTMLElement>('#guest-name')!.textContent = name.split(/\s+/)[0] || 'friend'
  document.querySelector<HTMLElement>('#confirmation-copy')!.textContent =
    `Your ${selectedService().minutes}-minute session is reserved. In a connected app, the confirmation would be sent to ${email}.`
  document.querySelector<HTMLElement>('#confirmed-service')!.textContent = selectedService().label
  document.querySelector<HTMLElement>('#confirmed-time')!.textContent = `${formatSlot(slots.value)} · Europe/Paris`
  event.detail.waitUntil(Promise.resolve())
  showStep(2)
})

document.querySelector('#book-another')?.addEventListener('click', () => {
  detailsForm.reset()
  slots.value = ''
  service.value = 'clarity'
  updateSummary()
  showStep(0)
})

function isDark(): boolean {
  const choice = document.documentElement.dataset.theme
  return choice ? choice === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
}

function updateThemeButton(): void {
  themeButton.textContent = isDark() ? 'Light mode' : 'Dark mode'
}
themeButton.addEventListener('click', () => {
  document.documentElement.dataset.theme = isDark() ? 'light' : 'dark'
  updateThemeButton()
})
updateThemeButton()
updateSummary()
