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
import { createSender, defaults, messageSide, startChat, type ChatOptions } from '../model'

export function mountBrokerChatroom(root: HTMLElement, options: ChatOptions = {}) {
  const list = root.querySelector('c2-chat-message-list')!
  list.dataset.leftOnly = String(options.leftOnly ?? defaults.leftOnly)
  const template = root.querySelector('template')!
  const reportTemplate = root.querySelector<HTMLTemplateElement>('template.reportTemplate')!
  const input = root.querySelector('c2-chat-input')!
  const status = root.querySelector<HTMLElement>('[role="status"]')!
  const controller = new AbortController()
  const { signal } = controller
  const examples = root.querySelector<HTMLElement>('.examples')!
  const textPane = root.querySelector<HTMLElement>('.text-pane')!
  const jsonPane = root.querySelector<HTMLElement>('.json-pane')!
  const format = root.querySelector('.composer-tools c2-button-group')!
  const jsonTemplate = root.querySelector<HTMLTemplateElement>('.json-template')!
  const jsonControls = document.importNode(jsonTemplate.content, true)
  const editor = jsonControls.querySelector('c2-code-editor')!
  const actions = root.querySelector<HTMLElement>('.json-actions')!
  const pretty = actions.querySelector('c2-link-button')!
  const sendJson = actions.querySelector('c2-button')!
  const plane = sendJson.querySelector('svg')!
  let chat = startChat(options.initial)
  let rendered = 0
  const deliveries = new Map<number, HTMLElement>()

  const cancelEdit = root.querySelector<HTMLElement>('.cancel-edit')!
  function renderReport(grid: NonNullable<(typeof chat.messages)[number]['grid']>) {
    const card = document.importNode(reportTemplate.content, true)
    const title = card.querySelector('strong')!
    title.textContent = grid.title
    card.querySelector<HTMLElement>('.report')!.dataset.type = grid.type
    const table = card.querySelector('c2-table')!
    table.setAttribute('aria-label', grid.title)
    const link = card.querySelector('c2-link-button')!
    if (grid.link) {
      link.href = grid.link.href
      link.textContent = grid.link.label + ' ↗'
    } else link.remove()
    if (grid.type === 'LF' || grid.type === 'trade') {
      const badge = document.createElement('c2-badge')
      badge.tone = grid.type === 'LF' ? 'primary' : 'success'
      badge.textContent = grid.type === 'LF' ? 'Request' : 'Trade'
      title.before(badge)
      const status = document.createElement('c2-badge')
      const confirmed = grid.type === 'LF' ? grid.filled : grid.booked
      status.tone = confirmed ? 'success' : 'neutral'
      status.textContent = (confirmed ? '✓ ' : '') + grid.status
      title.parentElement!.append(status)
      if (grid.type === 'trade') {
        const terms = document.createElement('b')
        const details = document.createElement('small')
        terms.textContent = grid.terms
        details.textContent = grid.details
        title.after(terms, details)
        table.remove()
      } else {
        const fields = document.importNode(root.querySelector<HTMLTemplateElement>('.request-details')!.content, true)
        const [side, size, level, basedOn] = fields.querySelectorAll('dd')
        side.textContent = grid.side
        size.textContent = grid.size
        level.textContent = grid.level
        if (grid.link) basedOn.append(link)
        else basedOn.parentElement!.remove()
        table.replaceWith(fields)
      }
    } else if (grid.type === 'value') {
      const stat = document.createElement('c2-stat')
      stat.value = grid.metric
      table.replaceWith(stat)
    } else if (grid.type === 'chart') {
      const chart = document.createElement('c2-line-chart')
      chart.setAttribute('aria-label', grid.title)
      chart.setAttribute('label-field', 'label')
      chart.setAttribute('x-type', 'category')
      chart.setAttribute('points', 'always')
      chart.setAttribute('reference-lines', grid.references)
      chart.data = grid.points
      chart.series = grid.series
      table.replaceWith(chart)
    } else {
      table.setAttribute('columns', grid.columns)
      table.setAttribute('rows', grid.rows)
      for (const cell of grid.cells) {
        const value = document.createElement('span')
        value.slot = cell.slot
        value.dataset.tone = cell.tone ?? ''
        value.textContent = cell.marker + cell.value
        const note = document.createElement('small')
        note.textContent = cell.note ?? ''
        value.append(note)
        table.append(value)
      }
    }
    return card
  }

  function render() {
    for (const message of chat.messages.slice(rendered)) {
      const row = document.importNode(template.content.firstElementChild!, true) as HTMLElement
      row.setAttribute('align', messageSide(message, options.leftOnly))
      row.dataset.mine = String(message.mine)
      row.querySelector('[slot="title"]')!.textContent = message.sender
      const time = row.querySelector('[slot="header-time"]')!
      if (options.showTimes ?? defaults.timestamps) time.textContent = message.time
      else time.remove()
      const bubble = row.querySelector('c2-markdown')!
      if (message.grid) {
        row.querySelector('c2-inline-edit')!.remove()
        const copy = row.querySelector('c2-copy-button')!
        copy.value = message.grid.json
        const edit = row.querySelector('c2-link-button')!
        if (!message.mine) edit.remove()
        else edit.addEventListener('click', () => sender.editData(message.id), { signal })
        const card = renderReport(message.grid)
        bubble.replaceWith(card)
      } else {
        row.querySelector('c2-link-button')!.remove()
        bubble.value = message.text
        const copy = row.querySelector('c2-copy-button')!
        copy.value = message.text
        const edit = row.querySelector('c2-inline-edit')!
        if (!message.mine) edit.remove()
        else {
          edit.value = message.text
          edit.addEventListener(
            'edit-commit',
            (event) => {
              sender.edit(message.id, event, options.onEdit)
              bubble.value = copy.value = event.detail.value
              if (!row.querySelector('small')) {
                const flag = document.createElement('small')
                flag.textContent = 'Edited'
                copy.before(flag)
              }
            },
            { signal },
          )
        }
      }
      if (message.delivery) {
        const status = document.createElement('div')
        status.className = 'delivery'
        status.slot = 'emotion'
        status.role = 'status'
        row.append(status)
        deliveries.set(rendered, status)
      }
      list.append(row)
      rendered++
    }
    for (const [index, indicator] of deliveries) {
      const { id, delivery } = chat.messages[index]
      if (!delivery) {
        indicator.remove()
        deliveries.delete(index)
      } else if (delivery.failed && !indicator.querySelector('c2-link-button')) {
        const error = document.createElement('span')
        error.textContent = 'Not sent'
        const retry = document.createElement('c2-link-button')
        retry.textContent = 'Try again'
        retry.addEventListener('click', () => send(id), { signal })
        indicator.replaceChildren(error, retry)
      } else if (!delivery.failed && indicator.textContent !== 'Sending…') {
        indicator.textContent = 'Sending…'
      }
    }
    if (chat.editing || !cancelEdit.hidden) {
      chat.messages.forEach((message, index) => {
        if (!message.grid || !message.mine) return
        const row = list.querySelectorAll('c2-chat-message')[index]
        row.querySelector<HTMLElement>('.message-actions c2-link-button')!.hidden = !!chat.editing
        const copy = row.querySelector('c2-copy-button')!
        if (copy.value === message.grid.json) return
        row.querySelector('.report')!.replaceWith(renderReport(message.grid))
        copy.value = message.grid.json
        if (!row.querySelector('.message-actions small')) {
          const flag = document.createElement('small')
          flag.textContent = 'Edited'
          copy.before(flag)
        }
      })
    }
    cancelEdit.hidden = !chat.editing
    format.hidden = !!chat.editing
    format.value = chat.format
    const action = chat.editing ? 'Save' : 'Send message'
    if (sendJson.ariaLabel !== action) {
      sendJson.ariaLabel = action
      sendJson.replaceChildren(chat.editing ? 'Save' : plane)
    }
    const json = chat.format === 'json'
    if (json && !editor.parentElement) jsonTemplate.replaceWith(jsonControls)
    textPane.inert = json
    jsonPane.inert = !json
    actions.inert = !json
    input.value = chat.drafts.text
    editor.value = chat.drafts.json
    editor.error = !!chat.error
    pretty.disabled = !chat.drafts.json.trim()
    sendJson.disabled = pretty.disabled
    examples.hidden = !!chat.drafts.json
    status.textContent = chat.error
  }

  const sender = createSender((change) => {
    chat = change(chat)
    render()
  })
  function send(retryId?: string) {
    const field = chat.format === 'json' ? editor : input
    field.focus()
    void sender.send(chat, options, retryId)
  }
  input.addEventListener('input', () => sender.input('text', input.value), { signal })
  editor.addEventListener('input', () => sender.input('json', editor.value), { signal })
  cancelEdit.addEventListener('click', sender.cancelEdit, { signal })
  pretty.addEventListener('click', () => sender.formatJson(), { signal })
  sendJson.addEventListener('click', () => send(), { signal })
  format.addEventListener('change', sender.format, { signal })
  examples.querySelectorAll('c2-link-button').forEach((button, index) => {
    button.addEventListener('click', () => sender.example((['table', 'chart', 'value', 'LF', 'trade'] as const)[index]), { signal })
  })
  input.addEventListener(
    'submit-message',
    (event) => {
      event.preventDefault()
      send()
    },
    { signal },
  )
  render()
  const unsubscribe = options.subscribe?.(sender.receive)
  return () => {
    unsubscribe?.()
    controller.abort()
    sender.cancel()
  }
}
