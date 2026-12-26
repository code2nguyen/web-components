export type Message = { id: string; text: string; mine: boolean; time: string; status?: 'sending' | 'sent' | 'read' | 'failed' }
export type ChatOptions = {
  initial?: Message[]
  showTimes?: boolean
  onSend?: (message: Message, signal: AbortSignal, markRead: () => void) => Promise<void | Message>
}

export const defaults = { history: true, timestamps: true }
export const sample: Message[] = [
  { id: '1', mine: false, text: 'I updated the mobile checkout.', time: '10:24' },
  { id: '2', mine: false, text: 'Can you take a look?', time: '10:24' },
  { id: '3', mine: true, text: 'Looks good! Could we move the total above the button?', time: '10:26', status: 'read' },
  { id: '4', mine: false, text: 'Done. Want to review it together at 3?', time: '10:28' },
]

export const startChat = (initial?: Message[]): Message[] => initial ?? (defaults.history ? sample : [])

const labels = { sending: 'Sending…', sent: 'Sent', read: 'Read', failed: 'Not sent' }

const isOpen = (message?: Message) => message?.status === 'sending' || message?.status === 'failed'

/**
 * Adds the line under each message: the time once per group sent in the same minute, and the delivery of the latest one sent, of the latest one read
 * and of each still on its way or not sent. The message before one of those keeps its own line, so it does not seem to have
 * failed too. Only a line whose delivery can still change is `live`, for a screen reader.
 */
export function toRows(messages: Message[], showTimes = defaults.timestamps) {
  const latest = messages.filter(({ status }) => status === 'sent' || status === 'read').pop()?.id
  const latestRead = messages.filter(({ status }) => status === 'read').pop()?.id
  return messages.map((message, index) => {
    const { id, mine, status, time } = message
    const failed = status === 'failed'
    const next = messages[index + 1]
    const live = isOpen(message) || id === latest
    const delivery = status && (live || id === latestRead || isOpen(next)) ? labels[status] : ''
    const ends = next?.mine !== mine || next.time !== time || isOpen(next)
    return { ...message, failed, live, info: [showTimes && !failed && (ends || delivery) && time, delivery].filter(Boolean).join(' · ') }
  })
}

/** Try again and Discard go away once pressed. Not on touch, where the focus would open the keyboard over the conversation. */
export function returnFocus(field?: HTMLElement | null) {
  if (!matchMedia('(pointer: coarse)').matches) field?.focus()
}

/** A UUID like `crypto.randomUUID()`, also on a page served over plain HTTP, such as one opened from a phone during development. */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  return Array.from(bytes, (byte, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + byte.toString(16).padStart(2, '0')).join('')
}

const holdNextFor = 10_000

// A message joins the conversation at once. They are sent one after the other, so they arrive in order, but a slow answer
// does not hold back the next for long. A retry reuses its ID and keeps its place.
export function createSender(update: (change: (messages: Message[]) => Message[]) => void) {
  const pending = new Map<string, AbortController>()
  const delivered = new Set<AbortController>()
  let queue = Promise.resolve()
  let discarded = 0
  const setStatus = (id: string, status: Message['status'], ...replies: Message[]) =>
    update((messages) => [...messages.map((message) => (message.id === id ? { ...message, status } : message)), ...replies])

  function deliver(message: Message, onSend: ChatOptions['onSend']) {
    const request = new AbortController()
    pending.set(message.id, request)
    queue = queue.then(
      () =>
        new Promise((next) => {
          const timer = setTimeout(next, holdNextFor)
          void attempt(message, onSend, request).finally(() => {
            clearTimeout(timer)
            next()
          })
        }),
    )
  }

  async function attempt({ id, text, mine, time }: Message, onSend: ChatOptions['onSend'], request: AbortController) {
    if (request.signal.aborted) return
    let read = false
    const markRead = () => {
      if (request.signal.aborted) return
      read = true
      delivered.delete(request)
      if (!pending.has(id)) setStatus(id, 'read')
    }
    try {
      const reply = await onSend?.({ id, text, mine, time }, request.signal, markRead)
      if (request.signal.aborted) return
      pending.delete(id)
      if (!read) delivered.add(request)
      if (reply) setStatus(id, 'read', reply)
      else setStatus(id, read ? 'read' : 'sent')
    } catch {
      if (request.signal.aborted) return
      request.abort()
      pending.delete(id)
      setStatus(id, 'failed')
    }
  }

  return {
    /** Stops what is on its way, which can be sent again if the chat stays, and the wait for what is not read yet. */
    cancel() {
      for (const request of delivered) request.abort()
      delivered.clear()
      for (const [id, request] of pending) {
        request.abort()
        setStatus(id, 'failed')
      }
      pending.clear()
      queue = Promise.resolve()
    },
    send(text: string, onSend?: ChatOptions['onSend']) {
      if (!text.trim()) return
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      const message: Message = { id: newId(), text, mine: true, time, status: 'sending' }
      update((messages) => [...messages, message])
      deliver(message, onSend)
    },
    retry(message: Message, onSend?: ChatOptions['onSend']) {
      if (pending.has(message.id)) return
      setStatus(message.id, 'sending')
      deliver(message, onSend)
    },
    discard({ id }: Message) {
      // The second click of a double click can land on another message.
      if (Date.now() - discarded < 500) return
      discarded = Date.now()
      update((messages) => messages.filter((message) => message.id !== id))
    },
  }
}
