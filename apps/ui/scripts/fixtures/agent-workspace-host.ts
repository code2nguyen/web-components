// A consumer-owned service used by the exported-block fixture. It deliberately
// does not import the block's preview model or any model SDK.
type Action = { type: 'send'; text: string } | { type: 'approve'; id: string; approved: boolean } | { type: 'stop' | 'retry' | 'reset' }
type State = {
  status: 'ready' | 'running' | 'approval' | 'stopped' | 'complete'
  messages: { id: string; role: 'user' | 'assistant'; text: string; streaming?: boolean }[]
  activity: { id: string; label: string; status: 'running' | 'approval' | 'done' | 'denied'; approvalId?: string }[]
  artifact?: { title: string; markdown: string; sources: { title: string; snippet: string }[] }
}

export const initialHostState = (): State => ({ status: 'ready', messages: [{ id: 'welcome', role: 'assistant', text: 'Host connected.' }], activity: [] })

export function createHostAction(update: (state: State) => void) {
  let state = initialHostState()
  const set = (next: State) => {
    state = next
    update(state)
  }
  const requestApproval = () =>
    set({
      ...state,
      status: 'approval',
      activity: [{ id: 'external-tool', label: 'Host publication', status: 'approval', approvalId: 'host-approval' }],
      artifact: { title: 'Host draft', markdown: '# Host draft\n\nApp-generated content.', sources: [{ title: 'Host record', snippet: 'Verified by app.' }] },
    })
  return (action: Action) => {
    switch (action.type) {
      case 'send':
        set({
          ...state,
          messages: [...state.messages, { id: 'request', role: 'user', text: action.text }],
          status: 'running',
          activity: [{ id: 'external-tool', label: 'Host publication', status: 'running' }],
        })
        if (action.text !== 'Wait for reply') requestApproval()
        break
      case 'stop':
        set({ ...state, status: 'stopped' })
        break
      case 'retry':
        requestApproval()
        break
      case 'approve':
        if (state.status !== 'approval' || action.id !== 'host-approval') throw new Error('Incorrect approval state or ID')
        set({
          ...state,
          status: 'complete',
          activity: [{ id: 'external-tool', label: 'Host publication', status: action.approved ? 'done' : 'denied' }],
          messages: [...state.messages, { id: 'response', role: 'assistant', text: action.approved ? 'Host approved.' : 'Host declined.' }],
        })
        break
      case 'reset':
        set(initialHostState())
        break
    }
  }
}
