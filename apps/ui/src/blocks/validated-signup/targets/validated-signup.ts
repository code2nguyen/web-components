import { LitElement, html, css, nothing, unsafeCSS } from 'lit'
import { keyed } from 'lit/directives/keyed.js'
import '@c2n/components/form'
import '@c2n/components/form-field'
import '@c2n/components/text-field'
import '@c2n/components/password-field'
import '@c2n/components/button'
import '@c2n/components/link-button'
import '@c2n/components/status-panel'
import { defaultLoginUrl, defaultTiming, messages, submitSignup, type Phase, type SignupOptions, type Timing } from '../model'
import styles from '../signup.css?inline'

class ValidatedSignupElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    loginUrl: { attribute: 'login-url' },
    onSignup: { attribute: false },
    phase: { state: true },
    revision: { state: true },
  }

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `

  declare initial: Timing
  declare loginUrl: string
  declare onSignup?: SignupOptions['onSignup']
  declare private phase: Phase
  declare private revision: number
  private pending?: AbortController

  constructor() {
    super()
    this.initial = defaultTiming
    this.loginUrl = defaultLoginUrl
    this.phase = 'idle'
    this.revision = 0
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.pending?.abort()
    if (this.phase === 'pending') this.phase = 'idle'
  }

  reset() {
    this.pending?.abort()
    this.phase = 'idle'
    this.revision++
  }

  private signup(event: Event) {
    this.pending = submitSignup(event, this.onSignup, (phase) => (this.phase = phase))
  }

  override render() {
    const pending = this.phase === 'pending'
    const done = this.phase === 'complete' || this.phase === 'demo'
    return html`
      <section class="validated-signup">
        <div class="signup-layout">
          <div class="signup-brand">
            <div class="signup-wordmark">Wayline</div>
            <p class="signup-tagline">Your tools,<span>in sync.</span></p>
            <p class="signup-copy">Connect your apps and automate the work in between.</p>
          </div>
          <div class="signup-content">
            <h2>Create your account</h2>
            <p class="signup-intro">Set up a workspace for your team.</p>
            ${keyed(
              this.revision,
              html`
                <c2-form necessity="none" error-summary="none" validate-on=${this.initial} ?hidden=${done} @valid-submit=${this.signup}>
                  <form method="post" @submit=${(event: SubmitEvent) => event.preventDefault()}>
                    <c2-form-field label="Full name">
                      <c2-text-field
                        name="fullName"
                        autocomplete="name"
                        required
                        pattern=".*\\S.*"
                        placeholder="Alex Morgan"
                        ?readonly=${pending}
                      ></c2-text-field>
                      <span slot="error">Enter the name your teammates will see.</span>
                    </c2-form-field>
                    <c2-form-field label="Company">
                      <c2-text-field
                        name="company"
                        autocomplete="organization"
                        required
                        pattern=".*\\S.*"
                        placeholder="Northwind"
                        ?readonly=${pending}
                      ></c2-text-field>
                      <span slot="error">Enter your company or team name.</span>
                    </c2-form-field>
                    <c2-form-field class="wide" label="Work email">
                      <c2-text-field
                        name="email"
                        type="email"
                        autocomplete="email"
                        required
                        pattern=".+@.+[.].+"
                        placeholder="alex@northwind.com"
                        ?readonly=${pending}
                      ></c2-text-field>
                      <span slot="error" data-match="valueMissing">Enter your work email to set up your account.</span>
                      <span slot="error">Use a complete email address, like alex@northwind.com.</span>
                    </c2-form-field>
                    <c2-form-field class="wide" label="Password">
                      <c2-password-field
                        name="password"
                        autocomplete="new-password"
                        required
                        minlength="12"
                        requirements="length"
                        requirements-message="Make your password at least 12 characters long."
                        placeholder="Choose a password"
                        ?inert=${pending}
                      ></c2-password-field>
                      <span slot="error" data-match="valueMissing">Create a password for your account.</span>
                      <span slot="error">Make your password at least 12 characters long.</span>
                    </c2-form-field>
                    <c2-button type="submit">Create account<span slot="suffix-icon" aria-hidden="true">→</span></c2-button>
                  </form>
                </c2-form>
              `,
            )}
            <c2-status-panel status="success" media="illustration" ?hidden=${!done} description=${done ? messages[this.phase] : ''}>
              <span slot="title" tabindex="-1">Welcome to Wayline!</span>
              <span slot="media" aria-hidden="true"></span>
              <c2-link-button slot="actions" href=${this.loginUrl}>Log in<span slot="suffix-icon" aria-hidden="true">→</span></c2-link-button>
            </c2-status-panel>
            <p data-signup-status="" role="status" class=${this.phase === 'error' ? 'error' : ''}>${done ? nothing : messages[this.phase] || nothing}</p>
            <p class="signup-login">Already have an account? <c2-link-button href=${this.loginUrl}>Log in</c2-link-button></p>
          </div>
        </div>
      </section>
    `
  }
}

const tag = 'app-validated-signup'
if (!customElements.get(tag)) customElements.define(tag, ValidatedSignupElement)
export const ValidatedSignup = customElements.get(tag) as typeof ValidatedSignupElement
