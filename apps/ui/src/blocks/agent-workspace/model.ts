export type ActivityStatus = 'running' | 'approval' | 'approved' | 'unconfirmed' | 'done' | 'denied' | 'error'
export type WorkspaceStatus = 'ready' | 'running' | 'approval' | 'complete' | 'stopped' | 'error'
export type ChatEntry = { id: string; role: 'user' | 'assistant'; text: string; streaming?: boolean }
/**
 * One thing the assistant did or asks to do. With an `approvalId` it can be a question: `label` is the action, `summary`
 * says what it changes, `approveLabel` names the button and `error` why the approved action failed, to answer again.
 * `after` is the ID of the message it follows. Without it, a tool follows the person's last message, and a question or
 * the result comes last. `detail` is what was sent to the tool. An approved action is `approved` while it is carried out:
 * give it its last status once it ends, or `unconfirmed` when it was stopped before its result was known.
 */
export type Activity = {
  id: string
  label: string
  status: ActivityStatus
  detail?: string
  approvalId?: string
  summary?: string
  approveLabel?: string
  error?: string
  after?: string
}
export type Artifact = { title: string; markdown: string; sources: { title: string; snippet: string }[]; after?: string }
export type WorkspaceState = { messages: ChatEntry[]; activity: Activity[]; artifact?: Artifact; status: WorkspaceStatus; error?: string }
/** A message sent while an approval waits takes its place: the assistant answers it with a new proposal. */
export type WorkspaceAction = { type: 'send'; text: string } | { type: 'approve'; id: string; approved: boolean } | { type: 'stop' | 'retry' | 'reset' }
export type WorkspaceOptions = { state?: WorkspaceState; initial?: WorkspaceState; onAction?: (action: WorkspaceAction) => void }

export const suggestions = ['Prepare the 1.4 release brief', 'Write a short brief for 1.4']
export const activityLabel: Record<ActivityStatus, string> = {
  running: 'Running',
  approval: 'Needs approval',
  approved: 'Approved',
  unconfirmed: 'Not confirmed',
  done: 'Complete',
  denied: 'Not done',
  error: 'Failed',
}
export const initialState = (): WorkspaceState => ({ messages: [], activity: [], status: 'ready' })
/** An approved action is being carried out. One that was stopped, or whose response failed, no longer is. */
const acting = ({ status, activity }: WorkspaceState) => status !== 'stopped' && status !== 'error' && activity.some((item) => item.status === 'approved')
export const canSend = (state: WorkspaceState) => state.status !== 'running' && !acting(state)

/**
 * Back to the field once an action is done, since the button that was pressed goes away. On touch the focus would open the
 * keyboard over the conversation, so there it goes to the conversation itself.
 */
export function returnFocus(field?: HTMLElement | null) {
  if (matchMedia('(pointer: coarse)').matches) field?.closest<HTMLElement>('.agent-chat')?.focus({ preventScroll: true })
  else field?.focus()
}

/** The result opens beside the conversation when there is room (`auto`), until the person opens or closes it. */
export type Panel = 'auto' | 'open' | 'closed'
export type Row =
  | { id: string; kind: 'message'; entry: ChatEntry }
  | { id: string; kind: 'tool'; item: Activity }
  | { id: string; kind: 'approval'; item: Activity; busy: boolean }
  | { id: string; kind: 'artifact'; artifact: Artifact }
  | { id: string; kind: 'working' }
  | { id: string; kind: 'problem'; text: string; alarm: boolean; retry: boolean }

/** Puts everything in the order it happened: a message, what the assistant did for it, its answer, then what it asks. */
export function toRows(state: WorkspaceState): Row[] {
  const { messages, activity, artifact, status, error } = state
  const rows: Row[] = []
  const ids = messages.map(({ id }) => id)
  const asked = messages.map(({ role }) => role).lastIndexOf('user')
  const place = ({ after }: { after?: string }, otherwise: number) => (after && ids.includes(after) ? ids.indexOf(after) : otherwise)
  const last = ids.length - 1
  // Nothing still runs once the response is over.
  const over = status === 'complete' || status === 'error'
  const items = activity.filter((item) => item.status !== 'running' || status !== 'stopped')
  const addAfter = (index: number) => {
    for (const item of items)
      if (!item.approvalId && place(item, asked) === index)
        rows.push({ id: 'activity:' + item.id, kind: 'tool', item: item.status === 'running' && over ? { ...item, status: 'denied' } : item })
    if (artifact && place(artifact, last) === index) rows.push({ id: 'artifact', kind: 'artifact', artifact })
    for (const item of items) {
      if (!item.approvalId || place(item, last) !== index) continue
      const approved = item.status === 'approved'
      // The response broke off after a yes. The action may have been carried out, so it is not said to have failed.
      const unconfirmed = item.status === 'unconfirmed' || (approved && !acting(state))
      if (item.status === 'approval' || (approved && !unconfirmed))
        rows.push({ id: 'activity:' + item.id, kind: 'approval', item, busy: approved || status === 'running' })
      else
        rows.push({
          id: 'activity:' + item.id,
          kind: 'tool',
          item: unconfirmed ? { ...item, status: 'unconfirmed', label: item.label + ' (approved, not confirmed)' } : item,
        })
    }
  }
  addAfter(-1)
  messages.forEach((entry, index) => {
    if (entry.text) rows.push({ id: 'message:' + entry.id, kind: 'message', entry })
    addAfter(index)
  })
  const { text, streaming } = messages[last] ?? {}
  const shown = activity.some((item) => item.status === 'running' || item.status === 'approved') || (streaming && text)
  if (status === 'running' && !shown) rows.push({ id: 'working', kind: 'working' })
  if (status === 'stopped') rows.push({ id: 'problem', kind: 'problem', text: 'Stopped.', alarm: false, retry: true })
  if (status === 'error') {
    const alarm = !activity.some((item) => item.status === 'error' && place(item, asked) >= asked)
    rows.push({ id: 'problem', kind: 'problem', text: error ?? 'Something went wrong.', alarm, retry: true })
  }
  // An error in any other state, such as one about a question that waits, has nothing to try again.
  else if (error && status !== 'running') rows.push({ id: 'problem:error', kind: 'problem', text: error, alarm: true, retry: false })
  return rows
}

