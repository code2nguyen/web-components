import {
  AbstractChat,
  DirectChatTransport,
  ToolLoopAgent,
  isStepCount,
  isTextUIPart,
  isToolUIPart,
  getToolName,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  type ChatState,
  type ChatStatus,
  type UIMessage,
  type InferUITools,
} from 'ai'
import { createFixtureModel } from './fixture-model.ts'
import { createReleaseService, releaseTools, releaseSources } from './release.ts'
import { initialState, type WorkspaceState, type Activity } from './model.ts'

const unfinished = 'Stopped before it finished.'
const unconfirmed = 'Approved, then stopped before it was confirmed. It may have been carried out.'
const labels: Record<string, Partial<Record<Activity['status'], string>>> = {
  readReleaseContext: {
    running: 'Reading the release tickets',
    done: 'Read 3 release tickets',
    error: 'Could not read the release tickets',
    denied: 'Did not read the tickets',
  },
  publishReleaseBrief: {
    running: 'Writing the release brief',
    done: 'Published the release brief',
    error: 'Could not publish the release brief',
    denied: 'Not published',
  },
}

type Message = UIMessage<unknown, never, InferUITools<ReturnType<typeof releaseTools>>>

/** The SDK owns conversation processing. This small state implementation only notifies the view when it changes. */
class State implements ChatState<Message> {
  private currentStatus: ChatStatus = 'ready'
  private currentError?: Error
  private currentMessages: Message[] = []
  private readonly notify: () => void
  constructor(notify: () => void) {
    this.notify = notify
  }
  get status() {
    return this.currentStatus
  }
  set status(value: ChatStatus) {
    this.currentStatus = value
    this.notify()
  }
  get error() {
    return this.currentError
  }
  set error(value: Error | undefined) {
    this.currentError = value
    this.notify()
  }
  get messages() {
    return this.currentMessages
  }
  set messages(value: Message[]) {
    this.currentMessages = value
    this.notify()
  }
  pushMessage(message: Message) {
    this.messages = [...this.messages, message]
  }
  popMessage() {
    this.messages = this.messages.slice(0, -1)
  }
  replaceMessage(index: number, message: Message) {
    this.messages = this.messages.map((entry, i) => (i === index ? message : entry))
  }
  snapshot<T>(value: T): T {
    return structuredClone(value)
  }
}
class ReleaseChat extends AbstractChat<Message> {}

