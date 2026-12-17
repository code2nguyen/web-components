export type Preferences = { mentions: boolean; replies: boolean; digest: boolean }
export type SettingsOptions = {
  initial?: Preferences
  onSave?: (values: Preferences, signal: AbortSignal) => Promise<void>
}

export const defaults: Preferences = { mentions: true, replies: true, digest: false }

export const fields = [
  { key: 'mentions', label: 'Mentions', description: 'When someone mentions you in a comment' },
  { key: 'replies', label: 'Replies', description: 'Responses to conversations you follow' },
  { key: 'digest', label: 'Weekly digest', description: 'A summary of activity every Monday' },
] as const

export const saveError = 'Could not save. Try again.'

export function changed(draft: Preferences, saved: Preferences) {
  return fields.some(({ key }) => draft[key] !== saved[key])
}

export function restoreSwitchFocus(control?: HTMLElement | null) {
  if (!control?.isConnected) return
  // Closing the bar can drop focus to the document. Respect a user who has moved elsewhere.
  const doc = control.ownerDocument
  if (doc.activeElement === doc.body || control.closest('.notification-settings')?.matches(':focus-within')) control.focus()
}
