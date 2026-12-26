import '@c2n/components/link-button'
import '@c2n/components/switch'
import { createSaver, startSettings, type Preferences, type SettingsOptions, type SettingsState } from '../model'

export function mountSettings(root: HTMLElement, options: SettingsOptions = {}) {
  const status = root.querySelector<HTMLElement>('[role="status"]')!
  const rows = Array.from(root.querySelectorAll('.setting'), (row) => ({
    control: row.querySelector('c2-switch')!,
    note: row.querySelector<HTMLElement>('.note')!,
    problem: row.querySelector<HTMLElement>('.problem')!,
  }))
  const controller = new AbortController()
  const { signal } = controller
  const saver = createSaver(options.initial, render)

  function render({ values, notes, message }: SettingsState) {
    if (signal.aborted) return
    for (const { control, note, problem } of rows) {
      const key = control.name as keyof Preferences
      const state = notes[key]
      control.checked = values[key]
      problem.hidden = state !== 'failed'
      note.hidden = !state || state === 'failed'
      note.dataset.note = state
      note.textContent = state === 'saved' ? 'Saved' : 'Saving…'
    }
    status.textContent = message
  }

  for (const { control, problem } of rows) {
    control.addEventListener('change', () => saver.change(control.name as keyof Preferences, control.checked, options.onSave), { signal })
    problem
      .querySelector('c2-link-button')!
      .addEventListener('click', (event) => saver.retry(control.name as keyof Preferences, event, options.onSave), { signal })
  }
  render(startSettings(options.initial))

  return () => controller.abort()
}
