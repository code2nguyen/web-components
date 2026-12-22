import { LitElement, html, nothing, unsafeCSS, isServer, type PropertyValues } from 'lit'
import { query } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { SlotPresenceController, lockPageScroll, redispatchEvent } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { modalMessages } from './messages'
import styles from './modal.scss?inline'

/** Events fired by {@link Modal}, keyed for `addEventListener`. */
export interface ModalEventMap {
  toggle: ToggleEvent
  open: Event
  close: CustomEvent<{ returnValue: string }>
  cancel: Event
}

export interface Modal {
  addEventListener: TypedAddEventListener<Modal, ModalEventMap>
  removeEventListener: TypedRemoveEventListener<Modal, ModalEventMap>
}

/**
 * Modal dialog built on the native `<dialog>` element: focus is trapped and restored, Escape closes, the page behind
 * is inert and covered by a backdrop. Open it with the `open` attribute or `show()`, close it with `close(returnValue)`,
 * the built-in close button, a click on the backdrop or Escape (each can be turned off). Content is split into a
 * `title` slot, the body (default slot) and a `footer` slot for actions; the body scrolls when the content is taller
 * than `--c2-modal--max-height`. While a modal is open the page does not scroll (`no-scroll-lock` opts out).
 *
 * @tag c2-modal
 *
 * @slot - Body content.
 * @slot title - Heading shown in the header; the dialog is labelled by it.
 * @slot footer - Actions row (a flex row, see the `footer--*` tokens).
 * @slot close-icon - Replaces the default × icon of the close button.
 * @csspart panel - Dialog panel containing the header, body, and conditional footer regions.
 * @csspart header - Header region containing the title slot and close button.
 * @csspart title - Component-owned title region wrapping the `title` slot.
 * @csspart close-button - Close button containing the `close-icon` slot or its fallback icon.
 * @csspart body - Component-owned body region wrapping the default slot.
 * @csspart footer - Conditional footer region wrapping the `footer` slot.
 *
 * @event {ToggleEvent} toggle - Fired after opening or closing. `newState` is `open` or `closed`.
 * @event {Event} open - Fired after the dialog has been shown.
 * @event {CustomEvent<{ returnValue: string }>} close - Fired after the dialog has closed; `detail.returnValue` is what `close()` received (`''` for Escape / backdrop / the × button).
 * @event {Event} cancel - Native, cancelable: fired on Escape before closing.
 *
 * @cssproperty {pixel} [--c2-modal--width=min(480px, calc(100vw - 32px))]
 * @cssproperty {pixel} [--c2-modal--max-height=calc(100vh - 64px)]
 * @cssproperty {margin} [--c2-modal--margin-top=auto] - `auto` centres vertically; a length pins the dialog to the top.
 * @cssproperty {margin} [--c2-modal--margin-bottom=auto]
 * @cssproperty {background} [--c2-modal--background=#ffffff]
 * @cssproperty {color} [--c2-modal--color=#18181b]
 * @cssproperty {border} [--c2-modal--border=none]
 * @cssproperty {border-radius} [--c2-modal--border-top-left-radius=14px]
 * @cssproperty {border-radius} [--c2-modal--border-top-right-radius=14px]
 * @cssproperty {border-radius} [--c2-modal--border-bottom-left-radius=14px]
 * @cssproperty {border-radius} [--c2-modal--border-bottom-right-radius=14px]
 * @cssproperty {box-shadow} [--c2-modal--box-shadow=0 24px 60px rgba(0, 0, 0, 0.25)]
 * @cssproperty {time} [--c2-modal--transition-duration=200ms] - Open/close animation; `0ms` disables it.
 * @cssproperty {transform} [--c2-modal--enter-transform=translateY(12px) scale(0.98)] - Where the dialog animates from and to.
 *
 * @cssproperty {padding} [--c2-modal__header--padding-top=20px]
 * @cssproperty {padding} [--c2-modal__header--padding-right=20px]
 * @cssproperty {padding} [--c2-modal__header--padding-bottom=0px]
 * @cssproperty {padding} [--c2-modal__header--padding-left=24px]
 * @cssproperty {font-size} [--c2-modal__header--font-size=17px]
 * @cssproperty {font-weight} [--c2-modal__header--font-weight=600]
 * @cssproperty {line-height} [--c2-modal__header--line-height=1.35]
 * @cssproperty {border} --c2-modal__header--border-bottom - Divider under the header; raise `header--padding-bottom` with it.
 *
 * @cssproperty {padding} [--c2-modal__body--padding-top=12px]
 * @cssproperty {padding} [--c2-modal__body--padding-right=24px]
 * @cssproperty {padding} [--c2-modal__body--padding-bottom=20px]
 * @cssproperty {padding} [--c2-modal__body--padding-left=24px]
 * @cssproperty {font-size} [--c2-modal__body--font-size=14px]
 * @cssproperty {line-height} [--c2-modal__body--line-height=1.6]
 * @cssproperty {color} --c2-modal__body--color - Defaults to the dialog colour.
 *
 * @cssproperty {padding} [--c2-modal__footer--padding-top=0px]
 * @cssproperty {padding} [--c2-modal__footer--padding-right=24px]
 * @cssproperty {padding} [--c2-modal__footer--padding-bottom=20px]
 * @cssproperty {padding} [--c2-modal__footer--padding-left=24px]
 * @cssproperty {pixel} [--c2-modal__footer--gap=8px]
 * @cssproperty {justify-content} [--c2-modal__footer--justify-content=flex-end]
 * @cssproperty {border} --c2-modal__footer--border-top - Divider above the footer; raise `footer--padding-top` with it.
 *
 * @cssproperty {pixel} [--c2-modal__close--size=32px] - Width and height of the close button.
 * @cssproperty {pixel} [--c2-modal__close--icon-size=18px] - Width and height of the close button's icon.
 * @cssproperty {border-radius} [--c2-modal__close--border-radius=8px]
 * @cssproperty {color} [--c2-modal__close--color=#71717a]
 * @cssproperty {background} [--c2-modal__close__hover--background=#f4f4f5]
 * @cssproperty {color} [--c2-modal__close__hover--color=#18181b]
 * @cssproperty {outline} [--c2-modal__close__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 *
 * @cssproperty {background} [--c2-modal__backdrop--background=rgba(9, 9, 11, 0.45)]
 * @cssproperty {backdrop-filter} --c2-modal__backdrop--backdrop-filter - e.g. `blur(4px)`.
 */
