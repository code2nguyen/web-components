import { html, nothing, unsafeCSS } from 'lit'
import { query } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { live } from 'lit/directives/live.js'
import { styleMap } from 'lit/directives/style-map.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { redispatchEvent } from '@c2n/core/dom-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { Slider, type SliderEventMap } from './slider.js'
import { rangeSliderMessages } from './messages.js'
import styles from './range-slider.scss?inline'

type RangeThumb = 'start' | 'end'

export interface RangeSlider {
  addEventListener: TypedAddEventListener<RangeSlider, SliderEventMap>
  removeEventListener: TypedRemoveEventListener<RangeSlider, SliderEventMap>
}

/**
 * A `c2-slider` with two thumbs, which select an interval: a price range, the hours of a day, a window of a recording.
 * Read and set its ends with `valueStart` and `valueEnd`. Each thumb is its own native range input, and so its own
 * `slider` in the accessibility tree. A thumb cannot pass the other one, a press on the track moves the nearer thumb
 * there, and the filled part of the track runs between the two. In a form it submits two entries under `name`, start
 * first.
 *
 * Everything else is `c2-slider`: `min`, `max`, `step`, `ticks`, `show-value`, `formatValue`, `markers`, `orientation`
 * and the variables. `value`, `fraction`, `seekMarker()` and `aria-labelledby` are for its single thumb and
 * do nothing here: name it with `aria-label` or a `c2-form-field`.
 *
 * ```html
 * <c2-range-slider name="price" value-start="20" value-end="80" aria-label="Price"></c2-range-slider>
 * ```
 *
 * @tag c2-range-slider
 *
 * @event {Event} input - Re-dispatched from the inner input while an end changes (every step of a drag). Read `valueStart` and `valueEnd`.
 * @event {Event} change - Re-dispatched from the inner input when an end is committed (pointer released, key released).
 *
 * @csspart fill - The track segment between the two thumbs.
 * @csspart thumb - Both draggable handles.
 * @csspart thumb-start - The lower handle.
 * @csspart thumb-end - The upper handle.
 */
@customElement('c2-range-slider')
export class RangeSlider extends Slider {
  static override styles = [Slider.styles, unsafeCSS(styles)]

  private readonly rangeMsg = new LocalizeController(this, rangeSliderMessages)
  /** The ends the element started with, which a form reset restores. */
  private defaultEnds?: [number, number]
  /** Thumb a press on the track grabbed, followed until the pointer is released. */
  private trackDrag: { thumb: RangeThumb; pointerId: number; moved: boolean; waiting?: { x: number; y: number } } | undefined

  @query('.c2-slider-input.is-start') private startInput?: HTMLInputElement
  @query('.c2-slider-input.is-end') private endInput?: HTMLInputElement

  /** Lower end of the selected interval. Kept at or below `valueEnd`. */
  @property({ type: Number, reflect: true, attribute: 'value-start' }) valueStart = 0

  /** Upper end of the selected interval. Kept at or above `valueStart`. */
  @property({ type: Number, reflect: true, attribute: 'value-end' }) valueEnd = 100

  /**
   * Accessible name of the lower thumb, appended to `aria-label` when that is set ("Price, Minimum"). Empty, it is the
   * `start` message ("Minimum").
   */
  @property({ attribute: 'start-label' }) startLabel = ''

  /** Accessible name of the upper thumb, appended to `aria-label` when that is set. Empty, it is the `end` message ("Maximum"). */
  @property({ attribute: 'end-label' }) endLabel = ''

  override connectedCallback() {
    super.connectedCallback()
    this.defaultEnds ??= [Number(this.getAttribute('value-start') ?? this.valueStart), Number(this.getAttribute('value-end') ?? this.valueEnd)]
  }

  override formResetCallback() {
    if (this.defaultEnds) [this.valueStart, this.valueEnd] = this.defaultEnds
  }

  override formStateRestoreCallback(state: string | File | FormData | null) {
    if (!(state instanceof FormData)) return
    const [start, end] = [...state.values()].map(Number)
    if (Number.isFinite(start)) this.valueStart = start
    if (Number.isFinite(end)) this.valueEnd = end
  }

