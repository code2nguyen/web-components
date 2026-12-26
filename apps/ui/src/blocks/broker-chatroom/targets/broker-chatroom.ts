import { LitElement, html, css, unsafeCSS, nothing, type PropertyValues } from 'lit'
import { ref, createRef } from 'lit/directives/ref.js'
import { repeat } from 'lit/directives/repeat.js'
import '@c2n/components/avatar'
import '@c2n/components/chat-message-list'
import '@c2n/components/chat-message'
import '@c2n/components/chat-input'
import '@c2n/components/json-editor'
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
import { createSender, defaults, invalidJson, messageSide, returnFocus, saveOnEnter, startChat, toRows, type ChatOptions, type Message } from '../model'
import styles from '../broker-chatroom.css?inline'

/** Render the message body independently of its editing and delivery controls. */
export function renderBrokerBody(m: ReturnType<typeof startChat>['messages'][number]) {
  return m.grid
    ? html`
        <div class="report" data-type=${m.grid.type}>
          <div class="report-heading">
            <div>
              ${'kind' in m.grid ? html`<small>${m.grid.kind}</small>` : nothing}
              <strong>${m.grid.title}</strong>
            </div>
            ${
              'kind' in m.grid
                ? html`<c2-badge tone=${m.grid.done ? 'success' : 'neutral'}>${m.grid.status}</c2-badge>`
                : m.grid.link
                  ? html`<c2-link-button href=${m.grid.link.href} target="_blank" rel="noopener noreferrer">${m.grid.link.label}&nbsp;↗</c2-link-button>`
                  : nothing
            }
          </div>
          ${
            'kind' in m.grid
              ? html`
                  <dl>
                    ${m.grid.fields.map(
                      ({ label, value }) => html`
                        <div>
                          <dt>${label}</dt>
                          <dd>${value}</dd>
                        </div>
                      `,
                    )}
                    ${
                      m.grid.link
                        ? html`
                            <div>
                              <dt>Based on</dt>
                              <dd>
                                <c2-link-button href=${m.grid.link.href} target="_blank" rel="noopener noreferrer">${m.grid.link.label}&nbsp;↗</c2-link-button>
                              </dd>
                            </div>
                          `
                        : nothing
                    }
                  </dl>
                `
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
                      ${m.grid.cells.map((cell) => html`<span slot=${cell.slot} data-tone=${cell.tone ?? ''} ?data-number=${cell.numeric}>${cell.marker}${cell.value}<small>${cell.note}</small></span>`)}
                    </c2-table>`
          }
        </div>
      `
    : html` <c2-markdown class="bubble" image-policy="click" math="off" breaks value=${m.text}></c2-markdown> `
}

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
  private editor = createRef<HTMLElementTagNameMap['c2-json-editor']>()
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
    this.focusComposer(retryId)
    void this.sender.send(this.chat, this, retryId)
  }

  private discard(id: string) {
    this.focusComposer(id)
    this.sender.discard(id)
  }

  private focusComposer(id?: string) {
    const field = (this.chat.format === 'json' ? this.editor : this.input).value
    if (id) returnFocus(field)
    else field?.focus()
  }

  override render() {
    const { error } = this.chat
    return html`
      <section class="broker-chatroom">
        <header>
          <c2-avatar name="Maya Chen" initials="MC" aria-hidden="true"></c2-avatar>
          <div><strong>Maya Chen</strong><small>Treasury</small></div>
        </header>
        <c2-chat-message-list data-left-only=${this.leftOnly} label="Conversation with Maya Chen">
          <span slot="empty">No messages yet. Say hello to Maya.</span>
          ${repeat(
            toRows(this.chat, this.showTimes, this.leftOnly),
            (m) => m.id,
            (m) => html`
              <c2-chat-message align=${messageSide(m, this.leftOnly)} data-mine=${m.mine}>
                <span class="sender" slot=${m.named ? 'title' : nothing}>${m.sender}</span>
                ${renderBrokerBody(m)}
                <div class="info ${m.failed ? 'failed' : ''}" slot="emotion">
                  <span role=${m.live ? 'status' : nothing}>${m.info}</span>
                  ${
                    m.failed
                      ? html`
                          <c2-link-button @click=${() => this.send(m.id)}>Try again</c2-link-button>
                          <c2-link-button @click=${() => this.discard(m.id)}>Discard</c2-link-button>
                        `
                      : nothing
                  }
                  ${
                    m.delivery
                      ? nothing
                      : html`
                          <div class="message-actions">
                            <c2-copy-button reveal="always" label="Copy message" title="Copy" value=${m.grid?.json ?? m.text}></c2-copy-button>
                            ${
                              m.mine && !m.grid
                                ? html`
                                    <c2-inline-edit
                                      label="Edit message"
                                      title="Edit"
                                      multiline
                                      controls
                                      required
                                      blur-action="none"
                                      value=${m.text}
                                      @keydown=${saveOnEnter}
                                      @edit-commit=${(event: Event) => this.sender.edit(m.id, event, this.onEdit)}
                                      ><span slot="preview"></span
                                    ></c2-inline-edit>
                                  `
                                : nothing
                            }
                            ${
                              m.editable
                                ? html`<c2-link-button aria-label="Edit message" title="Edit" @click=${() => this.sender.editData(m.id)}
                                    ><svg
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      stroke-width="2"
                                      stroke-linecap="round"
                                      stroke-linejoin="round"
                                      aria-hidden="true"
                                    >
                                      <path d="M12 20h9"></path>
                                      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg
                                  ></c2-link-button>`
                                : nothing
                            }
                          </div>
                        `
                  }
                </div>
              </c2-chat-message>
            `,
          )}
        </c2-chat-message-list>
        <footer>
          <div role="status" ?data-unreadable=${error === invalidJson}>${error ? html`<span>${error}</span>` : nothing}</div>

          <div class="composer-pane text-pane" ?inert=${this.chat.format !== 'text'}>
            <div>
              <c2-chat-input
                ${ref(this.input)}
                aria-label="Message"
                placeholder="Write a message…"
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
                      <c2-json-editor
                        ${ref(this.editor)}
                        label="JSON message"
                        hide-line-numbers
                        placeholder="Paste or write JSON…"
                        .text=${this.chat.drafts.json}
                        .schema=${this.chat.composer.schema}
                        .uiSchema=${this.chat.composer.uiSchema}
                        .mode=${this.chat.composer.mode}
                        @mode-change=${this.sender.mode}
                        @input=${() => this.sender.input('json', this.editor.value!.text)}
                      ></c2-json-editor>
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