@customElement('c2-modal')
export class Modal extends LitElement {
  static override styles = unsafeCSS(styles)

  /** The close button's label, in the nearest `lang`. */
  private readonly msg = new LocalizeController(this, modalMessages)

  /** Open state. Setting it shows or closes the dialog. */
  @property({ type: Boolean, reflect: true }) open = false

  /** Accessible name when there is no `title` slot. */
  @property() label: string | undefined = undefined

  /** Keep the dialog open when the backdrop is clicked. */
  @property({ type: Boolean, attribute: 'no-backdrop-close' }) noBackdropClose = false

  /** Keeps the dialog open when Escape is pressed. */
  @property({ type: Boolean, attribute: 'no-escape' }) noEscape = false

  /** Hide the built-in × button. */
  @property({ type: Boolean, reflect: true, attribute: 'hide-close' }) hideClose = false

  /**
   * Announce the dialog as an `alertdialog` described by its body: for a short message that interrupts the user and
   * needs an answer, such as a confirmation.
   */
  @property({ type: Boolean }) alert = false

  /** Leave the page scrollable while the dialog is open. */
  @property({ type: Boolean, attribute: 'no-scroll-lock' }) noScrollLock = false

  /** Value passed to the last `close()` call, mirrors `HTMLDialogElement.returnValue`. */
  returnValue = ''

  private readonly slotPresence = new SlotPresenceController(this, ['title', 'footer'])

  @query('dialog') private dialog!: HTMLDialogElement

