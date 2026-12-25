import { html, render, nothing } from 'lit'
import { repeat } from 'lit/directives/repeat.js'
import '@c2n/components/chat-input'
import '@c2n/components/chat-message'
import '@c2n/components/chat-message-list'
import '@c2n/components/markdown'
import '@c2n/components/citation/citation-list'
import '@c2n/components/details'
import '@c2n/components/badge'
import '@c2n/components/spinner'
import '@c2n/components/steps'
import '@c2n/components/card'
import '@c2n/components/code-viewer'
import '@c2n/components/button'
import {
  activityLabel,
  activityTone,
  canSend,
  createPreview,
  initialState,
  statusLabel,
  type WorkspaceAction,
  type WorkspaceState,
  type WorkspaceOptions,
} from '../model'

export function mountAgentWorkspace(root: HTMLElement, options: WorkspaceOptions = {}) {
  let state = options.state ?? options.initial ?? initialState()
  const preview = createPreview(() => state, setState)
  const action = (action: WorkspaceAction) => {
    if (action.type === 'approve' || action.type === 'stop' || action.type === 'retry') root.querySelector('c2-chat-input')?.focus()
    if (options.onAction) options.onAction(action)
    else preview.dispatch(action)
  }
  const submit = (event: CustomEvent<string>) => {
    if (!canSend(state) || !event.detail.trim()) {
      event.preventDefault()
      return
    }
    action({ type: 'send', text: event.detail.trim() })
  }
  function setState(next: WorkspaceState) {
    state = next
    draw()
  }
  function template() {
    return html`<section class="agent-workspace" aria-label="Agent workspace">
      <header class="agent-header">
        <div>
          <h2>Release assistant</h2>
          <p>Prepare a release brief and review the proposed publication.</p>
        </div>
        <div class="agent-actions">
          <c2-badge tone=${state.status === 'approval' ? 'warning' : 'neutral'}>${statusLabel[state.status]}</c2-badge
          ><c2-button @click=${() => action({ type: 'reset' })}>New conversation</c2-button>
        </div>
      </header>
      <div class="agent-grid">
        <section class="agent-chat" aria-label="Conversation">
          <c2-chat-message-list label="Conversation with release assistant">
            <div class="agent-empty" slot="empty">
              <strong>What should we release?</strong><span>Ask for a release brief. Review it before publishing.</span>
            </div>
            ${repeat(
              state.messages,
              (entry) => entry.id,
              (entry) =>
                html`<c2-chat-message align=${entry.role === 'user' ? 'right' : 'left'}>
                  <span slot="title">${entry.role === 'user' ? 'You' : 'Release assistant'}</span>
                  <div class="agent-message ${entry.role === 'user' ? 'user' : ''}">
                    ${entry.role === 'user' ? entry.text : html`<c2-markdown .value=${entry.text} ?streaming=${entry.streaming ?? false} image-policy="click"></c2-markdown>`}
                  </div>
                </c2-chat-message>`,
            )}
          </c2-chat-message-list>
          <footer class="agent-composer">
            <div class="agent-status" role="status">
              ${state.status === 'running' ? html`<c2-spinner label="Working"></c2-spinner><span>Preparing the response…</span>` : html`<span>${state.error ?? (state.status === 'approval' ? 'Review the proposed action in Activity.' : state.status === 'stopped' ? 'Response stopped.' : '')}</span>`}
              ${state.status === 'running' ? html`<c2-button @click=${() => action({ type: 'stop' })}>Stop</c2-button>` : state.status === 'error' || state.status === 'stopped' ? html`<c2-button @click=${() => action({ type: 'retry' })}>Retry</c2-button>` : nothing}
            </div>
            <c2-chat-input aria-label="Message to release assistant" placeholder="Ask for a release brief…" @submit-message=${submit}
              ><span slot="toolbar">Enter to send · Shift + Enter for a new line</span></c2-chat-input
            >
          </footer>
        </section>
        <aside class="agent-side" aria-label="Activity and artifact">
          <section class="agent-panel">
            <h3>Activity</h3>
            ${state.activity.length ? html`<c2-steps aria-label="Tool progress">${state.activity.map((item) => html`<c2-step label=${item.label} status=${item.status === 'done' ? 'success' : item.status === 'error' ? 'error' : item.status === 'denied' ? 'skipped' : item.status === 'approval' ? 'current' : 'running'}></c2-step>`)}</c2-steps>` : html`<p class="agent-muted">Tool activity will appear here.</p>`}
            ${repeat(
              state.activity,
              (item) => item.id,
              (item) =>
                html`<c2-details class="agent-tool" label=${item.label}
                    ><c2-badge slot="header-content" tone=${activityTone[item.status]}>${activityLabel[item.status]}</c2-badge
                    ><c2-code-viewer
                      theme="github-light-high-contrast"
                      dark-theme="github-dark-default"
                      language="json"
                      .code=${item.detail ?? 'Waiting for tool input…'}
                      wrap
                      copyable
                    ></c2-code-viewer
                  ></c2-details>
                  ${
                    item.status === 'approval' && item.approvalId
                      ? html`<c2-card class="agent-approval"
                          ><strong>Approve ${item.label}?</strong>
                          <p>Review the draft below. This action only publishes after your approval.</p>
                          <div class="agent-actions">
                            <c2-button
                              ?disabled=${state.status !== 'approval'}
                              @click=${() => action({ type: 'approve', id: item.approvalId!, approved: true })}
                              >Approve</c2-button
                            ><c2-button
                              ?disabled=${state.status !== 'approval'}
                              @click=${() => action({ type: 'approve', id: item.approvalId!, approved: false })}
                              >Decline</c2-button
                            >
                          </div></c2-card
                        >`
                      : nothing
                  }`,
            )}
          </section>
          <section class="agent-panel">
            <h3>Release brief</h3>
            ${
              state.artifact
                ? html`<div class="agent-artifact" aria-label=${state.artifact.title}>
                    <c2-markdown .value=${state.artifact.markdown} image-policy="click"></c2-markdown
                    ><c2-citation-list .sources=${state.artifact.sources}></c2-citation-list
                    ><c2-details label="Markdown source"
                      ><c2-code-viewer
                        theme="github-light-high-contrast"
                        dark-theme="github-dark-default"
                        language="markdown"
                        .code=${state.artifact.markdown}
                        wrap
                        copyable
                      ></c2-code-viewer
                    ></c2-details>
                  </div>`
                : html`<p class="agent-muted">A draft appears here when the assistant prepares one.</p>`
            }
          </section>
        </aside>
      </div>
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
