import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { state } from 'lit/decorators.js'
import { property, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { ISLAND_WRAPPER_SELECTOR, isFormControl, isIslandWrapper as isIsland, SlotPresenceController } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { observeSubmitAttempts, onReportedInvalid } from '@c2n/core/submit-attempt.js'
import {
  FIELD_CONNECT_EVENT,
  fieldConsumerOf,
  type FieldConnectEventDetail,
  type FieldContextConsumer,
  type FieldControlKind,
} from '@c2n/core/contexts/field.js'
import { formFieldMessages } from './messages'
import styles from './form-field.scss?inline'

export type FormFieldNecessity = 'required' | 'optional' | 'none'
export type FormFieldValidateOn = 'submit' | 'blur' | 'input'

/** The validity keys in the order a field reports them: the first one that fails is the message shown. */
export const VALIDITY_KEYS = [
  'valueMissing',
  'typeMismatch',
  'patternMismatch',
  'tooShort',
  'tooLong',
  'rangeUnderflow',
  'rangeOverflow',
  'stepMismatch',
  'badInput',
  'customError',
] as const

export type ValidityKey = (typeof VALIDITY_KEYS)[number]

/** What a field reads from the control it wraps: any form-associated `c2-*` control, or a native input. */
export interface FormFieldControl extends HTMLElement {
  validity?: ValidityState
  validationMessage?: string
  setCustomValidity?(message: string): void
  checkValidity?(): boolean
  required?: boolean
  readOnly?: boolean
  maxLength?: number
  minLength?: number
  min?: unknown
  max?: unknown
  /** How the control writes its own `min` or `max` for a message, when the raw value is not what a reader expects. */
  formatBound?(bound: 'min' | 'max'): string
  value?: unknown
  type?: string
  name?: string
  updateComplete?: Promise<unknown>
}

/** A day, a month, a day with a time, or a time, as a date field takes its `min` and `max`, in the words of the language; `''` for anything else. */
function writeMoment(value: string, locale: string): string {
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(value)) return value.slice(0, 5)
  const [, year, month, day, hour, minute] = /^(\d{4})-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}).*)?)?$/.exec(value) ?? []
  if (!year) return ''
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day ?? 1), Number(hour ?? 0), Number(minute ?? 0)))
  const options: Intl.DateTimeFormatOptions = day ? { dateStyle: 'long', timeStyle: hour ? 'short' : undefined } : { month: 'long', year: 'numeric' }
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date)
  } catch {
    // A month that does not exist, or a `lang` that is no language tag.
    return ''
  }
}

let firstInvalid: FormFieldControl | null = null

/**
 * Gives the focus to the first invalid control of a report, as the browser does for one it may show a bubble on. Once the
 * report is over: it fires `invalid` on every control first, in their order.
 */
function focusFirstInvalid(control: FormFieldControl | null): void {
  if (firstInvalid) return
  firstInvalid = control
  const activeIn = (element: Element) => (element.getRootNode() as Document | ShadowRoot).activeElement
  const before = control && activeIn(control)
  setTimeout(() => {
    const first = firstInvalid
    firstInvalid = null
    if (!first?.isConnected) return
    const active = activeIn(first)
    // The focus has moved since: the app went to its summary or a dialog, or the browser to a control without a field,
    // whose bubble is open. Only from one of those that comes after this field does the focus come back to it.
    const later = active?.matches(':invalid') && !!(first.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING)
    if (active === before || later) first.focus()
  })
}

/** Defaults a field inherits from the `c2-form` around it. Read by duck type, so this package does not import the form. */
interface FieldDefaults {
  necessity?: FormFieldNecessity
  validateOn?: FormFieldValidateOn
  /** Tells the form that the field has its control, and can show an error the server gave for it. */
  fieldReady?(field: HTMLElement): void
}

const NOT_RENDERED = new Set(['style', 'script', 'template', 'link', 'meta'])

