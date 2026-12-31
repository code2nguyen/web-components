import { LitElement, css, html, unsafeCSS } from 'lit'
import type { ChatHistory } from '@c2n/components/chat-message-list/chat-history'
import { messageSide, sample, startChat } from '../blocks/broker-chatroom/model'
import { renderBrokerBody } from '../blocks/broker-chatroom/targets/broker-chatroom'
import styles from '../blocks/broker-chatroom/broker-chatroom.css?inline'

type BrokerMessage = ReturnType<typeof startChat>['messages'][number]

// The list renders into its shadow root. Give each mounted row the block's own stylesheet,
// shared across all instances, without leaking the block's selectors into the docs.
class BrokerHistoryMessage extends LitElement {
  static override properties = { message: { attribute: false }, number: { attribute: false } }
  declare message: BrokerMessage
  declare number: number

  static override styles = [
    unsafeCSS(styles),
    css`
      :host {
        display: block;
      }
      .broker-chatroom {
        height: auto;
        display: block;
        container-type: inline-size;
        border: none;
        box-shadow: none;
        background: transparent;
      }
      .broker-chatroom c2-chat-message:last-child {
        transition: none;
        --c2-chat-message__header__title--color: var(--ink);
        --c2-chat-message__time--color: var(--muted);
      }
      .broker-chatroom [slot='title'] {
        padding-inline: 14px 0;
      }
      .broker-chatroom [align='right'] [slot='title'] {
        padding-inline: 0 14px;
      }
      .broker-chatroom c2-chat-message:has(.report) {
        --c2-chat-message__message--max-width: 100%;
      }
    `,
  ]

  override render() {
    const m = this.message
    return html`
      <div class="broker-chatroom">
        <c2-chat-message align=${messageSide(m)} data-mine=${m.mine}>
          <span slot="title">${m.sender}</span>
          <span slot="header-time">${m.time} · #${this.number.toLocaleString('en-US')}</span>
          ${renderBrokerBody(m)}
        </c2-chat-message>
      </div>
    `
  }
}

if (!customElements.get('app-broker-history-message')) customElements.define('app-broker-history-message', BrokerHistoryMessage)

const estimates = { text: 72, table: 330, chart: 252, value: 98, LF: 183, trade: 181 }

export function showBrokerHistory(list: ChatHistory) {
  // Reuse the broker fixtures, including their parsed table cells and chart series. Only the
  // mounted rows create elements, even though all 100,000 messages have a known layout.
  const messages = startChat(sample).messages
  list.estimateItemHeight = ({ item }) => estimates[(item.data as BrokerMessage).grid?.type ?? 'text']
  list.renderItem = ({ item, index }) => html`<app-broker-history-message .message=${item.data} .number=${index + 1}></app-broker-history-message>`
  list.items = Array.from({ length: 100_000 }, (_, index) => {
    const message = messages[index % messages.length]
    return { id: index, text: message.grid?.title ?? message.text ?? '', data: message }
  })
}
