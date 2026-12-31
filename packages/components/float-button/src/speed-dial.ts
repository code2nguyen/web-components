import { html, isServer, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { state } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { property, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { FloatButton } from './float-button'
import { FloatButtonAction } from './float-button-action'
import styles from './speed-dial.scss?inline'

export { FloatButtonAction }

/** Where the speed dial's actions fan out from the button. */
export type SpeedDialDirection = 'up' | 'down' | 'left' | 'right'

/** What opens the speed dial. */
export type SpeedDialTrigger = 'click' | 'hover'

/** `detail` of the `action-select` event. */
export interface SpeedDialSelectEventDetail {
  /** The activated action's `value`. */
  value: string
  /** The activated action. */
  action: FloatButtonAction
}

/** Events fired by {@link SpeedDial}, keyed for `addEventListener`. */
export interface SpeedDialEventMap {
  'action-select': CustomEvent<SpeedDialSelectEventDetail>
  toggle: ToggleEvent
}

export interface SpeedDial {
  addEventListener: TypedAddEventListener<SpeedDial, SpeedDialEventMap>
  removeEventListener: TypedRemoveEventListener<SpeedDial, SpeedDialEventMap>
}

/** Arrow keys that move focus away from the button (+1) or back towards it (-1), per direction. */
const ARROW_STEPS: Record<SpeedDialDirection, Record<string, number>> = {
  up: { ArrowUp: 1, ArrowDown: -1 },
  down: { ArrowDown: 1, ArrowUp: -1 },
  left: { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 1, ArrowUp: -1 },
  right: { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 },
}

/** How long the pointer may leave a `trigger="hover"` dial before it closes. */
const HOVER_CLOSE_DELAY = 200

/**
 * How long after a touch "mouse" pointer events are taken to be emulated. iOS Safari follows a tap with a mouse
 * `pointerenter` and `pointerleave` on the tapped element, which would otherwise open a hover dial and close it again.
 */
const EMULATED_MOUSE_WINDOW = 1000

let lastTouch = -Infinity
if (!isServer) {
  const onTouch = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') lastTouch = event.timeStamp
  }
  document.addEventListener('pointerdown', onTouch, { capture: true, passive: true })
  document.addEventListener('pointerup', onTouch, { capture: true, passive: true })
}

/** A pointer event from a real mouse, not one emulated after a touch. */
const isMouse = (event: PointerEvent) => event.pointerType === 'mouse' && event.timeStamp - lastTouch > EMULATED_MOUSE_WINDOW

/**
 * A `c2-float-button` that opens a short menu of related actions: they fan out from the button in `direction`, and its
 * plus turns into a cross. Put a `c2-float-button-action` in it for each one, and listen for `action-select`.
 *
 * It follows the menu-button pattern: Enter, Space or an arrow key opens the dial and focuses the first action, the
 * arrow keys move between actions, Escape closes it and returns focus, and Tab or a click outside closes it. Without
 * actions it is a plain button. Its place, its label and the look of the button are those of `c2-float-button`, with
 * the same `--c2-float-button__*` variables.
 *
 * ```html
 * <c2-speed-dial label="Create">
 *   <c2-float-button-action label="Upload file" value="upload"></c2-float-button-action>
 *   <c2-float-button-action label="New note" value="note"></c2-float-button-action>
 * </c2-speed-dial>
 * ```
 *
 * @tag c2-speed-dial
 *
 * @slot - The `c2-float-button-action` elements, nearest the button first.
 * @slot icon - The button's icon. Defaults to a plus that turns into a cross while the dial is open.
 * @slot open-icon - Replaces the icon while the dial is open.
 *
 * @slotcomponent c2-float-button-action
 * @accepts default c2-float-button-action
 *
 * @csspart actions - The menu that holds the actions.
 *
 * @event {CustomEvent<SpeedDialSelectEventDetail>} action-select - An action was activated by a click, Enter or Space: `detail.value` and `detail.action`. Cancelable: `preventDefault()` keeps the dial open.
 * @event {ToggleEvent} toggle - The speed dial opened or closed; `newState` is `open` or `closed`.
 *
 * @cssproperty {color} [--c2-float-button__button__open--background-color=#0154b8]
 * @cssproperty {transform} [--c2-float-button__icon__open--transform=rotate(45deg)] - The icon's turn while open; `none` to keep it still.
 * @cssproperty {pixel} [--c2-float-button__actions--gap=12px] - Space between actions.
 * @cssproperty {pixel} [--c2-float-button__actions--offset=16px] - Space between the button and the nearest action.
 * @cssproperty {time} [--c2-float-button__actions--transition-duration=200ms]
 * @cssproperty {time} [--c2-float-button__actions--stagger=30ms] - Delay added per action as the dial opens.
 */
@customElement('c2-speed-dial')
export class SpeedDial extends FloatButton {
  static override styles = [FloatButton.styles, unsafeCSS(styles)]

  /** Whether the speed dial is expanded. Has no effect without actions. */
  @property({ type: Boolean, reflect: true }) open = false

  /** Where the actions fan out from the button. */
  @property() direction: SpeedDialDirection = 'up'

  /** `hover` also opens the dial while a mouse pointer is over it; a click or the keyboard still toggle it. */
  @property() trigger: SpeedDialTrigger = 'click'

  @state() private hasActions = false
  @state() private hasOpenIcon = false

  private hoverTimer: ReturnType<typeof setTimeout> | undefined
  /** The dial was opened by the mouse entering it, so the click that usually follows must not close it again. */
  private openedByHover = false
  /** The actions as last read, kept current by {@link refreshActions}. */
  private actionList: FloatButtonAction[] = []
  // Actions may be added inside a wrapper element, which fires no slotchange.
  private readonly observer = isServer ? undefined : new MutationObserver(() => this.refreshActions())

  /**
   * The actions in DOM order, nearest the button first. They may sit in a framework's wrapper element (an Astro
   * island, a `display: contents` component root), so any descendant counts unless a nested speed dial owns it.
   */
  get actions(): FloatButtonAction[] {
    return [...this.querySelectorAll('c2-float-button-action')].filter((action) => action.closest('c2-speed-dial') === this) as FloatButtonAction[]
  }

  constructor() {
    super()
    // A server-rendered shadow root has its slots filled before hydration, so no slotchange follows: read them after
    // the first update (a client render too, as before).
    new SlotReplayController(this, () => this.refreshActions(), { always: true, immediate: true })
    if (!isServer) {
      this.addEventListener('focusout', this.onFocusOut)
      this.addEventListener('pointerenter', this.onPointerEnter)
      this.addEventListener('pointerleave', this.onPointerLeave)
    }
  }

  override connectedCallback() {
    super.connectedCallback()
    this.observer?.observe(this, { childList: true, subtree: true })
    // A dial moved while open still closes on an outside click.
    if (this.open) document.addEventListener('pointerdown', this.onDocumentPointerDown, true)
    if (this.hasUpdated) this.refreshActions()
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.observer?.disconnect()
    document.removeEventListener('pointerdown', this.onDocumentPointerDown, true)
    clearTimeout(this.hoverTimer)
  }

  /** Opens the speed dial. */
  show(): void {
    if (this.hasActions && !this.disabled) this.open = true
  }

  /** Closes the speed dial. */
  close(): void {
    if (this.open && this.matches(':focus-within')) this.button.focus()
    this.open = false
    this.openedByHover = false
  }

  /** Toggles visibility, or forces the requested open state. */
  toggle(force?: boolean): void {
    if (force === this.open) return
    if (this.open) this.close()
    else this.show()
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    if (this.disabled && this.open) this.open = false
    if (changed.has('open') && this.open && !this.hasActions && this.hasUpdated) this.open = false
  }

  protected override updated(changed: PropertyValues<this>) {
    // The menu-button states go on the button the base renders, which has no binding for them.
    this.button.ariaHasPopup = this.hasActions ? 'menu' : null
    this.button.ariaExpanded = this.hasActions ? String(this.open) : null
    if (this.hasActions) this.button.setAttribute('aria-controls', 'actions')
    else this.button.removeAttribute('aria-controls')
    if (!changed.has('open')) return
    const previous = changed.get('open')
    if (this.open) document.addEventListener('pointerdown', this.onDocumentPointerDown, true)
    else document.removeEventListener('pointerdown', this.onDocumentPointerDown, true)
    // The first render is not a change.
    if (previous === undefined || previous === this.open) return
    const states = { oldState: this.open ? 'closed' : 'open', newState: this.open ? 'open' : 'closed' }
    // Safari before 17 has no ToggleEvent constructor: hand listeners the same two fields on a plain event.
    this.dispatchEvent(typeof ToggleEvent === 'function' ? new ToggleEvent('toggle', states) : Object.assign(new Event('toggle'), states))
  }

  override render(): TemplateResult {
    const vertical = this.direction === 'up' || this.direction === 'down'
    const classes = {
      dial: true,
      [`direction-${this.direction}`]: true,
      open: this.open,
      'has-actions': this.hasActions,
      'has-open-icon': this.hasOpenIcon,
    }
    return html`
      <div class=${classMap(classes)}>
        <div
          class="actions"
          id="actions"
          part="actions"
          role="menu"
          aria-label=${this.accessibleName}
          aria-orientation=${vertical ? 'vertical' : 'horizontal'}
          ?inert=${!this.open}
          @click=${this.onActionClick}
          @keydown=${this.onActionKeyDown}
        >
          <slot @slotchange=${this.refreshActions}></slot>
        </div>
        <div class="trigger" @click=${this.onButtonClick} @keydown=${this.onButtonKeyDown}>${super.render()}</div>
      </div>
    `
  }

  protected override renderIcon(): TemplateResult {
    return html`${super.renderIcon()}<span class="open-icon"><slot name="open-icon" @slotchange=${this.refreshActions}></slot></span>`
  }

  private refreshActions() {
    const actions = this.actions
    this.actionList = actions
    this.hasActions = actions.length > 0
    this.hasOpenIcon = this.querySelector(':scope > [slot="open-icon"]') !== null
    actions.forEach((action, index) => {
      // Like a menu's rows, actions are reached with the arrow keys only, so Tab leaves the dial.
      if (action.getAttribute('tabindex') !== '-1') action.tabIndex = -1
      action.setDialIndex(index)
    })
    if (!this.hasActions) this.open = false
  }

  private onButtonClick(event: MouseEvent) {
    if (!this.hasActions) return
    // The mouse that just opened a hover dial clicks it next, as on any button: keep it open.
    if (this.openedByHover && event.detail > 0) {
      this.openedByHover = false
      return
    }
    this.toggle()
    // A click from Enter or Space has no pointer position: move into the dial like a menu button.
    if (this.open && event.detail === 0) void this.focusAction(0)
  }

  private onButtonKeyDown(event: KeyboardEvent) {
    if (!this.hasActions) return
    if (event.key === 'Escape' && this.open) {
      event.preventDefault()
      this.close()
      return
    }
    const step = ARROW_STEPS[this.direction]?.[event.key]
    if (step !== undefined) {
      event.preventDefault()
      this.show()
      void this.focusAction(step === 1 ? 0 : this.enabledActions().length - 1)
    }
  }

  private onActionKeyDown(event: KeyboardEvent) {
    const action = this.actionFrom(event)
    if (!action) return
    const enabled = this.enabledActions()
    const index = enabled.indexOf(action)
    const step = ARROW_STEPS[this.direction]?.[event.key]
    if (step !== undefined) {
      event.preventDefault()
      const next = index + step
      if (next < 0) this.button.focus()
      else void this.focusAction(Math.min(next, enabled.length - 1))
      return
    }
    switch (event.key) {
      case 'Home':
        event.preventDefault()
        void this.focusAction(0)
        break
      case 'End':
        event.preventDefault()
        void this.focusAction(enabled.length - 1)
        break
      case 'Escape':
        event.preventDefault()
        this.close()
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        this.select(action)
        break
    }
  }

  private onActionClick(event: MouseEvent) {
    const action = this.actionFrom(event)
    if (action) this.select(action)
  }

  private select(action: FloatButtonAction) {
    if (action.disabled) return
    const selected = new CustomEvent<SpeedDialSelectEventDetail>('action-select', {
      detail: { value: action.value, action },
      bubbles: true,
      composed: true,
      cancelable: true,
    })
    if (!this.dispatchEvent(selected)) return
    this.close()
  }

  private actionFrom(event: Event): FloatButtonAction | undefined {
    return event.composedPath().find((node): node is FloatButtonAction => node instanceof FloatButtonAction && node.closest('c2-speed-dial') === this)
  }

  private enabledActions() {
    return this.actionList.filter((action) => !action.disabled)
  }

  private async focusAction(index: number) {
    // Wait for the dial to become visible: a hidden element cannot take focus.
    await this.updateComplete
    this.enabledActions()[index]?.focus()
  }

  private readonly onFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null
    // Focus leaving the window (another app, a notification) is not focus leaving the dial.
    if (!next && !document.hasFocus()) return
    if (this.open && (!next || (next !== this && !this.contains(next) && !this.shadowRoot?.contains(next)))) this.close()
  }

  private readonly onDocumentPointerDown = (event: PointerEvent) => {
    if (!event.composedPath().includes(this)) this.close()
  }

  private readonly onPointerEnter = (event: PointerEvent) => {
    if (this.trigger !== 'hover' || !isMouse(event)) return
    clearTimeout(this.hoverTimer)
    if (!this.open) {
      this.show()
      this.openedByHover = this.open
    }
  }

  private readonly onPointerLeave = (event: PointerEvent) => {
    if (this.trigger !== 'hover' || !isMouse(event)) return
    clearTimeout(this.hoverTimer)
    this.hoverTimer = setTimeout(() => this.close(), HOVER_CLOSE_DELAY)
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-speed-dial': SpeedDial
  }
}
