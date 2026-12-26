import '@c2n/components/avatar'
import '@c2n/components/chat-message-list'
import '@c2n/components/chat-message'
import '@c2n/components/chat-input'
import '@c2n/components/link-button'
import { createSender, returnFocus, startChat, toRows, type ChatOptions } from '../model'

export function mountChat(root: HTMLElement, options: ChatOptions = {}) {
  const list = root.querySelector('c2-chat-message-list')!
  const template = root.querySelector('template')!
  const input = root.querySelector('c2-chat-input')!
  const controller = new AbortController()
  const { signal } = controller
  let messages = startChat(options.initial)
  const rows = new Map<string, HTMLElement>()

  function render() {
    for (const [id, row] of rows) {
      if (messages.some((message) => message.id === id)) continue
      row.remove()
      rows.delete(id)
    }
    for (const message of toRows(messages, options.showTimes)) {
      let row = rows.get(message.id)
      if (!row) {
        row = template.content.firstElementChild!.cloneNode(true) as HTMLElement
        row.setAttribute('align', message.mine ? 'right' : 'left')
        row.querySelector('.sender')!.textContent = message.mine ? 'You' : 'Maya'
        row.querySelector('.bubble')!.textContent = message.text
        rows.set(message.id, row)
        list.append(row)
      }
      let info = row.querySelector('.info')
      if (!message.info) {
        info?.remove()
        continue
      }
      if (!info) {
        info = document.createElement('div')
        info.slot = 'emotion'
        info.className = 'info'
        info.append(document.createElement('span'))
        row.append(info)
      }
      if (message.live) info.setAttribute('role', 'status')
      else info.removeAttribute('role')
      const label = info.firstElementChild!
      if (label.textContent === message.info) continue
      label.textContent = message.info
      info.classList.toggle('failed', message.failed)
      info.querySelectorAll('c2-link-button').forEach((action) => action.remove())
      if (message.failed) {
        info.append(
          button('Try again', () => sender.retry(message, options.onSend)),
          button('Discard', () => sender.discard(message)),
        )
      }
    }
  }

  function button(text: string, action: () => void) {
    const element = document.createElement('c2-link-button')
    element.textContent = text
    element.addEventListener(
      'click',
      () => {
        returnFocus(input)
        action()
      },
      { signal },
    )
    return element
  }

  const sender = createSender((change) => {
    messages = change(messages)
    render()
  })
  input.addEventListener(
    'submit-message',
    (event) => {
      list.scrollToBottom()
      sender.send(event.detail, options.onSend)
    },
    { signal },
  )
  render()
  return () => {
    sender.cancel()
    controller.abort()
  }
}
