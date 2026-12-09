/**
 * Signs an idle user out on time, in every tab at once: the model behind a "You will be signed out in 0:59" warning
 * with Stay signed in and Sign out. It watches the user's activity, warns `warnBefore` milliseconds before
 * `timeout` of inactivity runs out, and then expires the session. Tabs of the same app share one clock over a
 * `BroadcastChannel`: activity in one keeps the others alive, and staying signed in or signing out in one does it in
 * all of them.
 *
 * Plain TypeScript over `EventTarget`: no DOM rendering, so the app decides how to warn (a `c2-modal` with a
 * `c2-countdown` to `expiresAt` is the usual pair). `SessionTimeoutController` in
 * `@c2n/core/controllers/session-timeout.js` binds it to a Lit host and adds its text.
 */

/**
 * Where the session stands:
 * - `active`: the user is working; activity pushes the expiry back;
 * - `warning`: less than `warnBefore` is left. This tab's activity no longer counts: `extend()` (Stay signed in)
 *   keeps the session, so a stray mouse move cannot dismiss the warning unread. Activity in another tab that is still
 *   active (opening the app in a new tab included) keeps it too, and closes the warning;
 * - `expired`: the time ran out or someone signed out. Final until `start()` begins a new session.
 */
export type SessionState = 'active' | 'warning' | 'expired'

/** Why a session ended: the idle time ran out, or `expire()` was called (a Sign out button). */
export type SessionExpireReason = 'idle' | 'sign-out'

/** One reading of the model. */
export interface SessionSnapshot {
  readonly state: SessionState
  /** When the session expires if nothing happens. Fixed once `expired`. */
  readonly expiresAt: Date
  /** When the warning starts if nothing happens. */
  readonly warnsAt: Date
  /** Milliseconds left before the session expires, 0 once it has. */
  readonly remaining: number
}

/** Detail of the `extend` event. */
export interface SessionExtendDetail {
  /** True when another tab extended the session. */
  readonly remote: boolean
}

/** Detail of the `activity` event. */
export interface SessionActivityDetail {
  /** When the activity happened, in milliseconds since the epoch. */
  readonly at: number
}

/** Detail of the `expire` event. */
export interface SessionExpireDetail {
  readonly reason: SessionExpireReason
  /** True when another tab ended the session. */
  readonly remote: boolean
}

export interface SessionTimeoutOptions {
  /** Milliseconds of inactivity after which the session expires: the server's idle timeout, or a little less. */
  timeout: number
  /**
   * Milliseconds before the expiry at which the warning starts, less than `timeout`. Default a minute, or half the
   * timeout when that is shorter, so a short session still has an active stretch before its warning.
   */
  warnBefore?: number
  /**
   * Name of the `BroadcastChannel` the app's tabs share, so they keep one clock. Default `c2-session-timeout`. Every
   * page of the origin that uses the default shares it: when two apps live on one origin (an admin console and a
   * customer portal on one host), give each its own name, or a sign-out in one ends the other. `false` keeps this
   * model to its own tab.
   */
  channel?: string | false
  /**
   * The events that count as activity once `connect()` is called. Default: keys, pointer presses, wheel and touch.
   * `scroll` is left out on purpose: a page that scrolls by itself (a live log, a chat list) fires the same event as a
   * user, and would keep an unattended session alive.
   */
  activityEvents?: readonly string[]
  /** Activity closer together than this many milliseconds is told to the other tabs once. Default 1000. */
  activityThrottle?: number
  /**
   * The clock, in milliseconds since the epoch. Default `Date.now`, which the tabs share; tests pass their own. Like
   * the server's own clock, it moves when the system time is changed, and so does the expiry.
   */
  now?: () => number
}

const DEFAULT_ACTIVITY_EVENTS = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const

// setTimeout fires at once past 2^31 - 1 milliseconds: a longer wait is cut into steps that each re-check the clock.
const MAX_DELAY = 2_147_483_647

// How long a model coming back (its host re-attached) waits for the other tabs' clock before it judges its own.
const SYNC_WINDOW = 250

type SessionMessage =
  | { type: 'activity'; at: number }
  | { type: 'extend'; at: number }
  | { type: 'expire'; reason: SessionExpireReason }
  // A model about to judge its clock alone asks the others; each tab answers with its last activity, or how it ended.
  | { type: 'sync' }
  // `asking`: the answer of a tab that is itself waiting for answers, whose clock is not settled.
  | { type: 'state'; at: number; ended?: SessionExpireReason; endedAt?: number; asking?: boolean }

