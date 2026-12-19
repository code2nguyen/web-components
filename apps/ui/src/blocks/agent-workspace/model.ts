export type ActivityStatus = 'running' | 'approval' | 'approved' | 'done' | 'denied' | 'error'
export type WorkspaceStatus = 'ready' | 'running' | 'approval' | 'complete' | 'stopped' | 'error'
export type ChatEntry = { id: string; role: 'user' | 'assistant'; text: string; streaming?: boolean }
export type Activity = { id: string; label: string; status: ActivityStatus; detail?: string; approvalId?: string }
export type Artifact = { title: string; markdown: string; sources: { title: string; snippet: string }[] }
export type WorkspaceState = { messages: ChatEntry[]; activity: Activity[]; artifact?: Artifact; status: WorkspaceStatus; error?: string }
export type WorkspaceAction = { type: 'send'; text: string } | { type: 'approve'; id: string; approved: boolean } | { type: 'stop' | 'retry' | 'reset' }
export type WorkspaceOptions = { state?: WorkspaceState; initial?: WorkspaceState; onAction?: (action: WorkspaceAction) => void }

export const statusLabel: Record<WorkspaceStatus, string> = {
  ready: 'Ready',
  running: 'Working',
  approval: 'Awaiting approval',
  complete: 'Complete',
  stopped: 'Stopped',
  error: 'Response failed',
}
export const activityLabel: Record<ActivityStatus, string> = {
  running: 'Running',
  approval: 'Needs approval',
  approved: 'Approved',
  done: 'Complete',
  denied: 'Declined',
  error: 'Failed',
}
export const activityTone: Record<ActivityStatus, 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = {
  running: 'info',
  approval: 'warning',
  approved: 'info',
  done: 'success',
  denied: 'neutral',
  error: 'danger',
}
export const initialState = (): WorkspaceState => ({ messages: [], activity: [], status: 'ready' })
export const canSend = (state: WorkspaceState) => state.status !== 'running' && state.status !== 'approval'

// Local preview data and a small scripted interaction. Replace the callback with the host application's service.
export function createPreview(get: () => WorkspaceState, update: (next: WorkspaceState) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let version = 0
  let failed = false
  const cancel = () => {
    version++
    clearTimeout(timer)
    timer = undefined
  }
  const artifact: Artifact = {
    title: 'Release brief · 1.4',
    markdown: '# Release brief\n\n- Improved select keyboard navigation.\n- Coordinated tooltip hover delays.\n- Ranked command search.\n\nReady for review.',
    sources: [
      { title: 'REL-21', snippet: 'Select keyboard navigation' },
      { title: 'REL-24', snippet: 'Tooltip delays' },
      { title: 'REL-27', snippet: 'Command search' },
    ],
  }
  function run(messages: ChatEntry[], fail = false) {
    cancel()
    const request = version
    const id = `draft-${request}`
    update({
      messages: [...messages, { id, role: 'assistant', text: 'Reviewing the release tickets…', streaming: true }],
      activity: [{ id: `${id}-read`, label: 'Read release context', status: 'running' }],
      status: 'running',
    })
    timer = setTimeout(() => {
      if (request !== version) return
      if (fail) {
        update({ messages, activity: [], status: 'error', error: 'Preview response failed. Try again.' })
        return
      }
      update({
        messages: [...messages, { id, role: 'assistant', text: 'I prepared a release brief. Review it before publishing.' }],
        status: 'approval',
        artifact,
        activity: [
          { id: `${id}-read`, label: 'Read release context', status: 'done' },
          {
            id: `${id}-publish`,
            label: 'Publish release brief',
            status: 'approval',
            approvalId: id,
            detail: JSON.stringify({ markdown: artifact.markdown }, null, 2),
          },
        ],
      })
    }, 700)
  }
  function dispatch(action: WorkspaceAction) {
    const state = get()
    switch (action.type) {
      case 'send':
        if (canSend(state) && action.text.trim()) {
          const fail = action.text.trim().toLowerCase() === 'fail' && !failed
          if (fail) failed = true
          run([...state.messages, { id: `user-${version}`, role: 'user', text: action.text }], fail)
        }
        break
      case 'approve': {
        if (state.status !== 'approval' || !state.activity.some((item) => item.approvalId === action.id && item.status === 'approval')) return
        update({
          ...state,
          status: 'complete',
          activity: state.activity.map((item) =>
            item.approvalId === action.id ? { ...item, approvalId: undefined, status: action.approved ? 'done' : 'denied' } : item,
          ),
          messages: [
            ...state.messages,
            {
              id: `result-${version}`,
              role: 'assistant',
              text: action.approved ? 'The preview brief was approved.' : 'Publication declined. The draft stays available.',
            },
          ],
        })
        break
      }
      case 'stop':
        if (state.status === 'running') {
          cancel()
          update({
            ...state,
            status: 'stopped',
            messages: state.messages.map((entry) => ({ ...entry, streaming: false })),
            activity: state.activity.map((item) => ({ ...item, status: 'error' })),
          })
        }
        break
      case 'retry':
        if (state.status === 'error' || state.status === 'stopped')
          run(state.messages[state.messages.length - 1]?.role === 'assistant' ? state.messages.slice(0, -1) : state.messages)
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

export const stepStatus = (item: Activity): 'success' | 'error' | 'skipped' | 'current' | 'running' =>
  item.status === 'done'
    ? 'success'
    : item.status === 'error'
      ? 'error'
      : item.status === 'denied'
        ? 'skipped'
        : item.status === 'approval'
          ? 'current'
          : 'running'
