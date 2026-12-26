import { LitElement, html, css, unsafeCSS, nothing, type PropertyValues } from 'lit'
import { ref, createRef } from 'lit/directives/ref.js'
import { repeat } from 'lit/directives/repeat.js'
import '@c2n/components/avatar'
import '@c2n/components/chat-message-list'
import '@c2n/components/chat-message'
import '@c2n/components/chat-input'
import '@c2n/components/link-button'
import { createSender, defaults, returnFocus, startChat, toRows, type ChatOptions, type Message } from '../model'
import styles from '../chat.css?inline'

class ChatElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    showTimes: { type: Boolean, attribute: 'show-times' },
    onSend: { attribute: false },
    messages: { state: true },
  }
  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `
  declare initial?: Message[]
  declare showTimes: boolean
  declare onSend?: ChatOptions['onSend']
  declare private messages: Message[]
  private list = createRef<HTMLElementTagNameMap['c2-chat-message-list']>()
  private input = createRef<HTMLElementTagNameMap['c2-chat-input']>()
  private sender = createSender((change) => (this.messages = change(this.messages)))

  constructor() {
    super()
    this.showTimes = defaults.timestamps
    this.messages = startChat()
  }

  protected override willUpdate(changes: PropertyValues<this>) {
    if (!changes.has('initial')) return
    this.sender.cancel()
    this.messages = startChat(this.initial)
    if (this.input.value) this.input.value.value = ''
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.sender.cancel()
  }

  private send(event: CustomEvent<string>) {
    this.list.value?.scrollToBottom()
    this.sender.send(event.detail, this.onSend)
  }

  private retry(message: Message) {
    returnFocus(this.input.value)
    this.sender.retry(message, this.onSend)
  }

  private discard(message: Message) {
    returnFocus(this.input.value)
    this.sender.discard(message)
  }

  override render() {
    return html`
      <section class="chat-panel">
        <header>
          <c2-avatar name="Maya Chen" initials="MC" aria-hidden="true"></c2-avatar>
          <div><strong>Maya Chen</strong><small>Product designer</small></div>
        </header>
        <c2-chat-message-list ${ref(this.list)} label="Conversation with Maya Chen">
          <span slot="empty">No messages yet. Say hello to Maya.</span>
          ${repeat(
            toRows(this.messages, this.showTimes),
            (m) => m.id,
            (m) => html`
              <c2-chat-message align=${m.mine ? 'right' : 'left'}>
                <span class="sender">${m.mine ? 'You' : 'Maya'}</span>
                <span class="bubble">${m.text}</span>
                ${
                  m.info
                    ? html`
                        <div slot="emotion" role=${m.live ? 'status' : nothing} class=${m.failed ? 'info failed' : 'info'}>
                          <span>${m.info}</span>
                          ${
                            m.failed
                              ? html`
                                  <c2-link-button @click=${() => this.retry(m)}>Try again</c2-link-button>
                                  <c2-link-button @click=${() => this.discard(m)}>Discard</c2-link-button>
                                `
                              : nothing
                          }
                        </div>
                      `
                    : nothing
                }
              </c2-chat-message>
            `,
          )}
        </c2-chat-message-list>
        <footer>
          <c2-chat-input ${ref(this.input)} aria-label="Message" placeholder="Write a message…" @submit-message=${this.send}> </c2-chat-input>
        </footer>
      </section>
    `
  }
}

const tag = 'app-chat'
if (!customElements.get(tag)) customElements.define(tag, ChatElement)
export const Chat = customElements.get(tag) as typeof ChatElement
