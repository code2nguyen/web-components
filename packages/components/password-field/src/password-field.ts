import { LitElement, html, isServer, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { live } from 'lit/directives/live.js'
import { property } from '@c2n/core/lit-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { customElement } from '@c2n/core/element-helper.js'
import { disabledByAncestor, redispatchEvent } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import { blocksImplicitSubmission, submitImplicitly } from '@c2n/core/submit-attempt.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import styles from './password-field.scss?inline'
import { passwordFieldMessages } from './messages.js'

export interface PasswordFieldRevealChangeDetail {
  /** Whether the password is now shown in clear text. */
  revealed: boolean
}

/** Events fired by {@link PasswordField}, keyed for `addEventListener`. */
export interface PasswordFieldEventMap {
  input: InputEvent
  change: Event
  'reveal-change': CustomEvent<PasswordFieldRevealChangeDetail>
}

export interface PasswordField {
  addEventListener: TypedAddEventListener<PasswordField, PasswordFieldEventMap>
  removeEventListener: TypedRemoveEventListener<PasswordField, PasswordFieldEventMap>
}

/**
 * A password input: the sign-in field of Stripe, GitHub and Carbon. A toggle at the end of the field shows the password
 * in clear text and hides it again (`revealed`, `reveal-change`; `hide-toggle` removes it). While Caps Lock is on and
 * the password is hidden, a warning shows under the field.
 *
 * To let someone choose a new password, with a strength meter, a checklist of requirements or a generator, use
 * `c2-new-password-field`.
 *
 * The element is form-associated (`name`), so it submits with its form, and validates like an input: `required`,
 * `minlength` and `maxlength`. `input` and `change` are re-dispatched from the inner input.
 *
 * The host exposes its state as custom states: `:state(focus-within)`, `:state(revealed)`, `:state(caps-lock)`,
 * `:state(error)` and `:state(disabled)`.
 *
 * @tag c2-password-field
 *
 * @slot prefix-icon - Icon at the start of the field, e.g. a lock.
 * @slot show-icon - Replaces the eye shown while the password is hidden.
 * @slot hide-icon - Replaces the crossed-out eye shown while the password is revealed.
 * @slot supporting-text - Rich helper content below the field. `help` and `error-text` are the plain-text shortcuts.
 *
 * @csspart toggle - The show/hide button at the end of the field. Hide it with `::part(toggle) { display: none }`, or do not render it at all with `hide-toggle`.
 *
 * @event {InputEvent} input - Re-dispatched from the inner input on every keystroke; `value` is already updated.
 * @event {Event} change - Re-dispatched from the inner input when the value is committed (blur or Enter).
 * @event {CustomEvent<PasswordFieldRevealChangeDetail>} reveal-change - The toggle showed or hid the password. Does not bubble.
 *
 * @cssproperty {pixel} [--c2-password-field--min-height=36px]
 * @cssproperty {padding} [--c2-password-field--padding=6px 6px 6px 12px]
 * @cssproperty {pixel} [--c2-password-field--gap=8px] - Space between the icons and the text.
 * @cssproperty {color} [--c2-password-field--color=#18181b]
 * @cssproperty {color} [--c2-password-field--background=#ffffff]
 * @cssproperty {border} [--c2-password-field--border=1px solid #bcbcc6]
 * @cssproperty {border-radius} [--c2-password-field--border-radius=6px]
 * @cssproperty {font-size} [--c2-password-field--font-size=14px]
 * @cssproperty {font-family} --c2-password-field--font-family
 * @cssproperty {color} [--c2-password-field__placeholder--color=#71717a]
 * @cssproperty {border} [--c2-password-field__hover--border=1px solid #a1a1aa]
 * @cssproperty {border} [--c2-password-field__focus--border=1px solid rgb(2, 101, 220)]
 * @cssproperty {color} --c2-password-field__focus--background
 * @cssproperty {outline} [--c2-password-field__focus--outline=none]
 * @cssproperty {border} [--c2-password-field__error--border=1px solid #dc2626]
 * @cssproperty {opacity} [--c2-password-field__disabled--opacity=0.38]
 *
 * @cssproperty {pixel} [--c2-password-field__icon--size=16px] - Width and height of the icon, also given to a slotted c2 icon.
 * @cssproperty {color} [--c2-password-field__icon--color=#71717a]
 * @cssproperty {pixel} [--c2-password-field__toggle--size=24px] - Hit area of the show/hide button.
 * @cssproperty {color} [--c2-password-field__toggle--color=#71717a]
 * @cssproperty {color} [--c2-password-field__toggle__hover--color=#18181b]
 * @cssproperty {color} [--c2-password-field__toggle__hover--background=#f4f4f5]
 * @cssproperty {border-radius} [--c2-password-field__toggle--border-radius=4px]
 * @cssproperty {outline} [--c2-password-field__toggle__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 *
 * @cssproperty {pixel} [--c2-password-field__supporting-text--gap=6px] - Space between the field and the lines under it.
 * @cssproperty {font-size} [--c2-password-field__supporting-text--font-size=12px]
 * @cssproperty {pixel} [--c2-password-field__supporting-text--line-height=16px]
 * @cssproperty {color} [--c2-password-field__supporting-text--color=#71717a]
 * @cssproperty {color} [--c2-password-field__supporting-text__error--color=#dc2626]
 * @cssproperty {color} [--c2-password-field__caps-lock--color=#18181b] - Text of the Caps Lock warning.
 */
@customElement('c2-password-field')
export class PasswordField extends LitElement {
  static formAssociated = true

  static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, delegatesFocus: true }

  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** @internal */
  protected readonly internals = this.attachInternals()

  /** Label and description handed down by an enclosing `c2-form-field`, which then draws the supporting line. */
  private readonly field = new FieldContextConsumer(this, { kind: 'text' })

  /** The password. Setting the attribute after the user has typed no longer updates it, like a native input. */
  @property({ type: String }) value = ''

  /** Form field name: the password is submitted with the form under this name. */
  @property({ type: String, reflect: true }) name = ''

  /** Text shown while the field is empty. */
  @property({ type: String }) placeholder = ''

  /** Accessible name of the field. Defaults to the placeholder, then to "Password". */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null

  /** Autofill hint: `current-password` by default, for a sign-in form. */
  @property({ type: String }) autocomplete = 'current-password'

  /** The field must not be empty. */
  @property({ type: Boolean, reflect: true }) required = false

  /** Minimum length in characters. */
  @property({ type: Number }) minLength = -1

  /** Maximum length in characters. */
  @property({ type: Number }) maxLength = -1

  /** Disables the field and its toggle. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Shows the password in clear text. The toggle flips it and fires `reveal-change`. */
  @property({ type: Boolean }) revealed = false

  /** Removes the show/hide toggle. */
  @property({ type: Boolean, attribute: 'hide-toggle' }) hideToggle = false

  /** Marks the field invalid and shows `error-text` in place of `help`. */
  @property({ type: Boolean, reflect: true }) error = false

  /** Message shown while `error` is set. */
  @property({ attribute: 'error-text' }) errorText = ''

  /** Helper text under the field. */
  @property({ type: String }) help = ''

  /**
   * Accessible name of the show/hide toggle. Its pressed state says whether the password is shown. Defaults to the
   * `toggle` message ("Show password").
   */
  @property({ attribute: 'toggle-label' }) toggleLabel = ''

  /**
   * Warning shown while Caps Lock is on. Reads as the `capsLock` message ("Caps Lock is on", in the page's language)
   * until set; empty turns the warning off, and removing the attribute goes back to the message.
   */
  @property({ attribute: 'caps-lock-text' })
  get capsLockText(): string {
    return this.ownCapsLockText ?? this.msg.t('capsLock')
  }
  set capsLockText(next: string | null | undefined) {
    this.ownCapsLockText = next ?? undefined
  }
  private ownCapsLockText?: string

  @state() private focused = false
  @state() private capsLock = false
  @state() private disabledByForm = false
  @state() private hasSupportingSlot = false
  private readonly msg = new LocalizeController(this, passwordFieldMessages)
  /** The user chose the value: the `value` attribute no longer drives it. @internal */
  protected dirty = false
  private customValidityMessage = ''

  /** @internal */
  @query('.input') protected readonly input?: HTMLInputElement | null

  /** The containing form, when this control is associated with one. */
  get form() {
    return this.internals.form
  }

  /** Labels associated with this form control. */
  get labels() {
    return this.internals.labels
  }

  get validity() {
    return this.internals.validity
  }

  get validationMessage() {
    return this.internals.validationMessage
  }

  get willValidate() {
    return this.internals.willValidate
  }

  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    // After user input, the value attribute no longer drives the value (until reset), like a native <input>.
    if (name === 'value' && this.dirty) return
    super.attributeChangedCallback(name, oldValue, newValue)
  }

  override focus(options?: FocusOptions) {
    this.input?.focus(options)
  }

  override blur() {
    this.input?.blur()
  }

  /** Selects the whole password. */
  select(): void {
    this.input?.select()
  }

  checkValidity(): boolean {
    return this.internals.checkValidity()
  }

  reportValidity(): boolean {
    return this.internals.reportValidity()
  }

  /** Sets a custom validation message; an empty string clears it. */
  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncFormState()
  }

  formResetCallback() {
    this.dirty = false
    this.value = this.getAttribute('value') ?? ''
    this.revealed = false
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(restored: string | File | FormData | null) {
    if (typeof restored === 'string') this.value = restored
  }

  /** @internal */
  protected get effectiveDisabled() {
    return this.disabled || this.disabledByForm
  }

  private toggleReveal() {
    if (this.effectiveDisabled) return
    this.revealed = !this.revealed
    this.dispatchEvent(new CustomEvent<PasswordFieldRevealChangeDetail>('reveal-change', { detail: { revealed: this.revealed } }))
    // Keep the caret where the user left it: the toggle took focus, so return it to the input.
    this.input?.focus()
  }

  override connectedCallback(): void {
    super.connectedCallback()
    blocksImplicitSubmission(this)
  }

  private handleInput(event: Event) {
    this.dirty = true
    this.value = (event.target as HTMLInputElement).value
    redispatchEvent(this, event)
  }

  private handleKey(event: KeyboardEvent) {
    if (typeof event.getModifierState === 'function') this.capsLock = event.getModifierState('CapsLock')
    // Enter submits the owning form by the native rules (implicit submission), as in a native password input.
    if (event.type === 'keydown') submitImplicitly(this, this.internals.form, event)
  }

  private handleFieldClick(event: Event) {
    if (event.target === this.input || this.effectiveDisabled) return
    if ((event.composedPath() as Element[]).some((node) => node instanceof HTMLElement && node.classList.contains('toggle'))) return
    this.input?.focus()
  }

  private handleSupportingSlotChange(event: Event) {
    this.hasSupportingSlot = (event.target as HTMLSlotElement).assignedNodes({ flatten: true }).length > 0
  }

  protected override updated(_changed: PropertyValues) {
    // Read on every update: an enclosing field changes `invalid` without changing a property of this element.
    const states: Record<string, boolean> = {
      'focus-within': this.focused,
      revealed: this.revealed,
      'caps-lock': this.capsLockShown,
      error: (this.error || this.field.invalid) && !this.effectiveDisabled,
      disabled: this.effectiveDisabled,
    }
    this.setStates(states)
    this.syncFormState()
  }

  /** Turns each custom state of the host on or off. @internal */
  protected setStates(states: Record<string, boolean>) {
    for (const [name, on] of Object.entries(states)) {
      if (on) this.internals.states.add(name)
      else this.internals.states.delete(name)
    }
  }

  /** What is wrong with the value beyond the native constraints, as the validity message; empty when nothing is. @internal */
  protected valueProblem(): string {
    return ''
  }

  private syncFormState() {
    if (isServer) return
    this.internals.setFormValue(this.effectiveDisabled ? null : this.value, this.value)
    // Just enabled again, the native control is still disabled until the next render: a custom error counts already.
    if (!this.input?.willValidate || this.effectiveDisabled) {
      const pending = !this.effectiveDisabled && this.input?.disabled ? this.customValidityMessage : ''
      this.internals.setValidity(pending ? { customError: true } : {}, pending)
      return
    }
    this.input.setCustomValidity(this.customValidityMessage || this.valueProblem())
    this.internals.setValidity(this.input.validity, this.input.validationMessage, this.input)
  }

  private get capsLockShown() {
    return this.capsLock && this.focused && !this.revealed && !!this.capsLockText
  }

  private renderToggle() {
    if (this.hideToggle) return nothing
    return html`<button
      class="toggle"
      part="toggle"
      type="button"
      aria-label=${this.toggleLabel || this.msg.t('toggle')}
      aria-pressed=${this.revealed ? 'true' : 'false'}
      ?disabled=${this.effectiveDisabled}
      @click=${this.toggleReveal}
    >
      ${
        this.revealed
          ? html`<slot name="hide-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path>
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path>
                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
                <path d="m1 1 22 22"></path>
              </svg>
            </slot>`
          : html`<slot name="show-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
            </slot>`
      }
    </button>`
  }

  /** Buttons at the end of the field, before the toggle; none here. @internal */
  protected renderActions(): unknown {
    return nothing
  }

  /** Drawn right under the field; empty here. @internal */
  protected renderDetails(): unknown {
    return nothing
  }

  /** Ids of what `renderDetails()` draws that describes the input. @internal */
  protected get detailIds(): string[] {
    return []
  }

  private renderSupportingText() {
    if (this.field.managed) {
      return html`<slot name="supporting-text" hidden @slotchange=${this.handleSupportingSlotChange}></slot>`
    }
    const showError = this.error && !this.effectiveDisabled && !!this.errorText
    const message = showError ? this.errorText : this.help
    return html`<div class="supporting-text ${showError ? 'error' : ''}" id="help" ?hidden=${!message && !this.hasSupportingSlot}>
      <slot name="supporting-text" @slotchange=${this.handleSupportingSlotChange}>${message || nothing}</slot>
    </div>`
  }

  override render(): unknown {
    const name = this.ariaLabel || this.field.label || this.placeholder || this.msg.t('fieldName')
    const describedBy = this.field.describedBy(...this.detailIds, !this.field.managed && 'help', 'caps-lock')
    return html`<div class="field" @click=${this.handleFieldClick}>
        <slot name="prefix-icon" class="prefix"></slot>
        <input
          class="input"
          type=${this.revealed ? 'text' : 'password'}
          aria-label=${name}
          aria-describedby=${describedBy}
          aria-invalid=${this.error || this.field.invalid ? 'true' : nothing}
          autocomplete=${ifDefined(this.autocomplete || undefined)}
          autocapitalize="off"
          spellcheck="false"
          name=${ifDefined(this.name || undefined)}
          placeholder=${this.placeholder || nothing}
          minlength=${ifDefined(this.minLength > -1 ? this.minLength : undefined)}
          maxlength=${ifDefined(this.maxLength > -1 ? this.maxLength : undefined)}
          ?required=${this.required}
          ?disabled=${this.effectiveDisabled}
          .value=${live(this.value)}
          @input=${this.handleInput}
          @change=${(event: Event) => redispatchEvent(this, event)}
          @keydown=${this.handleKey}
          @keyup=${this.handleKey}
          @focus=${() => (this.focused = true)}
          @blur=${() => (this.focused = false)}
        />
        ${this.renderActions()}${this.renderToggle()}
      </div>
      ${this.renderDetails()}
      <div class="caps-lock" id="caps-lock" role="status">${this.capsLockShown ? this.capsLockText : nothing}</div>
      ${this.renderSupportingText()}${this.field.renderDescription()}`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-password-field': PasswordField
  }
}
