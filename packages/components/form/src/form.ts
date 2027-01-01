import { LitElement, html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property, jsonPropertyConverter, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { isComposingKey } from '@c2n/core/dom-helper.js'
import { observeSubmitAttempts, onReportedInvalid, whileSilent } from '@c2n/core/submit-attempt.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { formMessages } from './messages'
import styles from './form.scss?inline'

export type FormValidateOn = 'submit' | 'blur' | 'input'
export type FormNecessity = 'required' | 'optional' | 'none'
export type FormErrorSummary = 'auto' | 'always' | 'none'

/** A form's values as a plain object; a name that appears more than once becomes an array. */
export type FormValues = Record<string, FormDataEntryValue | FormDataEntryValue[]>

/** Messages keyed by control `name`; an empty, `null` or `undefined` entry means that control has no error. */
export type FormErrors = Record<string, string | null | undefined>

/** Cross-field and async checks, run once every control passes its own constraints. Return `{}` when valid. */
export type FormValidator = (values: FormValues, form: HTMLFormElement) => FormErrors | Promise<FormErrors>

export interface FormFieldError {
  name: string
  message: string
  control: HTMLElement | null
}

export interface ValidSubmitEventDetail {
  formData: FormData
  values: FormValues
  submitter: HTMLElement | null
  /**
   * Keeps the form in `:state(submitting)`, with the submitter `running`, until the promise settles. It resolves:
   * the current values become the new pristine state. It rejects with a `{ name: message }` object: those errors
   * show on their fields, and one whose name no field has shows in the error summary. Any other rejection, such as an
   * `Error`, shows nothing: the app tells the user, and the promise still rejects. Do not reject with an API's own
   * error body (`{ code, message }`): both texts would show as messages. Throw an `Error` for it.
   */
  waitUntil(promise: Promise<unknown>): void
}

export interface InvalidSubmitEventDetail {
  errors: FormFieldError[]
}

export interface DirtyChangeEventDetail {
  dirty: boolean
}

/** Events fired by {@link Form}, keyed for `addEventListener`. */
export interface FormEventMap {
  'valid-submit': CustomEvent<ValidSubmitEventDetail>
  'invalid-submit': CustomEvent<InvalidSubmitEventDetail>
  'dirty-change': CustomEvent<DirtyChangeEventDetail>
}

export interface Form {
  addEventListener: TypedAddEventListener<Form, FormEventMap>
  removeEventListener: TypedRemoveEventListener<Form, FormEventMap>
}

/** What the form needs from a `c2-form-field`, read by duck type so this package does not import it. */
interface FieldLike extends HTMLElement {
  controlElement: (HTMLElement & { name?: string }) | null
  errorMessage: string
  validate(): boolean
  reset(): void
  setServerError(message: string): void
  requestUpdate?(): void
}

type Submittable = HTMLElement & { running?: boolean; disabled?: boolean; type?: string }

/** `c2-button` and the variants that extend it: they show a running action themselves. */
const C2_BUTTONS = ['c2-button', 'c2-progress-button', 'c2-hold-button']

const SUBMITTERS = `button:not([type]), button[type="submit"], input[type="submit"], input[type="image"], ${C2_BUTTONS.map((tag) => `${tag}[type="submit"]`).join(', ')}`

/**
 * Form container around a native `<form>`: validation timing, an error summary, server errors, dirty tracking and
 * an async submit. Put one `<form>` in the default slot and wrap its controls in `c2-form-field`.
 *
 * The native form stays in charge of its controls: `FormData`, reset, `requestSubmit`, `<fieldset disabled>` and
 * framework bindings work as they do without this element. On a submit attempt (a submit button, `submit()`), it
 * suppresses the browser's validation bubbles, shows every field's error, and either focuses the error summary (two
 * or more errors, or a message whose name no field has) or the one invalid control, then fires `invalid-submit`.
 * When every control is valid it runs `validator`, then fires `valid-submit` instead of submitting the page;
 * `waitUntil` keeps the form busy while the app saves.
 *
 * Server errors (`errors`, `setErrors`, or a rejected `waitUntil`) show on the field whose control has that `name`
 * and clear when the user edits it. One whose name no field has (`{ plan: 'No seats left' }`) shows in the summary:
 * from `errors` or `setErrors`, at once and until a submit passes its checks or the form is reset, and it stops no
 * submit; from `validator` (which stops the submit) or a rejected `waitUntil`, until the next attempt.
 * For a field whose control is disabled, only a rejected `waitUntil` shows its message, in the summary. `necessity`
 * and `validate-on` are the defaults of every `c2-form-field` inside.
 *
 * The form is laid out as a grid of its children: `--c2-form--columns: repeat(auto-fill, minmax(220px, 1fr))` gives
 * several columns, and `--c2-form-field--grid-column: 1 / -1` on a field spans them all. Put the buttons in a row
 * container of their own.
 *
 * The host exposes custom states: `:state(dirty)`, `:state(submitting)`, `:state(submitted)` (a submit was
 * attempted) and `:state(invalid)` (the last attempt found errors).
 *
 * @tag c2-form
 *
 * @slot default - The native `<form>`, holding the controls (`c2-text-field`, `c2-checkbox`, a `c2-select` of `c2-list-item` options, …), usually each in a `c2-form-field`.
 * @slot error-summary-heading - Replaces the summary heading ("There are 2 problems with this form").
 *
 * @event {CustomEvent<ValidSubmitEventDetail>} valid-submit - Every control is valid and `validator` passed. Detail: `{ formData, values, submitter, waitUntil(promise) }`. The page does not navigate.
 * @event {CustomEvent<InvalidSubmitEventDetail>} invalid-submit - A submit attempt found errors. Detail: `{ errors: { name, message, control }[] }`.
 * @event {CustomEvent<DirtyChangeEventDetail>} dirty-change - The values started or stopped differing from the pristine state. Detail: `{ dirty }`.
 *
 * @cssproperty {display} [--c2-form--display=grid] - `block` leaves the form's own layout alone.
 * @cssproperty {grid-template-columns} [--c2-form--columns=minmax(0, 1fr)] - Columns of the form's grid.
 * @cssproperty {pixel} [--c2-form--gap=18px] - Space between the form's rows.
 * @cssproperty {pixel} [--c2-form--column-gap=16px] - Space between the form's columns.
 * @cssproperty {pixel} [--c2-form__summary--margin-bottom=18px]
 * @cssproperty {padding} [--c2-form__summary--padding=14px 16px]
 * @cssproperty {border} [--c2-form__summary--border=1px solid #dc2626]
 * @cssproperty {border-radius} [--c2-form__summary--border-radius=8px]
 * @cssproperty {color} [--c2-form__summary--background=#ffffff]
 * @cssproperty {color} [--c2-form__summary--color=#18181b] - Text of the summary entries.
 * @cssproperty {color} [--c2-form__summary-heading--color=#dc2626]
 * @cssproperty {font-size} [--c2-form__summary-heading--font-size=14px]
 * @cssproperty {font-weight} [--c2-form__summary-heading--font-weight=600]
 * @cssproperty {color} [--c2-form__summary-link--color=#dc2626]
 * @cssproperty {font-size} [--c2-form__summary-link--font-size=14px]
 * @cssproperty {outline} [--c2-form__summary__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 *
 * @csspart summary - The error summary.
 * @csspart summary-heading - The summary heading.
 * @csspart summary-link - Each entry of the summary.
 */
@customElement('c2-form')
export class Form extends LitElement {
  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, formMessages)

  constructor() {
    super()
    // A declarative shadow root can receive its form before Lit listens for slotchange.
    new SlotReplayController(this, () => this.handleSlotChange(), { immediate: true })
  }

  /** When an error first shows, for every field inside: `submit`, `blur` or `input`. A field's own `validate-on` wins. */
  @property({ attribute: 'validate-on' }) validateOn: FormValidateOn = 'submit'

  /** Marker style of every field inside: `required` (asterisk), `optional` ("Optional") or `none`. A field's own `necessity` wins. */
  @property({ type: String }) necessity: FormNecessity = 'required'

  /**
   * `auto`: a summary above the form for two or more errors, or for a message whose name no field has (at once for
   * one in `errors`); focus on the control for any other single error. `always`: a summary for one too. `none`: never,
   * so show the errors of `invalid-submit`, and those you set in `errors` that no field has, yourself.
   */
  @property({ attribute: 'error-summary' }) errorSummary: FormErrorSummary = 'auto'

  /** Server errors keyed by control `name`, e.g. `{"email": "Already registered"}`. Each one clears when its control is edited; one whose name no field has shows in the summary. A new object, even an equal one, shows its messages again. */
  @property({ converter: jsonPropertyConverter }) errors: FormErrors = {}

  /** Asks before the page unloads while the form has unsaved changes. */
  @property({ type: Boolean, attribute: 'warn-unsaved' }) warnUnsaved = false

  /** Cross-field and async checks, run once every control passes its own constraints. */
  @property({ attribute: false }) validator: FormValidator | undefined = undefined

  @state() private summary: FormFieldError[] = []
  @state() private busy = false
  /** The submit an async `validator` is deciding about. Repeating it changes nothing; a different one takes its place. */
  private validation?: { form: HTMLFormElement; submitter: HTMLElement | null; values: string; reset?: Event }

  @query('.summary') private readonly summaryElement?: HTMLElement | null

  private formElement: HTMLFormElement | null = null
  private pristine = ''
  private wasDirty = false
  private submitIntent = false
  private lastSubmitter: HTMLElement | null = null
  private failureScheduled = false
  private invalidFieldList: FormFieldError[] = []
  private serverErrorNames = new Set<string>()
  /** Counts submits, `validate()` calls and new forms: an answer to an earlier one is not shown. */
  private attempt = 0
  /** The last reset. A later listener can still cancel it, and then it outdates nothing. */
  private resetEvent?: Event
  /** The errors that came from the `errors` property, and leave the summary with it. */
  private propertyErrors = new WeakSet<FormFieldError>()
  /** Counts the assignments of `errors`: the same object assigned again is news. */
  private errorsVersion = 0
  /** The version whose messages for no field a submit or a reset has answered. */
  private answeredVersion = -1
  /** The version last shown: it is not about a form that comes later. */
  private shownVersion = -1
  /** The names of that version a field has taken: they are no messages for no field once it is gone. */
  private taken = { version: 0, names: new Set<string>() }
  /** The last form slotted; moving this element takes the same one off and on. */
  private knownForm: HTMLFormElement | null = null
  private dirtyTimer: ReturnType<typeof setTimeout> | undefined

  /** The slotted native form. */
  get form(): HTMLFormElement | null {
    return this.formElement
  }

  /** The current values as a plain object; a name that appears more than once becomes an array. */
  get values(): FormValues {
    return this.formElement ? toValues(new FormData(this.formElement)) : {}
  }

  /** True while the values differ from the pristine state (the authored values, or the last `markPristine()`). */
  get dirty(): boolean {
    return this.formElement ? serialize(this.formElement) !== this.pristine : false
  }

  /** True while a `waitUntil` promise is pending. */
  get submitting(): boolean {
    return this.busy
  }

  /** The errors found by the last submit attempt or `validate()`. */
  get invalidFields(): readonly FormFieldError[] {
    return this.invalidFieldList
  }

  /** Submits the form as a submit button would: validation always runs. */
  submit(): void {
    if (!this.formElement) return
    this.submitIntent = true
    this.formElement.requestSubmit()
    this.submitIntent = false
  }

  /** Resets the form to its authored values and clears every error and the summary. */
  reset(): void {
    this.formElement?.reset()
  }

  /** Shows errors keyed by control `name` on their fields, or in the summary when no field has the name, as if the server had returned them. `{}` clears them. */
  setErrors(errors: FormErrors): void {
    this.errors = { ...errors }
    this.replaceInSummary(this.errors, (error) => !error.control)
  }

  /** Runs every check without submitting and shows the result, in the summary for a message whose name no field has (with `error-summary="none"`, read `invalidFields`). Resolves to true when the form is valid; a message in `errors` for no field does not make it invalid, and is not in `invalidFields` then. */
  async validate(): Promise<boolean> {
    const attempt = ++this.attempt
    this.resetEvent = undefined
    let errors = this.collectErrors()
    if (!this.blocks(errors) && this.validator && this.formElement) {
      const extra = (await this.validator(this.values, this.formElement)) ?? {}
      const reset = this.resetEvent as Event | undefined
      if (attempt !== this.attempt || (reset && !reset.defaultPrevented)) return !Object.values(extra).some(Boolean)
      this.applyServerErrors(extra, false)
      errors = this.collectErrors(this.withoutDisabled(extra))
    }
    const valid = !this.blocks(errors)
    this.invalidFieldList = valid ? [] : errors
    const unplaced = this.errorSummary === 'none' ? [] : errors.filter((error) => !error.control)
    this.summary = [...this.summary.filter((error) => error.control), ...unplaced]
    this.syncStates()
    return valid
  }

  /** Takes the current values as the new pristine state, e.g. after a save the app did itself. */
  markPristine(): void {
    if (!this.formElement) return
    this.pristine = serialize(this.formElement)
    this.checkDirty()
  }

  override connectedCallback(): void {
    super.connectedCallback()
    if (this.hasUpdated) this.handleSlotChange()
    observeSubmitAttempts(this)
    window.addEventListener('beforeunload', this.handleBeforeUnload)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    window.removeEventListener('beforeunload', this.handleBeforeUnload)
    this.attachForm(null)
  }

  /** @internal */
  override requestUpdate(...change: Parameters<LitElement['requestUpdate']>): void {
    if (change[0] === 'errors' && change[1] !== this.errors) this.errorsVersion++
    super.requestUpdate(...change)
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed)
    if (changed.has('errors')) {
      this.applyServerErrors(this.errors ?? {}, true)
      if (this.summary.length > 0) {
        this.replaceInSummary(this.errors ?? {}, (error) => this.propertyErrors.has(error) || (!error.control && !!this.errors?.[error.name]))
        this.refreshSummary()
      }
      // The first ones show when the form is attached, which knows whether its fields are parsed.
      if (changed.get('errors') || document.readyState !== 'loading') this.showUnplacedErrors()
    }
    if (changed.has('necessity') || changed.has('validateOn')) {
      for (const field of this.fields()) field.requestUpdate?.()
    }
  }

  private handleSlotChange = () => {
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('slot:not([name])')
    const form = slot?.assignedElements({ flatten: true }).find((element): element is HTMLFormElement => element instanceof HTMLFormElement) ?? null
    this.attachForm(form)
  }

  private attachForm(form: HTMLFormElement | null) {
    if (form === this.formElement) return
    document.removeEventListener('DOMContentLoaded', this.handleParsed)
    const previous = this.formElement
    if (previous) {
      previous.removeEventListener('invalid', this.handleInvalid, true)
      previous.removeEventListener('submit', this.handleSubmit, true)
      previous.removeEventListener('reset', this.handleReset)
      previous.removeEventListener('click', this.handleClick, true)
      previous.removeEventListener('keydown', this.handleKeydown, true)
      previous.removeEventListener('input', this.scheduleDirtyCheck, true)
      previous.removeEventListener('change', this.scheduleDirtyCheck, true)
    }
    this.formElement = form
    // Moving this element detaches and attaches the same form: a submit being validated goes on.
    if (form && this.validation?.form !== form) this.validation = undefined
    if (!form) return
    if (this.knownForm && this.knownForm !== form) {
      this.attempt++
      this.summary = []
      this.invalidFieldList = []
      this.internals.states.delete('submitted')
      if (this.shownVersion === this.errorsVersion) this.answeredVersion = this.errorsVersion
    }
    this.knownForm = form
    form.addEventListener('invalid', this.handleInvalid, true)
    form.addEventListener('submit', this.handleSubmit, true)
    form.addEventListener('reset', this.handleReset)
    form.addEventListener('click', this.handleClick, true)
    form.addEventListener('keydown', this.handleKeydown, true)
    form.addEventListener('input', this.scheduleDirtyCheck, true)
    form.addEventListener('change', this.scheduleDirtyCheck, true)
    // Controls settle their form values in their own first update: take the pristine state after that.
    void this.settleControls().then(() => {
      if (this.formElement !== form) return
      this.pristine = serialize(form)
      this.wasDirty = false
      this.applyServerErrors(this.errors ?? {}, true)
      this.syncStates()
      if (document.readyState !== 'loading') this.showUnplacedErrors()
    })
    // At once too: one control that hydrates late holds back the rest. While the page loads, the fields may not be parsed yet.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', this.handleParsed, { once: true })
    else this.showUnplacedErrors()
  }

  private handleParsed = () => this.showUnplacedErrors()

  private async settleControls() {
    const form = this.formElement
    if (!form) return
    await Promise.all(
      [...form.elements, ...form.querySelectorAll('c2-form-field')].map(
        (element) => (element as Element & { updateComplete?: Promise<unknown> }).updateComplete,
      ),
    )
  }

  private fields(): FieldLike[] {
    return this.formElement ? [...this.formElement.querySelectorAll<FieldLike>('c2-form-field')] : []
  }

  private fieldFor(name: string): FieldLike | undefined {
    return this.fields().find((field) => field.controlElement?.name === name || field.controlElement?.getAttribute('name') === name)
  }

  /**
   * A `c2-form-field` has its control: the message in `errors` for that name is its to show. One that loads later than
   * this element had none yet when the errors were applied.
   * @internal
   */
  fieldReady(field: FieldLike): void {
    const control = field.controlElement
    const name = control?.name || control?.getAttribute('name')
    if (!name || this.errorsVersion === this.answeredVersion || !this.fields().includes(field)) return
    const message = this.errors?.[name]
    const taken = this.taken.version === this.errorsVersion && this.taken.names.has(name)
    // The summary has said it already: it stays there.
    if (!message || taken || this.summary.some((error) => !error.control && error.name === name)) return
    this.applyServerErrors({ [name]: message }, false)
    if (this.taken.version !== this.errorsVersion) this.taken = { version: this.errorsVersion, names: new Set() }
    this.taken.names.add(name)
  }

  /** A click on a submit button is a submit attempt: remember it, and which button it was. */
  private handleClick = (event: Event) => {
    const submitter = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.matches(SUBMITTERS))
    // A running `c2-button` keeps the focus and still hears clicks, but submits nothing.
    if (!submitter || (submitter as Submittable).disabled || (submitter as Submittable).running) return
    this.lastSubmitter = submitter
    this.markIntent()
  }

  /** Enter in a single-line input submits implicitly. */
  private handleKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || isComposingKey(event)) return
    const target = event.composedPath()[0]
    if (target instanceof HTMLInputElement) {
      this.lastSubmitter = null
      this.submitIntent = true
      // A c2 text field submits in a task it queues during this keydown (`submitImplicitly()`): the intent outlives it.
      setTimeout(() => setTimeout(() => (this.submitIntent = false)))
    }
  }

  private markIntent() {
    this.submitIntent = true
    setTimeout(() => (this.submitIntent = false))
  }

  /**
   * The browser fires `invalid` on every control that fails, before it would submit: one batch per attempt. A check
   * the page runs meanwhile (in a click or `valid-submit` handler) fires it too, and is no failed submit.
   */
  private handleInvalid = (event: Event) => {
    if (!this.submitIntent) return
    // Only for an attempt it recognises: when detection misses one, the browser's bubble still tells the user.
    onReportedInvalid(event, () => {
      // No browser bubble: the fields show the errors.
      event.preventDefault()
      if (this.failureScheduled) return
      this.failureScheduled = true
      queueMicrotask(() => {
        this.failureScheduled = false
        void this.fail(this.collectErrors())
      })
    })
  }

  // A reset takes effect before the timer that reads the controls. Later listeners can still cancel it.
  private get pendingValidation() {
    const { validation } = this
    return validation?.reset && !validation.reset.defaultPrevented ? undefined : validation
  }

  private handleSubmit = (event: SubmitEvent) => {
    event.preventDefault()
    const submitter = (event.submitter as HTMLElement | null) ?? this.lastSubmitter
    this.lastSubmitter = null
    if (this.busy) return
    const validation = this.pendingValidation
    if (validation && this.formElement && validation.submitter === submitter && validation.values === serialize(this.formElement)) return
    void this.runSubmit(submitter)
  }

  private async runSubmit(submitter: HTMLElement | null): Promise<void> {
    const form = this.formElement
    if (!form) return
    const version = this.errorsVersion
    this.attempt++
    this.internals.states.add('submitted')
    if (this.validator) {
      const validation = { form, submitter, values: serialize(form) }
      this.validation = validation
      let extra: Awaited<ReturnType<FormValidator>>
      let current: boolean
      try {
        extra = (await this.validator(this.values, form)) ?? {}
      } finally {
        current = this.pendingValidation === validation
        if (this.validation === validation) this.validation = undefined
      }
      // Another submit or a reset came since: this answer is about values nobody is sending any more.
      if (!current) return
      this.applyServerErrors(extra, false)
      const errors = this.collectErrors(this.withoutDisabled(extra))
      if (this.blocks(errors)) return this.fail(errors)
    }
    // Errors set while the validator decided are news.
    this.summary = this.errorsVersion === version ? [] : this.summary.filter((error) => this.propertyErrors.has(error))
    if (this.errorsVersion === version) this.answeredVersion = version
    this.invalidFieldList = []
    this.syncStates()
    const formData = new FormData(form)
    let pending: Promise<unknown> | undefined
    const detail: ValidSubmitEventDetail = {
      formData,
      values: toValues(formData),
      submitter,
      waitUntil: (promise) => {
        pending = promise
      },
    }
    // A check a `valid-submit` handler runs (after saving and resetting) is no failed submit, also in a `novalidate`
    // form (Angular's default), whose own `submit` handlers still count as part of the attempt.
    whileSilent(form, () => this.dispatchEvent(new CustomEvent<ValidSubmitEventDetail>('valid-submit', { detail })))
    if (pending) await this.waitFor(pending, submitter)
  }

  private async waitFor(promise: Promise<unknown>, submitter: HTMLElement | null) {
    const form = this.knownForm
    const target = submitter as Submittable | null
    const isC2Button = !!target && C2_BUTTONS.includes(target.localName)
    this.busy = true
    this.syncStates()
    if (target) {
      if (isC2Button) target.running = true
      else target.disabled = true
    }
    try {
      await promise
      this.markPristine()
    } catch (reason) {
      if (isErrorMap(reason)) {
        // The answer is about the form that was sent, not about another one that has taken its place.
        if (this.knownForm !== form) throw reason
        this.applyServerErrors(reason, false)
        await this.fail(this.collectErrors(reason))
      } else {
        throw reason
      }
    } finally {
      this.busy = false
      if (target) {
        if (isC2Button) target.running = false
        else target.disabled = false
      }
      this.syncStates()
    }
  }

  /**
   * Every field's error, shown, plus controls outside a field that fail their constraints, and the messages of `errors`
   * and `extra` (this attempt's answer from the validator or the server) that no field shows.
   */
  private collectErrors(extra: FormErrors = {}): FormFieldError[] {
    const form = this.formElement
    if (!form) return []
    const errors: FormFieldError[] = []
    const covered = new Set<Element>()
    for (const field of this.fields()) {
      const control = field.controlElement
      if (control) covered.add(control)
      if (!field.validate()) {
        errors.push({ name: control?.name || control?.getAttribute('name') || '', message: field.errorMessage, control })
      }
    }
    for (const element of form.elements) {
      const control = element as HTMLElement & { name?: string; validity?: ValidityState; validationMessage?: string; willValidate?: boolean }
      if (covered.has(control) || control.willValidate === false || !control.validity || control.validity.valid) continue
      errors.push({ name: control.name ?? '', message: control.validationMessage ?? '', control })
    }
    // A message that no field shows belongs in the summary: no field has the name, or its control is disabled.
    for (const [name, message] of Object.entries(extra)) {
      const field = this.fieldFor(name)
      const shown = errors.some((error) => (field ? error.control === field.controlElement : error.name === name))
      if (message && !shown) errors.push({ name, message, control: null })
    }
    for (const [name, message] of this.unplacedErrors()) {
      if (errors.some((error) => !error.control && error.name === name)) continue
      const error = { name, message, control: null }
      this.propertyErrors.add(error)
      errors.push(error)
    }
    // A message in the summary stays there when a field with its name has come since: that field does not show it.
    for (const error of this.summary) {
      const kept =
        this.propertyErrors.has(error) && !errors.some(({ name, message, control }) => name === error.name && (!control || message === error.message))
      if (kept) errors.push(error)
    }
    return errors
  }

  /** Whether the errors stop an attempt. A message the app set in `errors` for no field does not: the user has nothing to correct. */
  private blocks(errors: FormFieldError[]): boolean {
    return errors.some((error) => !this.propertyErrors.has(error))
  }

  /** The messages of `errors` whose name no field has, until a submit or a reset answers them. */
  private unplacedErrors(): [string, string][] {
    if (this.errorsVersion === this.answeredVersion) return []
    const taken = this.taken.version === this.errorsVersion ? this.taken.names : undefined
    return Object.entries(this.errors ?? {}).filter((entry): entry is [string, string] => !!entry[1] && !taken?.has(entry[0]) && !this.fieldFor(entry[0]))
  }

  /** Whether a field may still turn out to have the name: one without its control yet, or a list that has yet to draw its rows. */
  private awaitsField(name: string): boolean {
    const named = (element: Element) => (element as HTMLElement & { name?: string }).name || element.getAttribute('name')
    return (
      this.fields().some((field) => !field.controlElement && [...field.querySelectorAll('*')].some((element) => named(element) === name)) ||
      [...(this.formElement?.querySelectorAll('c2-form-list') ?? [])].some(
        (list) => !(list as Partial<LitElement>).hasUpdated && (!named(list) || name.startsWith(`${named(list)}.`)),
      )
    )
  }

  private pendingLists(): Partial<LitElement>[] {
    return [...(this.formElement?.querySelectorAll('c2-form-list') ?? [])].map((list) => list as Partial<LitElement>).filter((list) => !list.hasUpdated)
  }

  /** Shows those messages at once, without taking the focus: the user did nothing. One that awaits its field shows once the form's lists have drawn their rows, or with a failed attempt. */
  private showUnplacedErrors(retry = true) {
    // A form without a parent has been replaced: the one that comes shows them.
    if (!this.formElement?.parentNode || this.errorSummary === 'none') return
    this.shownVersion = this.errorsVersion
    const added: FormFieldError[] = []
    let waiting = false
    for (const [name, message] of this.unplacedErrors()) {
      if (this.summary.some((error) => !error.control && error.name === name)) continue
      if (this.awaitsField(name)) {
        waiting = true
        continue
      }
      const error = { name, message, control: null }
      this.propertyErrors.add(error)
      added.push(error)
    }
    if (added.length > 0) this.summary = [...this.summary, ...added]
    const lists = this.pendingLists()
    if (!waiting || !retry || lists.length === 0) return
    // Once: a list taken out of the page before it loads never draws.
    void customElements
      .whenDefined('c2-form-list')
      .then(() => Promise.all(lists.map((list) => list.updateComplete)))
      .then(() => this.showUnplacedErrors(false))
  }

  private async fail(errors: FormFieldError[]) {
    this.attempt++
    this.invalidFieldList = errors
    this.internals.states.add('submitted')
    const summarize =
      this.errorSummary === 'always' ? errors.length > 0 : this.errorSummary === 'auto' ? errors.length > 1 || errors.some((error) => !error.control) : false
    this.summary = summarize ? errors : []
    this.syncStates()
    await this.updateComplete
    if (summarize) {
      this.summaryElement?.focus()
      this.summaryElement?.scrollIntoView?.({ block: 'nearest' })
    } else {
      const first = errors.find((error) => error.control)?.control
      first?.focus()
      first?.scrollIntoView?.({ block: 'nearest' })
    }
    this.dispatchEvent(new CustomEvent<InvalidSubmitEventDetail>('invalid-submit', { detail: { errors } }))
  }

  /** A validator's messages, less those for disabled controls: like a constraint, they stop no submit. */
  private withoutDisabled(errors: FormErrors): FormErrors {
    return Object.fromEntries(Object.entries(errors).filter(([name]) => !this.fieldFor(name)?.controlElement?.matches(':disabled')))
  }

  /** Gives the summary entries `replaced` picks their message in `errors`; without one they leave. */
  private replaceInSummary(errors: FormErrors, replaced: (error: FormFieldError) => boolean) {
    this.summary = this.summary.flatMap((error) => {
      if (!replaced(error)) return [error]
      const message = errors[error.name]
      if (!message) return []
      const next = { ...error, message }
      this.propertyErrors.add(next)
      return [next]
    })
  }

  /**
   * Hands server errors to their fields. `replace` clears the fields an earlier call set and this one does not name
   * (the `errors` property is the whole set); a validator's result only adds.
   */
  private applyServerErrors(errors: FormErrors, replace: boolean) {
    if (replace) {
      for (const name of this.serverErrorNames) {
        if (!errors[name]) this.fieldFor(name)?.setServerError('')
      }
      this.serverErrorNames.clear()
    }
    for (const [name, message] of Object.entries(errors)) {
      if (!message) continue
      const field = this.fieldFor(name)
      field?.setServerError(message)
      if (field && replace) {
        if (this.taken.version !== this.errorsVersion) this.taken = { version: this.errorsVersion, names: new Set() }
        this.taken.names.add(name)
      }
      this.serverErrorNames.add(name)
    }
  }

  private handleReset = (event: Event) => {
    const validation = this.pendingValidation
    if (validation) validation.reset = event
    this.resetEvent = event
    const version = this.errorsVersion
    const kept = this.summary.filter((error) => this.propertyErrors.has(error))
    this.summary = []
    this.invalidFieldList = []
    this.serverErrorNames.clear()
    this.internals.states.delete('submitted')
    // Controls reset after the event: re-read the values once they have.
    setTimeout(() => {
      // A listener may have cancelled the reset; the submit being validated then still stands.
      if (!event.defaultPrevented && this.validation === validation) this.validation = undefined
      if (event.defaultPrevented) {
        if (this.errorsVersion === version && this.summary.length === 0) this.summary = kept
        this.showUnplacedErrors()
      }
      // Errors set since the reset are news.
      else if (this.errorsVersion === version) {
        this.answeredVersion = version
        if (this.summary.some((error) => this.propertyErrors.has(error))) this.summary = this.summary.filter((error) => !this.propertyErrors.has(error))
      }
      this.syncStates()
      this.checkDirty()
    })
  }

  private scheduleDirtyCheck = (event: Event) => {
    if (this.summary.length > 0) this.refreshSummary(event.target)
    clearTimeout(this.dirtyTimer)
    // Controls publish their form value in their own update: read it once that has run.
    this.dirtyTimer = setTimeout(() => this.checkDirty())
  }

  /** While the summary shows, entries leave it as their fields are fixed. A message for no field stays: see `unplacedErrors()` for those in `errors`; the others, until the next attempt. */
  private refreshSummary(edited?: EventTarget | null) {
    setTimeout(() => {
      const remaining = this.summary.filter((error) => {
        if (this.propertyErrors.has(error)) {
          // It stays until a submit, a reset or other `errors`, unless a field has the name by now and this edit fixed it.
          const late = this.fieldFor(error.name)
          return !late || late.controlElement !== edited || late.errorMessage !== ''
        }
        const field = (error.control ? error.control.closest('c2-form-field') : this.fieldFor(error.name)) as FieldLike | null | undefined
        // No field has the name, or it was disabled when the server answered and still is.
        if (!error.control && (!field || field.controlElement?.matches(':disabled'))) return true
        return field ? field.errorMessage !== '' : !(error.control as HTMLElement & { validity?: ValidityState }).validity?.valid
      })
      if (remaining.length !== this.summary.length) this.summary = remaining
    })
  }

  private checkDirty() {
    const dirty = this.dirty
    this.syncStates()
    if (dirty === this.wasDirty) return
    this.wasDirty = dirty
    this.dispatchEvent(new CustomEvent<DirtyChangeEventDetail>('dirty-change', { detail: { dirty } }))
  }

  private handleBeforeUnload = (event: BeforeUnloadEvent) => {
    if (!this.warnUnsaved || !this.dirty) return
    event.preventDefault()
    event.returnValue = ''
  }

  private syncStates() {
    const states: Record<string, boolean> = {
      dirty: this.dirty,
      submitting: this.busy,
      invalid: this.invalidFieldList.length > 0,
    }
    for (const [name, on] of Object.entries(states)) {
      if (on) this.internals.states.add(name)
      else this.internals.states.delete(name)
    }
  }

  private focusError(event: Event, error: FormFieldError) {
    event.preventDefault()
    error.control?.focus()
    error.control?.scrollIntoView?.({ block: 'center' })
  }

  private renderSummary() {
    if (this.summary.length === 0) return nothing
    return html`<div class="summary" part="summary" role="alert" tabindex="-1">
      <div class="summary-heading" part="summary-heading"><slot name="error-summary-heading">${this.msg.t('summaryHeading', this.summary.length)}</slot></div>
      <ul class="summary-list">
        ${this.summary.map(
          (error) =>
            html`<li>
              ${
                error.control
                  ? html`<a class="summary-link" part="summary-link" href="#" @click=${(event: Event) => this.focusError(event, error)}>${error.message}</a>`
                  : html`<span class="summary-link" part="summary-link">${error.message}</span>`
              }
            </li>`,
        )}
      </ul>
    </div>`
  }

  override render() {
    return html`${this.renderSummary()}<slot @slotchange=${this.handleSlotChange}></slot>`
  }
}

function toValues(formData: FormData): FormValues {
  const values: FormValues = {}
  for (const [name, value] of formData) {
    const existing = values[name]
    if (existing === undefined) values[name] = value
    else if (Array.isArray(existing)) existing.push(value)
    else values[name] = [existing, value]
  }
  return values
}

function serialize(form: HTMLFormElement): string {
  return JSON.stringify(
    [...new FormData(form)].map(([name, value]) => [name, typeof value === 'string' ? value : `${value.name}:${value.size}:${value.lastModified}`]),
  )
}

function isErrorMap(value: unknown): value is FormErrors {
  return (
    !!value &&
    typeof value === 'object' &&
    !(value instanceof Error) &&
    Object.values(value).every((message) => typeof message === 'string' || message === null || message === undefined)
  )
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-form': Form
  }
}