/**
 * The model behind a session timeout warning. Call `connect()` to watch the page's activity and the other tabs,
 * listen for `change` (or `warn`) to show the warning, and wire its two buttons to `extend()` and `expire()`:
 *
 * ```ts
 * const session = new SessionTimeout({ timeout: 15 * 60_000, warnBefore: 2 * 60_000 }) // server: 16 minutes
 * session.connect()
 * session.addEventListener('change', () => {
 *   modal.open = session.state === 'warning'
 *   countdown.date = session.expiresAt
 * })
 * stay.addEventListener('click', () => session.extend())
 * signOut.addEventListener('click', () => session.expire())
 * // Every tab hears `extend`: only the one where the user chose to stay refreshes the server's session.
 * session.addEventListener('extend', (event) => {
 *   if (!(event as CustomEvent<SessionExtendDetail>).detail.remote) void fetch('/session/refresh', { method: 'POST' })
 * })
 * session.addEventListener('expire', () => showSignInForm())
 * // Typing in a long form sends no request: tell the server now and then, or its session ends before the warning.
 * // `timeout` a refresh interval under the server's idle timeout (16 minutes here): the server hears of activity once
 * // a minute at most, so the model's clock may run up to a minute ahead of the server's.
 * let refreshed = 0
 * session.addEventListener('activity', () => {
 *   if (Date.now() - refreshed < 60_000) return
 *   refreshed = Date.now()
 *   void fetch('/session/refresh', { method: 'POST' })
 * })
 * ```
 *
 * Events: `change` whenever the state changes, and when the expiry moves during the warning; `warn` when the warning
 * starts; `activity` (`SessionActivityDetail`) at most once per `activityThrottle` while the user is active in this
 * tab; `extend` (`SessionExtendDetail`) when the session is kept; and `expire` (`SessionExpireDetail`) once when it
 * ends, in this tab or another one.
 *
 * The model only keeps time: the server's session is the app's to keep alive on `activity` and `extend` (activity the
 * server does not see as a request otherwise leaves the server's clock behind the model's) and to end on `expire`.
 */
export class SessionTimeout extends EventTarget {
  private _state: SessionState = 'active'
  private running = false
  private begun = false
  private syncing = false
  private syncAlive = false
  private syncEnded: SessionExpireReason | undefined
  private confirmed = false
  private warnedExpiry: number | undefined
  // What the user did while a resync waited, applied once it ends with the session alive.
  private deferredActivity: number | undefined
  private deferredExtend: number | undefined
  private endedBy: SessionExpireReason | undefined
  private syncTimer: ReturnType<typeof setTimeout> | undefined
  private trailingTimer: ReturnType<typeof setTimeout> | undefined
  private lastActivity: number
  private lastBroadcast = -Infinity
  private lastNotified = -Infinity
  private stopped = false
  private cachedChannel = false
  private expiredAt: number | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private channel: BroadcastChannel | undefined
  private connectedTo: EventTarget | undefined
  private visibilityTarget: EventTarget | undefined
  private pageTarget: EventTarget | undefined
  private readonly options: SessionTimeoutOptions
  private readonly now: () => number

  constructor(options: SessionTimeoutOptions) {
    super()
    if (!Number.isFinite(options.timeout) || options.timeout <= 0) {
      throw new RangeError(`SessionTimeout: timeout must be a positive number of milliseconds, not ${String(options.timeout)}`)
    }
    // A warning as long as the session would start with it, and Stay signed in could never close it.
    if (Number.isFinite(options.warnBefore) && (options.warnBefore as number) >= options.timeout) {
      throw new RangeError(`SessionTimeout: warnBefore (${String(options.warnBefore)}) must be less than timeout (${String(options.timeout)})`)
    }
    this.options = options
    this.now = options.now ?? Date.now
    this.lastActivity = this.now()
  }

  get state(): SessionState {
    return this._state
  }

  /** The idle time after which the session expires, in milliseconds. */
  get timeout(): number {
    return Math.max(0, this.options.timeout)
  }

  /** How long before the expiry the warning starts, in milliseconds. */
  get warnBefore(): number {
    const warnBefore = this.options.warnBefore
    return Number.isFinite(warnBefore) ? Math.max(0, warnBefore as number) : Math.min(60_000, this.timeout / 2)
  }

