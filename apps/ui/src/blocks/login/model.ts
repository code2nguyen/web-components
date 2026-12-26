export type View = 'password' | 'code' | 'verify' | 'reset' | 'sent' | 'new-password'
export type Ways = { code: boolean; passkey: boolean }
export const defaultWays: Ways = { code: true, passkey: true }
export const defaultSignupUrl = '/signup'

// Each function resolves when the service accepted, and rejects when it did not: with { email: 'text' } for one field,
// { form: 'text' } for the whole form, or an Error to ask for another try. The text of an Error is never shown.
export type LoginOptions = {
  initial?: Exclude<View, 'verify' | 'sent'>
  ways?: Ways
  signupUrl?: string
  onLogin?: (values: { email: string; password: string }, signal: AbortSignal) => Promise<void>
  onSendCode?: (values: { email: string }, signal: AbortSignal) => Promise<void>
  onVerifyCode?: (values: { email: string; code: string }, signal: AbortSignal) => Promise<void>
  onPasskey?: (signal: AbortSignal) => Promise<void>
  onRequestReset?: (values: { email: string }, signal: AbortSignal) => Promise<void>
  onResetPassword?: (values: { password: string }, signal: AbortSignal) => Promise<void>
}
export type Action = View | 'passkey' | 'resend'
export type LoginState = {
  view: View
  email: string
  sentTo: string
  /** The code or the link was just sent once more. */
  again: boolean
  pending: '' | 'submit' | 'passkey' | 'resend'
  error: boolean
  /** The page shows it when it is an error. The rest is for screen readers: the buttons and the intro show it. */
  message: string
  done: '' | 'login' | 'password'
}

export const views: Record<View, { title: string; intro: string; submit: string; pending: string }> = {
  password: { title: 'Log in to Wayline', intro: 'Welcome back.', submit: 'Log in', pending: 'Logging you in…' },
  code: { title: 'Log in with a code', intro: 'We’ll email you a 6-digit code.', submit: 'Email me a code', pending: 'Sending your code…' },
  verify: { title: 'Check your email', intro: 'code', submit: 'Log in', pending: 'Checking your code…' },
  reset: { title: 'Reset your password', intro: 'We’ll email you a link.', submit: 'Send the link', pending: 'Sending the link…' },
  sent: { title: 'Check your email', intro: 'link to choose a new password', submit: '', pending: 'Sending the link…' },
  'new-password': {
    title: 'Choose a new password',
    intro: 'You’ll use it the next time you log in.',
    submit: 'Save password',
    pending: 'Saving your password…',
  },
}
export const doneTitles = { login: 'You’re logged in', password: 'Password changed' }
const unreachable = 'We couldn’t reach the service. Check your connection, then try again.'

// The same words whether or not the address is known, so the page never tells who has an account. The address stands out,
// so that a wrong one is seen.
export function introOf({ view, email }: LoginState) {
  const { intro } = views[view]
  if (view !== 'verify' && view !== 'sent') return { before: intro, address: '', after: '' }
  return { before: 'If ', address: email, after: ` has an account, a ${intro} is on its way.` }
}

// Connect one function and the block offers only the ways that work. Connect none and everything is a demo.
export function offered(options: LoginOptions) {
  const { onLogin, onSendCode, onVerifyCode, onPasskey, onRequestReset, onResetPassword, ways = defaultWays } = options
  const connected = Boolean(onLogin || onSendCode || onVerifyCode || onPasskey || onRequestReset || onResetPassword)
  const password = !connected || Boolean(onLogin)
  const code = ways.code && (!connected || Boolean(onSendCode && onVerifyCode))
  const passkey = ways.passkey && (!connected || Boolean(onPasskey))
  return { connected, password, code, passkey, login: password || code || passkey, reset: !connected || Boolean(onRequestReset) }
}

export function firstView(options: LoginOptions): View {
  const can = offered(options)
  return can.password || !can.code ? 'password' : 'code'
}

