import type { ReactiveController, ReactiveControllerHost } from 'lit'
import { defineMessages, LocalizeController } from '../localize.js'
import { SessionTimeout, type SessionSnapshot, type SessionState, type SessionTimeoutOptions } from '../session-timeout.js'

export { SessionTimeout } from '../session-timeout.js'
export type {
  SessionActivityDetail,
  SessionExpireDetail,
  SessionExpireReason,
  SessionExtendDetail,
  SessionSnapshot,
  SessionState,
  SessionTimeoutOptions,
} from '../session-timeout.js'

const en = {
  title: 'You will be signed out soon',
  message: 'You have not done anything for a while. To protect your account, you will be signed out when the time below runs out.',
  timeLeft: 'Time left',
  stay: 'Stay signed in',
  signOut: 'Sign out',
  signedOut: 'You have been signed out',
}

/**
 * The text of a session timeout warning, in English. An app translates it under `session-timeout`:
 * `addTranslations({ fr: { 'session-timeout': { title: 'Vous allez être déconnecté', stay: 'Rester connecté' } } })`.
 */
export const sessionTimeoutMessages = defineMessages('session-timeout', en)

function isSessionModel(value: SessionTimeout | SessionTimeoutControllerOptions): value is SessionTimeout {
  const model = value as Partial<SessionTimeout>
  return typeof model.extend === 'function' && typeof model.expire === 'function' && typeof model.connect === 'function'
}

export interface SessionTimeoutControllerOptions extends SessionTimeoutOptions {
  /**
   * Connect the model while the host is on the page: watch the document's activity and the other tabs, and keep
   * time. On by default. With `false` the app drives the model itself: it calls `model.connect(target)`, or
   * `model.start()` and reports activity with `model.activity()`; until then the session never times out.
   */
  connect?: boolean
}

/**
 * Binds a `SessionTimeout` model to a Lit host: the host redraws when the state changes and reads the state, the
 * expiry and the warning's text in its language. Pass a model to share one between components, or options to have
 * the controller make its own and connect it while the host is on the page.
 *
 * The page's activity is watched only while the model is connected, so give the controller its options on a host that
 * stays on the page for the whole signed-in visit (the app shell). A view that comes and goes (a route, a panel) takes
 * the shell's model instead, which the shell exposes (`get sessionModel() { return this.session.model }`):
 * `new SessionTimeoutController(this, shell.sessionModel)` reads it without connecting it, and the activity the user
 * does elsewhere still counts.
 *
 * ```ts
 * private readonly session = new SessionTimeoutController(this, { timeout: 15 * 60_000, warnBefore: 2 * 60_000 })
 *
 * render() {
 *   const s = this.session
 *   return html`<c2-modal ?open=${s.state === 'warning'} alert no-escape no-backdrop-close hide-close>
 *     <span slot="title">${s.t('title')}</span>
 *     <p>${s.t('message')}</p>
 *     <c2-countdown display="clock" units="minutes seconds" .date=${s.expiresAt} aria-label=${s.t('timeLeft')}></c2-countdown>
 *     <c2-button slot="footer" @click=${() => s.model.extend()}>${s.t('stay')}</c2-button>
 *     <c2-button slot="footer" @click=${() => s.model.expire()}>${s.t('signOut')}</c2-button>
 *   </c2-modal>`
 * }
 * ```
 *
 * The controller draws nothing: the host decides how to warn, and what `extend` and `expire` do to the server's session.
 */
export class SessionTimeoutController implements ReactiveController {
  readonly model: SessionTimeout

  private readonly host: ReactiveControllerHost & Element
  private readonly msg: LocalizeController<typeof en>
  private readonly follow: boolean

  constructor(host: ReactiveControllerHost & Element, modelOrOptions: SessionTimeout | SessionTimeoutControllerOptions) {
    this.host = host
    // By shape, not instanceof: a model made by another copy of @c2n/core on the page is still a model to share.
    const shared = isSessionModel(modelOrOptions)
    this.model = shared ? (modelOrOptions as SessionTimeout) : new SessionTimeout(modelOrOptions as SessionTimeoutControllerOptions)
    // A shared model is the app's to connect; one the controller made follows the page unless told not to.
    this.follow = shared ? false : ((modelOrOptions as SessionTimeoutControllerOptions).connect ?? true)
    this.msg = new LocalizeController(host, sessionTimeoutMessages)
    host.addController(this)
  }

  hostConnected(): void {
    this.model.addEventListener('change', this.handleChange)
    // The host's own document: a host in an iframe or a popup listens where its user works.
    if (this.follow) this.model.connect((this.host as unknown as Node).ownerDocument ?? undefined)
    // The model may have changed while the host was away.
    this.host.requestUpdate()
  }

  hostDisconnected(): void {
    this.model.removeEventListener('change', this.handleChange)
    if (this.follow) this.model.disconnect()
  }

  private readonly handleChange = (): void => this.host.requestUpdate()

  get state(): SessionState {
    return this.model.state
  }

  get snapshot(): SessionSnapshot {
    return this.model.snapshot
  }

  /** When the session expires if nothing happens: the `date` of a `c2-countdown`. */
  get expiresAt(): Date {
    return this.model.expiresAt
  }

  /** One message of the warning in the host's language: `title`, `message`, `timeLeft`, `stay`, `signOut`, `signedOut`. */
  t(key: keyof typeof en): string {
    return this.msg.t(key)
  }
}
