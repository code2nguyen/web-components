import { html, isServer, unsafeCSS, type PropertyValues } from 'lit'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { ProgressButton } from './progress-button.js'
import styles from './hold-button.scss?inline'

/** Events fired by {@link HoldButton}, keyed for `addEventListener`. */
export interface HoldButtonEventMap {
  'hold-start': CustomEvent<void>
  'hold-cancel': CustomEvent<void>
}

export interface HoldButton {
  addEventListener: TypedAddEventListener<HoldButton, HoldButtonEventMap>
  removeEventListener: TypedRemoveEventListener<HoldButton, HoldButtonEventMap>
}

/** Where a hold comes from: a finger or a key that has to stay down, or one press of an assistive technology, which cannot. */
type HoldSource = 'pointer' | 'key' | 'press'

/**
 * A press made by a screen reader or a voice command, which goes down and up at once: it has no contact area. TalkBack's is
 * that of a mouse without pressure, on Android only: elsewhere a real mouse may report none.
 */
const isVirtual = (event: PointerEvent) =>
  (event.width === 0 && event.height === 0) || (event.pressure === 0 && event.pointerType === 'mouse' && /Android/.test(navigator.userAgent))

/**
 * A button that acts only after it has been held down, for a delete, a payment or a stop that must not happen by a slip. It
 * fills while it is held and drains when it is let go too early. Everything else is
 * `c2-progress-button`: its slots, its variables, `running`, `progress`, `result`, `type="submit"` and `commandfor`, all of which act at the end of the hold, when `click` fires.
 *
 * Hold it with the pointer, or with Space or Enter. A screen reader or a voice command cannot hold: its press fills
 * the button by itself, and a second press, Escape or leaving the button stops it.
 *
 * Say in the label that it is to be held ("Hold to delete").
 *
 * ```html
 * <c2-hold-button duration="1500">Hold to delete</c2-hold-button>
 * ```
 *
 * @tag c2-hold-button
 * @references commandfor *
 *
 * @event {CustomEvent<void>} hold-start - Fired when a hold begins. Does not bubble.
 * @event {CustomEvent<void>} hold-cancel - Fired when it is let go before the end, for a hint such as "Keep holding", or when the button is disabled or removed meanwhile. Does not bubble. A hold that lasts fires `click`.
 *
 * @csspart progress - What fills the button while it is held.
 *
 * @cssproperty {height} [--c2-button__progress--height=100%] - Height of what fills the button, from its lower edge: `3px` for a line.
 * @cssproperty {duration} [--c2-button__hold--drain-duration=200ms] - How long the button takes to drain when it is let go too early.
 */
@customElement('c2-hold-button')
export class HoldButton extends ProgressButton {
  /**
   * Enter in a text field of its form does not press it (`submitImplicitly()` of `@c2n/core`): that would send the form without a hold.
   * @internal
   */
  static implicitActivation = false

  static override styles = [ProgressButton.styles, unsafeCSS(styles)]

  /** How long the button has to be held, in milliseconds. */
  @property({ type: Number }) duration = 1000

  #source?: HoldSource
  #timer?: ReturnType<typeof setTimeout>
  /** The click of a hold that lasted, or of `click()`, is let through. */
  #passes = false
  /** The press under way, or the last one, is of an assistive technology. */
  #virtual = false

  /** A tap before it hydrates would reach the app without a hold. */
  protected override get waitsForHydration(): boolean {
    return true
  }

  /** Acts at once, without a hold: it is the app that asks. */
  override click(): void {
    this.#pass()
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.#cancel()
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed)
    // It was held when it became unavailable: whatever did that wins.
    if (this.#source && (this.disabled || this.running || this.matches(':disabled'))) this.#cancel()
  }

  protected override createRenderRoot() {
    const root = super.createRenderRoot()
    if (isServer) return root
    // On the way down, before the slotted content and the button's own activation.
    const on = <E extends Event>(types: string, listener: (event: E) => void) => {
      for (const type of types.split(' ')) root.addEventListener(type, listener as EventListener, { capture: true })
    }
    on('click', this.#onClick)
    on('pointerdown', this.#onPointerDown)
    on('pointerup pointercancel pointerout', this.#onPointerEnd)
    on('contextmenu', this.#onContextMenu)
    on('keydown keypress keyup', this.#onKey)
    on('focusout', this.#cancel)
    return root
  }

  protected override renderFill() {
    if (this.running) return super.renderFill()
    return html`<span class="fill hold ${this.#source ? 'held' : ''}" part="progress" style="--_duration: ${this.#length}ms"></span>`
  }

  get #length(): number {
    return Number.isFinite(this.duration) ? Math.max(0, this.duration ?? 0) : 1000
  }

  get #available(): boolean {
    return !this.disabled && !this.running && !this.matches(':disabled')
  }

  #start(source: HoldSource): void {
    if (this.#source || !this.#available) return
    this.#source = source
    this.#timer = setTimeout(this.#complete, this.#length)
    this.requestUpdate()
    this.dispatchEvent(new CustomEvent<void>('hold-start'))
  }

  /** Whether there was a hold to end. */
  #end(): boolean {
    if (!this.#source) return false
    clearTimeout(this.#timer)
    this.#source = undefined
    this.requestUpdate()
    return true
  }

  readonly #cancel = (): void => {
    if (this.#end()) this.dispatchEvent(new CustomEvent<void>('hold-cancel'))
  }

  readonly #complete = (): void => {
    this.#end()
    this.#pass()
  }

  #pass(): void {
    this.#passes = true
    try {
      super.click()
    } finally {
      this.#passes = false
    }
  }

  readonly #onClick = (event: MouseEvent): void => {
    if (this.#passes) return
    event.preventDefault()
    event.stopImmediatePropagation()
    // The click that ends a press of the pointer has a count; one of an assistive technology has none, or a virtual pointer.
    if (event.detail !== 0 && !this.#virtual) return
    this.#virtual = false
    if (this.#source) this.#cancel()
    else this.#start('press')
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#virtual = isVirtual(event)
    if (event.button !== 0 || !event.isPrimary || this.#virtual) return
    // A touch stays with the element it started on: let go, it says when the finger slides off the button.
    const pressed = event.composedPath()[0] as Element
    if (pressed.hasPointerCapture(event.pointerId)) pressed.releasePointerCapture(event.pointerId)
    this.#start('pointer')
  }

  readonly #onPointerEnd = (event: PointerEvent): void => {
    if (this.#source !== 'pointer') return
    // From the label to its icon is not away from the button.
    if (event.type === 'pointerout' && event.relatedTarget instanceof Node && this.#holds(event.relatedTarget)) return
    this.#cancel()
  }

  /** A long touch would open the menu over the button. */
  readonly #onContextMenu = (event: Event): void => {
    if (this.#source === 'pointer') event.preventDefault()
  }

  #holds(node: Node): boolean {
    return this.contains(node) || this.renderRoot.contains(node)
  }

  /** The browser clicks on the `keypress` of Enter and the `keyup` of Space: both are cancelled, as the hold does it. */
  readonly #onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && event.type === 'keydown') {
      if (!this.#source) return
      // Not the dialog around the button as well.
      event.preventDefault()
      event.stopPropagation()
      this.#cancel()
      return
    }
    if (event.key !== 'Enter' && event.key !== ' ') return
    if (event.type !== 'keydown') event.preventDefault()
    if (event.type === 'keyup' && this.#source === 'key') this.#cancel()
    if (event.type !== 'keydown' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    if (this.#source === 'press') this.#cancel()
    else this.#start('key')
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-hold-button': HoldButton
  }
}
