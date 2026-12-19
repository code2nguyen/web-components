import '@c2n/components/theme.css'
import './style.css'

import '@c2n/components/button'
import '@c2n/components/card'
import '@c2n/components/form'
import '@c2n/components/form-field'
import '@c2n/components/modal'
import { type Modal } from '@c2n/components/modal'
import '@c2n/components/radio'
import '@c2n/components/steps'
import '@c2n/components/text-field'
import '@c2n/components/textarea'
import '@c2n/components/time-slot-picker'
import { type Form } from '@c2n/components/form'
import { type RadioGroup } from '@c2n/components/radio'
import { type TextField } from '@c2n/components/text-field'
import { type Textarea } from '@c2n/components/textarea'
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
const contactForm = document.querySelector<HTMLFormElement>('#contact-form')!
const nameField = document.querySelector<TextField>('#full-name')!
const emailField = document.querySelector<TextField>('#email')!
const projectField = document.querySelector<Textarea>('#project')!
let currentStep: Step = 0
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
  currentStep = step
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
function advanceBooking() {
  if (slots.value) showStep(1)
}
continueButton.addEventListener('click', advanceBooking)
document.querySelector('#back')?.addEventListener('click', () => showStep(0))

detailsForm.addEventListener('valid-submit', (event) => {
  const name = nameField.value.trim()
  const email = emailField.value.trim()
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

// These are booking-specific application tools. They use the same public component APIs and
// workflow as the manual booking UI. A model SDK can call these functions through its own tool adapter.
const agentToggle = document.querySelector<HTMLElement>('#agent-toggle')!
const agentStatus = document.querySelector<HTMLElement>('#agent-status')!
const confirmation = document.querySelector<Modal>('#agent-confirmation')!
document.querySelector('#agent-approve')!.addEventListener('click', () => confirmation.close('approve'))
document.querySelector('#agent-deny')!.addEventListener('click', () => confirmation.close('deny'))

function confirmBooking(signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  return new Promise((resolve) => {
    const finish = (approved: boolean) => {
      signal.removeEventListener('abort', abort)
      confirmation.removeEventListener('close', closed)
      resolve(approved)
    }
    const closed = (event: CustomEvent<{ returnValue: string }>) => finish(event.detail.returnValue === 'approve' && !signal.aborted)
    const abort = () => {
      confirmation.close('deny')
      finish(false)
    }
    confirmation.addEventListener('close', closed, { once: true })
    signal.addEventListener('abort', abort, { once: true })
    confirmation.show()
  })
}

type ToolContext = { signal?: AbortSignal }
type BookingTool = {
  description: string
  inputSchema: object
  execute(input: unknown, context?: ToolContext): unknown
}

function createBookingTools(lifetime: AbortSignal) {
  const operationSignal = (context?: ToolContext) => (context?.signal ? AbortSignal.any([lifetime, context.signal]) : lifetime)
  let approvalPending = false

  const tools: Record<string, BookingTool> = {
    booking_get: {
      description: 'Read the booking step, session choices, selected appointment and available times.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      execute(_input, context) {
        if (operationSignal(context).aborted) return { ok: false, error: 'cancelled' }
        return {
          ok: true,
          step: currentStep,
          service: service.value,
          start: slots.value,
          services: Object.entries(services).map(([id, details]) => ({ id, ...details })),
          appointments: slots.slots.map(({ start, available }) => ({ start, available: available !== false })),
        }
      },
    },
    booking_select_session: {
      description: 'Select an available session and appointment and proceed to contact details.',
      inputSchema: {
        type: 'object',
        properties: { service: { type: 'string', enum: Object.keys(services) }, start: { type: 'string' } },
        required: ['service', 'start'],
        additionalProperties: false,
      },
      async execute(input, context) {
        const signal = operationSignal(context)
        if (signal.aborted) return { ok: false, error: 'cancelled' }
        if (currentStep !== 0) return { ok: false, error: 'wrong-step' }
        const { service: nextService, start } = (input ?? {}) as { service?: unknown; start?: unknown }
        if (typeof nextService !== 'string' || !Object.prototype.hasOwnProperty.call(services, nextService) || typeof start !== 'string')
          return { ok: false, error: 'invalid-input' }
        if (!slots.slots.some((slot) => slot.start === start && slot.available !== false)) return { ok: false, error: 'unavailable' }
        service.value = nextService
        slots.date = start.slice(0, 10)
        slots.value = start
        updateSummary()
        advanceBooking()
        await Promise.all([service.updateComplete, slots.updateComplete])
        if (signal.aborted) return { ok: false, error: 'cancelled' }
        return { ok: !document.querySelector<HTMLElement>('#step-details')!.hidden }
      },
    },
    booking_set_contact: {
      description: 'Fill the contact details for the demo booking. Use synthetic contact information.',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', maxLength: 256 },
          email: { type: 'string', maxLength: 320 },
          project: { type: 'string', maxLength: 2000 },
        },
        required: ['name', 'email'],
        additionalProperties: false,
      },
      async execute(input, context) {
        if (operationSignal(context).aborted) return { ok: false, error: 'cancelled' }
        if (currentStep !== 1 || approvalPending) return { ok: false, error: 'wrong-step' }
        const { name, email, project = '' } = (input ?? {}) as { name?: unknown; email?: unknown; project?: unknown }
        if (
          typeof name !== 'string' ||
          name.length > 256 ||
          typeof email !== 'string' ||
          email.length > 320 ||
          typeof project !== 'string' ||
          project.length > 2000
        )
          return { ok: false, error: 'invalid-input' }
        // Programmatic property writes publish form values but do not represent user input by themselves.
        // Notify the form of the changed controls so displayed validation and dirty state stay in sync.
        const updates = [
          [nameField, name],
          [emailField, email],
          [projectField, project],
        ] as const
        await Promise.all(
          updates.map(async ([field, value]) => {
            if (field.value === value) return
            field.value = value
            await field.updateComplete
            field.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
          }),
        )
        return { ok: true }
      },
    },
    booking_confirm: {
      description: 'Request human approval and submit the valid demo booking.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      async execute(_input, context) {
        const signal = operationSignal(context)
        if (signal.aborted) return { ok: false, error: 'cancelled' }
        if (currentStep !== 1 || approvalPending) return { ok: false, error: 'wrong-step' }
        if (!contactForm.checkValidity()) {
          detailsForm.submit()
          return { ok: false, error: 'invalid-contact' }
        }
        // If the user changes the booking while approval is pending, the earlier decision is stale.
        const selection = () => JSON.stringify([service.value, slots.value, ...new FormData(contactForm)])
        const requested = selection()
        approvalPending = true
        try {
          const approved = await confirmBooking(signal)
          if (signal.aborted) return { ok: false, error: 'cancelled' }
          if (!approved) return { ok: false, error: 'denied' }
          if (currentStep !== 1 || requested !== selection()) return { ok: false, error: 'changed' }
          detailsForm.submit()
          await detailsForm.updateComplete
          return document.querySelector<HTMLElement>('#step-confirmed')!.hidden ? { ok: false, error: 'invalid-contact' } : { ok: true }
        } finally {
          approvalPending = false
        }
      },
    },
  }
  return tools
}

