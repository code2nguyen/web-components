import { LitElement, html, css, unsafeCSS, nothing } from 'lit'
import { repeat } from 'lit/directives/repeat.js'
import { createRef, ref } from 'lit/directives/ref.js'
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
  type WorkspaceState,
} from '../model'
import styles from '../agent-workspace.css?inline'

const icon = (path: string) => html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>`

export class AgentWorkspace extends LitElement {
  static override properties = { state: { attribute: false }, onAction: { attribute: false }, panel: { state: true } }
  static override styles = css`
    ${unsafeCSS(styles)}
  `
  declare state: WorkspaceState
  declare onAction?: (action: WorkspaceAction) => void
  declare private panel: Panel
  private readonly composer = createRef<HTMLElementTagNameMap['c2-chat-input']>()
  private readonly heading = createRef<HTMLHeadingElement>()
  private readonly card = createRef<HTMLElementTagNameMap['c2-button']>()
  private readonly list = createRef<HTMLElementTagNameMap['c2-chat-message-list']>()
  private preview = createPreview(
    () => this.state,
    (next) => (this.state = next),
  )

  override disconnectedCallback() {
    this.preview.cancel()
    super.disconnectedCallback()
  }

  constructor() {
    super()
    this.state = initialState()
    this.panel = 'auto'
  }

  protected override willUpdate() {
    if (!this.state.artifact) this.panel = 'auto'
  }

  private action(action: WorkspaceAction) {
    returnFocus(this.composer.value)
    if (action.type === 'send') this.list.value?.scrollToBottom()
    if (this.onAction) this.onAction(action)
    else this.preview.dispatch(action)
  }

  private submit(event: CustomEvent<string>) {
    const text = event.detail.trim()
    if (!canSend(this.state) || !text) event.preventDefault()
    else this.action({ type: 'send', text })
  }

  private async show(panel: Panel) {
    this.panel = panel
    await this.updateComplete
    const target = panel === 'open' ? this.heading : this.card
    target.value?.focus()
  }

  private tool({ label, status, detail }: Activity) {
    const title = html`${status === 'running' ? html`<c2-spinner aria-hidden="true"></c2-spinner>` : html`<i data-status=${status} aria-hidden="true"></i>`}
      <span>${label}<span class="agent-hidden">. ${activityLabel[status]}</span></span>`
    return detail
      ? html`<c2-details class="agent-tool"
          ><span class="agent-line" slot="title">${title}</span>
          <div class="agent-detail">${detail}</div></c2-details
        >`
      : html`<div class="agent-line">${title}</div>`
  }

  private approval({ item, busy }: Extract<Row, { kind: 'approval' }>) {
    const running = item.status === 'approved'
    const answer = (approved: boolean) => this.action({ type: 'approve', id: item.approvalId!, approved })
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

  private row(row: Row) {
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
        return this.tool(row.item)
      case 'approval':
        return this.approval(row)
      case 'artifact':
        return html`<c2-button ${ref(this.card)} class="agent-file" @click=${() => this.show('open')}>
          <span slot="prefix-icon">${icon(icons.document)}</span>
          <span class="agent-title"><span>${row.artifact.title}</span><span class="agent-open">Open</span></span>
        </c2-button>`
      case 'working':
        return html`<div class="agent-line"><c2-spinner aria-hidden="true"></c2-spinner><span>Working…</span></div>`
      case 'problem':
        return html`<div class="agent-line agent-problem" role="status">
          ${row.alarm ? html`<i data-status="error" aria-hidden="true"></i>` : nothing}<span>${row.text}</span>
          ${row.retry ? html`<c2-link-button @click=${() => this.action({ type: 'retry' })}>Try again</c2-link-button>` : nothing}
        </div>`
    }
  }

  override render() {
    const { status, artifact, messages } = this.state
    const running = status === 'running'
    return html`<section class="agent-workspace" aria-label="Agent workspace" data-panel=${this.panel}>
      <div class="agent-chat" tabindex="-1">
        <header>
          <h2>Release assistant</h2>
          ${
            messages.length
              ? html`<c2-button class="icon" aria-label="New conversation" title="New conversation" @click=${() => this.action({ type: 'reset' })}
                  >${icon(icons.compose)}</c2-button
                >`
              : nothing
          }
        </header>
        <c2-chat-message-list ${ref(this.list)} label="Conversation with release assistant">
          <div slot="empty">
            <strong>What should we release?</strong>
            <span class="agent-suggestions">
              ${suggestions.map((text) => html`<c2-button class="quiet" @click=${() => this.action({ type: 'send', text })}>${text}</c2-button>`)}
            </span>
          </div>
          ${repeat(
            toRows(this.state),
            (row) => row.id,
            (row) => this.row(row),
          )}
        </c2-chat-message-list>
        <footer>
          <c2-chat-input
            ${ref(this.composer)}
            class=${running ? 'running' : ''}
            aria-label="Message to release assistant"
            placeholder=${artifact ? 'Ask for a change…' : 'Ask for a release brief…'}
            @submit-message=${this.submit}
          >
            ${running ? html`<c2-button class="agent-stop" slot="toolbar" aria-label="Stop" title="Stop" @click=${() => this.action({ type: 'stop' })}><i></i></c2-button>` : nothing}
          </c2-chat-input>
        </footer>
      </div>
      ${
        artifact
          ? html`<aside class="agent-result" aria-label=${artifact.title} @keydown=${(event: KeyboardEvent) => event.key === 'Escape' && this.show('closed')}>
              <header>
                <h2 ${ref(this.heading)} tabindex="-1">${artifact.title}</h2>
                <c2-copy-button reveal="always" label="Copy the brief" title="Copy" value=${artifact.markdown}></c2-copy-button>
                <c2-button class="icon" aria-label="Close the brief" title="Close" @click=${() => this.show('closed')}>${icon(icons.close)}</c2-button>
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
}
if (!customElements.get('app-agent-workspace')) customElements.define('app-agent-workspace', AgentWorkspace)