/**
 * What may be the control inside an island: a control of the field protocol, a native text or choice control, or a
 * form-associated element that is not a button. A button, an icon or a custom element not upgraded yet is the app's
 * decoration; a `c2-*` control announces itself when it upgrades.
 */
const isCandidate = (element: Element) => !!fieldConsumerOf(element as FormFieldControl) || isFormControl(element, { entryOnly: true })

/*
 * Astro's island elements (`isIslandWrapper`), which wrap every component of an MDX fence in the docs (and of any
 * Astro page) in a `display: contents` element, are the only elements looked through: any other child is the control.
 */

let warnedNative = false

/**
 * Label, hint, error, warning and character counter around one form control. Put a single control in the default
 * slot: any form-associated `c2-*` control, or a native `<input>`, `<select>` or `<textarea>`. The field reads
 * `required`, `disabled`, `readOnly`, `maxLength`, `value` and `validity` from the control, so state them once, on
 * the control.
 *
 * A `c2-*` control receives the label and the hint or error as text through the field protocol
 * (`@c2n/core/contexts/field.js`) and puts them on its own focusable element, where the ids share one tree. While
 * a field wraps it, a control that draws its own hint line (`help`, `error-text`) hides it and the field draws it
 * instead. A native control is named by slotted light-DOM `label` and `hint` elements only.
 *
 * Errors follow "reward early, punish late": nothing shows while the field is untouched or being typed in for the
 * first time. An error shows on a submit attempt (the control's `invalid` event while the form is submitted or reported; a
 * page's silent `form.checkValidity()` fires it too, and shows nothing), on `validate()`, or on blur or input when
 * `validate-on` asks for it, and from then on the field re-checks on every input, so the error clears as soon as the
 * value is fixed. The message is, in order: a server error set by `c2-form`, `error-text`, a slotted `error` element
 * whose `data-match` names the failing validity key, a slotted `error` element without `data-match`, the built-in
 * message for that key, and finally the control's own `validationMessage`.
 *
 * Layout is CSS: `--c2-form-field--direction: row` puts the label beside the control (wrapping under it once the
 * control would be narrower than `--c2-form-field__body--min-width`), and custom properties inherit, so set them once
 * on a `c2-form` or any ancestor.
 *
 * The host exposes custom states: `:state(invalid)` (the control fails a constraint), `:state(user-invalid)` (an
 * error is shown), `:state(warning)`, `:state(required)`, `:state(disabled)` and `:state(read-only)`.
 *
 * @tag c2-form-field
 * @provides field
 * @accepts default protocol:field | native:input | native:select | native:textarea 1
 *
 * @slot default - The control: one form-associated `c2-*` element (`c2-text-field`, `c2-textarea`, a `c2-select` of `c2-list-item` options, `c2-checkbox`, `c2-switch`, …) or a native input, select or textarea.
 * @slot label - Rich label content; replaces `label`.
 * @slot label-action - A link or button at the end of the label row, e.g. "Forgot password?".
 * @slot hint - Rich hint content shown under the control; replaces `hint`.
 * @slot error - Error messages, read as text. Give one `data-match="valueMissing"` (or any other validity key) to show it only for that failure; one without `data-match` is used for any failure.
 *
 * @cssproperty {flex-direction} [--c2-form-field--direction=column] - `row` puts the label beside the control.
 * @cssproperty {pixel} [--c2-form-field--gap=6px] - Space between the label row, the control and the supporting line.
 * @cssproperty {pixel} [--c2-form-field--column-gap=16px] - Space between the label and the control in `row` direction.
 * @cssproperty {grid-column} [--c2-form-field--grid-column=auto] - `1 / -1` spans every column of a `c2-form` grid.
 * @cssproperty {pixel} [--c2-form-field__body--min-width=240px] - In `row` direction, the label moves above the control once the control would be narrower than this.
 *
 * @cssproperty {pixel} [--c2-form-field__label--width=auto] - Label column width in `row` direction.
 * @cssproperty {pixel} [--c2-form-field__label--padding-top=0px] - Aligns the label with the control's text in `row` direction (8px for a 36px control).
 * @cssproperty {color} [--c2-form-field__label--color=#18181b]
 * @cssproperty {font-size} [--c2-form-field__label--font-size=14px]
 * @cssproperty {font-weight} [--c2-form-field__label--font-weight=500]
 * @cssproperty {line-height} [--c2-form-field__label--line-height=20px]
 * @cssproperty {color} [--c2-form-field__required-indicator--color=#dc2626]
 * @cssproperty {color} [--c2-form-field__optional-indicator--color=#71717a]
 * @cssproperty {font-size} [--c2-form-field__optional-indicator--font-size=12px]
 * @cssproperty {color} [--c2-form-field__label-action--color=#0265dc]
 * @cssproperty {font-size} [--c2-form-field__label-action--font-size=12px]
 *
 * @cssproperty {font-size} [--c2-form-field__supporting-text--font-size=12px] - Hint, error, warning and counter.
 * @cssproperty {line-height} [--c2-form-field__supporting-text--line-height=16px]
 * @cssproperty {pixel} [--c2-form-field__supporting-text--indent=0px] - Start padding of the supporting line, e.g. to line it up with a checkbox's text.
 * @cssproperty {color} [--c2-form-field__hint--color=#71717a]
 * @cssproperty {color} [--c2-form-field__error--color=#dc2626]
 * @cssproperty {color} [--c2-form-field__warning--color=#b45309]
 * @cssproperty {pixel} [--c2-form-field__icon--size=14px] - The error and warning icon.
 * @cssproperty {color} [--c2-form-field__icon-glyph--color=#ffffff] - The exclamation mark inside the icon.
 * @cssproperty {color} [--c2-form-field__counter--color=#71717a]
 * @cssproperty {color} [--c2-form-field__counter__near-limit--color=#b45309] - Counter colour once 10% or less of the limit is left.
 *
 * @csspart label-row - The row holding the label, the necessity marker and the label action.
 * @csspart label - The label text.
 * @csspart supporting-text - The line under the control holding the hint, error or warning and the counter.
 * @csspart counter - The character counter.
 * @csspart required-indicator - The asterisk after the label of a required field. Hide it with `::part(required-indicator) { display: none }`.
 * @csspart status-icon - The round icon before the error or warning message. Hide it with `::part(status-icon) { display: none }`.
 */
