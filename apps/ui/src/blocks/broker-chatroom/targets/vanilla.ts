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
import { createSender, defaults, invalidJson, messageSide, returnFocus, saveOnEnter, startChat, toRows, type ChatOptions } from '../model'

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
  const editor = jsonControls.querySelector('c2-json-editor')!
  const actions = root.querySelector<HTMLElement>('.json-actions')!
  const sendJson = actions.querySelector('c2-button')!
  const plane = sendJson.querySelector('svg')!
  let chat = startChat(options.initial)
  const rows = new Map<string, HTMLElement>()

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
      link.textContent = grid.link.label + '\u00a0↗'
    } else link.remove()
    if ('kind' in grid) {
      const kind = document.createElement('small')
      kind.textContent = grid.kind
      title.before(kind)
      const status = document.createElement('c2-badge')
      status.tone = grid.done ? 'success' : 'neutral'
      status.textContent = grid.status
      const fields = document.createElement('dl')
      const addField = (label: string, value: string | Node) => {
        const field = document.createElement('div')
        const term = document.createElement('dt')
        const details = document.createElement('dd')
        term.textContent = label
        details.append(value)
        field.append(term, details)
        fields.append(field)
      }
      for (const { label, value } of grid.fields) addField(label, value)
      if (grid.link) addField('Based on', link)
      card.querySelector('.report-heading')!.append(status)
      table.replaceWith(fields)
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
        value.toggleAttribute('data-number', cell.numeric)
        value.textContent = cell.marker + cell.value
        const note = document.createElement('small')
        note.textContent = cell.note ?? ''
        value.append(note)
        table.append(value)
      }
    }
    return card
  }

  function button(text: string, action: () => void) {
    const element = document.createElement('c2-link-button')
    element.textContent = text
    element.addEventListener(
      'click',
      () => {
        returnFocus(chat.format === 'json' ? editor : input)
        action()
      },
      { signal },
    )
    return element
  }

  type Row = ReturnType<typeof toRows>[number]
  function createRow({ id, sender: name, mine, text, grid }: Row) {
    const row = document.importNode(template.content.firstElementChild!, true) as HTMLElement
    row.dataset.mine = String(mine)
    row.querySelector('.sender')!.textContent = name
    const editData = row.querySelector('.message-actions c2-link-button')!
    const editText = row.querySelector('c2-inline-edit')!
    if (!mine || grid) editText.remove()
    if (!mine || !grid) editData.remove()
    editData.addEventListener('click', () => sender.editData(id), { signal })
    editText.value = text ?? ''
    editText.addEventListener('keydown', saveOnEnter, { signal })
    editText.addEventListener('edit-commit', (event) => sender.edit(id, event, options.onEdit), { signal })
    if (grid) row.querySelector('.bubble')!.replaceWith(renderReport(grid))
    return row
  }

  function render() {
    for (const [id, row] of rows) {
      if (chat.messages.some((message) => message.id === id)) continue
      row.remove()
      rows.delete(id)
    }
    for (const message of toRows(chat, options.showTimes, options.leftOnly)) {
      const { id, grid, delivery, failed, live, named, editable } = message
      let row = rows.get(id)
      if (!row) {
        row = createRow(message)
        row.setAttribute('align', messageSide(message, options.leftOnly))
        rows.set(id, row)
        list.append(row)
      }
      const copy = row.querySelector('c2-copy-button')!
      const content = grid?.json ?? message.text ?? ''
      if (copy.value !== content) {
        if (!grid) row.querySelector('c2-markdown')!.value = content
        else if (copy.value !== undefined) row.querySelector('.report')!.replaceWith(renderReport(grid))
        copy.value = content
      }
      if (named) row.querySelector('.sender')!.slot = 'title'
      else row.querySelector('.sender')!.removeAttribute('slot')
      const info = row.querySelector('.info')!
      const label = info.firstElementChild!
      if (live) label.role = 'status'
      else label.removeAttribute('role')
      if (label.textContent !== message.info) label.textContent = message.info
      row.querySelector<HTMLElement>('.message-actions')!.hidden = !!delivery
      const editData = row.querySelector<HTMLElement>('.message-actions c2-link-button')
      if (editData) editData.hidden = !editable
      if (info.classList.toggle('failed', failed) === !!info.querySelector(':scope > c2-link-button')) continue
      if (failed)
        label.after(
          button('Try again', () => send(id)),
          button('Discard', () => sender.discard(id)),
        )
      else info.querySelectorAll(':scope > c2-link-button').forEach((action) => action.remove())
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
    editor.text = chat.drafts.json
    editor.schema = chat.composer.schema
    editor.uiSchema = chat.composer.uiSchema
    editor.mode = chat.composer.mode
    sendJson.disabled = !chat.drafts.json.trim()
    examples.hidden = !!chat.drafts.json
    status.textContent = chat.error
    status.toggleAttribute('data-unreadable', chat.error === invalidJson)
  }

  const sender = createSender((change) => {
    chat = change(chat)
    render()
  })
  function send(retryId?: string) {
    if (!retryId) (chat.format === 'json' ? editor : input).focus()
    void sender.send(chat, options, retryId)
  }
  input.addEventListener('input', () => sender.input('text', input.value), { signal })
  editor.addEventListener('input', () => sender.input('json', editor.text), { signal })
  cancelEdit.addEventListener('click', sender.cancelEdit, { signal })
  editor.addEventListener('mode-change', sender.mode, { signal })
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
