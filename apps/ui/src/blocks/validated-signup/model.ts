export type Timing = 'submit' | 'blur' | 'input'
export type SignupOptions = {
  initial?: Timing
  loginUrl?: string
  onSignup?: (values: { fullName: string; company: string; email: string; password: string }, signal: AbortSignal) => Promise<void>
}
export const defaultLoginUrl = '/login'
export const defaultTiming: Timing = 'submit'
// The page shows the error. The rest is for screen readers: the button shows that it is at work.
export const messages = {
  idle: '',
  // The email has an account already. The likely next step is to log in.
  taken: '',
  pending: 'Creating your account…',
  error: 'We couldn’t create your account. Check your connection, then try again.',
  complete: 'Your account is ready. Log in to get started.',
  demo: 'Demo complete. No account was created.',
}
export type Phase = keyof typeof messages

// c2-form owns validation, the submit spinner and duplicate prevention.
export function submitSignup(event: Event, onSignup: SignupOptions['onSignup'], update: (phase: Phase) => void) {
  const form = event.currentTarget as HTMLElementTagNameMap['c2-form']
  const { formData, waitUntil, submitter } = (event as CustomEvent<import('@c2n/components/form').ValidSubmitEventDetail>).detail
  const fullName = String(formData.get('fullName')).trim()
  const company = String(formData.get('company')).trim()
  const email = String(formData.get('email')).trim()
  const password = String(formData.get('password'))
  const request = new AbortController()
  // The button that ran can lose focus while the request is pending.
  const startedHere = form.matches(':focus-within')
  const lostFocus = () => startedHere && form.ownerDocument.activeElement === form.ownerDocument.body
  function restoreFocus(target: Element | null) {
    requestAnimationFrame(() => {
      if (request.signal.aborted || !(target instanceof HTMLElement) || !target.isConnected) return
      // After Enter, the hidden form can retain focus until the browser paints.
      if (lostFocus() || (form.hidden && form.matches(':focus-within'))) target.focus()
    })
  }

  // On a phone, the message can open below the edge of the screen. It can also take a few frames to be on the page.
  function reveal(frames = 20) {
    requestAnimationFrame(() => {
      const status = form.nextElementSibling?.nextElementSibling
      if (request.signal.aborted || !status) return
      if (!status.matches('.error')) {
        if (frames) reveal(frames - 1)
        return
      }
      // Safari does not focus a button that is tapped: only focus elsewhere on the page means that the visitor moved on.
      const { activeElement, body } = form.ownerDocument
      if (!activeElement || activeElement === body || form.matches(':focus-within')) status.scrollIntoView({ block: 'nearest' })
    })
  }

  // The offer to log in is about the email that was sent: it leaves when the email changes.
  function forgetOnEdit() {
    const edit = new AbortController()
    form.addEventListener('valid-submit', () => edit.abort(), { once: true, signal: edit.signal })
    form.addEventListener(
      'input',
      (event) => {
        if ((event.target as Element).getAttribute('name') !== 'email') return
        edit.abort()
        update('idle')
      },
      { signal: edit.signal },
    )
  }

  async function register() {
    update('pending')
    try {
      // The field checks the length of what is typed, but not of what a script fills in.
      const field = (form.firstElementChild as HTMLFormElement).elements.namedItem('password') as HTMLElementTagNameMap['c2-new-password-field'] | null
      const least = field?.minLength ?? 0
      if (password.length < least) throw { password: `Use at least ${least} characters.` }
      await onSignup?.({ fullName, company, email, password }, request.signal)
    } catch (reason) {
      if (request.signal.aborted) return
      const errors: Record<string, string> = {}
      if (reason && typeof reason === 'object') {
        for (const key of ['fullName', 'company', 'email', 'password'] as const) {
          const message = (reason as Record<string, unknown>)[key]
          if (typeof message === 'string' && message.trim()) errors[key] = message
        }
      }
      const hasErrors = Object.keys(errors).length > 0
      const taken = Boolean(errors['email'] && (reason as { taken?: unknown }).taken === true)
      update(taken ? 'taken' : hasErrors ? 'idle' : 'error')
      if (taken) forgetOnEdit()
      // A rejected field map focuses the first error. If the visitor moved on, mark the
      // attempt failed but show the messages only after c2-form has finished moving focus.
      if (hasErrors && !form.matches(':focus-within') && !lostFocus()) {
        form.addEventListener('invalid-submit', () => form.setErrors(errors), { once: true, signal: request.signal })
        throw {}
      }
      if (!hasErrors) {
        restoreFocus(submitter)
        reveal()
      }
      throw errors
    }
    if (request.signal.aborted) return
    // Clear the password, including any reveal state, before showing the receipt.
    form.reset()
    update(onSignup ? 'complete' : 'demo')
    // The panel's first child is the slotted title, one Tab before the login link.
    restoreFocus(form.nextElementSibling?.firstElementChild ?? null)
  }

  waitUntil(register())
  return request
}
