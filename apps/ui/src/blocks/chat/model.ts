export type Message = { id: string; text: string; mine: boolean; time: string }
export type ChatOptions = {
  initial?: Message[]
  showTimes?: boolean
  onSend?: (message: Message, signal: AbortSignal) => Promise<void | Message>
}

export const defaults = { history: true, timestamps: true }
export const sample: Message[] = [
  { id: '1', mine: false, text: 'I updated the mobile checkout. Can you take a look?', time: '10:24' },
  { id: '2', mine: true, text: 'Looks good! Could we move the total above the button?', time: '10:26' },
  { id: '3', mine: false, text: 'Done. Want to review it together at 3?', time: '10:28' },
]

export function startChat(initial = defaults.history ? sample : []) {
  return { messages: initial, draft: '', sending: false, failed: null as Message | null }
}

type ChatState = ReturnType<typeof startChat>

// Each conversation has one request in flight. A retry reuses its message ID.
export function createSender(update: (change: (state: ChatState) => ChatState) => void) {
  let pending: AbortController | undefined
  return {
    cancel() {
      pending?.abort()
      pending = undefined
    },
    async send(text: string, failed: Message | null, onSend?: ChatOptions['onSend']) {
      if (pending || !text.trim()) return
      const message: Message =
        failed?.text === text
          ? failed
          : {
              id: crypto.randomUUID(),
              text,
              mine: true,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            }
      const request = new AbortController()
      pending = request
      update((state) => ({ ...state, sending: true }))
      try {
        const reply = await onSend?.({ ...message }, request.signal)
        if (request.signal.aborted) return
        update((state) => ({
          ...state,
          messages: [...state.messages, message, ...(reply ? [reply] : [])],
          draft: state.draft === text ? '' : state.draft,
          failed: null,
          sending: false,
        }))
      } catch {
        if (!request.signal.aborted) update((state) => ({ ...state, failed: message, sending: false }))
      } finally {
        if (pending === request) pending = undefined
      }
    },
  }
}