// With a passkey alone there is nothing to type.
export function hasForm({ view }: LoginState, options: LoginOptions) {
  if (view === 'sent') return false
  return view !== 'password' || offered(options).password
}

export function startLogin(options: LoginOptions): LoginState {
  return { view: options.initial ?? firstView(options), email: '', sentTo: '', again: false, pending: '', error: false, message: '', done: '' }
}

const icons: Partial<Record<Action, string>> = { passkey: 'passkey', code: 'mail', verify: 'mail', password: 'password' }

// The buttons under the form. A view can always be left. While the form is sent, no other request takes its place.
export function otherActions({ view, sentTo, pending, again }: LoginState, options: LoginOptions) {
  const can = offered(options)
  const list: { does: Action; label: string }[] = []
  if (can.passkey && (view === 'password' || view === 'code')) list.push({ does: 'passkey', label: 'Use a passkey' })
  if (can.code && view === 'password') list.push({ does: 'code', label: 'Email me a code' })
  if (view === 'code' && sentTo) list.push({ does: 'verify', label: 'I have a code' })
  if (can.password && view === 'code') list.push({ does: 'password', label: 'Use a password' })
  if (view === 'sent') list.push({ does: 'resend', label: 'Send it again' })
  if (view === 'verify') list.push({ does: 'resend', label: 'Resend code' }, { does: 'code', label: 'Use another email' })
  if (can.reset && view === 'new-password') list.push({ does: 'reset', label: 'Ask for a new link' })
  // A wrong address can be corrected: from the password, "Forgot your password?" leads back to it.
  if (!can.password && view === 'sent') list.push({ does: 'reset', label: 'Use another email' })
  if ((can.login && view === 'reset') || (can.password && view === 'sent')) list.push({ does: firstView(options), label: 'Back to log in' })
  return list.map((action) => ({
    ...action,
    // The other ways to log in have one. Under the other views, the buttons are quiet text.
    icon: view === 'password' || view === 'code' ? icons[action.does] : undefined,
    // Stands in the place of the label for a while.
    sent: again && action.does === 'resend' ? 'Sent again' : undefined,
    running: action.does === pending,
    disabled: pending === 'submit' && (action.does === 'resend' || action.does === 'passkey'),
  }))
}

function focused(section: HTMLElement) {
  return (section.getRootNode() as Document | ShadowRoot).activeElement ?? section.ownerDocument.activeElement
}

