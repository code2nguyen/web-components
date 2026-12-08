import { LitElement, html } from 'lit'
import { SessionTimeoutController } from '@c2n/core/controllers/session-timeout.js'
import { announce, clearAnnouncements, LiveAnnouncer, liveAnnouncer } from '@c2n/core/live-region.js'

/**
 * What an app writes for a session timeout warning from `@c2n/core`: a `c2-modal` that opens before the session
 * expires, with a `c2-countdown` to the expiry and Stay signed in / Sign out, and an announcement once signed out.
 * The session lasts 10 seconds and warns for the last 5.
 */
export class TestSessionWarning extends LitElement {
  readonly session = new SessionTimeoutController(this, { timeout: 10_000, warnBefore: 5_000, channel: false })

  constructor() {
    super()
    this.session.model.addEventListener('expire', () => announce(this.session.t('signedOut')))
  }

  override render() {
    const s = this.session
    // Plain text: the sign-out is said once, by the announcement.
    return html`<p id="session-state">${s.state === 'expired' ? s.t('signedOut') : ''}</p>
      <c2-modal ?open=${s.state === 'warning'} alert no-escape no-backdrop-close hide-close>
        <span slot="title">${s.t('title')}</span>
        <p>${s.t('message')}</p>
        <c2-countdown display="clock" units="minutes seconds" .date=${s.expiresAt} aria-label=${s.t('timeLeft')}></c2-countdown>
        <c2-button slot="footer" @click=${() => s.model.extend()}>${s.t('stay')}</c2-button>
        <c2-button slot="footer" @click=${() => s.model.expire()}>${s.t('signOut')}</c2-button>
      </c2-modal>`
  }
}

customElements.define('test-session-warning', TestSessionWarning)

// The live region and controller tests drive the helpers from the page.
Object.assign(globalThis, { announce, clearAnnouncements, LiveAnnouncer, liveAnnouncer, SessionTimeoutController })
