import { LitElement, html, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { jsonPropertyConverter, property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { live } from 'lit/directives/live.js'
import { styleMap } from 'lit/directives/style-map.js'
import { disabledByAncestor, redispatchEvent } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import styles from './slider.scss?inline'

export type SliderOrientation = 'horizontal' | 'vertical'

const MAX_TICKS = 200

/** A point of interest drawn on the track: an event on a time axis, a recorded reading, a chapter. */
export interface SliderMarker {
  /** Position on the track, in the slider's `min`–`max` units. Markers outside that range are not drawn. */
  value: number
  /** Read with the value (`aria-valuetext`) while a thumb rests on the marker. */
  label?: string
  /** Category of the marker, added to its CSS parts as `marker-<kind>` so a page can colour each kind. Letters, digits, `-` and `_`. */
  kind?: string
}

/** What a {@link SliderMarkerRenderer} receives for each drawn marker. */
export interface SliderMarkerContext {
  marker: SliderMarker
  /** Index of the marker in `markers`. */
  index: number
  /** Position along the track, `0` at `min` and `1` at `max`. */
  fraction: number
  /** True while the marker lies on the filled part of the track. */
  filled: boolean
}

/** Content drawn inside a marker (an icon, a short label); anything Lit can render. */
export type SliderMarkerRenderer = (context: SliderMarkerContext) => unknown

// `filled` is the state part every filled marker carries, so it is no kind.
const KIND = /^(?!filled$)[\w-]+$/

interface DrawnMarker {
  marker: SliderMarker
  index: number
  /** `marker.value` on the step grid: what a thumb resting on the marker holds. */
  value: number
  /** Drawn position along the track. */
  fraction: number
}

/** Events fired by {@link Slider}, keyed for `addEventListener`. */
export interface SliderEventMap {
  input: Event
  change: Event
}

export interface Slider {
  addEventListener: TypedAddEventListener<Slider, SliderEventMap>
  removeEventListener: TypedRemoveEventListener<Slider, SliderEventMap>
}

/**
 * Slider built on a native `<input type="range">`, so dragging, keyboard steps (Arrow keys, Page Up/Down, Home/End),
 * RTL and the `slider` role come from the browser. The component draws the track, the filled part, the thumb, optional
 * step `ticks` and a value bubble (`show-value`) above the thumb, all themed through CSS variables.
 *
 * To select an interval with two thumbs, a price range for instance, use `c2-range-slider`.
 *
 * `markers` draws points of interest on the track (the events of a replay, the chapters of a recording) without
 * changing what the slider selects: each is a dot at its `value`, coloured by `kind` through the `marker-<kind>` part,
 * and a thumb resting on one adds its `label` to `aria-valuetext`. `seekMarker()` moves the value to the next or the
 * previous marker, for an application's step buttons.
 *
 * @tag c2-slider
 *
 * @event {Event} input - Re-dispatched from the inner input while the value changes (every step of a drag).
 * @event {Event} change - Re-dispatched from the inner input when the value is committed (pointer released, key released).
 *
 * @csspart track - The complete slider track.
 * @csspart fill - The filled part of the track, up to the thumb.
 * @csspart thumb - The draggable value handle.
 * @csspart value - The value bubble shown above the thumb when `show-value` is set.
 * @csspart markers - The layer holding the `markers`, laid over the track.
 * @csspart marker - Each marker. It also carries `marker-<kind>` from its `kind`, and `marker-filled` while it lies on the filled part.
 *
 * @cssproperty {pixel} [--c2-slider__container--height=32px] - Height of the horizontal slider (width when vertical); the touch target.
 * @cssproperty {pixel} [--c2-slider__container--length=160px] - Length of a vertical slider. A horizontal one fills its width.
 * @cssproperty {opacity} [--c2-slider__container__disabled--opacity=0.38]
 *
 * @cssproperty {pixel} [--c2-slider__track--height=4px]
 * @cssproperty {border-radius} [--c2-slider__track--border-radius=999px]
 * @cssproperty {color} [--c2-slider__track--color=#e4e4e7]
 * @cssproperty {color} [--c2-slider__fill--color=#0265dc] - Filled part of the track, from the start to the thumb.
 * @cssproperty {color} [--c2-slider__track__error--color=#dc2626] - Unfilled track while an enclosing `c2-form-field` shows an error.
 *
 * @cssproperty {pixel} [--c2-slider__thumb--size=18px] - Width and height of the thumb.
 * @cssproperty {border-radius} [--c2-slider__thumb--border-radius=999px]
 * @cssproperty {color} [--c2-slider__thumb--color=#ffffff]
 * @cssproperty {border} [--c2-slider__thumb--border=2px solid #0265dc]
 * @cssproperty {box-shadow} [--c2-slider__thumb--box-shadow=0 1px 3px rgba(0, 0, 0, 0.15)]
 * @cssproperty {box-shadow} [--c2-slider__thumb__hover--box-shadow=0 0 0 6px rgba(2, 101, 220, 0.12)] - Halo while hovering.
 * @cssproperty {box-shadow} [--c2-slider__thumb__active--box-shadow=0 0 0 8px rgba(2, 101, 220, 0.18)] - Halo while dragging.
 * @cssproperty {outline} [--c2-slider__thumb__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-slider__thumb__focus--outline-offset=2px]
 *
 * @cssproperty {pixel} [--c2-slider__tick--size=2px] - Width and height of the tick.
 * @cssproperty {color} [--c2-slider__tick--color=#a1a1aa] - Ticks on the unfilled part of the track.
 * @cssproperty {color} [--c2-slider__tick__filled--color=#ffffff] - Ticks on the filled part.
 *
 * @cssproperty {pixel} [--c2-slider__marker--size=8px] - Diameter of a marker dot.
 * @cssproperty {border-radius} [--c2-slider__marker--border-radius=999px]
 * @cssproperty {color} [--c2-slider__marker--color=#18181b] - Markers on the unfilled part of the track.
 * @cssproperty {color} [--c2-slider__marker__filled--color=#ffffff] - Markers on the filled part.
 * @cssproperty {border} [--c2-slider__marker--border=0 solid transparent] - Outline of a marker dot, e.g. a ring that separates it from the track.
 *
 * @cssproperty {background} [--c2-slider__value--background=#18181b] - Value bubble above the thumb.
 * @cssproperty {color} [--c2-slider__value--color=#fafafa]
 * @cssproperty {font-size} [--c2-slider__value--font-size=12px]
 * @cssproperty {font-weight} [--c2-slider__value--font-weight=500]
 * @cssproperty {border-radius} [--c2-slider__value--border-radius=6px]
 * @cssproperty {padding} [--c2-slider__value--padding=4px 8px]
 * @cssproperty {pixel} [--c2-slider__value--offset=8px] - Gap between the thumb and the bubble.
 * @cssproperty {opacity} [--c2-slider__value--opacity=0] - Resting opacity of the bubble; it is fully visible while hovering, dragging or focused. `1` keeps it always on.
 */
@customElement('c2-slider')
export class Slider extends LitElement {
  static formAssociated = true

  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** @internal */
  protected readonly internals = this.attachInternals()
  private customValidityMessage = ''
  /** Label and description handed down by an enclosing `c2-form-field`. @internal */
  protected readonly field = new FieldContextConsumer(this, { kind: 'choice' })
  @state() private disabledByForm = false
  private defaultValue = 0
  private defaultValueCaptured = false
  /** The markers inside `min`/`max`, with their snapped value; rebuilt when `markers` or the bounds change. */
  private drawnMarkers: DrawnMarker[] = []

  @query('input') protected formElement!: HTMLInputElement

  /** Current value, clamped to `min`/`max` and snapped to `step` by the inner input. */
  @property({ type: Number, reflect: true }) value = 0

  /** Minimum selectable value. */
  @property({ type: Number }) min = 0

  /** Maximum selectable value. */
  @property({ type: Number }) max = 100

  /** Increment between values; also the distance between `ticks`. */
  @property({ type: Number }) step = 1

  /** Disables the control: no interaction, rendered dimmed. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Form field name forwarded to the inner input. */
  @property({ reflect: true }) name = ''

  /** Direction of the track. A vertical slider takes `--c2-slider__container--length` as its height. */
  @property({ reflect: true }) orientation: SliderOrientation = 'horizontal'

  /** Shows the value in a bubble above the thumb while hovering, dragging or focused. */
  @property({ type: Boolean, reflect: true, attribute: 'show-value' }) showValue = false

  /** Draws a mark on the track for every `step` between `min` and `max` (up to 200 marks). */
  @property({ type: Boolean, reflect: true }) ticks = false

  /**
   * Points of interest drawn on the track, as an array or a JSON attribute (`markers='[{"value":42,"label":"Stop"}]'`).
   * They are decoration: the slider still selects any value on its `step` grid.
   */
  @property({ converter: jsonPropertyConverter }) markers?: SliderMarker[]

  /** Content drawn inside each marker. Without it a marker is a plain dot. Property only. */
  @property({ attribute: false }) renderMarker?: SliderMarkerRenderer

  /** Formats the value for the bubble and `aria-valuetext`, e.g. `(v) => \`${v}%\``. Property only. */
  @property({ attribute: false }) formatValue: (value: number) => string = (value) => String(value)

  /** Accessible name used when no visible label names the slider. */
  @property({ type: String, attribute: 'aria-label' })
  override ariaLabel!: string

  /** Id of the element that labels the slider. */
  @property({ type: String, attribute: 'aria-labelledby' })
  ariaLabelledBy!: undefined | string

  override connectedCallback() {
    super.connectedCallback()
    if (!this.defaultValueCaptured) {
      this.defaultValue = Number(this.getAttribute('value') ?? 0)
      this.defaultValueCaptured = true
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
    this.value = this.defaultValue
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(state: string | File | FormData | null) {
    if (typeof state === 'string') this.value = Number(state)
  }

  checkValidity(): boolean {
    return this.internals.checkValidity()
  }

  reportValidity(): boolean {
    return this.internals.reportValidity()
  }

  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    for (const input of this.inputs) input.setCustomValidity(message)
    this.syncFormState()
  }

  override focus(options?: FocusOptions) {
    this.formElement?.focus(options)
  }

  /** Position of the value along the track, `0` at `min` and `1` at `max`. */
  get fraction(): number {
    return this.toFraction(this.value)
  }

  /**
   * Moves `value` to the nearest marker after it (`direction` 1) or before it (-1) and returns that marker, or
   * `undefined` when there is none. Like setting `value`, it fires no event.
   */
  seekMarker(direction: 1 | -1 = 1): SliderMarker | undefined {
    let next: DrawnMarker | undefined
    for (const drawn of this.drawnMarkers) {
      if ((drawn.value - this.value) * direction <= 0) continue
      if (!next || (drawn.value - next.value) * direction < 0) next = drawn
    }
    if (next) this.value = next.value
    return next?.marker
  }

  /** Snaps a value to the `step` grid inside `min`/`max`, as the native input does: the top is the last step. @internal */
  protected snap(raw: number): number {
    if (!(this.step > 0)) return Math.min(this.max, Math.max(this.min, raw))
    const top = this.min + Math.floor((this.max - this.min) / this.step + 1e-9) * this.step
    const snapped = this.min + Math.round((raw - this.min) / this.step) * this.step
    return Math.min(top, Math.max(this.min, Number(snapped.toFixed(10))))
  }

  /** `aria-valuetext`: the formatted value, followed by the labels of the markers a thumb rests on. @internal */
  protected valueText(value: number, formatted: string): string {
    const labels = this.drawnMarkers.filter((drawn) => drawn.marker.label && drawn.value === value).map((drawn) => drawn.marker.label)
    return [formatted, ...labels].join(', ')
  }

  /** Fractions of the track between which ticks and markers are drawn as filled. @internal */
  protected get filledInterval(): [number, number] {
    return [0, this.fraction]
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    if (changed.has('markers') || changed.has('min') || changed.has('max') || changed.has('step')) {
      // Kept between updates so a drag, which re-renders on every step, does not filter and snap the markers again.
      this.drawnMarkers = []
      if (Array.isArray(this.markers)) {
        this.markers.forEach((marker, index) => {
          if (Number.isFinite(marker?.value) && marker.value >= this.min && marker.value <= this.max) {
            this.drawnMarkers.push({ marker, index, value: this.snap(marker.value), fraction: this.toFraction(marker.value) })
          }
        })
      }
    }
  }

  /** The native inputs behind the thumbs, once rendered. @internal */
  protected get inputs(): HTMLInputElement[] {
    return this.formElement ? [this.formElement] : []
  }

  /** @internal */
  protected toFraction(value: number): number {
    const range = this.max - this.min
    if (range <= 0) return 0
    return Math.min(1, Math.max(0, (value - this.min) / range))
  }

  /** The value a press started from: a finger that turns out to scroll the page gives it back. */
  private pressedAt?: { id: number; value: number }

  private handlePointerCancel(event: PointerEvent) {
    const { pressedAt } = this
    this.pressedAt = undefined
    if (pressedAt?.id !== event.pointerId || pressedAt.value === this.value) return
    this.value = pressedAt.value
    this.formElement.value = String(pressedAt.value)
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  private handleInput(event: Event) {
    this.value = Number(this.formElement.value)
    redispatchEvent(this, event)
  }

  protected override updated() {
    // Read on every update: an enclosing field changes `invalid` without changing a property of this element.
    if (this.field.invalid && !this.effectiveDisabled) this.internals.states.add('error')
    else this.internals.states.delete('error')
    this.mirrorInputs()
    this.syncFormState()
  }

  /**
   * Native range inputs clamp and snap even programmatic values. Takes over what they hold, so that the thumb, the
   * bubble and the accessible text agree with it.
   * @internal
   */
  protected mirrorInputs(): void {
    const value = this.formElement.valueAsNumber
    if (Number.isFinite(value) && value !== this.value) this.value = value
  }

  /** @internal */
  protected setFormValue(): void {
    const value = this.formElement.value
    this.internals.setFormValue(value, value)
  }

  private syncFormState() {
    const inputs = this.inputs
    if (!inputs.length) return
    this.setFormValue()
    // Just enabled again, the native control is still disabled until the next render: a custom error counts already.
    if (this.effectiveDisabled || !inputs[0].willValidate) {
      const pending = !this.effectiveDisabled && inputs[0].disabled ? this.customValidityMessage : ''
      this.internals.setValidity(pending ? { customError: true } : {}, pending)
      return
    }
    for (const input of inputs) input.setCustomValidity(this.customValidityMessage)
    const anchor = inputs.find((input) => !input.validity.valid) ?? inputs[0]
    this.internals.setValidity(anchor.validity, anchor.validationMessage, anchor)
  }

  /** @internal */
  protected get effectiveDisabled() {
    return this.disabled || this.disabledByForm
  }

  private handleChange(event: Event) {
    this.value = Number(this.formElement.value)
    redispatchEvent(this, event)
  }

  /** @internal */
  protected renderTicks() {
    if (!this.ticks || this.step <= 0) return nothing
    const count = Math.round((this.max - this.min) / this.step)
    if (count < 1 || count > MAX_TICKS) return nothing
    const [low, high] = this.filledInterval
    const marks = []
    for (let i = 0; i <= count; i++) {
      const fraction = i / count
      marks.push(
        html`<span
          class=${classMap({ 'c2-slider-tick': true, 'is-filled': fraction >= low && fraction <= high })}
          style=${styleMap({ '--_p': String(fraction) })}
        ></span>`,
      )
    }
    return html`<div class="c2-slider-ticks" aria-hidden="true">${marks}</div>`
  }

  /** @internal */
  protected renderMarkers() {
    if (!this.drawnMarkers.length) return nothing
    // Filled by the snapped value, as the label is announced: a marker a thumb rests on counts as reached.
    const [low, high] = this.filledInterval
    return html`<div class="c2-slider-markers" part="markers" aria-hidden="true">
      ${this.drawnMarkers.map(({ marker, index, value, fraction }) => {
        const position = this.toFraction(value)
        const filled = position >= low && position <= high
        const kind = typeof marker.kind === 'string' && KIND.test(marker.kind) ? ` marker-${marker.kind}` : ''
        return html`<span
          class=${classMap({ 'c2-slider-marker': true, 'is-filled': filled })}
          part=${`marker${kind}${filled ? ' marker-filled' : ''}`}
          style=${styleMap({ '--_p': String(fraction) })}
          >${
            // `nothing`, not `undefined`, without a renderer: Lit assumes a hydrated `undefined` left a text node, and a
            // renderer set after hydration would then write its text into the closing marker comment.
            this.renderMarker ? this.renderMarker({ marker, index, fraction, filled }) : nothing
          }</span
        >`
      })}
    </div>`
  }

  override render() {
    const formatted = this.formatValue(this.value)
    return html`
      <div class="c2-slider" style=${styleMap({ '--_p': String(this.fraction) })}>
        <div class="c2-slider-track" part="track">
          <div class="c2-slider-fill" part="fill"></div>
          ${this.renderTicks()} ${this.renderMarkers()}
          <div class="c2-slider-thumb" part="thumb">
            ${this.showValue ? html`<div class="c2-slider-value" part="value" aria-hidden="true">${formatted}</div>` : nothing}
          </div>
        </div>
        <input
          class="c2-slider-input"
          type="range"
          name=${ifDefined(this.name || undefined)}
          min=${this.min}
          max=${this.max}
          step=${this.step}
          .value=${live(String(this.value))}
          ?disabled=${this.effectiveDisabled}
          aria-label=${ifDefined(this.ariaLabel || this.field.label || undefined)}
          aria-labelledby=${ifDefined(this.ariaLabelledBy)}
          aria-describedby=${this.field.describedBy()}
          aria-invalid=${this.field.invalid ? 'true' : nothing}
          aria-valuetext=${this.valueText(this.value, formatted)}
          aria-orientation=${this.orientation}
          @pointerdown=${(event: PointerEvent) => (this.pressedAt = { id: event.pointerId, value: this.value })}
          @pointercancel=${this.handlePointerCancel}
          @input=${this.handleInput}
          @change=${this.handleChange}
        />
      </div>
      ${this.field.renderDescription()}
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-slider': Slider
  }
}