/** One path per icon, drawn as a line. */
export const icons = {
  compose: 'M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-4 1 1-4z',
  document: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4',
  close: 'M6 6l12 12M18 6L6 18',
}

// Local preview data and a small scripted interaction. Replace the callback with the host application's service.
export function createPreview(get: () => WorkspaceState, update: (next: WorkspaceState) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let version = 0
  let failed = false
  let failPublish = false
  const cancel = () => {
    version++
    clearTimeout(timer)
    timer = undefined
  }
  const later = (change: () => void) => {
    const request = version
    timer = setTimeout(() => {
      if (request === version) change()
    }, 700)
  }
  const brief: Artifact = {
    title: 'Release brief 1.4',
    markdown: `Version 1.4 makes everyday work faster from the keyboard and calmer to look at.

### What’s new

- **Command search** puts the actions you use most at the top.
- **Selects** follow the arrow keys, Home and End.
- **Tooltips** no longer flash as you move along a toolbar.

### Before you update

There is nothing to change. If your app handled arrow keys in selects itself, you can now remove that code.`,
    sources: [
      { title: 'REL-21', snippet: 'Select keyboard navigation' },
      { title: 'REL-24', snippet: 'Tooltip delays' },
      { title: 'REL-27', snippet: 'Command search' },
    ],
  }
  function run(messages: ChatEntry[], activity: Activity[], fail = false) {
    cancel()
    const id = `draft-${version}`
    const after = messages[messages.length - 1].id
    const previous = activity.filter((item) => item.after !== after)
    const again = messages.some(({ role }) => role === 'assistant')
    const read = { id: `${id}-read`, after, detail: 'REL-21, REL-24, REL-27' }
    const { artifact: shown } = get()
    update({
      messages,
      artifact: shown,
      activity: [...previous, { ...read, detail: undefined, label: 'Reading the release tickets', status: 'running' }],
      status: 'running',
    })
    later(() => {
      if (fail) {
        const label = 'Could not read the release tickets'
        update({
          messages,
          artifact: shown,
          activity: [...previous, { ...read, label, status: 'error' }],
          status: 'error',
          error: 'The brief could not be prepared.',
        })
        return
      }
      const text = again
        ? 'This preview is scripted, so the brief stays the same. Your own assistant would rewrite it here.'
        : 'I read the three tickets in this release and wrote a brief. Take a look before it goes out.'
      update({
        messages: [...messages, { id, role: 'assistant', text }],
        status: 'approval',
        artifact: { ...brief, after: id },
        activity: [
          ...previous.map((item): Activity => (item.status === 'approval' ? { ...item, status: 'denied', label: 'Replaced by the draft below' } : item)),
          { ...read, label: 'Read 3 release tickets', status: 'done' },
          {
            id: `${id}-publish`,
            after: id,
            approvalId: id,
            label: 'Publish the release brief',
            summary: 'Everyone in the workspace will see it.',
            approveLabel: 'Publish',
            status: 'approval',
          },
        ],
      })
    })
  }
  function dispatch(action: WorkspaceAction) {
    const state = get()
    const { messages, activity } = state
    switch (action.type) {
      case 'send':
        if (canSend(state) && action.text.trim()) {
          const text = action.text.trim().toLowerCase()
          const fail = text === 'fail' && !failed
          if (fail) failed = true
          failPublish = text === 'fail publish'
          run([...messages, { id: `user-${version}`, role: 'user', text: action.text }], activity, fail)
        }
        break
      case 'approve': {
        if (!activity.some((item) => item.approvalId === action.id && item.status === 'approval')) return
        const settle = (change: Partial<Activity>) => activity.map((item) => (item.approvalId === action.id ? { ...item, ...change } : item))
        if (!action.approved) {
          update({ ...state, error: undefined, status: 'complete', activity: settle({ status: 'denied', label: 'Not published. The draft is still here.' }) })
          break
        }
        update({ ...state, error: undefined, status: 'approval', activity: settle({ status: 'approved', error: undefined }) })
        later(() => {
          if (!failPublish)
            update({ ...state, error: undefined, status: 'complete', activity: settle({ status: 'done', label: 'Published the release brief' }) })
          else update({ ...state, error: undefined, status: 'approval', activity: settle({ status: 'approval', error: 'Not published. The draft is safe.' }) })
          failPublish = false
        })
        break
      }
      case 'stop':
        if (state.status === 'running') {
          cancel()
          update({ ...state, status: 'stopped', activity: activity.filter((item) => item.status !== 'running') })
        }
        break
      case 'retry':
        if (state.status === 'error' || state.status === 'stopped') run(messages, activity)
        break
      case 'reset':
        cancel()
        failed = false
        update(initialState())
        break
    }
  }
  return { dispatch, cancel }
}