  /** An interval has no single value to move: does nothing and returns `undefined`. */
  override seekMarker(): undefined {
    return undefined
  }

  /** @internal */
  protected override get filledInterval(): [number, number] {
    return [this.toFraction(this.valueStart), this.toFraction(this.valueEnd)]
  }

  /** @internal */
  protected override get inputs(): HTMLInputElement[] {
    return [this.startInput, this.endInput].filter((input): input is HTMLInputElement => !!input)
  }

  /** Takes over the inputs' clamped and snapped values, swapped when a programmatic start lies above the end. @internal */
  protected override mirrorInputs(): void {
    const start = this.startInput?.valueAsNumber
    const end = this.endInput?.valueAsNumber
    if (start === undefined || end === undefined || !Number.isFinite(start) || !Number.isFinite(end)) return
    const [low, high] = start <= end ? [start, end] : [end, start]
    if (low !== this.valueStart) this.valueStart = low
    if (high !== this.valueEnd) this.valueEnd = high
  }

  /** @internal */
  protected override setFormValue(): void {
    const data = new FormData()
    if (this.name) for (const input of this.inputs) data.append(this.name, input.value)
    this.internals.setFormValue(data, data)
  }

  /** Applies a thumb's new value, holding it on its side of the other thumb. Returns the value kept. */
  private setThumb(thumb: RangeThumb, requested: number): number {
    const value = thumb === 'start' ? Math.min(requested, this.valueEnd) : Math.max(requested, this.valueStart)
    const input = thumb === 'start' ? this.startInput : this.endInput
    if (input && input.valueAsNumber !== value) input.value = String(value)
    if (thumb === 'start') this.valueStart = value
    else this.valueEnd = value
    return value
  }

  private handleThumbInput(thumb: RangeThumb, event: Event) {
    this.setThumb(thumb, (event.target as HTMLInputElement).valueAsNumber)
    redispatchEvent(this, event)
  }

  /** Value under a pointer position, snapped to `step`, using the same geometry the thumbs are drawn with. */
  private valueAt(event: PointerEvent): number {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const thumb = this.renderRoot.querySelector<HTMLElement>('.c2-slider-thumb')
    const vertical = this.orientation === 'vertical'
    const size = vertical ? (thumb?.offsetHeight ?? 0) : (thumb?.offsetWidth ?? 0)
    const length = (vertical ? box.height : box.width) - size
    let fraction = length > 0 ? (vertical ? box.bottom - event.clientY : event.clientX - box.left) - size / 2 : 0
    fraction = length > 0 ? Math.min(1, Math.max(0, fraction / length)) : 0
    if (!vertical && getComputedStyle(this).direction === 'rtl') fraction = 1 - fraction
    return this.snap(this.min + fraction * (this.max - this.min))
  }

  /**
   * The inputs only take presses on their thumbs, so both thumbs stay reachable where they overlap. A
   * press anywhere else on the track moves the nearer thumb to it and keeps dragging that thumb until release.
   */
  private handleTrackPointerDown(event: PointerEvent) {
    if (this.effectiveDisabled || event.button !== 0) return
    if ((event.target as Element).classList.contains('c2-slider-input')) return
    const value = this.valueAt(event)
    const toStart = Math.abs(value - this.valueStart)
    const toEnd = Math.abs(value - this.valueEnd)
    const thumb: RangeThumb = toStart < toEnd || (toStart === toEnd && value < this.valueStart) ? 'start' : 'end'
    event.preventDefault()
    // A finger may be about to scroll the page: the thumb waits for it to move along the track, or to end as a tap.
    const waiting = event.pointerType === 'touch' ? { x: event.clientX, y: event.clientY } : undefined
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    ;(thumb === 'start' ? this.startInput : this.endInput)?.focus({ preventScroll: true })
    this.trackDrag = { thumb, pointerId: event.pointerId, moved: false, waiting }
    if (!waiting) this.moveTrackDrag(value)
  }

