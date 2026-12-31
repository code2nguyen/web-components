import { LitElement, html, nothing, unsafeCSS, type CSSResultGroup, type TemplateResult } from 'lit'
import { query } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { floatButtonMessages } from './messages'
import styles from './float-button.scss?inline'

/**
 * A raised button pinned to a corner of the viewport for the screen's main action ("Compose", "New task"). It is a
 * plain button and fires the native `click`. For a button that opens a few related actions, use `c2-speed-dial`.
 *
 * The button is `position: fixed` 24px from the bottom-right corner by default; set `--c2-float-button--position`
 * and `--c2-float-button--inset` to place it elsewhere or in the flow. Show its `label` next to the icon (an
 * "extended" button) with `--c2-float-button__label--display: inline`.
 *
 * @tag c2-float-button
 *
 * @slot icon - The button's icon. Defaults to a plus.
 *
 * @csspart button - The native button.
 * @csspart label - The visible label of an extended button.
 * @csspart icon - The box of the `icon` slot (the plus by default). Hide it with `::part(icon) { display: none }` on an extended button, which then shows its label alone.
 *
 * @cssproperty {position} [--c2-float-button--position=fixed] - `absolute` to pin the button inside a positioned container, `static` to keep it in the flow.
 * @cssproperty {inset} [--c2-float-button--inset=auto 24px 24px auto] - Distance from the edges of the viewport (or container); top right bottom left.
 * @cssproperty {number} [--c2-float-button--z-index=100]
 * @cssproperty {pixel} [--c2-float-button__button--size=56px] - Height, and minimum width, of the button.
 * @cssproperty {padding} [--c2-float-button__button--padding-inline=16px] - Side padding; with the 24px icon it makes a 56px circle.
 * @cssproperty {pixel} [--c2-float-button__button--gap=8px] - Space between the icon and the visible label.
 * @cssproperty {border-radius} [--c2-float-button__button--border-radius=999px]
 * @cssproperty {border} [--c2-float-button__button--border=none]
 * @cssproperty {color} [--c2-float-button__button--background-color=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-float-button__button__hover--background-color=#0154b8]
 * @cssproperty {color} [--c2-float-button__button--color=#ffffff] - Icon and label colour.
 * @cssproperty {shadow} [--c2-float-button__button--box-shadow=0 6px 16px rgba(24, 24, 27, 0.2), 0 2px 4px rgba(24, 24, 27, 0.12)]
 * @cssproperty {shadow} [--c2-float-button__button__hover--box-shadow=0 10px 24px rgba(24, 24, 27, 0.24), 0 3px 6px rgba(24, 24, 27, 0.14)]
 * @cssproperty {outline} [--c2-float-button__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-float-button__focus--outline-offset=3px]
 * @cssproperty {opacity} [--c2-float-button__disabled--opacity=0.38]
 * @cssproperty {pixel} [--c2-float-button__icon--size=24px] - Width and height of the icon, also given to a slotted c2 icon.
 * @cssproperty {display} [--c2-float-button__label--display=none] - `inline` shows `label` next to the icon (an extended button).
 * @cssproperty {font-size} [--c2-float-button__label--font-size=14px]
 * @cssproperty {font-weight} [--c2-float-button__label--font-weight=600]
 */
@customElement('c2-float-button')
export class FloatButton extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  static override shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true }

  /** Accessible name of the button, also the visible text of an extended button. Defaults to "Actions". */
  @property() label = ''

  /** Disables the button. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** @internal */
  @query('.button') protected button!: HTMLButtonElement

  private readonly msg = new LocalizeController(this, floatButtonMessages)

  /** Accessible name: `label`, or its message. @internal */
  protected get accessibleName(): string {
    return this.label || this.msg.t('actions')
  }

  override render(): TemplateResult {
    return html`
      <div class="root">
        <button class="button" part="button" type="button" ?disabled=${this.disabled} aria-label=${this.accessibleName}>
          <span class="icons" part="icon">${this.renderIcon()}</span>
          ${this.label ? html`<span class="label" part="label" aria-hidden="true">${this.label}</span>` : nothing}
        </button>
      </div>
    `
  }

  /** What the icon box holds. @internal */
  protected renderIcon(): TemplateResult {
    return html`<span class="icon">
      <slot name="icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </slot>
    </span>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-float-button': FloatButton
  }
}