  get expiresAt(): Date {
    return new Date(this.expiryTime())
  }

  get warnsAt(): Date {
    return new Date(this.expiryTime() - this.warnBefore)
  }

  get remaining(): number {
    return this._state === 'expired' ? 0 : Math.max(0, this.expiryTime() - this.now())
  }

  get snapshot(): SessionSnapshot {
    return { state: this._state, expiresAt: this.expiresAt, warnsAt: this.warnsAt, remaining: this.remaining }
  }

  /**
   * Starts a new session now, as signing back in does: `active`, with the full timeout ahead, its timer running until
   * `disconnect()`. The first `connect()` starts the session by itself; before either, the model keeps no time. It
   * starts this tab's session only: the tabs that are still alive follow its activity, and a tab whose session ended
   * stays ended until its own app signs in again (or the page reloads), as its server session did.
   */
  start(): void {
    this.begin()
    this.lastBroadcast = this.lastActivity
    this.post({ type: 'activity', at: this.lastActivity })
  }

  private begin(at = this.now()): void {
    this.cancelResync()
    this.begun = true
    // A model the app disconnected (its host left) stays stopped: a sign-in that resolves later does not run a timer
    // for a page that is gone. One never connected (the app drives it) runs from here.
    this.running = !this.stopped
    this.expiredAt = undefined
    this.endedBy = undefined
    this.lastActivity = at
    this.setState('active')
    this.evaluate()
  }

  /**
   * Records activity now. The page's events do this once `connect()` is called; call it yourself for activity the
   * page cannot see, such as a request the server counts. Ignored during the warning and after the expiry.
   */
  activity(): void {
    // A timer that ran late (a tab in the background, a laptop that slept) may owe a warning or the expiry: settle it
    // first, so activity after the expiry cannot bring the session back.
    this.evaluate()
    // While it waits for the other tabs' clock, this model cannot tell whether the session is still alive: the
    // activity is kept and counted once it knows.
    if (this.syncing) {
      if (this._state === 'active') this.deferredActivity = this.now()
      return
    }
    if (this._state !== 'active' || !this.begun) return
    this.record(this.now())
  }

  /** Counts activity at `at`: moves the clock, tells the other tabs and the app, at most once per throttle window. */
  private record(at: number): void {
    this.lastActivity = Math.max(this.lastActivity, at)
    const given = this.options.activityThrottle
    // Not a number, or negative (which would tell every event): the default second.
    const throttle = Number.isFinite(given) && (given as number) >= 0 ? (given as number) : 1000
    // The app's own mark: the trailing broadcast below moves the tabs' mark, and must not silence the app's event
    // while the user keeps working without a pause.
    if (at - this.lastNotified >= throttle) {
      this.lastNotified = at
      this.emit('activity', { at } satisfies SessionActivityDetail)
    }
    if (at - this.lastBroadcast >= throttle) {
      this.lastBroadcast = at
      this.post({ type: 'activity', at })
    } else if (this.trailingTimer === undefined && this.options.channel !== false) {
      // The last activity of a window is told too, so the other tabs' clocks end where this one's does.
      this.trailingTimer = setTimeout(
        () => {
          this.trailingTimer = undefined
          if (this._state !== 'active' || this.lastActivity <= this.lastBroadcast) return
          this.lastBroadcast = this.lastActivity
          this.post({ type: 'activity', at: this.lastActivity })
        },
        this.lastBroadcast + throttle - at,
      )
    }
  }

  /** Keeps the session, as Stay signed in does: back to `active` with the full timeout ahead, in every tab. */
  extend(): void {
    // A session that never started has nothing to keep: the app's refresh on `extend` would be for no clock.
    if (!this.begun) return
    this.evaluate()
    if (this._state === 'expired') return
    if (this.syncing) {
      // Kept until the other tabs answered: if the session is still alive then, it is extended.
      this.deferredExtend = this.now()
      return
    }
    this.keep(this.now())
  }

  /** Keeps the session from `at`, the moment the user chose to stay, and tells the other tabs that moment. */
  private keep(at: number): void {
    this.lastActivity = Math.max(this.lastActivity, at)
    this.lastBroadcast = at
    this.post({ type: 'extend', at })
    this.setState('active')
    this.emit('extend', { remote: false } satisfies SessionExtendDetail)
    this.evaluate()
  }

