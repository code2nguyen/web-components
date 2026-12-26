/** The emails an agent gets. This demo has no server, so the browser keeps the choice: replace both functions with calls to your API. */
export type Preferences = { conversations: boolean; replies: boolean; digest: boolean }

export const DEFAULT_PREFERENCES: Preferences = { conversations: true, replies: true, digest: false }

const KEY = 'support-inbox:email-notifications'

export function loadPreferences(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Preferences> | null
    const read = (key: keyof Preferences) => (typeof stored?.[key] === 'boolean' ? stored[key] : DEFAULT_PREFERENCES[key])
    return { conversations: read('conversations'), replies: read('replies'), digest: read('digest') }
  } catch {
    // Storage is blocked or holds something else.
    return { ...DEFAULT_PREFERENCES }
  }
}

/** Rejects when the browser refuses to store it (blocked or full): the panel then keeps the choice and offers a retry. */
export async function savePreferences(changes: Partial<Preferences>): Promise<void> {
  localStorage.setItem(KEY, JSON.stringify({ ...loadPreferences(), ...changes }))
}
