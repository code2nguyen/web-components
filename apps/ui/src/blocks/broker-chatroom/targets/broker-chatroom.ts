import { LitElement, html, css, unsafeCSS, nothing, type PropertyValues } from 'lit'
import { ref, createRef } from 'lit/directives/ref.js'
import '@c2n/components/avatar'
import '@c2n/components/chat-message-list'
import '@c2n/components/chat-message'
import '@c2n/components/chat-input'
import '@c2n/components/code-editor'
import '@c2n/components/badge'
import '@c2n/components/button'
import '@c2n/components/markdown'
import '@c2n/components/inline-edit'
import '@c2n/components/link-button'
import '@c2n/components/button-group'
import '@c2n/components/chart/line-chart'
import '@c2n/components/stat'
import '@c2n/components/table'
import '@c2n/components/copy-button'
import { createSender, defaults, messageSide, startChat, type ChatOptions, type Message } from '../model'
import styles from '../broker-chatroom.css?inline'

class BrokerChatroomElement extends LitElement {
  static override properties = {
    currentUser: { attribute: 'current-user' },
    initial: { attribute: false },
    leftOnly: { type: Boolean, attribute: 'left-only' },
    showTimes: { type: Boolean, attribute: 'show-times' },
    onEdit: { attribute: false },
    onEditData: { attribute: false },
    onSend: { attribute: false },
    subscribe: { attribute: false },
    chat: { state: true },
  }
  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    /* Preserve the space, but don't accept drafts until the island can listen for edits. */
    :host(:not(:defined)) footer,
    footer:has(c2-chat-input[defer-hydration]) {
      visibility: hidden;
    }
    ${unsafeCSS(styles)}
  `
  declare currentUser?: string
  declare initial?: Message[]
  declare leftOnly: boolean
  declare showTimes: boolean
  declare onEdit?: ChatOptions['onEdit']
  declare onEditData?: ChatOptions['onEditData']
  declare onSend?: ChatOptions['onSend']
  declare subscribe?: ChatOptions['subscribe']
  private unsubscribe?: () => void
  declare private chat: ReturnType<typeof startChat>
  private editor = createRef<HTMLElementTagNameMap['c2-code-editor']>()
  private input = createRef<HTMLElementTagNameMap['c2-chat-input']>()
  private sender = createSender((change) => (this.chat = change(this.chat)))

  constructor() {
    super()
    this.showTimes = defaults.timestamps
    this.leftOnly = defaults.leftOnly
    this.chat = startChat()
  }

  protected override willUpdate(changes: PropertyValues<this>) {
    if (changes.has('initial')) {
      this.sender.cancel()
      this.chat = startChat(this.initial)
    }
  }

  override connectedCallback() {
    super.connectedCallback()
    if (this.hasUpdated) this.listen()
  }

  protected override updated(changes: PropertyValues<this>) {
    if (changes.has('subscribe')) this.listen()
  }

  private listen() {
    this.unsubscribe?.()
    this.unsubscribe = this.isConnected ? this.subscribe?.(this.sender.receive) : undefined
  }

  override disconnectedCallback() {
    this.unsubscribe?.()
    this.unsubscribe = undefined
    super.disconnectedCallback()
    this.sender.cancel()
    this.chat = {
      ...this.chat,
      messages: this.chat.messages.map((row) => (row.delivery ? { ...row, delivery: { ...row.delivery, failed: true } } : row)),
    }
  }

  private submit(event: Event) {
    event.preventDefault()
    this.send()
  }

  private send(retryId?: string) {
    const field = this.chat.format === 'json' ? this.editor : this.input
    field.value?.focus()
    void this.sender.send(this.chat, this, retryId)
  }

  override render() {
    const { messages, error } = this.chat
    return html`
      <section class="broker-chatroom">
        <header>
          <c2-avatar name="Maya Chen" initials="MC" aria-hidden="true"></c2-avatar>
          <div><strong>Maya Chen</strong><small>Treasury</small></div>
        </header>
        <c2-chat-message-list data-left-only=${this.leftOnly} label="Conversation with Maya Chen">
          <span slot="empty">No messages yet. Say hello to Maya.</span>
          ${messages.map(
            (m) => html`
              <c2-chat-message align=${messageSide(m, this.leftOnly)} data-mine=${m.mine}>
                <span slot="title">${m.sender}</span>
                ${this.showTimes ? html`<span slot="header-time">${m.time}</span>` : nothing}
                ${
                  m.grid
                    ? html`
                        <div class="report" data-type=${m.grid.type}>
                          <div class="report-heading">
                            ${m.grid.type === 'LF' ? html` <c2-badge tone="primary">Request</c2-badge> ` : nothing}
                            ${m.grid.type === 'trade' ? html` <c2-badge tone="success">Trade</c2-badge> ` : nothing}
                            <strong>${m.grid.title}</strong>
                            ${
                              m.grid.type === 'trade'
                                ? html`
                                    <b>${m.grid.terms}</b>
                                    <small>${m.grid.details}</small>
                                  `
                                : nothing
                            }
                            ${
                              m.grid.link && m.grid.type !== 'LF'
                                ? html`
                                    <c2-link-button href=${m.grid.link.href} target="_blank" rel="noopener noreferrer">${m.grid.link.label} ↗</c2-link-button>
                                  `
                                : nothing
                            }
                            ${
                              m.grid.type === 'LF'
                                ? html` <c2-badge tone=${m.grid.filled ? 'success' : 'neutral'}>${m.grid.filled ? '✓ ' : ''}${m.grid.status}</c2-badge> `
                                : nothing
                            }
                            ${
                              m.grid.type === 'trade'
                                ? html` <c2-badge tone=${m.grid.booked ? 'success' : 'neutral'}>${m.grid.booked ? '✓ ' : ''}${m.grid.status}</c2-badge> `
                                : nothing
                            }
                          </div>
                          ${
                            m.grid.type === 'LF'
                              ? html`
                                  <dl>
                                    <div>
                                      <dt>Side</dt>
                                      <dd>${m.grid.side}</dd>
                                    </div>
                                    <div>
                                      <dt>Size</dt>
                                      <dd>${m.grid.size}</dd>
                                    </div>
                                    <div>
                                      <dt>Level</dt>
                                      <dd>${m.grid.level}</dd>
                                    </div>
                                    ${
                                      m.grid.link
                                        ? html`
                                            <div>
                                              <dt>Based on</dt>
                                              <dd>
                                                <c2-link-button href=${m.grid.link.href} target="_blank" rel="noopener noreferrer"
                                                  >${m.grid.link.label} ↗</c2-link-button
                                                >
                                              </dd>
                                            </div>
                                          `
                                        : nothing
                                    }
                                  </dl>
                                `
                              : m.grid.type === 'trade'
                                ? nothing
                                : m.grid.type === 'value'
                                  ? html`<c2-stat value=${m.grid.metric}></c2-stat>`
                                  : m.grid.type === 'chart'
                                    ? html`<c2-line-chart
                                        aria-label=${m.grid.title}
                                        label-field="label"
                                        x-type="category"
                                        points="always"
                                        reference-lines=${m.grid.references}
                                        .data=${m.grid.points}
                                        .series=${m.grid.series}
                                      ></c2-line-chart>`
                                    : html`<c2-table aria-label=${m.grid.title} columns=${m.grid.columns} rows=${m.grid.rows}>
                                        ${m.grid.cells.map((cell) => html`<span slot=${cell.slot} data-tone=${cell.tone ?? ''}>${cell.marker}${cell.value}<small>${cell.note}</small></span>`)}
                                      </c2-table>`
                          }
                        </div>
                      `
                    : html` <c2-markdown class="bubble" image-policy="click" math="off" breaks value=${m.text}></c2-markdown> `
                }
                <div class="message-actions" slot="emotion">
                  ${m.edited ? html`<small>Edited</small>` : nothing}
                  <c2-copy-button label="Copy message" value=${m.grid?.json ?? m.text}>Copy<span slot="copied-label">Copied</span></c2-copy-button>
                  ${
                    m.mine && !m.grid
                      ? html`
                          <c2-inline-edit
                            label="Edit message"
                            multiline
                            controls
                            required
                            blur-action="none"
                            value=${m.text}
                            @edit-commit=${(event: Event) => this.sender.edit(m.id, event, this.onEdit)}
                            ><span slot="preview">Edit</span></c2-inline-edit
                          >
                        `
                      : nothing
                  }
                  ${m.mine && m.grid && !this.chat.editing ? html`<c2-link-button aria-label="Edit message" @click=${() => this.sender.editData(m.id)}>Edit</c2-link-button>` : nothing}
                </div>
                ${
                  m.delivery
                    ? html`
                        <div class="delivery" slot="emotion" role="status">
                          ${m.delivery.failed ? html`<span>Not sent</span><c2-link-button @click=${() => this.send(m.id)}>Try again</c2-link-button>` : 'Sending…'}
                        </div>
                      `
                    : nothing
                }
              </c2-chat-message>
            `,
          )}
        </c2-chat-message-list>
        <footer>
          <div role="status">${error ? html`<span>${error}</span>` : nothing}</div>