// Focus the target once the framework has drawn it, and try again while it cannot take the focus yet. Stop when the
// visitor moves on: away from where the focus was, or from the button that ran when there is one.
function focusWhenDrawn(section: HTMLElement, find: () => Element | null | undefined, signal?: AbortSignal, from?: HTMLElement) {
  const page = section.ownerDocument
  const held = from ?? focused(section)
  let frames = 60
  function look() {
    if (signal?.aborted || !section.isConnected || !frames--) return
    const target = find() as HTMLElement | null | undefined
    const active = focused(section)
    if (target && active === target) return
    if (active !== page.body && !(active === held && section.contains(active))) return
    target?.focus()
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

function fields(section: HTMLElement) {
  const form = section.getElementsByTagName('form')[0]
  return form && !form.closest('[hidden]') ? [...form.elements].filter((field) => !field.matches(':disabled')) : []
}

function focusView(section: HTMLElement, view: View, signal: AbortSignal, from?: HTMLElement) {
  // A view without a form starts at its title when there is something to read, or at its first button.
  const title = () => (view === 'sent' ? section.getElementsByTagName('h2')[0] : undefined)
  const first = () => fields(section)[0] ?? title() ?? section.getElementsByClassName('login-actions')[0]?.getElementsByTagName('c2-button')[0]
  focusWhenDrawn(section, () => (section.getAttribute('data-view') === view ? first() : null), signal, from)
}

function focusReceipt(section: HTMLElement, signal: AbortSignal, from: HTMLElement) {
  const panel = section.getElementsByTagName('c2-status-panel') as HTMLCollectionOf<HTMLElement>
  // The first child of the panel is its title.
  focusWhenDrawn(section, () => (panel[0]?.hidden === false ? panel[0].firstElementChild : null), signal, from)
}

function textsOf(reason: unknown) {
  // Some clients throw plain objects with a status or a message for developers. Those are errors, not texts to show.
  const texts = reason && typeof reason === 'object' && !(reason instanceof Error) && !('status' in reason || 'message' in reason)
  const entries = texts ? Object.entries(reason) : []
  return Object.fromEntries(entries.filter(([, text]) => typeof text === 'string' && text.trim())) as Record<string, string>
}

// The intro, for a screen reader: on the page it changes without a word.
function sent(state: LoginState): LoginState {
  const { before, address, after } = introOf(state)
  return { ...state, pending: '', message: before + address + (state.again ? after.replace(' a ', ' a new ') : after) }
}

function loggedIn(state: LoginState, demo: boolean): LoginState {
  return { ...state, pending: '', done: 'login', message: demo ? 'Demo complete. Nobody was logged in.' : 'Opening your workspace…' }
}

// c2-form owns validation, the spinner and duplicate prevention.
export function submitLogin(event: Event, state: LoginState, options: LoginOptions, update: (state: LoginState) => void) {
  const form = event.currentTarget as HTMLElementTagNameMap['c2-form']
  const { formData, waitUntil, submitter } = (event as CustomEvent<import('@c2n/components/form').ValidSubmitEventDetail>).detail
  const section = form.closest('section')!
  const { view } = state
  const demo = !offered(options).connected
  // The field or button that sent the form gets the focus back, unless the visitor goes on to something else.
  const active = focused(section) as HTMLElement
  const held = section.contains(active) ? active : (submitter as HTMLElement)
  const request = new AbortController()
  const { signal } = request
  const password = String(formData.get('password'))
  const email = formData.has('email') ? String(formData.get('email')).trim() : state.email
  const started: LoginState = { ...state, email, pending: 'submit', again: false, error: false, message: views[view].pending }

  function call() {
    if (view === 'password') return options.onLogin?.({ email, password }, signal)
    if (view === 'code') return options.onSendCode?.({ email }, signal)
    if (view === 'verify') return options.onVerifyCode?.({ email, code: String(formData.get('code')) }, signal)
    if (view === 'reset') return options.onRequestReset?.({ email }, signal)
    // The field checks the length of what is typed, but not of what a script fills in.
    if (password.length < 12) throw { password: 'Use at least 12 characters.' }
    return options.onResetPassword?.({ password }, signal)
  }

  async function send() {
    update(started)
    try {
      const answer = call()
      if (!answer && !demo) throw new Error(`Nothing is connected to the ${view} view`)
      await answer
    } catch (reason) {
      if (signal.aborted) return
      const texts = Object.entries(textsOf(reason))
      const names = fields(section).map((item) => item.getAttribute('name') ?? '')
      const errors = texts.filter(([name]) => names.includes(name))
      // A text for a field that this view does not have goes above the form.
      const message = texts.filter(([name]) => !names.includes(name)).map(([, text]) => text)
      update({ ...started, pending: '', error: true, message: texts.length ? message.join(' ') : unreachable })
      // A full code field takes no more digits, so a refused code makes room for the next one.
      const code = view === 'verify' && texts.length ? (fields(section)[0] as HTMLInputElement) : undefined
      if (code) code.value = ''
      if (errors.length) form.setErrors(Object.fromEntries(errors))
      // The focus is still on the button that ran, or was lost with it.
      const field = () => fields(section).find((item) => errors.some(([name]) => name === item.getAttribute('name')))
      focusWhenDrawn(section, () => code ?? field() ?? held, signal, held)
      return
    }
    if (signal.aborted) return
    if (view === 'code') {
      update(sent({ ...started, view: 'verify', sentTo: email }))
      focusView(section, 'verify', signal, held)
    } else if (view === 'reset') {
      update(sent({ ...started, view: 'sent' }))
      focusView(section, 'sent', signal, held)
    } else {
      if (view === 'new-password')
        update({ ...started, pending: '', done: 'password', message: demo ? 'Demo complete. No password was changed.' : 'Use it the next time you log in.' })
      else update(loggedIn(started, demo))
      focusReceipt(section, signal, held)
    }
  }

  // Leaving the view frees the form at once, even when the service ignores the signal.
  waitUntil(Promise.race([send(), new Promise((resolve) => (signal.onabort = resolve))]))
  return request
}

// Open another view, ask for a passkey or send a new code. Call it from the click of the button.
export function chooseAction(event: Event, does: Action, state: LoginState, options: LoginOptions, update: (state: LoginState) => void) {
  const button = event.currentTarget as HTMLElement
  const section = button.closest('section')!
  const demo = !offered(options).connected
  const request = new AbortController()
  const { signal } = request
  // An address typed in one view is there in the next.
  const typed = fields(section).find((field) => field.getAttribute('name') === 'email') as HTMLInputElement | undefined
  const idle: LoginState = { ...state, email: typed?.value ?? state.email, pending: '', again: false, error: false, message: '' }
  if (does !== 'passkey' && does !== 'resend') {
    // A code that was sent stays good when the visitor leaves its view.
    update({ ...idle, view: does, done: '', email: does === 'verify' ? state.sentTo : idle.email })
    focusView(section, does, signal)
    return request
  }

  // The button says "Sent again" for a while, and does nothing then: another click would send one more.
  function saySent(now: LoginState) {
    setTimeout(() => {
      if (!signal.aborted) update({ ...now, again: false })
    }, 4000)
    return request
  }
  if (does === 'resend' && state.again) return saySent(state)

  async function run(kind: 'passkey' | 'resend') {
    const link = state.view === 'sent'
    const values = { email: state.email }
    const send = () => (link ? options.onRequestReset?.(values, signal) : options.onSendCode?.(values, signal))
    // The digits of the old code, and what was wrong with them, go away. The new code may arrive before the answer does.
    const field = kind === 'resend' ? (fields(section)[0] as HTMLInputElement | undefined) : undefined
    const old = field?.value ?? ''
    if (field) section.getElementsByTagName('form')[0].reset()
    update({ ...idle, pending: kind, message: kind === 'passkey' ? 'Waiting for your passkey…' : views[link ? 'sent' : 'code'].pending })
    try {
      const answer = kind === 'passkey' ? options.onPasskey?.(signal) : send()
      if (!answer && !demo) throw new Error(`Nothing is connected to ${kind}`)
      await answer
    } catch (reason) {
      if (signal.aborted) return
      // The old code is still the one to use.
      if (field && !field.value) field.value = old
      // The browser reports a prompt that the visitor closed as an error. It needs no message.
      const closed = kind === 'passkey' && reason instanceof Error && (reason.name === 'NotAllowedError' || reason.name === 'AbortError')
      update(
        closed
          ? idle
          : {
              ...idle,
              error: true,
              message:
                Object.values(textsOf(reason)).join(' ') ||
                (kind === 'resend' ? 'We couldn’t send it again. Check your connection, then try again.' : unreachable),
            },
      )
      focusWhenDrawn(section, () => button, signal, button)
      return
    }
    if (signal.aborted) return
    if (kind === 'resend') {
      const now = sent({ ...idle, again: true })
      update(now)
      saySent(now)
      focusWhenDrawn(section, () => fields(section)[0] ?? button, signal, button)
    } else {
      update(loggedIn(idle, demo))
      focusReceipt(section, signal, button)
    }
  }

  void run(does)
  return request
}