export function createSession(update: (state: WorkspaceState) => void) {
  const service = createReleaseService()
  const fixture = createFixtureModel()
  const tools = releaseTools(service)
  const agent = new ToolLoopAgent({
    model: fixture.model,
    tools,
    stopWhen: isStepCount(4),
    instructions: 'Prepare a release brief from the verified context. Ask for approval before publishing. Never retry a declined publication.',
  })
  let stopped = false
  let disposed = false
  let queued = false
  let actionError: string | undefined
  let deciding = false
  const notify = () => {
    if (disposed || queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!disposed) update(view())
    })
  }
  const state = new State(notify)
  const chat = new ReleaseChat({
    state,
    transport: new DirectChatTransport({ agent, onError: (error) => (error instanceof Error ? error.message : 'The response failed.') }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onFinish: ({ isAbort }) => {
      stopped ||= isAbort
      notify()
    },
  })

  function pending() {
    return chat.lastMessage?.parts.find((part) => isToolUIPart(part) && part.state === 'approval-requested')
  }
  function view(): WorkspaceState {
    const result = initialState()
    const question = pending()
    const running = chat.status === 'submitted' || chat.status === 'streaming' || deciding
    result.status = running
      ? 'running'
      : pending()
        ? 'approval'
        : actionError || chat.status === 'error'
          ? 'error'
          : stopped
            ? 'stopped'
            : chat.messages.length
              ? 'complete'
              : 'ready'
    // The question that waits shows its own error.
    result.error = (question ? undefined : actionError) || chat.error?.message
    for (const message of chat.messages) {
      if (message.role === 'system') continue
      // What an earlier response left unfinished, because it was stopped, stays so.
      const current = message === chat.lastMessage
      const streaming = running && current && message.role === 'assistant'
      // A response is a list of parts. Each text is a message of its own, and a tool follows the text that came before it.
      for (const [index, part] of message.parts.entries()) {
        const after = result.messages[result.messages.length - 1]?.id
        if (isTextUIPart(part) && part.text)
          result.messages.push({ id: `${message.id}-${index}`, role: message.role, text: part.text, streaming: streaming && part.state === 'streaming' })
        if (!isToolUIPart(part)) continue
        const name = getToolName(part)
        const status: Activity['status'] =
          part.state === 'approval-requested'
            ? 'approval'
            : part.state === 'approval-responded'
              ? !part.approval.approved
                ? 'denied'
                : current
                  ? 'approved'
                  : 'unconfirmed'
              : part.state === 'output-available'
                ? 'done'
                : part.state === 'output-denied'
                  ? 'denied'
                  : part.state === 'output-error'
                    ? part.errorText === unconfirmed
                      ? 'unconfirmed'
                      : part.errorText === unfinished
                        ? 'denied'
                        : 'error'
                    : !current
                      ? 'denied'
                      : result.status === 'error'
                        ? 'error'
                        : 'running'
        result.activity.push({
          id: part.toolCallId,
          after,
          status,
          label: labels[name]?.[status] ?? 'Publish the release brief',
          ...(name === 'readReleaseContext'
            ? { detail: part.errorText ?? (status === 'done' ? releaseSources.map(({ title }) => title).join(', ') : undefined) }
            : {
                approvalId: 'approval' in part ? part.approval?.id : undefined,
                summary: 'It goes to the local release log of this demo.',
                error: actionError,
                approveLabel: 'Publish',
                detail: part.errorText,
              }),
        })
        // The brief that waits for an answer is the one to show, not another one of the same response.
        if (
          name === 'publishReleaseBrief' &&
          (!question || part === question) &&
          part.input &&
          typeof (part.input as { markdown?: unknown }).markdown === 'string'
        ) {
          result.artifact = { title: 'Release brief 1.4', markdown: (part.input as { markdown: string }).markdown, sources: releaseSources, after }
        }
      }
    }
    return result
  }
  async function attempt(action: () => Promise<void>) {
    actionError = undefined
    stopped = false
    chat.clearError()
    try {
      await action()
    } catch (error) {
      actionError = error instanceof Error ? error.message : 'The response failed.'
    }
    notify()
  }
  // Before a new request, which takes the place of a question that still waits: the question is answered with no, and a
  // tool that was stopped says so. The model needs a result for each of its calls.
  function settle() {
    const last = chat.lastMessage
    if (!last) return
    const parts = last.parts.map((part) => {
      if (!isToolUIPart(part) || part.state.startsWith('output-')) return part
      const answered = part.state === 'approval-responded' && !part.approval.approved
      const change =
        part.state === 'approval-requested' || answered
          ? { state: 'output-denied', approval: { id: part.approval.id, approved: false } }
          : { state: 'output-error', input: part.input ?? {}, errorText: part.state === 'approval-responded' ? unconfirmed : unfinished }
      return { ...part, ...change } as unknown as Message['parts'][number]
    })
    state.messages = state.messages.map((message) => (message === last ? { ...message, parts } : message))
  }
  const busy = () => deciding || chat.status === 'submitted' || chat.status === 'streaming'
  return {
    view,
    get writes() {
      return service.writes
    },
    failOnce: fixture.failOnce,
    async send(text: string) {
      if (disposed || busy() || !text.trim()) return
      settle()
      await attempt(() => chat.sendMessage({ text: text.trim() }))
    },
    async approve(id: string, approved: boolean) {
      if (disposed || busy()) return
      const part = pending()
      if (!part || !isToolUIPart(part) || part.state !== 'approval-requested' || part.approval.id !== id || getToolName(part) !== 'publishReleaseBrief') return
      deciding = true
      actionError = undefined
      notify()
      try {
        if (approved) service.approve(part.toolCallId, part.input)
        await chat.addToolApprovalResponse({ id, approved })
      } catch (error) {
        actionError = error instanceof Error ? error.message : 'Approval failed.'
      } finally {
        deciding = false
        notify()
      }
    },
    async stop() {
      if (disposed || !busy()) return
      stopped = true
      await chat.stop()
      notify()
    },
    async retry() {
      if (disposed || busy() || pending() || !chat.messages.length) return
      await attempt(() => chat.regenerate())
    },
    async dispose() {
      disposed = true
      await chat.dispose()
    },
  }
}
