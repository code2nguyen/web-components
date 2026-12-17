import { LitElement, html, css, unsafeCSS, nothing, type PropertyValues } from 'lit'
import { ref, createRef } from 'lit/directives/ref.js'
import '@c2n/components/avatar'
import '@c2n/components/chat-message-list'
import '@c2n/components/chat-message'
import '@c2n/components/chat-input'
import '@c2n/components/button'
import { createSender, defaults, startChat, type ChatOptions, type Message } from '../model'
import styles from '../chat.css?inline'

class ChatElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    showTimes: { type: Boolean, attribute: 'show-times' },
    onSend: { attribute: false },
    chat: { state: true },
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
  declare private chat: ReturnType<typeof startChat>
  private input = createRef<HTMLElementTagNameMap['c2-chat-input']>()
  private sender = createSender((change) => (this.chat = change(this.chat)))

  constructor() {
    super()
    this.showTimes = defaults.timestamps
    this.chat = startChat()
  }

  protected override willUpdate(changes: PropertyValues<this>) {
    if (changes.has('initial')) {
      this.sender.cancel()
      this.chat = startChat(this.initial)
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.sender.cancel()
    this.chat = { ...this.chat, sending: false }
  }

  private send(event: Event) {
    event.preventDefault()
    const { failed, draft } = this.chat
    this.input.value?.focus()
    void this.sender.send(event.type === 'click' && failed ? failed.text : draft, failed, this.onSend)
  }

  override render() {
    const { messages, draft, sending, failed } = this.chat
    return html`
      <section class="chat-panel">
        <header>
          <c2-avatar name="Maya Chen" initials="MC" aria-hidden="true"></c2-avatar>
          <div><strong>Maya Chen</strong><small>Product designer</small></div>
        </header>
        <c2-chat-message-list label="Conversation with Maya Chen">
          <span slot="empty">No messages yet. Say hello to Maya.</span>
          ${messages.map(
            (m) => html`
              <c2-chat-message align=${m.mine ? 'right' : 'left'}>
                <span slot="title">${m.mine ? 'You' : 'Maya'}</span>
                ${this.showTimes ? html`<span slot="header-time">${m.time}</span>` : nothing}
                <span class="bubble">${m.text}</span>
              </c2-chat-message>
            `,
          )}
        </c2-chat-message-list>
        <footer>
          <div role="status">
            ${
              sending
                ? 'Sending…'
                : failed
                  ? html`
                      <span>Couldn’t send “${failed.text}”</span>
                      <c2-button @click=${this.send}>Try again</c2-button>
                    `
                  : nothing
            }
          </div>
          <c2-chat-input
            ${ref(this.input)}
            aria-label="Message"
            placeholder="Write a message…"
            .value=${draft}
            @input=${() => (this.chat = { ...this.chat, draft: this.input.value!.value })}
            @submit-message=${this.send}
          >
            <span slot="toolbar">Shift + Enter for a new line</span>
          </c2-chat-input>
        </footer>
      </section>
    `
  }
}

const tag = 'app-chat'
if (!customElements.get(tag)) customElements.define(tag, ChatElement)
export const Chat = customElements.get(tag) as typeof ChatElement