  /**
   * Ends the session now, as Sign out does, in every tab: also from a model that never started or is disconnected,
   * since the app calls it when the server's session is gone (a 401), and that session is every tab's.
   */
  expire(reason: SessionExpireReason = 'sign-out'): void {
    // Alone (no channel), a clock already past its expiry (a late timer) ended by idleness, and says so. With other
    // tabs, the user's Sign out is told to all of them as it is: they may still be active, which is why this one asks.
    this.evaluate()
    if (this._state === 'expired') return
    this.post({ type: 'expire', reason })
    this.end(reason, false)
  }

  /**
   * Watches the activity events of `target` (the document by default) and the other tabs, and keeps time. The first
   * call starts the session and tells the other tabs: loading a page is a request the server counts as activity, so
   * their clocks follow it. A later call (the host moved, the page came back) resumes the session as it was, expired
   * or in its warning included, after asking the other tabs for the activity it missed while away. Calling it again
   * moves it to another target.
   */
  connect(target: EventTarget | undefined = typeof document !== 'undefined' ? document : undefined): void {
    this.disconnect()
    this.stopped = false
    if (target) {
      for (const type of this.options.activityEvents ?? DEFAULT_ACTIVITY_EVENTS) {
        target.addEventListener(type, this.handleActivity, { capture: true, passive: true })
      }
      this.connectedTo = target
    }
    // visibilitychange fires on the document only, whatever element the activity is watched on.
    // A document given is the one watched (a host in an iframe or a popup); a node's own document otherwise.
    const node = target as Node | undefined
    this.visibilityTarget = (node?.nodeType === 9 ? node : node?.ownerDocument) ?? (typeof document !== 'undefined' ? document : undefined)
    this.visibilityTarget?.addEventListener('visibilitychange', this.handleVisibility)
    // A page restored from the back/forward cache heard nothing while it was there (a sign-out included): it asks.
    this.pageTarget = (this.visibilityTarget as Document | undefined)?.defaultView ?? undefined
    this.pageTarget?.addEventListener('pageshow', this.handlePageShow)
    this.pageTarget?.addEventListener('pagehide', this.handlePageHide)
    const name = this.options.channel ?? 'c2-session-timeout'
    if (name !== false && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(name)
      this.channel.addEventListener('message', this.handleMessage)
    }
    if (this.begun) {
      this.running = true
      // While away, this model heard nothing: the user may have kept working, or signed out, in another tab.
      if (this.channel && this._state !== 'expired') this.resync()
      else this.evaluate()
      return
    }
    this.begin()
    // A new tab is activity: the tabs already open move their clock to it.
    this.lastBroadcast = this.lastActivity
    this.post({ type: 'activity', at: this.lastActivity })
  }

  /** Stops watching activity and the other tabs, and stops the timer. The state stays as it is. */
  disconnect(): void {
    const target = this.connectedTo
    if (target) {
      for (const type of this.options.activityEvents ?? DEFAULT_ACTIVITY_EVENTS) {
        target.removeEventListener(type, this.handleActivity, { capture: true })
      }
    }
    this.visibilityTarget?.removeEventListener('visibilitychange', this.handleVisibility)
    this.visibilityTarget = undefined
    this.pageTarget?.removeEventListener('pageshow', this.handlePageShow)
    this.pageTarget?.removeEventListener('pagehide', this.handlePageHide)
    this.pageTarget = undefined
    this.connectedTo = undefined
    this.channel?.removeEventListener('message', this.handleMessage)
    this.channel?.close()
    this.channel = undefined
    this.cachedChannel = false
    this.running = false
    this.stopped = true
    this.confirmed = false
    this.cancelResync(true)
    clearTimeout(this.trailingTimer)
    this.trailingTimer = undefined
    clearTimeout(this.timer)
    this.timer = undefined
  }

  private readonly handleActivity = (): void => this.activity()

  // Background tabs run their timers late (a minute late, in Chrome): a tab that shows again checks the clock at once.
  private readonly handleVisibility = (): void => this.evaluate()

  // A page going into the back/forward cache closes its channel: a message reaching an open one there makes the
  // browser evict the page, so the user's Back would reload it. It opens again, and asks, when the page comes back.
  private readonly handlePageHide = (event: Event): void => {
    if (!(event as PageTransitionEvent).persisted || !this.channel) return
    this.channel.removeEventListener('message', this.handleMessage)
    this.channel.close()
    this.channel = undefined
    this.cachedChannel = true
  }