@customElement('c2-form-field')
export class FormField extends LitElement {
  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, formFieldMessages)
  private readonly slots = new SlotPresenceController(this, ['label', 'label-action', 'hint'])

  /** Plain-text label. The `label` slot wins. */
  @property({ type: String }) label = ''

  /** Plain-text hint shown under the control while there is no error or warning. The `hint` slot wins. */
  @property({ type: String }) hint = ''

  /** A custom error. Setting it makes the control invalid (`setCustomValidity`), so a form blocks submit until it is cleared. */
  @property({ attribute: 'error-text' }) errorText = ''

  /** A non-blocking warning, shown when there is no error. The form still submits. */
  @property({ attribute: 'warning-text' }) warningText = ''

  /** Shows `length / maxlength` under the control when the control has a `maxlength`. */
  @property({ type: Boolean, reflect: true }) counter = false

  /**
   * Marker style: `required` puts an asterisk on required fields, `optional` puts "Optional" on fields that are not
   * required, `none` shows neither. Unset, it follows the enclosing `c2-form`, then `required`.
   */
  @property({ type: String }) necessity: FormFieldNecessity | undefined = undefined

  /**
   * When an error first shows: `submit` (default; a submit attempt, `reportValidity()` or `validate()`), `blur` (when focus
   * leaves an edited control) or `input` (on every edit). Unset, it follows the enclosing `c2-form`, then `submit`.
   */
  @property({ attribute: 'validate-on' }) validateOn: FormFieldValidateOn | undefined = undefined

  @state() private control: FormFieldControl | null = null
  @state() private showErrors = false
  @state() private serverError = ''
  @state() private focused = false
  @state() private announcement = ''

  private consumer: FieldContextConsumer | undefined
  private edited = false
  private appliedCustomError = ''
  private announceTimer: ReturnType<typeof setTimeout> | undefined
  private ownerForm: HTMLFormElement | null = null
  /**
   * The server cannot see the control, so a server-rendered field drew none (no required marker, no counter): it adopts
   * its control once the hydrating render, which must match that, is done.
   */
  private readonly hydration = new SlotReplayController(this, () => this.adoptControl(this.findControl()))

  constructor() {
    super()
    this.addEventListener(FIELD_CONNECT_EVENT, this.handleConnect)
  }

  /** The wrapped control. */
  get controlElement(): FormFieldControl | null {
    return this.control
  }

  /** True while an error is shown. */
  get invalid(): boolean {
    return this.shownError !== ''
  }

  /** The error text currently shown, or `''`. */
  get errorMessage(): string {
    return this.shownError
  }

  /** Runs validation now and shows the result. Returns true when the control is valid. */
  validate(): boolean {
    this.showErrors = true
    this.requestUpdate()
    return this.currentError() === ''
  }

  /** Clears the shown error, the server error and the interaction state; called by `c2-form` on reset. */
  reset(): void {
    this.showErrors = false
    this.edited = false
    this.serverError = ''
    this.applyCustomError()
  }

  /**
   * Shows an error from outside the control, typically a server response, and makes the control invalid until the
   * user edits it. An empty string clears it.
   */
  setServerError(message: string): void {
    this.serverError = message
    if (message) this.showErrors = true
    this.applyCustomError()
  }

  override connectedCallback(): void {
    super.connectedCallback()
    observeSubmitAttempts(this)
    this.ownerForm = this.closest('form')
    this.ownerForm?.addEventListener('reset', this.handleFormReset)
    // A control that upgraded before this field announced itself to nobody: claim it now.
    this.adoptControl(this.findControl())
    this.watchIslands()
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.ownerForm?.removeEventListener('reset', this.handleFormReset)
    this.ownerForm = null
    this.adoptControl(null)
    this.islandObserver?.disconnect()
    clearTimeout(this.announceTimer)
  }

  private get defaults(): FieldDefaults {
    // The server has no parent tree. Read inherited markers only after hydration replays the control.
    if (isServer || this.hydration.hydrating) return {}
    return (this.closest('c2-form') as FieldDefaults | null) ?? {}
  }

  private get effectiveNecessity(): FormFieldNecessity {
    return this.necessity ?? this.defaults.necessity ?? 'required'
  }

  private get effectiveValidateOn(): FormFieldValidateOn {
    return this.validateOn ?? this.defaults.validateOn ?? 'submit'
  }

  private handleConnect = (event: Event) => {
    const { consumer } = (event as CustomEvent<FieldConnectEventDetail>).detail
    const target = event.composedPath()[0]
    // Only this field's children (directly, or through islands) are its to claim or contain; anything deeper belongs to
    // that control (or a nested field).
    if (!(target instanceof HTMLElement) || !this.ownChild(target)) return
    event.stopPropagation()
    if (target === this.findControl() && fieldConsumerOf(target) === consumer) this.adoptControl(target)
  }

  private handleFormReset = () => {
    // The form resets its controls after the event: re-read their state on the next frame.
    this.reset()
    requestAnimationFrame(() => this.requestUpdate())
  }

  /**
   * The first unslotted child that draws a box. A child that does not render (`style`, `script`, `template`) is
   * skipped, and an Astro island is looked through to the first control it holds (see `isCandidate`), past decoration
   * such as a prefix or a help button.
   */
  private findControl(): FormFieldControl | null {
    const search = (parent: Element): FormFieldControl | null => {
      for (const child of parent.children) {
        if (child.hasAttribute('slot') || NOT_RENDERED.has(child.localName)) continue
        if (isIsland(child)) {
          const inner = search(child)
          if (inner) return inner
          // A control still loading in the island (not upgraded yet) is the field's: adopt nothing until it announces
          // itself, rather than the decoration after the island.
          if (child.querySelector(':not(:defined)')) return null
          continue
        }
        // Inside an island only a control counts: a label or prefix next to it is the app's decoration.
        if (parent === this || isCandidate(child)) return child as FormFieldControl
      }
      return null
    }
    return search(this)
  }

  /** Whether an element is a direct child of this field, or reached from one through islands only. */
  private ownChild(element: Element): boolean {
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (parent === this) return true
      if (!isIsland(parent)) return false
    }
    return false
  }

  private islandObserver: MutationObserver | undefined
  /** A control outside the field protocol does not tell when it is disabled. */
  private markObserver: MutationObserver | undefined

  /**
   * Watches the field's island children: an island renders, swaps or removes its control after the field
   * connected, and a native control announces itself to nobody (a `c2-*` control does, through the field protocol).
   */
  private watchIslands() {
    this.islandObserver?.disconnect()
    // Every island on the way to the control, nested ones (an `astro-slot` around an `astro-island`) included.
    const islands = [...this.children]
      .filter((child) => !child.hasAttribute('slot') && isIsland(child))
      .flatMap((island) => [island, ...island.querySelectorAll(ISLAND_WRAPPER_SELECTOR)])
    if (!islands.length || !this.isConnected) return
    this.islandObserver ??= new MutationObserver(() => this.adoptControl(this.findControl()))
    // The island's own children, not the control's light DOM (a select's options), which never change the control.
    for (const island of islands) this.islandObserver.observe(island, { childList: true })
  }

  private adoptControl(control: FormFieldControl | null) {
    // The hydrating render must match the server's, which drew no control: the replay adopts it once that is done.
    if (this.hydration.hydrating) return
    // The same element again counts as new once it upgraded into a consumer.
    if (control === this.control && fieldConsumerOf(control) === this.consumer) return
    const previous = this.control
    if (previous && previous !== control) {
      previous.removeEventListener('input', this.handleInput)
      previous.removeEventListener('change', this.handleInput)
      previous.removeEventListener('focusin', this.handleFocusIn)
      previous.removeEventListener('focusout', this.handleFocusOut)
      previous.removeEventListener('invalid', this.handleInvalid)
      if (this.appliedCustomError) previous.setCustomValidity?.('')
      this.consumer?.detach(this)
    }
    this.markObserver?.disconnect()
    this.appliedCustomError = ''
    this.control = control
    this.consumer = fieldConsumerOf(control)
    if (control) {
      control.addEventListener('input', this.handleInput)
      control.addEventListener('change', this.handleInput)
      control.addEventListener('focusin', this.handleFocusIn)
      control.addEventListener('focusout', this.handleFocusOut)
      control.addEventListener('invalid', this.handleInvalid)
      if (!this.consumer) {
        this.markObserver ??= new MutationObserver(() => this.requestUpdate())
        this.markObserver.observe(control, { attributeFilter: ['disabled', 'required', 'readonly'] })
      }
      // A custom element that has not upgraded yet announces itself when it does: only warn about a settled one. Ask the
      // instance (`:defined`), not the registry: markup inserted in one go connects this field before its child is
      // upgraded, while the definition already exists.
      const pending = control.localName.includes('-') && !control.matches(':defined')
      if (!this.consumer && !pending && !warnedNative && (this.label || this.hint)) {
        warnedNative = true
        console.warn(
          `c2-form-field: <${control.localName}> does not take part in the field protocol, so the \`label\` and \`hint\` attributes cannot name it for assistive technology. Use the \`label\` and \`hint\` slots, or a c2-* control.`,
        )
      }
      this.applyCustomError()
      ;(this.closest('c2-form') as FieldDefaults | null)?.fieldReady?.(this)
    }
    this.requestUpdate()
  }

  private handleSlotChange = (event: Event) => {
    this.slots.handleSlotChange(event)
    if (!(event.target as HTMLSlotElement).name) {
      this.adoptControl(this.findControl())
      this.watchIslands()
    }
    this.requestUpdate()
  }

  private handleInput = (event: Event) => {
    // A control's own edit targets the control (a shadow root retargets its inner input's event to the host). One that
    // bubbled from a control in its action zone (a select in a footer slot) targets that control: not this field's edit.
    if (event.target !== this.control) return
    if (event.type === 'input') this.edited = true
    if (this.serverError) {
      this.serverError = ''
      this.applyCustomError()
    }
    if (this.effectiveValidateOn === 'input' && event.type === 'input') this.showErrors = true
    if (event.type === 'change' && this.kind !== 'text') this.edited = true
    void this.refresh()
    this.scheduleAnnouncement()
  }

  private handleFocusIn = () => {
    this.focused = true
  }

  private handleFocusOut = () => {
    this.focused = false
    if (this.edited && this.effectiveValidateOn !== 'submit') this.showErrors = true
    void this.refresh()
  }

  /** A page's silent `form.checkValidity()` fires `invalid` too: only a submit attempt or a report shows the error. */
  private handleInvalid = (event: Event) => {
    // `c2-form` has answered it already.
    const answered = event.defaultPrevented
    onReportedInvalid(event, () => {
      this.showErrors = true
      void this.refresh()
      if (answered || this.disabled) return
      // The message is in the field: no bubble of the browser over it, which would also have taken the focus here.
      event.preventDefault()
      focusFirstInvalid(this.control)
    })
  }

  /** The control updates its validity in its own update cycle: wait for it before reading. */
  private async refresh() {
    await this.control?.updateComplete
    this.requestUpdate()
  }

  private applyCustomError() {
    const message = this.serverError || this.errorText || ''
    if (!this.control || message === this.appliedCustomError) return
    this.control.setCustomValidity?.(message)
    this.appliedCustomError = message
    void this.refresh()
  }

  private get kind(): FieldControlKind {
    if (this.consumer) return this.consumer.kind
    const control = this.control
    if (control instanceof HTMLSelectElement) return 'choice'
    if (control instanceof HTMLInputElement && (control.type === 'checkbox' || control.type === 'radio')) return 'check'
    return 'text'
  }

  private get disabled(): boolean {
    return !!this.control?.matches(':disabled')
  }

  private get required(): boolean {
    return !!this.control?.required
  }

  private get readOnly(): boolean {
    return !!this.control?.readOnly
  }

  private get selfLabelled(): boolean {
    return this.consumer ? this.consumer.selfLabelled : this.kind === 'check'
  }

  private slotted(name: string): Element[] {
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>(`slot[name="${name}"]`)
    return slot ? slot.assignedElements({ flatten: true }) : [...this.children].filter((child) => child.getAttribute('slot') === name)
  }

  private slottedText(name: string): string {
    return this.slotted(name)
      .map((element) => element.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .filter(Boolean)
      .join(' ')
  }

  private get labelText(): string {
    return this.slottedText('label') || this.label
  }

  private get hintText(): string {
    return this.slottedText('hint') || this.hint
  }

  /** The error the control has now, shown or not; `''` when it is valid. */
  private currentError(): string {
    const control = this.control
    if (!control || this.disabled) return ''
    if (this.serverError) return this.serverError
    if (this.errorText) return this.errorText
    const validity = control.validity
    if (!validity || validity.valid) return ''
    const key = VALIDITY_KEYS.find((name) => validity[name]) ?? 'customError'
    if (key === 'customError') return control.validationMessage ?? ''
    const errors = this.slotted('error')
    const matched = errors.find((element) => (element as HTMLElement).dataset.match === key)
    const generic = errors.find((element) => !(element as HTMLElement).dataset.match)
    const text = (element: Element | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    return text(matched) || text(generic) || this.builtInMessage(key) || control.validationMessage || ''
  }

  private builtInMessage(key: Exclude<ValidityKey, 'customError'>): string {
    const control = this.control
    switch (key) {
      case 'valueMissing':
        return this.kind === 'choice' ? this.msg.t('valueMissingChoice') : this.kind === 'check' ? this.msg.t('valueMissingCheck') : this.msg.t('valueMissing')
      case 'typeMismatch':
        return control?.type === 'email'
          ? this.msg.t('typeMismatchEmail')
          : control?.type === 'url'
            ? this.msg.t('typeMismatchUrl')
            : this.msg.t('typeMismatch')
      case 'tooShort':
        return this.msg.t('tooShort', Number(control?.minLength ?? 0))
      case 'tooLong':
        return this.msg.t('tooLong', Number(control?.maxLength ?? 0))
      case 'rangeUnderflow':
        return this.boundMessage('rangeUnderflow', 'min')
      case 'rangeOverflow':
        return this.boundMessage('rangeOverflow', 'max')
      default:
        return this.msg.t(key)
    }
  }

  private boundMessage(key: 'rangeUnderflow' | 'rangeOverflow', bound: 'min' | 'max'): string {
    const control = this.control
    const raw = String(control?.[bound] ?? '')
    const moment = writeMoment(raw, this.msg.locale)
    if (moment) return this.msg.t(`${key}Date`, moment)
    return this.msg.t(key, control?.formatBound?.(bound) ?? raw)
  }

  private get shownError(): string {
    if (this.showErrors) return this.currentError()
    // An error the app states itself (`error-text`, a server error) shows at once; constraint failures wait.
    return this.disabled ? '' : this.serverError || this.errorText || ''
  }

  private get shownWarning(): string {
    return this.shownError || this.disabled ? '' : this.warningText
  }

  private get counterState(): { length: number; max: number; near: boolean } | null {
    const max = Number(this.control?.maxLength ?? -1)
    if (!this.counter || !(max > 0)) return null
    const value = this.control?.value
    const length = typeof value === 'string' ? value.length : 0
    return { length, max, near: max - length <= Math.ceil(max * 0.1) }
  }

  /** Announce the remaining characters, politely and only near the limit, once typing pauses. */
  private scheduleAnnouncement() {
    clearTimeout(this.announceTimer)
    this.announceTimer = setTimeout(() => {
      const counter = this.counterState
      this.announcement = counter?.near && this.focused ? this.msg.t('charactersLeft', Math.max(0, counter.max - counter.length)) : ''
    }, 600)
  }

  /** The description the control puts on its focusable element: the visible supporting line, prefixed. */
  private get description(): string {
    const parts: string[] = []
    if (this.selfLabelled && this.labelText) parts.push(this.labelText)
    const error = this.shownError
    const warning = this.shownWarning
    if (error) parts.push(`${this.msg.t('errorPrefix')} ${error}`)
    else if (warning) parts.push(`${this.msg.t('warningPrefix')} ${warning}`)
    else if (this.hintText) parts.push(this.hintText)
    return parts.join(' ')
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed)
    if (changed.has('errorText')) this.applyCustomError()
    const error = this.shownError
    this.consumer?.attach(this, {
      label: this.selfLabelled ? '' : this.labelText,
      description: this.description,
      invalid: error !== '',
    })
    if (this.control && !this.consumer) this.linkNativeControl()
    const states: Record<string, boolean> = {
      invalid: this.currentError() !== '',
      'user-invalid': error !== '',
      warning: this.shownWarning !== '',
      required: this.required,
      disabled: this.disabled,
      'read-only': this.readOnly,
      'self-labelled': this.selfLabelled,
    }
    for (const [name, on] of Object.entries(states)) {
      if (on) this.internals.states.add(name)
      else this.internals.states.delete(name)
    }
  }

  /** A native control sits in the light DOM, so it can reference the slotted light-DOM label and hint directly. */
  private linkNativeControl() {
    const control = this.control as (FormFieldControl & { ariaLabelledByElements?: Element[] | null; ariaDescribedByElements?: Element[] | null }) | null
    if (!control || !('ariaLabelledByElements' in control)) return
    const labels = this.slotted('label')
    const hints = this.slotted('hint')
    if (labels.length > 0 && !control.hasAttribute('aria-labelledby')) control.ariaLabelledByElements = labels
    if (hints.length > 0 && !control.hasAttribute('aria-describedby')) control.ariaDescribedByElements = hints
  }

  private focusControl = (event: Event) => {
    if ((event.target as Element).closest?.('[slot="label-action"]')) return
    const control = this.control
    if (!control || this.disabled) return
    if (this.selfLabelled) control.click()
    else control.focus()
  }

  private renderMarker() {
    const necessity = this.effectiveNecessity
    if (necessity === 'required' && this.required) {
      return html`<span class="required" part="required-indicator" aria-hidden="true">*</span>`
    }
    if (necessity === 'optional' && !this.required) {
      return html`<span class="optional" aria-hidden="true">${this.msg.t('optional')}</span>`
    }
    return nothing
  }

  private renderIcon() {
    return html`<svg class="icon" part="status-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="8" fill="currentColor"></circle>
      <rect class="glyph" x="7.1" y="3.5" width="1.8" height="5.6" rx="0.9"></rect>
      <circle class="glyph" cx="8" cy="11.6" r="1.1"></circle>
    </svg>`
  }

  private renderSupportingText() {
    const error = this.shownError
    const warning = this.shownWarning
    const counter = this.counterState
    const hasHint = !!this.hint || this.slots.has('hint')
    const message = error
      ? html`<span class="message error">${this.renderIcon()}<span>${error}</span></span>`
      : warning
        ? html`<span class="message warning">${this.renderIcon()}<span>${warning}</span></span>`
        : nothing
    const hidden = !error && !warning && !hasHint && !counter
    return html`<div class="supporting-text" part="supporting-text" ?hidden=${hidden}>
      ${message}
      <span class="message hint" ?hidden=${!!error || !!warning}><slot name="hint" @slotchange=${this.handleSlotChange}>${this.hint || nothing}</slot></span>
      ${
        counter
          ? html`<span class="counter ${counter.near ? 'near' : ''}" part="counter" aria-hidden="true">${counter.length} / ${counter.max}</span>`
          : nothing
      }
    </div>`
  }

  override render() {
    const hasLabel = !!this.label || this.slots.has('label')
    const hasAction = this.slots.has('label-action')
    const showLabelRow = hasLabel || hasAction
    return html`<div class="field">
      <div class="label-row" part="label-row" ?hidden=${!showLabelRow}>
        <span class="label" part="label" @click=${this.focusControl}
          ><slot name="label" @slotchange=${this.handleSlotChange}>${this.label || nothing}</slot>${hasLabel ? this.renderMarker() : nothing}</span
        >
        <span class="label-action"><slot name="label-action" @slotchange=${this.handleSlotChange}></slot></span>
      </div>
      <div class="body">
        <slot @slotchange=${this.handleSlotChange}></slot>
        ${this.renderSupportingText()}
        <slot name="error" hidden @slotchange=${this.handleSlotChange}></slot>
        <span class="live" aria-live="polite">${this.announcement || nothing}</span>
      </div>
    </div>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-form-field': FormField
  }
}
