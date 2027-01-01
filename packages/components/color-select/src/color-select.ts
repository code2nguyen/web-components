import { LitElement, html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { disabledByAncestor } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { TinyColor } from '@ctrl/tinycolor'
import { colorSelectMessages } from './messages.js'

import styles from './color-select.scss?inline'

import '@c2n/overlay'
import '@c2n/color-area'
import '@c2n/select'
import '@c2n/text-field'
import '@c2n/color-slider'

import type { SelectionChangeEventDetail } from '@c2n/list'
import type { ColorArea } from '@c2n/color-area'
import type { ColorSlider } from '@c2n/color-slider'
import type { TextField } from '@c2n/text-field'

/** The picked colour as HSV with alpha: `h` from 0 to 360, `s`, `v` and `a` from 0 to 1. */
export interface ColorSelectChangeEventDetail {
  h: number
  s: number
  v: number
  a: number
}
/** Events fired by {@link ColorSelect}, keyed for `addEventListener`. */
export interface ColorSelectEventMap {
  change: CustomEvent<ColorSelectChangeEventDetail>
}

export interface ColorSelect {
  addEventListener: TypedAddEventListener<ColorSelect, ColorSelectEventMap>
  removeEventListener: TypedRemoveEventListener<ColorSelect, ColorSelectEventMap>
}

/**
 * Popup colour picker combining a colour area, hue control and editable colour value. In a form it sends its colour
 * under `name`.
 *
 * @tag c2-color-select
 *
 * @event {CustomEvent<ColorSelectChangeEventDetail>} change - Fired when the user changes the colour. `detail` is `{ h, s, v, a }`: hue 0–360, then saturation, value and alpha from 0 to 1. Read the CSS colour (an `rgb()` or `rgba()` string) from the element's `color`.
 *
 * @cssproperty {pixel} [--c2-color-select--width=16px]
 * @cssproperty {pixel} [--c2-color-select--height=16px]
 * @cssproperty {pixel} [--c2-color-select__target--size=24px] - Least width and height of the area that takes a press: a smaller swatch can be pressed a little beside it. `0px` keeps it to the swatch, for swatches that touch.
 * @cssproperty {border-radius} [--c2-color-select--border-top-left-radius=1px]
 * @cssproperty {border-radius} [--c2-color-select--border-top-right-radius=1px]
 * @cssproperty {border-radius} [--c2-color-select--border-bottom-left-radius=1px]
 * @cssproperty {border-radius} [--c2-color-select--border-bottom-right-radius=1px]
 *
 * @cssproperty {border} --c2-color-select--border-top
 * @cssproperty {border} --c2-color-select--border-right
 * @cssproperty {border} --c2-color-select--border-bottom
 * @cssproperty {border} --c2-color-select--border-left
 *
 * @cssproperty {opacity} [--c2-color-select__disabled--opacity=0.38]
 *
 * @cssproperty {color} [--c2-color-select__popover--background-color=rgb(253, 253, 253)]
 * @cssproperty {pixel} [--c2-color-select__popover--gap=16px]
 * @cssproperty {padding} [--c2-color-select__popover--padding-top=0px]
 * @cssproperty {padding} [--c2-color-select__popover--padding-left=8px]
 * @cssproperty {padding} [--c2-color-select__popover--padding-right=8px]
 * @cssproperty {padding} [--c2-color-select__popover--padding-bottom=8px]
 *
 * @cssproperty {border} [--c2-color-select__popover--border-top=1px solid rgb(177, 177, 177)]
 * @cssproperty {border} [--c2-color-select__popover--border-right=1px solid rgb(177, 177, 177)]
 * @cssproperty {border} [--c2-color-select__popover--border-bottom=1px solid rgb(177, 177, 177)]
 * @cssproperty {border} [--c2-color-select__popover--border-left=1px solid rgb(177, 177, 177)]
 *
 * @cssproperty {border-radius} [--c2-color-select__popover--border-top-left-radius=4px]
 * @cssproperty {border-radius} [--c2-color-select__popover--border-top-right-radius=4px]
 * @cssproperty {border-radius} [--c2-color-select__popover--border-bottom-left-radius=4px]
 * @cssproperty {border-radius} [--c2-color-select__popover--border-bottom-right-radius=4px]
 *
 * @cssproperty {border} [--c2-color-select__color__sample--border-top=1px solid rgb(177, 177, 177)]
 * @cssproperty {border} [--c2-color-select__color__sample--border-right=1px solid rgb(177, 177, 177)]
 * @cssproperty {border} [--c2-color-select__color__sample--border-bottom=1px solid rgb(177, 177, 177)]
 * @cssproperty {border} [--c2-color-select__color__sample--border-left=1px solid rgb(177, 177, 177)]
 *
 * @cssproperty {pixel} [--c2-color-select__color__sample--size=48px] - Width and height of the color sample.
 * @cssproperty {border-radius} [--c2-color-select__color__sample--border-radius=4px]
 *
 * @internalcomponent c2-color-area
 * @internalcomponent c2-color-slider
 * @internalcomponent c2-select
 * @internalcomponent c2-text-field
 * @internalcomponent c2-overlay
 *
 */
@customElement('c2-color-select')
export class ColorSelect extends LitElement {
  static formAssociated = true

  static override styles = unsafeCSS(styles)
  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true }

  private readonly internals = this.attachInternals()
  private defaultColor: string | undefined
  private customValidityMessage = ''
  /** Label and description handed down by an enclosing `c2-form-field`. */
  private readonly field = new FieldContextConsumer(this, { kind: 'choice' })
  private readonly msg = new LocalizeController(this, colorSelectMessages)
  @state() private disabledByForm = false

  /** Name the colour is sent under when the element is in a form. */
  @property({ reflect: true }) name = ''

  /** Prevents opening the picker, and leaves the colour out of the form. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Accessible name of the swatch. A `c2-form-field` around it gives its label. */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null

  /** Preferred popup placement relative to the trigger. */
  @property({ type: String, reflect: true }) placement = 'bottom-start'

  private _color: string = '#000000'
  public get color(): string {
    return this._color
  }

  /** Selected colour: a hex, `rgb()`/`rgba()`, `hsl()`/`hsla()` or named colour (other CSS colour syntax, such as `oklch()`, reads as black). After the user picks one it is an `rgb()` or `rgba()` string. */
  @property({ reflect: true })
  public set color(value: string) {
    if (this._color != value) {
      this._color = value
      this.extractHsvaFromColor()
    }
  }

  get form() {
    return this.internals.form
  }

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

  override connectedCallback(): void {
    super.connectedCallback()
    this.defaultColor ??= this.getAttribute('color') ?? this.getAttribute('value') ?? '#000000'
  }

  formResetCallback(): void {
    this.color = this.defaultColor ?? '#000000'
  }

  formDisabledCallback(disabled: boolean): void {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(state: string | File | FormData | null): void {
    if (typeof state === 'string') this.color = state
  }

  private get effectiveDisabled(): boolean {
    return this.disabled || this.disabledByForm
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (this.effectiveDisabled && this.open && changed.size > 0) this.overlay?.hidePopover()
    this.syncFormState()
  }

  private syncFormState(): void {
    this.internals.setFormValue(this.effectiveDisabled ? null : this.color, this.color)
    this.internals.setValidity(
      this.customValidityMessage ? { customError: true } : {},
      this.customValidityMessage,
      this.renderRoot?.querySelector<HTMLElement>('.presentation') ?? undefined,
    )
  }

  /** The selected colour, `color` under the name every form control has for its value. */
  @property()
  get value(): string {
    return this.color
  }
  set value(value: string) {
    this.color = value
  }

  /** @internal */
  @state() hue = 0
  /** @internal */
  @state() saturation = 0
  /** @internal */
  @state() brightness = 0
  /** @internal */
  @state() alpha = 1

  /** @internal */
  @state() inputType = 'HEX'
  /** @internal */
  @state() open = false

  /** @internal */
  @query('.color-area') colorArea!: ColorArea
  @query('#menu-overlay') private overlay?: HTMLElement

  /** The current colour as a `TinyColor` (`@ctrl/tinycolor`), to read it in another format: `tinyColor.toHexString()`. */
  public get tinyColor(): TinyColor {
    return new TinyColor({ h: this.hue, s: this.saturation, v: this.brightness, a: this.alpha })
  }

  /** The colour in HSL, its parts from 0 to 1. The hue and a grey's lack of saturation come from the picker itself. */
  private get hsl(): { s: number; l: number } {
    const l = this.brightness * (1 - this.saturation / 2)
    const room = Math.min(l, 1 - l)
    return { s: room > 0 ? (this.brightness - l) / room : 0, l }
  }

  private setHsl({ s, l }: { s: number; l: number }) {
    this.brightness = l + s * Math.min(l, 1 - l)
    this.saturation = this.brightness > 0 ? 2 * (1 - l / this.brightness) : 0
    this.dispatchChangeEvent()
  }

  private renderNumber(label: string, value: string, change: (event: Event & { target: TextField }) => void, id?: string) {
    return html`<c2-text-field class="number-input" id=${id ?? nothing} aria-label=${label} .value=${value} @change=${change}></c2-text-field>`
  }

  private renderInput() {
    const opacity = this.renderNumber(this.msg.t('opacity'), this.toPercentage(this.alpha, true), this.handleAlphaInputChange)
    if (this.inputType == 'HEX') {
      return html`<c2-text-field
          class="text-input"
          aria-label=${this.msg.t('hex')}
          .value=${this.tinyColor.toHexString()}
          @change=${this.handleHexInputChange}
        ></c2-text-field
        >${opacity}`
    } else if (this.inputType == 'RGB') {
      const { r, g, b } = this.tinyColor.toRgb()
      return [
        this.renderNumber(this.msg.t('red'), String(r), this.handleRgbInputChange, 'r'),
        this.renderNumber(this.msg.t('green'), String(g), this.handleRgbInputChange, 'g'),
        this.renderNumber(this.msg.t('blue'), String(b), this.handleRgbInputChange, 'b'),
        opacity,
      ]
    }
    const { s, l } = this.hsl
    return [
      this.renderNumber(this.msg.t('hue'), String(Math.round(this.hue)), this.handleHueInputChange),
      this.renderNumber(this.msg.t('saturation'), this.toPercentage(s), this.handleSaturationInputChange),
      this.renderNumber(this.msg.t('lightness'), this.toPercentage(l), this.handleLightnessInputChange),
      opacity,
    ]
  }

  private toPercentage(value: number, showSuffix: boolean = false) {
    return showSuffix ? `${Math.round(value * 100).toFixed()}%` : `${Math.round(value * 100).toFixed()}`
  }

  private handleRgbInputChange(event: Event & { target: TextField }) {
    const value = Number(event.target.value)
    const id = event.target.id as 'r' | 'g' | 'b'
    if (value >= 0 && value <= 255) {
      const rgb = this.tinyColor.toRgb()
      rgb[id] = value
      const { h, s, v } = new TinyColor(rgb).toHsv()
      this.hue = h
      this.saturation = s
      this.brightness = v
      this.dispatchChangeEvent()
    }
  }

  private updateColor() {
    const previous = this._color
    this._color = this.tinyColor.toRgbString()
    // Through the property, so Lit reflects it like any assignment; the setter itself would re-derive the HSV
    // channels from the RGB string and lose the hue of a grey.
    this.requestUpdate('color', previous)
  }

  private handleHueInputChange(event: Event & { target: TextField }) {
    const value = Number(event.target.value)
    if (value >= 0 && value <= 360) {
      this.hue = value
      this.dispatchChangeEvent()
    }
  }

  private handleSaturationInputChange(event: Event & { target: TextField }) {
    const value = Number(event.target.value)
    if (value >= 0 && value <= 100) {
      this.setHsl({ ...this.hsl, s: value / 100 })
    }
  }

  private handleLightnessInputChange(event: Event & { target: TextField }) {
    const value = Number(event.target.value)
    if (value >= 0 && value <= 100) {
      this.setHsl({ ...this.hsl, l: value / 100 })
    }
  }

  private handleHexInputChange(event: Event & { target: TextField }) {
    const value = event.target.value
    const tinyColor = new TinyColor(value)
    if (tinyColor.isValid) {
      const { h, s, v } = tinyColor.toHsv()
      this.hue = h
      this.saturation = s
      this.brightness = v
      this.dispatchChangeEvent()
    }
  }

  private handleAlphaInputChange(event: Event & { target: TextField }) {
    const value = Number(event.target.value.replace('%', ''))
    if (!isNaN(value) && value >= 0 && value <= 100) {
      this.alpha = value / 100
      this.dispatchChangeEvent()
    }
  }

  private handleInputTypeChange(event: CustomEvent<SelectionChangeEventDetail>) {
    this.inputType = event.detail.value[0]
  }

  private handleHueSliderChange(event: InputEvent & { target: ColorSlider }) {
    this.hue = event.target.value
    this.dispatchChangeEvent()
  }

  private handleAlphaSliderChange(event: InputEvent & { target: ColorSlider }) {
    this.alpha = event.target.value / 100
    this.dispatchChangeEvent()
  }

  private extractHsvaFromColor() {
    const { h, s, v, a } = new TinyColor(this.color).toHsv()
    this.hue = h
    this.saturation = s
    this.brightness = v
    this.alpha = a
  }

  private handleColorAreaChange(event: CustomEvent & { detail: { h: number; s: number; v: number } }) {
    const { h, s, v } = event.detail
    this.hue = h
    this.saturation = s
    this.brightness = v
    this.dispatchChangeEvent()
  }

  // Internal fields and sliders have their own events. Only the picker publishes the combined colour.
  private stopControlEvent(event: Event) {
    event.stopPropagation()
  }

  private handleOverlayToggle(event: Event) {
    const toggleEvent = event as ToggleEvent
    this.open = toggleEvent.newState == 'open'
  }

  /** @internal */
  dispatchChangeEvent() {
    this.updateColor()
    this.dispatchEvent(
      new CustomEvent<ColorSelectChangeEventDetail>('change', {
        cancelable: true,
        bubbles: true,
        detail: {
          h: this.hue,
          s: this.saturation,
          v: this.brightness,
          a: this.alpha,
        },
      }),
    )
  }
  override render() {
    // Not a `clone()`: that one rounds the channels, and the two halves of the swatch would differ.
    const colorWithOutAlpha = new TinyColor({ h: this.hue, s: this.saturation, v: this.brightness })
    const name = this.ariaLabel || this.field.label || this.msg.t('label')

    return html`
      <div class="c2-color-select">
        <button
          class="presentation"
          type="button"
          popovertarget="menu-overlay"
          aria-haspopup="dialog"
          aria-label=${name}
          aria-describedby=${this.field.describedBy('current-color')}
          aria-invalid=${this.field.invalid ? 'true' : nothing}
          ?disabled=${this.effectiveDisabled}
        >
          <div class="presentation-color-background"></div>
          <div class="presentation-hue" style=${`background-color: ${colorWithOutAlpha.toHexString()}`}></div>
          <div class="presentation-color" style=${`background-color: ${this.tinyColor.toString('rgb')}`}></div>
        </button>
        <span id="current-color" hidden>${this.alpha < 1 ? this.tinyColor.toHex8String() : this.tinyColor.toHexString()}</span>
        ${this.field.renderDescription()}
        <c2-overlay
          id="menu-overlay"
          disabled-cross-axis
          popover
          role="dialog"
          aria-label=${name}
          @toggle=${this.handleOverlayToggle}
          .placement=${this.placement}
        >
          ${
            this.open
              ? html` <div class="popover" @input=${this.stopControlEvent} @change=${this.stopControlEvent}>
                  <div class="popover-container">
                    <c2-color-area
                      class="color-area"
                      .hue=${this.hue}
                      .saturation=${this.saturation}
                      .value=${this.brightness}
                      @change=${this.handleColorAreaChange}
                    >
                    </c2-color-area>
                    <div class="color-area-placeholder"></div>
                    <div class="color-config">
                      <div class="color-sample" style="background-color: ${this.tinyColor.toRgbString()}"></div>
                      <c2-color-slider aria-label=${this.msg.t('hue')} @input=${this.handleHueSliderChange} .value=${this.hue}></c2-color-slider>
                      <c2-color-slider
                        class="alpha-input"
                        aria-label=${this.msg.t('opacity')}
                        @input=${this.handleAlphaSliderChange}
                        min="0"
                        max="100"
                        .value=${this.alpha * 100}
                      >
                        <div
                          style="background-image: url(data:image/svg+xml;utf8,%3Csvg%20width%3D%226%22%20height%3D%226%22%20viewBox%3D%220%200%206%206%22%20fill%3D%22none%22%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%3E%3Cpath%20d%3D%22M0%200H3V3H0V0Z%22%20fill%3D%22%23E1E1E1%22/%3E%3Cpath%20d%3D%22M3%200H6V3H3V0Z%22%20fill%3D%22white%22/%3E%3Cpath%20d%3D%22M3%203H6V6H3V3Z%22%20fill%3D%22%23E1E1E1%22/%3E%3Cpath%20d%3D%22M0%203H3V6H0V3Z%22%20fill%3D%22white%22/%3E%3C/svg%3E%0A),
                                  linear-gradient(to right, rgba(255 255 255) 0%, ${colorWithOutAlpha.toRgbString()} 100%);
                              background-blend-mode: multiply;"
                        ></div>
                      </c2-color-slider>
                    </div>
                    <div class="color-input-container">
                      <c2-select aria-label=${this.msg.t('format')} value=${this.inputType} required @selection-change=${this.handleInputTypeChange}>
                        <c2-list-item value="HEX">HEX</c2-list-item>
                        <c2-list-item value="RGB">RGB</c2-list-item>
                        <c2-list-item value="HSL">HSL</c2-list-item>
                      </c2-select>
                      <div class="color-input-group">${this.renderInput()}</div>
                    </div>
                  </div>
                </div>`
              : nothing
          }
        </c2-overlay>
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-color-select': ColorSelect
  }
}