  private readonly handlePageShow = (event: Event): void => {
    if (!(event as PageTransitionEvent).persisted) return
    if (this.cachedChannel) {
      this.cachedChannel = false
      const name = this.options.channel ?? 'c2-session-timeout'
      if (name !== false && typeof BroadcastChannel !== 'undefined') {
        this.channel = new BroadcastChannel(name)
        this.channel.addEventListener('message', this.handleMessage)
      }
    }
    if (this.channel && this._state !== 'expired') this.resync()
  }

  private readonly handleMessage = (event: MessageEvent<SessionMessage>): void => {
    const message = event.data
    if (!message || typeof message !== 'object') return
    switch (message.type) {
      case 'sync':
        // Every tab that keeps time answers, an ended one too, so a model coming back learns of a sign-out it missed.
        // A tab that is asking too answers with its activity (never with an end it has not reached), so two tabs asking
        // at once still learn each other's clock.
        if (!this.running) return
        // Its own clock settled first: a background tab whose timer is late must not vouch for a session it has
        // already outlived (past its expiry it asks too, and answers as one asking).
        this.evaluate()
        if (this.syncing) this.post({ type: 'state', at: this.lastActivity, asking: true })
        else this.post({ type: 'state', at: this.lastActivity, ended: this.endedBy, endedAt: this.expiredAt })
        return
    }
    if (this._state === 'expired') return
    // Activity or an extension counts only if it happened before this tab's expiry: one this tab's late timer has not
    // caught up with yet must not bring a session back that has already ended here.
    const alive = (at: unknown): at is number => Number.isFinite(at) && (at as number) <= this.lastActivity + this.timeout
    switch (message.type) {
      case 'activity':
        // Activity another tab saw while it was active: it counts here even if this tab's clock, a moment behind,
        // has started the warning.
        if (alive(message.at) && message.at > this.lastActivity) this.lastActivity = message.at
        this.evaluate()
        return
      case 'extend':
        if (!alive(message.at)) {
          this.evaluate()
          return
        }
        this.lastActivity = Math.max(this.lastActivity, message.at)
        // A Stay signed in kept here while this model asks is now done: the session was kept, once.
        this.deferredExtend = undefined
        this.setState('active')
        this.emit('extend', { remote: true } satisfies SessionExtendDetail)
        this.evaluate()
        return
      case 'expire':
        this.end(message.reason === 'idle' ? 'idle' : 'sign-out', true)
        return
      case 'state':
        // An answer to this model's own question: a tab where the session is alive gives the clock to follow.
        // Finite times only: an answer must not move the clock out of reach (`Infinity` would never expire).
        if (!this.syncing || !Number.isFinite(message.at)) return
        if (message.ended) {
          // Only an end that came after this model's last activity is this session's: a tab still showing an older,
          // ended session must not end a newer one.
          if (Number.isFinite(message.endedAt) && (message.endedAt as number) >= this.lastActivity) {
            this.syncEnded = message.ended === 'idle' ? 'idle' : 'sign-out'
          }
        } else {
          // A tab that is asking too lends its activity, but cannot vouch that the session is alive: only a settled
          // tab outvotes another tab's sign-out.
          if (!message.asking) this.syncAlive = true
          this.lastActivity = Math.max(this.lastActivity, message.at)
        }
        return
    }
  }

  private expiryTime(): number {
    // Before the session starts the clock is not running: the full timeout is always ahead.
    if (!this.begun) return this.now() + this.timeout
    return this.expiredAt ?? this.lastActivity + this.timeout
  }

