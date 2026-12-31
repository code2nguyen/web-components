import { html, nothing, svg, unsafeCSS, type TemplateResult } from 'lit'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { Button } from './button.js'
import styles from './progress-button.scss?inline'

/**
 * A `c2-button` that shows how far its action is and how it ended: a ring or a bar that fills while it is `running`, then a
 * check or an exclamation mark in place of its icon. Everything else is `c2-button`: its slots, variables, forms and commands.
 *
 * ```html
 * <c2-progress-button running progress="40">Uploading 40%</c2-progress-button>
 * <c2-progress-button result="error">Try again</c2-progress-button>
 * ```
 *
 * @tag c2-progress-button
 * @references commandfor *
 *
 * @slot success-icon - Icon shown in place of the prefix icon while `result` is `success`. Defaults to a check.
 * @slot error-icon - Icon shown in place of the prefix icon while `result` is `error`. Defaults to an exclamation mark in a circle.
 *
 * @csspart running-icon - Wrapper containing the `running-icon` slot while `running` is set: the spinner, or the ring that fills to `progress`.
 * @csspart result-icon - Wrapper containing the `success-icon` or `error-icon` slot while `result` is set.
 * @csspart progress - The bar that fills the button to `progress` while it is running.
 *
 * @cssproperty {height} [--c2-button__progress--height=0px] - Height of the bar that fills the button from its start to `progress`, at its lower edge: `3px` for a line, `100%` for the whole button. The ring in the running icon shows the progress without it.
 * @cssproperty {color} [--c2-button__progress--background-color=oklch(from currentcolor clamp(0, (0.6 - l) * 100, 1) 0 0 / 0.2)] - Colour of that bar: by default a shade darker than the button under a light label, lighter under a dark one. Set it on a button without a background.
 * @cssproperty {color} --c2-button__container__success--background-color - Background while `result` is `success`. The resting one unless set.
 * @cssproperty {color} --c2-button__container__success--color
 * @cssproperty {border} --c2-button__container__success--border
 * @cssproperty {color} --c2-button__container__error--background-color - Background while `result` is `error`. The resting one unless set.
 * @cssproperty {color} --c2-button__container__error--color
 * @cssproperty {border} --c2-button__container__error--border
 */
@customElement('c2-progress-button')
export class ProgressButton extends Button {
  static override styles = [Button.styles, unsafeCSS(styles)]

  /**
   * How far the running action is, from 0 to 100: a ring that fills takes the place of the spinner, and
   * `--c2-button__progress--height` adds a bar. Shown only while `running`, and the button is then not dimmed. A screen reader
   * reads the label, so write the progress there too when it matters ("Uploading 40%").
   */
  @property({ type: Number }) progress?: number

  /**
   * How the action ended: `success` puts a check in place of the prefix icon and `error` an exclamation mark. The button can be
   * pressed again meanwhile, to retry. It stays until the app clears it, and is not shown while `running`. Say the outcome in
   * the label too ("Saved", "Try again"): the icon has no text.
   */
  @property({ reflect: true }) result: '' | 'success' | 'error' = ''

  /** What fills the button behind its label. */
  protected renderFill(): TemplateResult | typeof nothing {
    const share = this.share
    return share === undefined ? nothing : html`<span class="fill" part="progress" style="transform: scaleX(${share})"></span>`
  }

  /** The progress as a share of 1, while there is one to show. */
  private get share(): number | undefined {
    // An attribute that is removed reads as `null`.
    if (!this.running || this.progress == null || Number.isNaN(this.progress)) return undefined
    return Math.min(1, Math.max(0, this.progress / 100))
  }

  protected override renderLead(): TemplateResult {
    return html`${this.renderFill()}${this.renderState()}`
  }

  private renderState(): TemplateResult {
    const share = this.share
    if (this.running && share !== undefined) {
      return html`<span class="running-icon determinate" part="running-icon">
        <slot name="running-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true" focusable="false">
            <circle class="track" cx="12" cy="12" r="9"></circle>
            <circle class="arc" cx="12" cy="12" r="9" pathLength="100" stroke-dasharray="100" stroke-dashoffset=${100 - share * 100}></circle>
          </svg>
        </slot>
      </span>`
    }
    if (this.running || (this.result !== 'success' && this.result !== 'error')) return super.renderLead()
    return html`<span class="result-icon" part="result-icon">
      <slot name="${this.result}-icon" class="icon">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          ${this.result === 'success' ? svg`<path d="M5 12.5l4.5 4.5L19 7.5"></path>` : svg`<circle cx="12" cy="12" r="9"></circle><path d="M12 7.5v5M12 16.25v.01"></path>`}
        </svg>
      </slot>
    </span>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-progress-button': ProgressButton
  }
}
