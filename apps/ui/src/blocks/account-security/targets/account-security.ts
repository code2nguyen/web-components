import { LitElement, html, css, nothing, unsafeCSS, isServer } from 'lit'
import { repeat } from 'lit/directives/repeat.js'
import '@c2n/components/badge'
import '@c2n/components/button'
import { buttonState, loadAccount, runAction, shown, startAccount, type AccountOptions, type AccountState, type Action } from '../model'
import styles from '../account-security.css?inline'

class AccountSecurityElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    onAddPasskey: { attribute: false },
    onDeletePasskey: { attribute: false },
    onLogOut: { attribute: false },
    onLogOutOthers: { attribute: false },
    state: { state: true },
  }

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `

  declare initial: AccountOptions['initial']
  declare onAddPasskey: AccountOptions['onAddPasskey']
  declare onDeletePasskey: AccountOptions['onDeletePasskey']
  declare onLogOut: AccountOptions['onLogOut']
  declare onLogOutOthers: AccountOptions['onLogOutOthers']
  declare private state: AccountState
  private pending?: AbortController
  // The state before the visitor did anything.
  private untouched?: AccountState
  private loaded = false
  // The server cannot know what the page will connect, so it draws nothing rather than the demo. The first render in the
  // browser has to match that.
  private hydrating = isServer || Boolean(this.shadowRoot)

  constructor() {
    super()
    this.state = this.untouched = startAccount()
  }

  // The lists and functions arrive after the element exists, and the lists may load while an action runs.
  protected override willUpdate() {
    if (this.state === this.untouched) {
      const start = startAccount(this)
      if (start.account !== this.state.account) this.state = this.untouched = start
    } else if (this.initial && !this.loaded) this.state = loadAccount(this.state, this.initial)
    this.loaded ||= Boolean(this.initial)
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
    if (this.state.pending) this.state = { ...this.state, pending: '', message: '' }
  }

  reset() {
    this.pending?.abort()
    this.state = this.untouched = startAccount(this)
  }

  private act(event: Event, action: Action) {
    this.pending?.abort()
    this.pending = runAction(event, action, this, (change) => (this.state = change(this.state)))
  }

  private renderButton(action: Action, label: string, name?: string) {
    const { running, disabled } = buttonState(this.state, action)
    return html`<c2-button aria-label=${name ?? nothing} ?running=${running} ?disabled=${disabled} @click=${(event: Event) => this.act(event, action)}
      >${label}</c2-button
    >`
  }

  override render() {
    if (this.hydrating) return nothing
    const { account, error, message } = this.state
    const show = shown(this.state, this)
    return html`
      <div class="account-security">
        <p data-account-status="" role="status" class=${error ? 'error' : ''}>${message || nothing}</p>
        ${
          show.passkeys
            ? html`<section>
                <header>
                  <div>
                    <h2 tabindex="-1">Passkeys</h2>
                    <p>Log in with your fingerprint, your face or your device’s PIN.</p>
                  </div>
                  ${show.add ? this.renderButton({ does: 'add' }, 'Add a passkey') : nothing}
                </header>
                ${account.passkeys.length ? nothing : html`<p class="account-empty">No passkeys yet.</p>`}
                <ul>
                  ${repeat(
                    account.passkeys,
                    ({ id }) => id,
                    ({ id, name, detail }) => html`
                      <li data-kind="passkey">
                        <div><strong>${name}</strong><small>${detail}</small></div>
                        ${show.remove ? this.renderButton({ does: 'delete', id, name }, 'Delete', `Delete ${name}`) : nothing}
                      </li>
                    `,
                  )}
                </ul>
              </section>`
            : nothing
        }
        ${
          show.devices
            ? html`<section>
                <header>
                  <div>
                    <h2 tabindex="-1">Where you’re logged in</h2>
                    <p>Log out any device you don’t recognize or no longer use.</p>
                  </div>
                  ${show.others ? this.renderButton({ does: 'others' }, 'Log out other devices') : nothing}
                </header>
                <ul>
                  ${repeat(
                    account.devices,
                    ({ id }) => id,
                    ({ id, name, detail, kind, current }) => html`
                      <li data-kind=${kind}>
                        <div><strong>${name}</strong><small>${detail}</small></div>
                        ${current ? html`<c2-badge>This device</c2-badge>` : show.logout ? this.renderButton({ does: 'logout', id, name }, 'Log out', `Log out ${name}`) : nothing}
                      </li>
                    `,
                  )}
                </ul>
              </section>`
            : nothing
        }
      </div>
    `
  }
}

const tag = 'app-account-security'
if (!customElements.get(tag)) customElements.define(tag, AccountSecurityElement)
export const AccountSecurity = customElements.get(tag) as typeof AccountSecurityElement
