import '@c2n/components/avatar'
import '@c2n/components/chat-message-list'
import '@c2n/components/chat-message'
import '@c2n/components/chat-input'
import '@c2n/components/button'
import { createSender, defaults, startChat, type ChatOptions } from '../model'

export function mountChat(root: HTMLElement, options: ChatOptions = {}) {
  const list = root.querySelector('c2-chat-message-list')!
  const template = root.querySelector('template')!
  const input = root.querySelector('c2-chat-input')!
  const status = root.querySelector<HTMLElement>('[role="status"]')!
  const retry = document.createElement('c2-button')
  retry.textContent = 'Try again'
  const controller = new AbortController()
  const { signal } = controller
  let chat = startChat(options.initial)
  let rendered = 0

  function render() {
    for (const message of chat.messages.slice(rendered)) {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement
      row.setAttribute('align', message.mine ? 'right' : 'left')
      row.querySelector('[slot="title"]')!.textContent = message.mine ? 'You' : 'Maya'
      const time = row.querySelector('[slot="header-time"]')!
      if (options.showTimes ?? defaults.timestamps) time.textContent = message.time
      else time.remove()
      row.querySelector('.bubble')!.textContent = message.text
      list.append(row)
      rendered++
    }
    input.value = chat.draft
    status.textContent = chat.sending ? 'Sending…' : ''
    if (!chat.sending && chat.failed) {
      const label = document.createElement('span')
      label.textContent = 'Couldn’t send “' + chat.failed.text + '”'
      status.append(label, retry)
    }
  }

  const sender = createSender((change) => {
    chat = change(chat)
    render()
  })
  function send(text: string) {
    input.focus()
    void sender.send(text, chat.failed, options.onSend)
  }
  input.addEventListener('input', () => (chat.draft = input.value), { signal })
  input.addEventListener(
    'submit-message',
    (event) => {
      event.preventDefault()
      send(input.value)
    },
    { signal },
  )
  retry.addEventListener('click', () => send(chat.failed!.text), { signal })
  render()
  return () => {
    controller.abort()
    sender.cancel()
  }
}