  private releaseScroll: (() => void) | undefined

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.unlockScroll()
  }

  /** Opens the dialog (modal). */
  show(): void {
    this.open = true
  }

  /** Closes the dialog with an optional `returnValue`. */
  close(returnValue: string = ''): void {
    this.returnValue = returnValue
    if (this.dialog?.open) this.dialog.close(returnValue)
    else this.open = false
  }

  /** Toggles visibility, or forces the requested open state. */
  toggle(force?: boolean): void {
    if (force === this.open) return
    if (this.open) this.close()
    else this.show()
  }

  private lockScroll() {
    if (this.noScrollLock || this.releaseScroll || isServer) return
    this.releaseScroll = lockPageScroll()
  }

  private unlockScroll() {
    this.releaseScroll?.()
    this.releaseScroll = undefined
  }

  private handleDialogClose = (event: Event) => {
    // A nested overlay's `close` is composed, so it reaches this listener through the slot; only our own dialog counts.
    if (event.target !== this.dialog) return
    this.returnValue = this.dialog.returnValue
    this.unlockScroll()
    this.open = false
    this.dispatchEvent(new CustomEvent('close', { detail: { returnValue: this.returnValue }, bubbles: true, composed: true }))
    this.dispatchEvent(new ToggleEvent('toggle', { oldState: 'open', newState: 'closed' }))
  }

  private handleDialogCancel = (event: Event) => {
    if (event.target !== this.dialog) return
    if (this.noEscape) {
      event.preventDefault()
      return
    }
    if (!redispatchEvent(this, event)) event.preventDefault()
  }

  private handleDialogClick = (event: MouseEvent) => {
    // Clicks on the ::backdrop are delivered to the <dialog> itself; anything inside targets the panel or its children.
    if (event.target === this.dialog && !this.noBackdropClose) this.close()
  }

  private handleSlotChange(event: Event) {
    this.slotPresence.handleSlotChange(event)
  }

  override updated(changed: PropertyValues<this>) {
    if (changed.has('open') && !isServer && this.dialog) {
      if (this.open && !this.dialog.open) {
        // A dismissal (Escape, backdrop, ×) leaves `returnValue` untouched: clear the last answer so it reports ''.
        this.returnValue = ''
        this.dialog.returnValue = ''
        this.dialog.showModal()
        if (!this.dialog.open) {
          this.open = false
          this.dispatchEvent(new CustomEvent('close', { detail: { returnValue: '' }, bubbles: true, composed: true }))
          return
        }
        this.lockScroll()
        this.dispatchEvent(new ToggleEvent('toggle', { oldState: 'closed', newState: 'open' }))
        this.dispatchEvent(new Event('open', { bubbles: true, composed: true }))
      } else if (!this.open && this.dialog.open) {
        this.dialog.close(this.returnValue)
      }
    }
  }

  override render() {
    const hasTitle = this.slotPresence.has('title')
    const hasFooter = this.slotPresence.has('footer')
    return html`
      <dialog
        class="c2-modal"
        role=${this.alert ? 'alertdialog' : nothing}
        aria-describedby=${this.alert ? 'body' : nothing}
        aria-labelledby=${hasTitle ? 'title' : nothing}
        aria-label=${!hasTitle && this.label ? this.label : nothing}
        @close=${this.handleDialogClose}
        closedby=${this.noEscape ? 'none' : nothing}
        @cancel=${this.handleDialogCancel}
        @click=${this.handleDialogClick}
      >
        <div part="panel" class=${classMap({ 'c2-modal__panel': true, 'has-title': hasTitle, 'has-footer': hasFooter })}>
          <header part="header" class="c2-modal__header" ?hidden=${!hasTitle && this.hideClose}>
            <div part="title" class="c2-modal__title" id="title"><slot name="title" @slotchange=${this.handleSlotChange}></slot></div>
            ${
              this.hideClose
                ? nothing
                : html`<button part="close-button" class="c2-modal__close" type="button" aria-label=${this.msg.t('close')} @click=${() => this.close()}>
                    <slot name="close-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 6 6 18M6 6l12 12"></path>
                      </svg>
                    </slot>
                  </button>`
            }
          </header>
          <div part="body" class="c2-modal__body" id="body"><slot></slot></div>
          <footer part="footer" class="c2-modal__footer" ?hidden=${!hasFooter}><slot name="footer" @slotchange=${this.handleSlotChange}></slot></footer>
        </div>
      </dialog>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-modal': Modal
  }
}