  /** Works out the state from the clock and sets the timer for the next change. */
  private evaluate(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (this._state === 'expired' || !this.begun || this.syncing) return
    const now = this.now()
    const expiresAt = this.lastActivity + this.timeout
    const warnsAt = expiresAt - this.warnBefore
    if (now >= expiresAt) {
      // Before an idle expiry, ask the other tabs: a tab that was frozen or asleep may not have read their activity
      // yet. Every tab reaches the expiry on its own clock, so the expiry itself is not told.
      if (this.channel && !this.confirmed) {
        this.resync()
        return
      }
      // A page in the back/forward cache closed its channel: it asks the other tabs once it is shown again
      // (`pageshow`), and a visibility change or a late timer that comes first must not end the session before that.
      if (this.cachedChannel) return
      this.end('idle', false)
      return
    }
    if (now >= warnsAt) {
      if (this._state !== 'warning') {
        this.warnedExpiry = expiresAt
        this.setState('warning')
        this.emit('warn')
      } else if (expiresAt !== this.warnedExpiry) {
        // The warning shows the expiry (a countdown): when another tab's clock moves it, the warning redraws.
        this.warnedExpiry = expiresAt
        this.dispatchEvent(new Event('change'))
      }
    } else if (this._state === 'warning') {
      // Another tab's activity moved the expiry back past the warning.
      this.setState('active')
    }
    if (!this.running) return
    const next = this._state === 'warning' ? expiresAt : warnsAt
    this.timer = setTimeout(() => this.evaluate(), Math.min(MAX_DELAY, Math.max(0, next - now)))
  }

  /** Asks the other tabs for their clock, then judges this one's once they had `SYNC_WINDOW` to answer. */
  private resync(): void {
    if (this.syncing) return
    this.syncing = true
    this.syncAlive = false
    this.syncEnded = undefined
    this.post({ type: 'sync' })
    this.syncTimer = setTimeout(() => {
      const { syncEnded, syncAlive, deferredActivity, deferredExtend } = this
      this.cancelResync()
      // Only ended tabs answered: the session was ended there (a sign-out this model missed).
      if (syncEnded && !syncAlive) {
        this.end(syncEnded, true)
        return
      }
      // Activity kept while the answers were awaited counts at the moment it happened, if the session was active then
      // (before its warning): judged first, so a warning due in the window does not open for a user who was working.
      if (deferredActivity !== undefined && deferredActivity < this.lastActivity + this.timeout - this.warnBefore) {
        this.record(deferredActivity)
      }
      // A click kept across a host move counts only while it is recent: a host back minutes later does not replay it.
      // It counts at the moment it was made, so a Stay signed in clicked before the expiry keeps the session even when
      // the expiry fell inside the window.
      const stay = deferredExtend !== undefined && this.now() - deferredExtend <= 4 * SYNC_WINDOW && deferredExtend < this.lastActivity + this.timeout
      if (stay) this.lastActivity = Math.max(this.lastActivity, deferredExtend)
      this.confirmed = true
      this.evaluate()
      this.confirmed = false
      if (this._state === 'expired') return
      // Told with the click's own time: a tab whose clock ran out after the click still takes it.
      if (stay) this.keep(deferredExtend)
    }, SYNC_WINDOW)
  }

  /**
   * Drops a resync that waits. When the session ended or started again its answer no longer applies, and what the user
   * did meanwhile goes too; a disconnect keeps that (`keepDeferred`) for the resync of the next connect().
   */
  private cancelResync(keepDeferred = false): void {
    clearTimeout(this.syncTimer)
    this.syncTimer = undefined
    this.syncing = false
    this.syncAlive = false
    this.syncEnded = undefined
    if (keepDeferred) return
    this.deferredActivity = undefined
    this.deferredExtend = undefined
  }

  private end(reason: SessionExpireReason, remote: boolean): void {
    // An ended session stays ended: a first connect() after it resumes it rather than starting a new one.
    this.cancelResync()
    this.begun = true
    this.endedBy = reason
    clearTimeout(this.timer)
    this.timer = undefined
    this.expiredAt = Math.min(this.now(), this.lastActivity + this.timeout)
    this.setState('expired')
    this.emit('expire', { reason, remote } satisfies SessionExpireDetail)
  }

  private setState(state: SessionState): void {
    if (state === this._state) return
    this._state = state
    this.dispatchEvent(new Event('change'))
  }

  private emit(type: string, detail?: unknown): void {
    this.dispatchEvent(detail === undefined ? new Event(type) : new CustomEvent(type, { detail }))
  }

  /**
   * Tells the other tabs. Disconnected (its host off the page, or an app that drives the model itself), the model
   * hears nothing from them, but what its user does here (activity, Stay signed in, Sign out, a new sign-in) still
   * reaches them, through a channel opened for the one message.
   */
  private post(message: SessionMessage): void {
    if (this.channel) {
      this.channel.postMessage(message)
      return
    }
    const name = this.options.channel ?? 'c2-session-timeout'
    if (name === false || typeof BroadcastChannel === 'undefined') return
    const once = new BroadcastChannel(name)
    once.postMessage(message)
    once.close()
  }
}
