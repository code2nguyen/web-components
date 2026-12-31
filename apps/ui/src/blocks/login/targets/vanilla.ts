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
  type View,
} from '../model'

export function mountLogin(root: HTMLElement, options: LoginOptions = {}) {
  const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const panel = root.querySelector('c2-status-panel')!
  const title = find('h2')
  const intro = find('.login-intro')
  const status = find('[data-login-status]')
  const wrapper = root.querySelector('c2-form')!
  const form = root.querySelector('form')!
  const submit = root.querySelector<HTMLElementTagNameMap['c2-button']>('c2-button[type="submit"]')!
  const actions = find('.login-actions')
  const again = find('[data-login-again]')
  const forgot = find('[data-login-forgot]')
  root.querySelector<HTMLElementTagNameMap['c2-link-button']>('.login-signup c2-link-button')!.href = options.signupUrl ?? defaultSignupUrl
  forgot.hidden = !offered(options).reset

  const fields = [...root.querySelectorAll<HTMLElement>('[data-views]')]

  let state = startLogin(options)
  let drawn: View | undefined
  let pending: AbortController | undefined

  function choose(event: Event, does: Action) {
    pending?.abort()
    pending = chooseAction(event, does, state, options, draw)
  }

  // The form holds only the fields of the view, so the others are neither checked nor sent.
  function drawView({ view, email }: LoginState) {
    form.reset()
    title.textContent = views[view].title
    submit.textContent = views[view].submit
    form.setAttribute('aria-label', views[view].title)
    wrapper.hidden = !hasForm(state, options)
    for (const field of fields) {
      if (wrapper.hidden || !field.dataset.views!.split(' ').includes(view)) {
        field.remove()
        continue
      }
      submit.before(field)
      const control = field.querySelector<HTMLElementTagNameMap['c2-text-field']>('[name="email"]')
      if (control) control.value = email
    }
    actions.replaceChildren(
      ...otherActions(state, options).map(({ does, label, icon }) => {
        const button = document.createElement('c2-button')
        if (icon) {
          const picture = Object.assign(document.createElement('span'), { slot: 'prefix-icon', className: 'login-icon' })
          picture.dataset.icon = icon
          button.append(picture)
        }
        button.append(Object.assign(document.createElement('span'), { className: 'login-label', textContent: label }))
        button.addEventListener('click', (event) => choose(event, does))
        return button
      }),
    )
  }

  function draw(next: LoginState) {
    state = next
    if (drawn !== state.view) drawView(state)
    drawn = state.view
    root.dataset.view = state.view
    const { before, address, after } = introOf(state)
    const strong = document.createElement('strong')
    strong.textContent = address
    intro.replaceChildren(before, strong, after)
    const busy = state.pending === 'submit'
    for (const field of root.querySelectorAll<HTMLElementTagNameMap['c2-text-field'] | HTMLElementTagNameMap['c2-otp-input']>('c2-text-field, c2-otp-input'))
      field.readOnly = busy
    for (const field of root.querySelectorAll<HTMLElement>('c2-password-field, c2-new-password-field')) field.inert = busy
    otherActions(state, options).forEach(({ sent, running, disabled }, index) => {
      const button = Object.assign(actions.children[index], { running, disabled })
      const text = button.querySelector<HTMLElement>('.login-label')!
      if (sent) text.dataset.sent = sent
      else delete text.dataset.sent
    })
    panel.hidden = !state.done
    if (state.done) {
      form.reset()
      panel.querySelector('[slot="title"]')!.textContent = doneTitles[state.done]
      again.hidden = state.done !== 'password' || !offered(options).login
    }
    panel.description = state.done ? state.message : ''
    status.textContent = state.done ? '' : state.message
    status.classList.toggle('error', state.error)
  }

  const onSubmit = (event: Event) => {
    pending?.abort()
    pending = submitLogin(event, state, options, draw)
  }
  const onAgain = (event: Event) => choose(event, firstView(options))
  const onForgot = (event: Event) => choose(event, 'reset')
  wrapper.addEventListener('valid-submit', onSubmit)
  again.addEventListener('click', onAgain)
  forgot.addEventListener('click', onForgot)
  draw(state)
  return () => {
    pending?.abort()
    wrapper.removeEventListener('valid-submit', onSubmit)
    again.removeEventListener('click', onAgain)
    forgot.removeEventListener('click', onForgot)
    actions.replaceChildren()
    for (const field of fields) submit.before(field)
  }
}
