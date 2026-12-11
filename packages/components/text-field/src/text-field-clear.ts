import { CSSResult, html, unsafeCSS } from 'lit'
import { customElement } from '@c2n/core/element-helper.js'
import styles from './text-field-clear.scss?inline'

import { TextField } from './text-field'

/**
 * A `c2-text-field` that always shows a clear button while it has a value. Prefer `c2-text-field` with the
 * `clearable` attribute; this element remains for markup that cannot toggle attributes. Inherits every attribute,
 * slot, event and CSS variable of `c2-text-field`: the button is the same one, so it is there for a value set in
 * markup or from script, hidden while the field is disabled or read-only, and fires `clear`, `input` and `change`.
 *
 * @tag c2-text-field-clear
 *
 * @slot clear-icon - Replaces the default cross icon.
 *
 * @csspart clear-button - The clear button, shown while the field has a value. Hide it with `::part(clear-button) { display: none }`.
 *
 * @cssproperty {pixel} [--c2-text-field-clear__clear-icon--size=24px] - Width and height of the clear button. Unset, `--c2-text-field__clear-icon--size` applies when the app set it.
 * @cssproperty {color} [--c2-text-field-clear__clear-icon--color=rgb(70, 70, 70)] - Colour of the clear button at rest. Unset, `--c2-text-field__clear-icon--color` applies when the app set it. Hover and focus use `--c2-text-field__clear-icon__hover--color` and `--c2-text-field__clear-icon__focus--outline`.
 */
@customElement('c2-text-field-clear')
export class TextFieldClear extends TextField {
  // Its own rules last: they size and colour the inherited clear button.
  static override styles: CSSResult | CSSResult[] = [TextField.styles as CSSResult, unsafeCSS(styles)]

  protected override get offersClear(): boolean {
    return true
  }

  /** @deprecated Use `handleClear`, the handler of the inherited clear button. */
  protected clearHandle = (event?: Event) => this.handleClear(event ?? new Event('click'))

  /**
   * @deprecated Use `renderClearButton()`.
   * @internal
   */
  renderClearIcon() {
    return this.renderClearButton()
  }

  protected override renderDefaultClearIcon() {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"></line>
      <line x1="6" y1="6" x2="18" y2="18"></line>
    </svg>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-text-field-clear': TextFieldClear
  }
}
