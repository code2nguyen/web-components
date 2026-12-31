import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { disabledByAncestor, SlotPresenceController } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { provide } from '@lit/context'
import { radioGroupContext, type RadioGroupContext } from './radio-context'
import { radioMessages } from './messages'
// Registers `c2-radio` so consumers of the group alone get the option element too (same pattern as tabs → tab).
import { Radio } from './radio'
import styles from './radio-group.scss?inline'

const RADIO_TAG = 'c2-radio'

export type RadioGroupOrientation = 'vertical' | 'horizontal'

/** Events fired by {@link RadioGroup}, keyed for `addEventListener`. */
export interface RadioGroupEventMap {
  input: Event
  change: CustomEvent<{ value: string }>
}

export interface RadioGroup {
  addEventListener: TypedAddEventListener<RadioGroup, RadioGroupEventMap>
  removeEventListener: TypedRemoveEventListener<RadioGroup, RadioGroupEventMap>
}

/**
 * Groups `c2-radio` options into one control: a single `value`, one `name` for every option, group-level `disabled`,
 * and keyboard behaviour that matches native radios across the shadow boundary (Arrow keys move and select, only the
 * selected option is a tab stop). Radios may sit anywhere inside the group, wrapped in other elements. The `label`
 * and `description` slots name the group for assistive technology (`role="radiogroup"`).
 *
 * @tag c2-radio-group
 *
 * @slot - The `c2-radio` options, optionally inside wrapper elements.
 * @slot label - Group heading, announced as the group's name.
 * @slot description - Supporting text under the heading.
 *
 * @event {Event} input - Fired with `change` after the user selects another option, `value` already updated. An option's own `input` stays inside the group.
 * @event {CustomEvent<{ value: string }>} change - Fired after the user selects another option. `detail.value` is the new `value`. Not fired for programmatic changes.
 *
 * @cssproperty {pixel} [--c2-radio-group--gap=8px] - Space between options.
 * @cssproperty {align-items} [--c2-radio-group--align-items=flex-start] - `stretch` makes card-style options fill the width.
 * @cssproperty {pixel} [--c2-radio-group__header--gap=2px] - Space between the label and the description.
 * @cssproperty {pixel} [--c2-radio-group__header--margin-bottom=8px] - Space between the header and the options.
 * @cssproperty {color} [--c2-radio-group__label--color=#18181b]
 * @cssproperty {font-size} [--c2-radio-group__label--font-size=14px]
 * @cssproperty {font-weight} [--c2-radio-group__label--font-weight=500]
 * @cssproperty {color} [--c2-radio-group__description--color=#71717a]
 * @cssproperty {font-size} [--c2-radio-group__description--font-size=12px]
 * @cssproperty {opacity} [--c2-radio-group__header__disabled--opacity=0.38]
 * @slotcomponent c2-radio
 * @accepts default c2-radio
 */
@customElement('c2-radio-group')
export class RadioGroup extends LitElement {
  static formAssociated = true

  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  /** The built-in validation message in the nearest `lang` (English, or a language the app adds). */
  private readonly msg = new LocalizeController(this, radioMessages)
  private customValidityMessage = ''
  @state() private disabledByForm = false
  private defaultValue: string | undefined

  /** `value` of the checked option; empty when none is checked. Setting it checks the matching option. */
  @property({ reflect: true }) value = ''

  /** Form field name applied to every option. */
  @property({ reflect: true }) name = ''

  /** Disables every option. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Requires one option to be selected for the form to be valid. */
  @property({ type: Boolean, reflect: true }) required = false

  /** Lays the options out in a row instead of a column. */
  @property({ reflect: true }) orientation: RadioGroupOrientation = 'vertical'

  /** Accessible name of the radiogroup when its heading does not label it. */
  @property({ type: String, attribute: 'aria-label' })
  override ariaLabel!: string

