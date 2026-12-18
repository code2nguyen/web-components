export function mount(root) {
  const switches = Array.from(root.querySelectorAll('c2-switch'))
  const bar = root.querySelector('c2-save-bar')
  const status = root.querySelector('[role=status]')
  const events = new AbortController()
  const { signal } = events
  const values = () => Object.fromEntries(switches.map((item) => [item.name, item.checked]))
  let saved = values()
  let last = switches[0]

  function close(message) {
    bar.open = false
    status.textContent = message
    last.focus()
  }
  for (const item of switches)
    item.addEventListener(
      'change',
      () => {
        last = item
        bar.open = switches.some((control) => control.checked !== saved[control.name])
        status.textContent = ''
      },
      { signal },
    )

  bar.addEventListener(
    'discard',
    () => {
      if (bar.saving) return
      for (const item of switches) item.checked = saved[item.name]
      close('Changes discarded.')
    },
    { signal },
  )

  bar.addEventListener(
    'save',
    async () => {
      if (bar.saving || !bar.open) return
      const draft = values()
      bar.saving = true
      switches.forEach((item) => (item.disabled = true))
      status.textContent = 'Saving…'
      try {
        // Supply root.request(draft, signal) to persist preferences.
        await (root.request?.(draft, signal) ?? new Promise((resolve) => setTimeout(resolve, 600)))
        if (!signal.aborted) saved = draft
      } catch {
        if (!signal.aborted) status.textContent = 'Could not save. Try again.'
        return
      } finally {
        if (!signal.aborted) {
          bar.saving = false
          switches.forEach((item) => (item.disabled = false))
        }
      }
      if (!signal.aborted) close('Preferences saved.')
    },
    { signal },
  )

  return () => {
    events.abort()
    bar.open = bar.saving = false
    for (const item of switches) {
      item.disabled = false
      item.checked = saved[item.name]
    }
  }
}

class DiscardEditsDemo extends HTMLElement {
  static observedAttributes = ['data-save', 'data-discard']
  attributeChangedCallback() {
    const bar = this.querySelector('c2-save-bar')
    if (!bar) return
    bar.saveLabel = this.dataset.save || 'Save'
    bar.discardLabel = this.dataset.discard || 'Discard'
  }
  connectedCallback() {
    this.attributeChangedCallback()
    this.dispose = mount(this)
  }
  disconnectedCallback() {
    this.dispose()
  }
}
if (!customElements.get('discard-edits-demo')) customElements.define('discard-edits-demo', DiscardEditsDemo)
