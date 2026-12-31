import { html, render, nothing } from 'lit'
import { repeat } from 'lit/directives/repeat.js'
import '@c2n/components/chat-input'
import '@c2n/components/chat-message'
import '@c2n/components/chat-message-list'
import '@c2n/components/markdown'
import '@c2n/components/markdown/streaming-markdown'
import '@c2n/components/citation/citation-list'
import '@c2n/components/copy-button'
import '@c2n/components/details'
import '@c2n/components/spinner'
import '@c2n/components/button'
import '@c2n/components/link-button'
import {
  activityLabel,
  canSend,
  createPreview,
  icons,
  initialState,
  returnFocus,
  suggestions,
  toRows,
  type Activity,
  type Panel,
  type Row,
  type WorkspaceAction,
  type WorkspaceOptions,
  type WorkspaceState,
} from '../model'

const icon = (path: string) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`

export function mountAgentWorkspace(root: HTMLElement, options: WorkspaceOptions = {}) {
  let state = options.state ?? options.initial ?? initialState()
  let panel: Panel = 'auto'
  const preview = createPreview(() => state, setState)
  const action = (action: WorkspaceAction) => {
    returnFocus(root.querySelector('c2-chat-input'))
    if (action.type === 'send') root.querySelector('c2-chat-message-list')?.scrollToBottom()
    if (options.onAction) options.onAction(action)
    else preview.dispatch(action)
  }
  const submit = (event: CustomEvent<string>) => {
    const text = event.detail.trim()
    if (!canSend(state) || !text) event.preventDefault()
    else action({ type: 'send', text })
  }
  function setState(next: WorkspaceState) {
    state = next
    if (!state.artifact) panel = 'auto'
    draw()
  }
  function show(next: Panel) {
    panel = next
    draw()
    root.querySelector<HTMLElement>(panel === 'open' ? '.agent-result h2' : '.agent-file')?.focus()
  }

  function tool({ label, status, detail }: Activity) {
    const title = html`${status === 'running' ? html`<c2-spinner aria-hidden="true"></c2-spinner>` : html`<i data-status=${status} aria-hidden="true"></i>`}
      <span>${label}<span class="agent-hidden">. ${activityLabel[status]}</span></span>`
    return detail
      ? html`<c2-details class="agent-tool"
          ><span class="agent-line" slot="title">${title}</span>
          <div class="agent-detail">${detail}</div></c2-details
        >`
      : html`<div class="agent-line">${title}</div>`
  }

  function approval({ item, busy }: Extract<Row, { kind: 'approval' }>) {
    const running = item.status === 'approved'
    const answer = (approved: boolean) => action({ type: 'approve', id: item.approvalId!, approved })
    return html`<div class="agent-approval" role="group" aria-label=${item.label}>
      <strong>${item.label}?</strong>
      ${item.error ? html`<p class="agent-line" role="status"><i data-status="error" aria-hidden="true"></i><span>${item.error}</span></p>` : item.summary ? html`<p>${item.summary}</p>` : nothing}
      ${item.detail ? html`<c2-details class="agent-tool" label="Details"><div class="agent-detail">${item.detail}</div></c2-details>` : nothing}
      <div class="agent-actions">
        <c2-button ?running=${running} ?disabled=${busy && !running} @click=${() => answer(true)}>${item.approveLabel ?? 'Approve'}</c2-button>
        <c2-button class="quiet" ?disabled=${busy} @click=${() => answer(false)}>Decline</c2-button>
      </div>
    </div>`
  }

  function content(row: Row) {
    switch (row.kind) {
      case 'message':
        return html`<c2-chat-message align=${row.entry.role === 'user' ? 'right' : 'left'}>
          <span class="agent-hidden">${row.entry.role === 'user' ? 'You' : 'Release assistant'}</span>
          ${
            row.entry.role === 'user'
              ? html`<span class="agent-bubble">${row.entry.text}</span>`
              : html`<c2-streaming-markdown .value=${row.entry.text} ?streaming=${row.entry.streaming ?? false} image-policy="click"></c2-streaming-markdown>`
          }
        </c2-chat-message>`
      case 'tool':
        return tool(row.item)
      case 'approval':
        return approval(row)
      case 'artifact':
        return html`<c2-button class="agent-file" @click=${() => show('open')}>
          <span slot="prefix-icon">${icon(icons.document)}</span>
          <span class="agent-title"><span>${row.artifact.title}</span><span class="agent-open">Open</span></span>
        </c2-button>`
      case 'working':
        return html`<div class="agent-line"><c2-spinner aria-hidden="true"></c2-spinner><span>Working…</span></div>`
      case 'problem':
        return html`<div class="agent-line agent-problem" role="status">
          ${row.alarm ? html`<i data-status="error" aria-hidden="true"></i>` : nothing}<span>${row.text}</span>
          ${row.retry ? html`<c2-link-button @click=${() => action({ type: 'retry' })}>Try again</c2-link-button>` : nothing}
        </div>`
    }
  }

  function template() {
    const { status, artifact, messages } = state
    const running = status === 'running'
    return html`<section class="agent-workspace" aria-label="Agent workspace" data-panel=${panel}>
      <div class="agent-chat" tabindex="-1">
        <header>
          <h2>Release assistant</h2>
          ${
            messages.length
              ? html`<c2-button class="icon" aria-label="New conversation" title="New conversation" @click=${() => action({ type: 'reset' })}
                  >${icon(icons.compose)}</c2-button
                >`
              : nothing
          }
        </header>
        <c2-chat-message-list label="Conversation with release assistant">
          <div slot="empty">
            <strong>What should we release?</strong>
            <span class="agent-suggestions">
              ${suggestions.map((text) => html`<c2-button class="quiet" @click=${() => action({ type: 'send', text })}>${text}</c2-button>`)}
            </span>
          </div>
          ${repeat(
            toRows(state),
            (row) => row.id,
            (row) => content(row),
          )}
        </c2-chat-message-list>
        <footer>
          <c2-chat-input
            class=${running ? 'running' : ''}
            aria-label="Message to release assistant"
            placeholder=${artifact ? 'Ask for a change…' : 'Ask for a release brief…'}
            @submit-message=${submit}
          >
            ${running ? html`<c2-button class="agent-stop" slot="toolbar" aria-label="Stop" title="Stop" @click=${() => action({ type: 'stop' })}><i></i></c2-button>` : nothing}
          </c2-chat-input>
        </footer>
      </div>
      ${
        artifact
          ? html`<aside class="agent-result" aria-label=${artifact.title} @keydown=${(event: KeyboardEvent) => event.key === 'Escape' && show('closed')}>
              <header>
                <h2 tabindex="-1">${artifact.title}</h2>
                <c2-copy-button reveal="always" label="Copy the brief" title="Copy" value=${artifact.markdown}></c2-copy-button>
                <c2-button class="icon" aria-label="Close the brief" title="Close" @click=${() => show('closed')}>${icon(icons.close)}</c2-button>
              </header>
              <div class="agent-document" tabindex="0" role="region" aria-label="Brief">
                <c2-markdown .value=${artifact.markdown} image-policy="click"></c2-markdown>
                <c2-citation-list .sources=${artifact.sources}></c2-citation-list>
              </div>
            </aside>`
          : nothing
      }
    </section>`
  }
  function draw() {
    render(template(), root.querySelector('[data-agent-mount]') ?? root)
  }
  draw()
  return {
    setState,
    cleanup() {
      preview.cancel()
      render(nothing, root.querySelector('[data-agent-mount]') ?? root)
    },
  }
}