  private moveTrackDrag(value: number) {
    const drag = this.trackDrag
    if (!drag) return
    const current = drag.thumb === 'start' ? this.valueStart : this.valueEnd
    if (this.setThumb(drag.thumb, value) === current) return
    drag.moved = true
    // Same shape as the native range input's own events, which the thumbs re-dispatch.
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  private handleTrackPointerMove(event: PointerEvent) {
    const drag = this.trackDrag
    if (drag?.pointerId !== event.pointerId) return
    if (drag.waiting) {
      const along = this.orientation === 'vertical' ? event.clientY - drag.waiting.y : event.clientX - drag.waiting.x
      if (Math.abs(along) < 4) return
      drag.waiting = undefined
    }
    this.moveTrackDrag(this.valueAt(event))
  }

  private handleTrackPointerUp(event: PointerEvent) {
    const drag = this.trackDrag
    if (drag?.pointerId !== event.pointerId) return
    if (drag.waiting && event.type === 'pointerup') this.moveTrackDrag(this.valueAt(event))
    this.trackDrag = undefined
    if (drag.moved) this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  /** The range a press on a thumb started from: a finger that turns out to scroll the page gives it back. */
  private thumbPress?: { id: number; start: number; end: number }

  private handleThumbCancel(event: PointerEvent) {
    const { thumbPress } = this
    this.thumbPress = undefined
    if (thumbPress?.id !== event.pointerId || (thumbPress.start === this.valueStart && thumbPress.end === this.valueEnd)) return
    this.valueStart = thumbPress.start
    this.valueEnd = thumbPress.end
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  private thumbLabel(thumb: string) {
    const name = this.ariaLabel || this.field.label
    return name ? this.rangeMsg.t('thumb', name, thumb) : thumb
  }

  private renderThumb(thumb: RangeThumb, value: number) {
    return html`<div class="c2-slider-thumb is-${thumb}" part="thumb thumb-${thumb}" style=${styleMap({ '--_p': String(this.toFraction(value)) })}>
      ${this.showValue ? html`<div class="c2-slider-value" part="value" aria-hidden="true">${this.formatValue(value)}</div>` : nothing}
    </div>`
  }

  private renderInput(thumb: RangeThumb, value: number) {
    return html`<input
      class="c2-slider-input is-${thumb}"
      type="range"
      min=${this.min}
      max=${this.max}
      step=${this.step}
      .value=${live(String(value))}
      ?disabled=${this.effectiveDisabled}
      aria-label=${this.thumbLabel(thumb === 'start' ? this.startLabel || this.rangeMsg.t('start') : this.endLabel || this.rangeMsg.t('end'))}
      aria-describedby=${this.field.describedBy()}
      aria-invalid=${this.field.invalid ? 'true' : nothing}
      aria-valuetext=${this.valueText(value, this.formatValue(value))}
      aria-orientation=${this.orientation}
      @pointerdown=${(event: PointerEvent) => (this.thumbPress = { id: event.pointerId, start: this.valueStart, end: this.valueEnd })}
      @pointercancel=${this.handleThumbCancel}
      @input=${(event: Event) => this.handleThumbInput(thumb, event)}
      @change=${(event: Event) => this.handleThumbInput(thumb, event)}
    />`
  }

  override render() {
    const start = this.toFraction(this.valueStart)
    // Where the thumbs meet, the one that can still move away from its end of the track must be on top.
    const startOnTop = start > 0.5
    return html`
      <div
        class=${classMap({ 'c2-slider': true, 'is-start-on-top': startOnTop })}
        style=${styleMap({ '--_start': String(start), '--_end': String(this.toFraction(this.valueEnd)) })}
        @pointerdown=${this.handleTrackPointerDown}
        @pointermove=${this.handleTrackPointerMove}
        @pointerup=${this.handleTrackPointerUp}
        @pointercancel=${this.handleTrackPointerUp}
      >
        <div class="c2-slider-track" part="track">
          <div class="c2-slider-fill" part="fill"></div>
          ${this.renderTicks()} ${this.renderMarkers()} ${this.renderThumb('start', this.valueStart)} ${this.renderThumb('end', this.valueEnd)}
        </div>
        <div class="c2-slider-inputs">${this.renderInput('start', this.valueStart)} ${this.renderInput('end', this.valueEnd)}</div>
      </div>
      ${this.field.renderDescription()}
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-range-slider': RangeSlider
  }
}
