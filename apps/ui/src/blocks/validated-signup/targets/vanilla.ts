import '@c2n/components/form'
import '@c2n/components/form-field'
import '@c2n/components/text-field'
import '@c2n/components/password-field/new-password-field'
import '@c2n/components/button'
import '@c2n/components/link-button'
import '@c2n/components/status-panel'
import { defaultLoginUrl, defaultTiming, messages, submitSignup, type SignupOptions } from '../model'

export function mountSignup(root: HTMLElement, options: SignupOptions = {}) {
  const form = root.querySelector('c2-form')!
  const password = root.querySelector('c2-new-password-field')!
  const status = root.querySelector<HTMLElement>('[data-signup-status]')!
  const panel = root.querySelector('c2-status-panel')!
  for (const link of root.querySelectorAll('c2-link-button')) link.href = options.loginUrl ?? defaultLoginUrl
  form.validateOn = options.initial ?? defaultTiming
  const instead = root.querySelector<HTMLElement>('[slot="label-action"]')!
  let pending: AbortController | undefined
  function submit(event: Event) {
    pending = submitSignup(event, options.onSignup, (phase) => {
      for (const field of root.querySelectorAll('c2-text-field')) field.readOnly = phase === 'pending'
      password.inert = phase === 'pending'
      instead.hidden = phase !== 'taken'
      form.hidden = phase === 'complete' || phase === 'demo'
      panel.hidden = !form.hidden
      panel.description = form.hidden ? messages[phase] : ''
      status.textContent = form.hidden ? '' : messages[phase]
      status.classList.toggle('error', phase === 'error')
    })
  }
  form.addEventListener('valid-submit', submit)
  return () => {
    pending?.abort()
    form.removeEventListener('valid-submit', submit)
  }
}
