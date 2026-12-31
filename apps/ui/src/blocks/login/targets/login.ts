import { LitElement, html, css, nothing, unsafeCSS, isServer } from 'lit'
import { keyed } from 'lit/directives/keyed.js'
import '@c2n/components/form'
import '@c2n/components/form-field'
import '@c2n/components/text-field'
import '@c2n/components/password-field'
import '@c2n/components/password-field/new-password-field'
import '@c2n/components/otp-input'
import '@c2n/components/button'
import '@c2n/components/link-button'
import '@c2n/components/status-panel'
import {
  chooseAction,
  defaultSignupUrl,
  defaultWays,
  doneTitles,
  firstView,
  hasForm,
  introOf,
  offered,
  otherActions,
  startLogin,
  submitLogin,
  views,
  type Action,
  type LoginOptions,
  type LoginState,
} from '../model'
import styles from '../login.css?inline'

class LoginElement extends LitElement {
  static override properties = {
    initial: {},
    ways: { attribute: false },
    signupUrl: { attribute: 'signup-url' },
    onLogin: { attribute: false },
    onSendCode: { attribute: false },
    onVerifyCode: { attribute: false },
    onPasskey: { attribute: false },
    onRequestReset: { attribute: false },
    onResetPassword: { attribute: false },
    state: { state: true },
  }

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `

  declare initial: LoginOptions['initial']
  declare ways: NonNullable<LoginOptions['ways']>
  declare signupUrl: string
  declare onLogin: LoginOptions['onLogin']
  declare onSendCode: LoginOptions['onSendCode']
  declare onVerifyCode: LoginOptions['onVerifyCode']
  declare onPasskey: LoginOptions['onPasskey']
  declare onRequestReset: LoginOptions['onRequestReset']
  declare onResetPassword: LoginOptions['onResetPassword']
  declare private state: LoginState
  private pending?: AbortController
  // The state before the visitor did anything, and how often the form was started again.
  private untouched?: LoginState
  private revision = 0
  // The server cannot know what the page will connect, so it draws nothing rather than the demo. The first render in the
  // browser has to match that.
  private hydrating = isServer || Boolean(this.shadowRoot)

  constructor() {
    super()
    this.ways = defaultWays
    this.signupUrl = defaultSignupUrl
    this.state = this.untouched = startLogin({})
  }

  // The functions arrive after the element exists, and they decide which view comes first.
  protected override willUpdate() {
    if (this.state !== this.untouched) return
    const start = startLogin(this)
    if (start.view !== this.state.view) this.state = this.untouched = start
  }

  protected override firstUpdated() {
    if (!this.hydrating) return
    void this.updateComplete.then(() => {
      this.hydrating = false
      this.requestUpdate()
    })
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.pending?.abort()
    if (this.state.pending || this.state.again) this.state = { ...this.state, pending: '', again: false, message: '' }
  }

  reset() {
    this.pending?.abort()
    this.revision++
    this.state = this.untouched = startLogin(this)
  }

  private readonly show = (state: LoginState) => (this.state = state)

  private submit(event: Event) {
    this.pending?.abort()
    this.pending = submitLogin(event, this.state, this, this.show)
  }

  private choose(event: Event, does: Action) {
    this.pending?.abort()
    this.pending = chooseAction(event, does, this.state, this, this.show)
  }

  private renderFields() {
    const { view, email, pending } = this.state
    const busy = pending === 'submit'
    if (view === 'verify') {
      return html`
        <c2-form-field label="6-digit code">
          <c2-otp-input name="code" length="6" required ?readonly=${busy}></c2-otp-input>
          <span slot="error">Enter the 6 digits from your email.</span>
        </c2-form-field>
      `
    }
    if (view === 'new-password') {
      return html`
        <c2-form-field label="New password" hint="At least 12 characters.">
          <c2-new-password-field name="password" required minlength="12" ?inert=${busy}></c2-new-password-field>
          <span slot="error" data-match="valueMissing">Choose a new password.</span>
          <span slot="error">Use at least 12 characters.</span>
        </c2-form-field>
      `
    }
    return html`
      <c2-form-field label="Work email">
        <c2-text-field
          name="email"
          type="email"
          autocomplete="username"
          required
          placeholder="alex@northwind.com"
          value=${email}
          ?readonly=${busy}
        ></c2-text-field>
        <span slot="error" data-match="valueMissing">Enter the email you signed up with.</span>
        <span slot="error">Use a complete email address, like alex@northwind.com.</span>
      </c2-form-field>
      ${
        view === 'password'
          ? html`<c2-form-field label="Password">
              ${
                offered(this).reset
                  ? html`<c2-link-button slot="label-action" @click=${(event: Event) => this.choose(event, 'reset')}>Forgot your password?</c2-link-button>`
                  : nothing
              }
              <c2-password-field name="password" autocomplete="current-password" required ?inert=${busy}></c2-password-field>
              <span slot="error">Enter your password.</span>
            </c2-form-field>`
          : nothing
      }
    `
  }

  override render() {
    if (this.hydrating) return nothing
    const { view, error, message, done } = this.state
    const { title, submit } = views[view]
    const intro = introOf(this.state)
    return html`
      <section class="login-card" data-view=${view}>
        <div class="login-wordmark">Wayline</div>
        ${
          done
            ? html`<c2-status-panel status="success" description=${message}>
                <span slot="title" tabindex="-1">${doneTitles[done]}</span>
                ${done === 'password' && offered(this).login ? html`<c2-button slot="actions" @click=${(event: Event) => this.choose(event, firstView(this))}>Log in</c2-button>` : nothing}
              </c2-status-panel>`
            : html`
                <h2 tabindex="-1">${title}</h2>
                <p class="login-intro">${intro.before}<strong>${intro.address}</strong>${intro.after}</p>
                <p data-login-status="" role="status" class=${error ? 'error' : ''}>${message || nothing}</p>
                ${
                  hasForm(this.state, this)
                    ? keyed(
                        `${view} ${this.revision}`,
                        html`<c2-form necessity="none" error-summary="none" @valid-submit=${this.submit}>
                          <form method="post" aria-label=${title} @submit=${(event: SubmitEvent) => event.preventDefault()}>
                            ${this.renderFields()}
                            <c2-button type="submit">${submit}</c2-button>
                          </form>
                        </c2-form>`,
                      )
                    : nothing
                }
                <div class="login-actions">
                  ${otherActions(this.state, this).map(
                    ({ does, label, icon, sent, running, disabled }) =>
                      html`<c2-button ?running=${running} ?disabled=${disabled} @click=${(event: Event) => this.choose(event, does)}
                        >${icon ? html`<span slot="prefix-icon" class="login-icon" data-icon=${icon}></span>` : nothing}<span
                          class="login-label"
                          data-sent=${sent ?? nothing}
                          >${label}</span
                        ></c2-button
                      >`,
                  )}
                </div>
                <p class="login-signup">New to Wayline? <c2-link-button href=${this.signupUrl}>Create an account</c2-link-button></p>
              `
        }
      </section>
    `
  }
}

const tag = 'app-login'
if (!customElements.get(tag)) customElements.define(tag, LoginElement)
export const Login = customElements.get(tag) as typeof LoginElement
