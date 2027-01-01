import { LitElement, html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { disabledByAncestor, redispatchEvent, SlotPresenceController } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { switchMessages } from './messages'
import styles from './switch.scss?inline'

/** Events fired by {@link Switch}, keyed for `addEventListener`. */
export interface SwitchEventMap {
  input: Event
  change: Event
}

export interface Switch {
  addEventListener: TypedAddEventListener<Switch, SwitchEventMap>
  removeEventListener: TypedRemoveEventListener<Switch, SwitchEventMap>
}

/**
 * On/off toggle built on a native `<input type="checkbox" role="switch">`, so keyboard activation (Space), form value
 * and the `switch` role come from the browser. The thumb can also be dragged: it follows the pointer and the side it is
 * released on decides the state. The whole row is the label: text in the default slot and an optional `description`
 * sit beside the track, and clicking them toggles it. Icons for either state can ride inside the thumb.
 *
 * @tag c2-switch
 *
 * @slot - Label text. Falls back to the `label` attribute.
 * @slot description - Supporting text shown under the label.
 * @slot checked-icon - Small icon shown inside the thumb while on (an inline SVG, a `c2-feather-*` icon or a `c2-mat-icon`).
 * @slot unchecked-icon - Small icon shown inside the thumb while off.
 *
 * @event {Event} input - Fires after `checked` updates, before `change`. Assigning `checked` directly fires neither event. Calling `toggle()` also fires the pair if it changes the state.
 * @event {Event} change - Commits the toggle. Read `checked` on the control.
 *
 * @csspart control - The switch control, excluding its label and description.
 * @csspart track - The switch track.
 * @csspart thumb - The movable switch thumb.
 * @csspart unchecked-icon - Icon region containing the `unchecked-icon` slot inside the thumb while off.
 * @csspart checked-icon - Icon region containing the `checked-icon` slot inside the thumb while on.
 * @csspart label - The switch label.
 * @csspart description - Supporting-text region containing the `description` slot below the label.
 *
 * @cssproperty {pixel} [--c2-switch__container--gap=8px] - Space between the track and the text.
 * @cssproperty {flex-direction-row} [--c2-switch__container--flex-direction=row] - `row-reverse` puts the text before the track.
 * @cssproperty {justify-content} [--c2-switch__container--justify-content=flex-start] - `space-between` with a fixed width pushes the track to the far edge.
 * @cssproperty {opacity} [--c2-switch__container__disabled--opacity=0.38]
 *
 * @cssproperty {pixel} [--c2-switch__track--width=36px]
 * @cssproperty {pixel} [--c2-switch__track--height=20px]
 * @cssproperty {border-radius} [--c2-switch__track--border-radius=999px]
 * @cssproperty {border} [--c2-switch__track--border=1px solid transparent] - Set a colour for an outlined switch.
 * @cssproperty {color} [--c2-switch__track--color=#8a8a92] - Track fill while off: 3:1 on a white page, so the switch is seen.
 * @cssproperty {color} [--c2-switch__track__hover--color=#787880]
 * @cssproperty {color} [--c2-switch__track__checked--color=#0265dc] - Track fill while on.
 * @cssproperty {color} [--c2-switch__track__checked__hover--color=#0154b8]
 * @cssproperty {border} --c2-switch__track__checked--border
 * @cssproperty {outline} [--c2-switch__track__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-switch__track__focus--outline-offset=2px]
 *
 * @cssproperty {pixel} [--c2-switch__thumb--size=calc(var(--c2-switch__track--height,20px)-2*var(--c2-switch__thumb--offset,2px))] - Defaults to the track height minus the offset on both edges.
 * @cssproperty {pixel} [--c2-switch__thumb--offset=2px] - Gap between the thumb and the track edge.
 * @cssproperty {border-radius} [--c2-switch__thumb--border-radius=999px]
 * @cssproperty {color} [--c2-switch__thumb--color=#ffffff]
 * @cssproperty {color} --c2-switch__thumb__checked--color - Thumb fill while on; falls back to the off colour.
 * @cssproperty {box-shadow} [--c2-switch__thumb--box-shadow=0 1px 2px rgba(0, 0, 0, 0.2)]
 * @cssproperty {pixel} [--c2-switch__thumb__active--stretch=4px] - Extra thumb width while pressed, for a squishy feel; `0px` disables it.
 *
 * @cssproperty {pixel} [--c2-switch__icon--size=10px] - Width and height of the icon, also given to a slotted c2 icon.
 * @cssproperty {color} [--c2-switch__icon--color=#71717a] - Colour of the `unchecked-icon`.
 * @cssproperty {color} [--c2-switch__icon__checked--color=#0265dc] - Colour of the `checked-icon`.
 *
 * @cssproperty {color} [--c2-switch__label--color=inherit]
 * @cssproperty {font-size} [--c2-switch__label--font-size=inherit]
 * @cssproperty {font-weight} [--c2-switch__label--font-weight=inherit]
 * @cssproperty {line-height} [--c2-switch__label--line-height=inherit]
 * @cssproperty {color} [--c2-switch__description--color=#71717a]
 * @cssproperty {font-size} [--c2-switch__description--font-size=12px]
 * @cssproperty {pixel} [--c2-switch__description--margin-top=2px]
 *
 * @cssproperty {time} [--c2-switch--transition-duration=200ms] - Thumb slide and colour change.
 */
@customElement('c2-switch')
export class Switch extends LitElement {
  static formAssociated = true

  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  /** The built-in validation message in the nearest `lang` (English, or a language the app adds). */
  private readonly msg = new LocalizeController(this, switchMessages)
  private customValidityMessage = ''
  @state() private disabledByForm = false
  private defaultChecked = false
  private defaultCheckedCaptured = false

  @query('input') protected formElement!: HTMLInputElement
  @query('.c2-switch-track') private trackElement!: HTMLElement
  @query('.c2-switch-thumb') private thumbElement!: HTMLElement

  /** Whether the switch is on. */
  @property({ type: Boolean, reflect: true }) checked = false

  /** Disables the control: it no longer toggles and is rendered dimmed. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Form field name forwarded to the inner input. */
  @property({ reflect: true }) name = ''

  /** Form value submitted while on. Defaults to `on`, like a native checkbox. */
  @property() value = 'on'

  /** Requires the switch to be on for the form to be valid. */
  @property({ type: Boolean, reflect: true }) required = false

  /** Label text when the default slot is empty. */
  @property() label = ''

  /** Accessible name used when no visible label names the switch. */
  @property({ type: String, attribute: 'aria-label' })
  override ariaLabel!: string

  /** Id of the element that labels the switch. */
  @property({ type: String, attribute: 'aria-labelledby' })
  ariaLabelledBy!: undefined | string

  /** Id of the element that describes the switch. */
  @property({ type: String, attribute: 'aria-describedby' })
  ariaDescribedBy!: undefined | string

  private readonly slotPresence = new SlotPresenceController(this, ['', 'description'])
  /** Description handed down by an enclosing `c2-form-field`; the switch keeps its own text as its name. */
  private readonly field = new FieldContextConsumer(this, { kind: 'check', selfLabelled: true })
  /** True while the thumb follows the pointer; disables the slide transition. */
  @state() private dragging = false

  private drag?: { pointerId: number; startX: number; startPosition: number; travel: number; position: number; moved: boolean }
  /** The click that follows a drag must not toggle the input again. */
  private suppressClick = false

  constructor() {
    super()
    this.addEventListener('click', this.forwardHostClick)
  }

  /**
   * A click aimed at the host itself — `host.click()`, a native `<label for>` around or pointing at the element,
   * `c2-form-field`'s label — toggles like a click on the box. Clicks from inside the shadow root or on slotted content
   * already reach the inner input and are left alone.
   */
  private readonly forwardHostClick = (event: Event) => {
    if (event.composedPath()[0] !== this || !this.formElement) return
    this.formElement.click()
  }

  override connectedCallback() {
    super.connectedCallback()
    if (!this.defaultCheckedCaptured) {
      this.defaultChecked = this.hasAttribute('checked')
      this.defaultCheckedCaptured = true
    }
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
    this.checked = this.defaultChecked
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(state: string | File | FormData | null) {
    this.checked = state === 'checked'
  }

  checkValidity(): boolean {
    return this.internals.checkValidity()
  }

  reportValidity(): boolean {
    return this.internals.reportValidity()
  }

  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncValidity()
    this.requestUpdate()
  }

  override focus(options?: FocusOptions) {
    this.formElement?.focus(options)
  }

  /** Flips the state (or forces it) and fires `input` then `change`, as a click would. */
  toggle(force?: boolean): void {
    if (this.effectiveDisabled) return
    const next = force ?? !this.checked
    if (next === this.checked) return
    this.checked = next
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  protected override update(changed: PropertyValues<this>) {
    if (changed.has('checked') && this.formElement) this.formElement.checked = this.checked
    super.update(changed)
  }

  protected override updated(_changed: PropertyValues<this>) {
    this.internals.setFormValue(this.checked ? this.value : null, this.checked ? 'checked' : 'unchecked')
    this.syncValidity()
  }

  private syncValidity() {
    const missing = this.required && !this.checked
    const flags = this.customValidityMessage ? { customError: true } : missing ? { valueMissing: true } : {}
    const message = this.customValidityMessage || (missing ? this.msg.validity('valueMissing') : '')
    this.internals.setValidity(flags, message, this.formElement ?? undefined)
  }

  private get effectiveDisabled() {
    return this.disabled || this.disabledByForm
  }

  private handleDescriptionChange(event: Event) {
    this.slotPresence.handleSlotChange(event)
  }

  // The composed native input reaches host listeners before change. Publish the new state first.
  private handleInput() {
    this.checked = this.formElement.checked
  }

  private handleChange(event: Event) {
    redispatchEvent(this, event)
  }

  private get rtl(): boolean {
    return getComputedStyle(this).direction === 'rtl'
  }

  private handlePointerDown(event: PointerEvent) {
    if (this.effectiveDisabled || event.button !== 0) return
    const track = this.trackElement
    const padding = parseFloat(getComputedStyle(track).paddingLeft) || 0
    // The thumb is square; its height is not affected by the press stretch, unlike its width.
    const travel = Math.max(0, track.clientWidth - 2 * padding - this.thumbElement.getBoundingClientRect().height)
    const startPosition = this.checked ? travel : 0
    this.drag = { pointerId: event.pointerId, startX: event.clientX, startPosition, travel, position: startPosition, moved: false }
    this.formElement.setPointerCapture(event.pointerId)
  }

  private handlePointerMove(event: PointerEvent) {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    const rtl = this.rtl
    const delta = (event.clientX - drag.startX) * (rtl ? -1 : 1)
    // A few pixels of tolerance keep a plain press a click.
    if (!drag.moved && Math.abs(delta) < 4) return
    drag.moved = true
    drag.position = Math.min(drag.travel, Math.max(0, drag.startPosition + delta))
    this.dragging = true
    this.thumbElement.style.setProperty('--_drag', `${rtl ? -drag.position : drag.position}px`)
  }

  private handlePointerUp(event: PointerEvent) {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) return
    this.drag = undefined
    if (!drag.moved) return
    this.endDrag()
    // Swallow the click the browser fires after the pointer sequence, then settle on the side the thumb was released.
    this.suppressClick = true
    const next = drag.position > drag.travel / 2
    this.toggle(next)
  }

  private handlePointerCancel(event: PointerEvent) {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return
    this.drag = undefined
    this.endDrag()
  }

  private endDrag() {
    this.dragging = false
    this.thumbElement.style.removeProperty('--_drag')
  }

  private handleClick(event: Event) {
    if (!this.suppressClick) return
    this.suppressClick = false
    event.preventDefault()
  }

  override render() {
    const hasDescription = this.slotPresence.has('description')
    return html`
      <label class=${classMap({ 'c2-switch': true, 'has-description': hasDescription, 'is-dragging': this.dragging })}>
        <span class="c2-switch-control" part="control">
          <input
            class="c2-switch-input"
            type="checkbox"
            role="switch"
            name=${ifDefined(this.name || undefined)}
            .value=${this.value}
            aria-label=${ifDefined(this.ariaLabel || (!this.label && !this.slotPresence.has('') && this.field.label) || undefined)}
            aria-labelledby=${ifDefined(this.ariaLabelledBy)}
            aria-describedby=${this.field.describedBy(this.ariaDescribedBy)}
            aria-invalid=${this.field.invalid ? 'true' : nothing}
            ?checked=${this.checked}
            ?disabled=${this.effectiveDisabled}
            ?required=${this.required}
            @input=${this.handleInput}
            @change=${this.handleChange}
            @click=${this.handleClick}
            @pointerdown=${this.handlePointerDown}
            @pointermove=${this.handlePointerMove}
            @pointerup=${this.handlePointerUp}
            @pointercancel=${this.handlePointerCancel}
          />
          <span class="c2-switch-track" part="track">
            <span class="c2-switch-thumb" part="thumb">
              <span class="c2-switch-icon c2-switch-icon--unchecked" part="unchecked-icon"><slot name="unchecked-icon"></slot></span>
              <span class="c2-switch-icon c2-switch-icon--checked" part="checked-icon"><slot name="checked-icon"></slot></span>
            </span>
          </span>
        </span>
        <span class="c2-switch-text">
          <span class="c2-switch-label" part="label"><slot @slotchange=${this.slotPresence.handleSlotChange}>${this.label || nothing}</slot></span>
          <span class="c2-switch-description" part="description" ?hidden=${!hasDescription}>
            <slot name="description" @slotchange=${this.handleDescriptionChange}></slot>
          </span>
        </span>
      </label>
      ${this.field.renderDescription()}
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-switch': Switch
  }
}
