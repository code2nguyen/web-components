import '@c2n/components/switch'
import '@c2n/components/save-bar'

export type Preferences = { mentions: boolean; replies: boolean; digest: boolean }
export type SettingsOptions = {
  initial?: Preferences
  onSave?: (values: Preferences, signal: AbortSignal) => Promise<void>
}

export const defaults: Preferences = { mentions: true, replies: true, digest: false }

// Each mount owns its draft. Only a successful save replaces the discard baseline.
export function mountSettings(root: HTMLElement, options: SettingsOptions = {}) {
  const switches = Array.from(root.querySelectorAll('c2-switch'))
  const bar = root.querySelector('c2-save-bar')!
  const status = root.querySelector<HTMLElement>('[role="status"]')!
  const controller = new AbortController()
  const { signal } = controller
  let saved = { ...(options.initial ?? defaults) }
  let lastEdited = switches[0]
  let saveFailed = false
  let confirmation: Animation | undefined

  function setStatus(message: string, failed = false) {
    confirmation?.cancel()
    confirmation = undefined
    saveFailed = failed
    status.textContent = message
  }

  function showConfirmation(message: string) {
    setStatus(message)
    const fade = status.animate([{ opacity: 1 }, { opacity: 0 }], {
      delay: 3000,
      duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 200,
      fill: 'forwards',
    })
    confirmation = fade
    fade.onfinish = () => {
      if (confirmation === fade) setStatus('')
    }
  }

  function restore() {
    for (const control of switches) control.checked = saved[control.name as keyof Preferences]
    bar.open = false
  }

  bar.saving = false
  for (const control of switches) control.disabled = false
  setStatus('')
  restore()
  for (const control of switches) {
    control.addEventListener(
      'change',
      () => {
        lastEdited = control
        bar.open = switches.some((item) => item.checked !== saved[item.name as keyof Preferences])
        if (!saveFailed || !bar.open) setStatus('')
      },
      { signal },
    )
  }

  bar.addEventListener(
    'discard',
    () => {
      restore()
      showConfirmation('Changes discarded.')
      lastEdited.focus()
    },
    { signal },
  )

  bar.addEventListener(
    'save',
    async () => {
      if (bar.saving || !bar.open) return
      const draft = { ...saved }
      for (const control of switches) {
        draft[control.name as keyof Preferences] = control.checked
        control.disabled = true
      }
      bar.saving = true
      const save = options.onSave
      try {
        await save?.({ ...draft }, signal)
        if (signal.aborted) return
        saved = draft
        bar.open = false
        showConfirmation(save ? 'Preferences saved.' : 'Saved until you leave.')
      } catch {
        if (!signal.aborted) setStatus('Could not save. Try again.', true)
      } finally {
        if (!signal.aborted) {
          bar.saving = false
          for (const control of switches) control.disabled = false
          if (!bar.open && (bar.matches(':focus-within') || document.activeElement === document.body)) lastEdited.focus()
        }
      }
    },
    { signal },
  )

  return () => {
    controller.abort()
    confirmation?.cancel()
    confirmation = undefined
  }
}