// This example uses the standard browser registration API directly. Other AI SDKs can consume
// the application tool definitions through their own client-side tool support.
declare global {
  interface Window {
    bookingTools?: ReturnType<typeof createBookingTools>
  }
}
let access: AbortController | undefined

function disableAgent() {
  access?.abort()
  access = undefined
  delete window.bookingTools
  agentToggle.textContent = 'Enable agent tools'
  agentStatus.textContent = 'Agent access is off. Use synthetic contact details for this demo.'
}

agentToggle.addEventListener('click', async () => {
  if (access) {
    disableAgent()
    return
  }
  const lifetime = new AbortController()
  access = lifetime
  const tools = createBookingTools(lifetime.signal)
  window.bookingTools = tools
  agentToggle.textContent = 'Disable agent tools'
  agentStatus.textContent = 'Direct agent access enabled. Checking browser tools…'
  const context = (
    document as Document & {
      modelContext?: { registerTool(tool: BookingTool & { name: string }, options: { signal: AbortSignal }): void | Promise<void> }
    }
  ).modelContext
  if (typeof context?.registerTool !== 'function') {
    agentStatus.textContent = 'Direct agent access enabled. Browser WebMCP tools are unavailable.'
    return
  }

  const registration = new AbortController()
  const signal = AbortSignal.any([lifetime.signal, registration.signal])
  try {
    for (const [name, tool] of Object.entries(tools)) {
      signal.throwIfAborted()
      await context.registerTool({ name, ...tool }, { signal })
    }
    if (!signal.aborted) agentStatus.textContent = 'Agent access enabled. Browser tools: ' + Object.keys(tools).join(', ') + '.'
  } catch {
    registration.abort()
    if (!lifetime.signal.aborted) agentStatus.textContent = 'Direct agent access enabled. Browser tools could not be registered.'
  }
})
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) disableAgent()
})
