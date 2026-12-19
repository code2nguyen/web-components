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
    result.error = actionError || chat.error?.message
    for (const message of chat.messages) {
      const text = message.parts
        .filter(isTextUIPart)
        .map((part) => part.text)
        .join('\n\n')
      if (text && message.role !== 'system')
        result.messages.push({ id: message.id, role: message.role, text, streaming: running && message === chat.lastMessage && message.role === 'assistant' })
      for (const part of message.parts) {
        if (!isToolUIPart(part)) continue
        const name = getToolName(part)
        const status: Activity['status'] =
          part.state === 'approval-requested'
            ? 'approval'
            : part.state === 'approval-responded'
              ? part.approval.approved
                ? 'approved'
                : 'denied'
              : part.state === 'output-available'
                ? 'done'
                : part.state === 'output-denied'
                  ? 'denied'
                  : part.state === 'output-error'
                    ? 'error'
                    : stopped || result.status === 'error'
                      ? 'error'
                      : 'running'
        result.activity.push({
          id: part.toolCallId,
          label: name === 'readReleaseContext' ? 'Read release context' : 'Publish release brief',
          status,
          approvalId: part.state === 'approval-requested' ? part.approval.id : undefined,
          detail: JSON.stringify({ input: part.input, output: part.output, error: part.errorText }, null, 2),
        })
        if (name === 'publishReleaseBrief' && part.input && typeof (part.input as { markdown?: unknown }).markdown === 'string') {
          result.artifact = { title: 'Release brief · 1.4', markdown: (part.input as { markdown: string }).markdown, sources: releaseSources }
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
  const busy = () => deciding || chat.status === 'submitted' || chat.status === 'streaming'
  return {
    view,
    get writes() {
      return service.writes
    },
    failOnce: fixture.failOnce,
    async send(text: string) {
      if (disposed || busy() || pending() || !text.trim()) return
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
