import { LitElement, html, nothing, unsafeCSS, isServer, type PropertyValueMap } from 'lit'
import { query } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import styles from './color-slider.scss?inline'
import { redispatchEvent } from '@c2n/core/dom-helper.js'
import { TinyColor } from '@ctrl/tinycolor'
/** Events fired by {@link ColorSlider}, keyed for `addEventListener`. */
export interface ColorSliderEventMap {
  input: Event
  change: Event
}

export interface ColorSlider {
  addEventListener: TypedAddEventListener<ColorSlider, ColorSliderEventMap>
  removeEventListener: TypedRemoveEventListener<ColorSlider, ColorSliderEventMap>
}

/**
 * Horizontal numeric slider rendered as a colour-gradient track, typically used for hue.
 *
 * @tag c2-color-slider
 *
 * @event {Event} input - Fires as the user adjusts the slider, after `value` updates.
 * @event {Event} change - Fires when the native range commits the adjustment. Setting `value` directly fires neither event.
 *
 *
 * @cssproperty {border-radius} [--c2-color-slider--border-top-left-radius=8px]
 * @cssproperty {border-radius} [--c2-color-slider--border-top-right-radius=8px]
 * @cssproperty {border-radius} [--c2-color-slider--border-bottom-left-radius=8px]
 * @cssproperty {border-radius} [--c2-color-slider--border-bottom-right-radius=8px]
 *
 * @cssproperty {border} [--c2-color-slider--border-top=1px solid rgb(248, 248, 248)]
 * @cssproperty {border} [--c2-color-slider--border-right=1px solid rgb(248, 248, 248)]
 * @cssproperty {border} [--c2-color-slider--border-bottom=1px solid rgb(248, 248, 248)]
 * @cssproperty {border} [--c2-color-slider--border-left=1px solid rgb(248, 248, 248)]
 *
 * @cssproperty {pixel} [--c2-color-slider--width=160px]
 * @cssproperty {pixel} [--c2-color-slider--height=12px]
 *
 * @cssproperty {pixel} [--c2-color-slider__color-handle--width=12px]
 * @cssproperty {pixel} [--c2-color-slider__color-handle--height=12px]
 * @cssproperty {border-radius} [--c2-color-slider__color-handle--border-top-left-radius=6px]
 * @cssproperty {border-radius} [--c2-color-slider__color-handle--border-top-right-radius=6px]
 * @cssproperty {border-radius} [--c2-color-slider__color-handle--border-bottom-left-radius=6px]
 * @cssproperty {border-radius} [--c2-color-slider__color-handle--border-bottom-right-radius=6px]
 *
 * @cssproperty {color} --c2-color-slider__color-handle--background-color
 * @cssproperty {outline} [--c2-color-slider__color-handle__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Ring of the handle while the keyboard moves it.
 *
 */
@customElement('c2-color-slider')
export class ColorSlider extends LitElement {
  static override styles = unsafeCSS(styles)

  /** Current numeric value. */
  @property({ type: Number, reflect: true }) value: number = 0
  /** Minimum selectable value. */
  @property({ type: Number, reflect: true }) min: number = 0
  /** Maximum selectable value. */
  @property({ type: Number, reflect: true }) max: number = 360

  /** Accessible name forwarded to the inner range input. */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null

  /** @internal */
  @query('.color-handle') colorHandle!: HTMLElement
  /** @internal */
  @query('.input-slider') inputSlider!: HTMLInputElement

  private colorHandleRect?: DOMRect
  private inputSliderRect?: DOMRect
  private resizeObserver?: ResizeObserver

  constructor() {
    super()
    if (!isServer) {
      this.resizeObserver = new ResizeObserver(() => {
        this.colorHandleRect = undefined
        this.inputSliderRect = undefined
        this.updateColorHandlePosition()
      })
    }
  }
  /** The value a press started from: a finger that turns out to scroll the page gives it back. */
  private pressedAt?: { id: number; value: number }

  private handlePointerCancel(event: PointerEvent): void {
    const { pressedAt } = this
    this.pressedAt = undefined
    if (pressedAt?.id !== event.pointerId || pressedAt.value === this.value) return
    this.value = pressedAt.value
    this.inputSlider.valueAsNumber = pressedAt.value
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  private handleInput(event: Event & { target: HTMLInputElement }): void {
    this.value = event.target.valueAsNumber
    redispatchEvent(this, event)
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.resizeObserver?.observe(this)
  }

  override disconnectedCallback(): void {
    this.resizeObserver?.unobserve(this)
    super.disconnectedCallback()
  }

  private updateColorHandlePosition() {
    if (!this.colorHandleRect) {
      this.colorHandleRect = this.colorHandle.getBoundingClientRect()
    }
    if (!this.inputSliderRect) {
      this.inputSliderRect = this.inputSlider.getBoundingClientRect()
    }
    const handleWidth = this.colorHandleRect.width
    const range = this.max - this.min
    const fraction = range > 0 ? Math.min(1, Math.max(0, (this.value - this.min) / range)) : 0
    let position = (this.inputSliderRect.width - handleWidth) * fraction
    position = Math.max(0, position)
    position = Math.min(position, this.inputSliderRect.width - handleWidth)
    this.colorHandle.style.setProperty('transform', `translate(${position}px, -50%)`)
  }

  protected override updated(_changedProperties: PropertyValueMap<this>): void {
    super.updated(_changedProperties)
    if (_changedProperties.has('value')) {
      this.updateColorHandlePosition()
    }
  }

  override render() {
    const tinyColor = new TinyColor({ h: this.value, s: 1, v: 1, a: 1 })
    return html`
      <div class="c2-color-slider">
        <input
          aria-label=${this.ariaLabel || nothing}
          type="range"
          class="input-slider"
          min=${this.min}
          max=${this.max}
          step="1"
          .value=${String(this.value)}
          @pointerdown=${(event: PointerEvent) => (this.pressedAt = { id: event.pointerId, value: this.value })}
          @pointercancel=${this.handlePointerCancel}
          @input=${this.handleInput}
          @change=${(event: Event) => redispatchEvent(this, event)}
        />
        <div class="gradient">
          <slot></slot>
        </div>
        <div class="color-handle" style="background-color: var(--c2-color-slider__color-handle--background-color, ${tinyColor.toHexString()});"></div>
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-color-slider': ColorSlider
  }
}