          <div class="composer-pane text-pane" ?inert=${this.chat.format !== 'text'}>
            <div>
              <c2-chat-input
                ${ref(this.input)}
                aria-label="Message"
                placeholder="Write a message… Markdown supported"
                .value=${this.chat.drafts.text}
                @input=${() => this.sender.input('text', this.input.value!.value)}
                @submit-message=${this.submit}
              ></c2-chat-input>
            </div>
          </div>
          <div class="composer-pane json-pane" ?inert=${this.chat.format !== 'json'}>
            <div>
              ${
                !this.chat.drafts.json
                  ? html`
                      <div class="examples">
                        Examples
                        <c2-link-button aria-label="Table example" @click=${() => this.sender.example('table')}>Table</c2-link-button>
                        <c2-link-button aria-label="Chart example" @click=${() => this.sender.example('chart')}>Chart</c2-link-button>
                        <c2-link-button aria-label="Value example" @click=${() => this.sender.example('value')}>Value</c2-link-button>
                        <c2-link-button aria-label="LF example" title="Looking forward" @click=${() => this.sender.example('LF')}>LF</c2-link-button>
                        <c2-link-button aria-label="Trade example" @click=${() => this.sender.example('trade')}>Trade</c2-link-button>
                      </div>
                    `
                  : nothing
              }
              ${
                this.chat.jsonOpened
                  ? html`
                      <c2-code-editor
                        ${ref(this.editor)}
                        aria-label="JSON message"
                        language="json"
                        wrap
                        placeholder="Paste or write JSON…"
                        .value=${this.chat.drafts.json}
                        ?error=${!!error}
                        @input=${() => this.sender.input('json', this.editor.value!.value)}
                      ></c2-code-editor>
                    `
                  : nothing
              }
            </div>
          </div>
          <div class="composer-tools">
            ${this.chat.editing ? html`<c2-link-button @click=${() => this.sender.cancelEdit()}>Cancel</c2-link-button>` : nothing}
            <c2-button-group
              ?hidden=${!!this.chat.editing}
              appearance="segmented"
              aria-label="Message format"
              value=${this.chat.format}
              @change=${(event: Event) => this.sender.format(event)}
              ><c2-button value="text">Text</c2-button><c2-button value="json">JSON</c2-button></c2-button-group
            >
            <div class="json-actions" ?inert=${this.chat.format !== 'json'}>
              <c2-link-button ?disabled=${!this.chat.drafts.json.trim()} @click=${() => this.sender.formatJson()}>Format</c2-link-button>
              <c2-button aria-label="${this.chat.editing ? 'Save' : 'Send message'}" ?disabled=${!this.chat.drafts.json.trim()} @click=${() => this.send()}
                >${this.chat.editing ? 'Save' : html`<svg viewBox="1 -2 25 25" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4ZM22 2 11 13"></path></svg>`}</c2-button
              >
            </div>
          </div>
        </footer>
      </section>
    `
  }
}

const tag = 'app-broker-chatroom'
if (!customElements.get(tag)) customElements.define(tag, BrokerChatroomElement)
export const BrokerChatroom = customElements.get(tag) as typeof BrokerChatroomElement
