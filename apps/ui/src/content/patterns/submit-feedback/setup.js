export function mount(root) {
  const events = new AbortController()
  const { signal } = events
  const form = root.querySelector('c2-form')
  const field = root.querySelector('c2-text-field')
  const status = root.querySelector('[role=status]')
  let pending = false

  async function send(values) {
    pending = true
    field.readOnly = true
    status.textContent = 'Sending…'
    try {
      // Supply root.request(values, signal) to send feedback to your service.
      await (root.request?.(values, signal) ?? new Promise((resolve) => setTimeout(resolve, 600)))
      if (!signal.aborted) status.textContent = root.dataset.confirmation || 'Thanks for your feedback.'
    } catch {
      if (!signal.aborted) status.textContent = 'Could not send. Try again.'
    } finally {
      if (!signal.aborted) field.readOnly = false
      pending = false
    }
  }

  form.addEventListener(
    'valid-submit',
    (event) => {
      if (!pending) event.detail.waitUntil(send(event.detail.values))
    },
    { signal },
  )
  field.addEventListener(
    'input',
    () => {
      status.textContent = ''
    },
    { signal },
  )
  return () => {
    events.abort()
    field.readOnly = false
  }
}

class SubmitFeedbackDemo extends HTMLElement {
  static observedAttributes = ['data-send']
  attributeChangedCallback() {
    const button = this.querySelector('c2-button')
    if (button) button.textContent = this.dataset.send || 'Send'
  }
  connectedCallback() {
    this.attributeChangedCallback()
    this.dispose = mount(this)
  }
  disconnectedCallback() {
    this.dispose()
  }
}
if (!customElements.get('submit-feedback-demo')) customElements.define('submit-feedback-demo', SubmitFeedbackDemo)