  private readonly slotPresence = new SlotPresenceController(this, ['label', 'description'])
  /** Label and description handed down by an enclosing `c2-form-field`, which then draws the description line. */
  private readonly field = new FieldContextConsumer(this, { kind: 'choice' })

  @provide({ context: radioGroupContext })
  protected context: RadioGroupContext = this.createContext()

  constructor() {
    super()
    if (!isServer) {
      this.addEventListener('change', this.handleRadioChange)
      this.addEventListener('input', this.handleRadioInput)
      this.addEventListener('keydown', this.handleKeydown)
    }
  }

  override connectedCallback() {
    super.connectedCallback()
    this.defaultValue = this.getAttribute('value') ?? undefined
    void this.updateComplete.then(() => this.adoptRadios())
  }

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

  formResetCallback() {
    this.value = this.defaultValue ?? ''
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
    this.context = this.createContext()
    this.syncRadios()
  }

  formStateRestoreCallback(state: string | File | FormData | null) {
    if (typeof state === 'string') this.value = state
  }

  checkValidity(): boolean {
    return this.internals.checkValidity()
  }

  reportValidity(): boolean {
    return this.internals.reportValidity()
  }

  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncFormState()
  }

  /** The `c2-radio` elements of this group (nested groups keep their own), in DOM order. */
  get radios(): Radio[] {
    return [...this.querySelectorAll<Radio>(RADIO_TAG)].filter((radio) => radio.closest('c2-radio-group') === this)
  }

  private createContext(): RadioGroupContext {
    return { name: this.name, disabled: this.effectiveDisabled, required: this.required, checkedChanged: (radio) => this.handleCheckedChanged(radio) }
  }

  override willUpdate(changed: PropertyValues<this>) {
    // Context consumers only re-render when the provided value is a new object.
    if (changed.has('name') || changed.has('disabled') || changed.has('required')) this.context = this.createContext()
  }

  override updated(changed: PropertyValues<this>) {
    if (changed.has('value') || changed.has('disabled') || this.syncPending) this.syncRadios()
    this.syncPending = false
    this.syncFormState()
  }

  private handleSlotChange(event: Event) {
    // The slot that listens: one forwarded into it fires on itself, under a name of its own.
    const slot = event.currentTarget as HTMLSlotElement
    if (slot.name === 'label' || slot.name === 'description') {
      this.slotPresence.handleSlotChange(event)
    } else {
      void this.adoptRadios()
    }
  }

  /** Options may upgrade after the group; wait for them, then adopt a pre-checked option as the group value. */
  private async adoptRadios() {
    await customElements.whenDefined(RADIO_TAG)
    const radios = this.radios
    await Promise.all(radios.map((radio) => radio.updateComplete))
    if (!this.value) {
      const checked = radios.find((radio) => radio.checked)
      if (checked) this.value = checked.value
    }
    this.defaultValue ??= this.value
    this.syncRadios()
  }

  /** Set when the options must be synced on the next update without `value` having changed. */
  private syncPending = false

  /** Called through the context when an option's `checked` changed (user or code). */
  private handleCheckedChanged(radio: Radio) {
    if (radio.checked) {
      if (this.value !== radio.value) this.value = radio.value
      else {
        // Called from the option's own `updated()`: syncing now would set its `tabbable` while it is still updating
        // (Lit's change-in-update warning), so the options are synced on the group's next update.
        this.syncPending = true
        this.requestUpdate()
      }
    } else if (this.value === radio.value && !this.radios.some((other) => other.checked)) {
      this.value = ''
    }
  }

  /** Mirrors `value` onto the options and keeps exactly one of them in the tab order. */
  private syncRadios() {
    const radios = this.radios
    if (radios.length === 0) return
    const checked = this.value ? radios.find((radio) => radio.value === this.value) : undefined
    const focusable = checked && !checked.disabled ? checked : radios.find((radio) => !radio.disabled)
    for (const radio of radios) {
      radio.checked = radio === checked
      radio.tabbable = radio === focusable
    }
  }

  private select(radio: Radio) {
    if (this.value === radio.value) return
    this.value = radio.value
    // The group's own pair, after `value` changed: a two-way binding (`v-model`, `ngModel`, `c2-form-field`) listens for
    // `input` whose target is the group, and reads the new value.
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    this.dispatchEvent(new CustomEvent('change', { detail: { value: this.value }, bubbles: true, composed: true }))
  }

  private syncFormState() {
    this.internals.setFormValue(this.value || null, this.value)
    const missing = this.required && !this.value
    const flags = this.customValidityMessage ? { customError: true } : missing ? { valueMissing: true } : {}
    const message = this.customValidityMessage || (missing ? this.msg.validity('valueMissing') : '')
    // Anchor the validation bubble on the first enabled option's own input, when it has rendered one.
    const anchor = this.radios.find((radio) => !radio.disabled)?.shadowRoot?.querySelector('input') ?? undefined
    this.internals.setValidity(flags, message, anchor)
  }

  private get effectiveDisabled() {
    return this.disabled || this.disabledByForm
  }

  private handleRadioChange = (event: Event) => {
    const radio = event.target
    if (radio === this || !(radio instanceof Radio) || radio.closest('c2-radio-group') !== this) return
    // The group speaks for its options: swallow the option's event and emit one `change` with the group value.
    event.stopImmediatePropagation()
    this.select(radio)
  }

  /** An option's own `input` is swallowed too: the group fires one from `select()`, with its value already updated. */
  private handleRadioInput = (event: Event) => {
    const radio = event.target
    if (radio === this || !(radio instanceof Radio) || radio.closest('c2-radio-group') !== this) return
    event.stopImmediatePropagation()
    this.select(radio)
  }

  private handleKeydown = (event: KeyboardEvent) => {
    if (this.effectiveDisabled) return
    const radios = this.radios.filter((radio) => !radio.disabled)
    const current = radios.indexOf(event.target as Radio)
    if (current === -1) return

    const rtl = getComputedStyle(this).direction === 'rtl'
    let next: number
    switch (event.key) {
      case 'ArrowDown':
        next = current + 1
        break
      case 'ArrowUp':
        next = current - 1
        break
      case 'ArrowRight':
        next = rtl ? current - 1 : current + 1
        break
      case 'ArrowLeft':
        next = rtl ? current + 1 : current - 1
        break
      default:
        return
    }
    event.preventDefault()
    const radio = radios[(next + radios.length) % radios.length]
    radio.focus()
    this.select(radio)
  }

  override render() {
    const hasLabel = this.slotPresence.has('label')
    // Inside a `c2-form-field` the field draws the hint; the own description stays slotted (hidden) so presence tracking keeps working.
    const hasDescription = this.slotPresence.has('description') && !this.field.managed
    return html`
      <div
        class="c2-radio-group"
        role="radiogroup"
        aria-label=${ifDefined(this.ariaLabel || this.field.label || undefined)}
        aria-labelledby=${hasLabel ? 'label' : nothing}
        aria-describedby=${this.field.describedBy(hasDescription && 'description')}
        aria-invalid=${this.field.invalid ? 'true' : nothing}
        aria-disabled=${this.effectiveDisabled ? 'true' : nothing}
        aria-orientation=${this.orientation}
      >
        <div class="c2-radio-group-header" ?hidden=${!hasLabel && !hasDescription}>
          <div id="label" class="c2-radio-group-label" ?hidden=${!hasLabel}><slot name="label" @slotchange=${this.handleSlotChange}></slot></div>
          <div id="description" class="c2-radio-group-description" ?hidden=${!hasDescription}>
            <slot name="description" @slotchange=${this.handleSlotChange}></slot>
          </div>
        </div>
        <div class="c2-radio-group-items"><slot @slotchange=${this.handleSlotChange}></slot></div>
      </div>
      ${this.field.renderDescription()}
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-radio-group': RadioGroup
  }
}
