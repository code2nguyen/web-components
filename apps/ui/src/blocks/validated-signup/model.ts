export type Timing = 'submit' | 'blur' | 'input'
export type SignupOptions = {
  initial?: Timing
  loginUrl?: string
  onSignup?: (values: { fullName: string; company: string; email: string; password: string }, signal: AbortSignal) => Promise<void>
}
export const defaultLoginUrl = '/login'
export const defaultTiming: Timing = 'submit'
export const messages = {
  idle: '',
  pending: 'Creating your account…',
  error: 'We couldn’t confirm your signup. Check your connection, then select Create account again. Your entries are still here.',
  complete: 'Your account is ready. Log in with your work email and password to get started.',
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

  async function register() {
    update('pending')
    try {
      await onSignup?.({ fullName, company, email, password: String(formData.get('password')) }, request.signal)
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
      update(hasErrors ? 'idle' : 'error')
      // A rejected field map focuses the first error. If the visitor moved on, mark the
      // attempt failed but show the messages only after c2-form has finished moving focus.
      if (hasErrors && !form.matches(':focus-within') && !lostFocus()) {
        form.addEventListener('invalid-submit', () => form.setErrors(errors), { once: true, signal: request.signal })
        throw {}
      }
      if (!hasErrors) restoreFocus(submitter)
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
