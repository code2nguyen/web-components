export type ActivityStatus = 'running' | 'approval' | 'approved' | 'done' | 'denied' | 'error'
export type WorkspaceStatus = 'ready' | 'running' | 'approval' | 'complete' | 'stopped' | 'error'
export type ChatEntry = { id: string; role: 'user' | 'assistant'; text: string; streaming?: boolean }
export type Activity = { id: string; label: string; status: ActivityStatus; detail?: string; approvalId?: string }
export type Artifact = { title: string; markdown: string; sources: { title: string; snippet: string }[] }
export type WorkspaceState = { messages: ChatEntry[]; activity: Activity[]; artifact?: Artifact; status: WorkspaceStatus; error?: string }
export type WorkspaceAction = { type: 'send'; text: string } | { type: 'approve'; id: string; approved: boolean } | { type: 'stop' | 'retry' | 'reset' }
export type WorkspaceOptions = { initial?: WorkspaceState; onAction?: (action: WorkspaceAction) => void }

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
