import '@c2n/components/badge'
import '@c2n/components/button'
import {
  devicesIntro,
  buttonState,
  keyOf,
  loading,
  runAction,
  shown,
  startAccount,
  type AccountOptions,
  type AccountState,
  type Action,
  type Device,
  type Passkey,
} from '../model'

export function mountAccountSecurity(root: HTMLElement, options: AccountOptions = {}) {
  const status = root.querySelector<HTMLElement>('[data-account-status]')!
  const empty = root.querySelector<HTMLElement>('.account-empty')!
  const add = root.querySelector<HTMLElementTagNameMap['c2-button']>('[data-account-action="add"]')!
  const others = root.querySelector<HTMLElementTagNameMap['c2-button']>('[data-account-action="others"]')!
  const [passkeys, devices] = root.querySelectorAll('ul')
  const sections = root.querySelectorAll('section')
  const intros = root.querySelectorAll<HTMLElement>('header .account-text')
  const rows = new Map<string, { row: HTMLElement; text: HTMLElement; button?: HTMLElementTagNameMap['c2-button']; action: Action }>()
  let state = startAccount(options)
  // Ends what is at work when the block leaves the page.
  const life = new AbortController()

  function act(event: Event, action: Action) {
    runAction(event, action, options, (change) => draw(change(state)), life.signal)
  }

  // A note stands over the text it replaces.
  function drawNote(text: HTMLElement, action: Action) {
    const note = state.notes[keyOf(action)]
    const line = document.createElement('span')
    line.textContent = note?.text ?? ''
    line.classList.toggle('failed', Boolean(note?.failed))
    text.replaceChildren(text.firstElementChild!, ...(note ? [line] : []))
  }

  // Text goes in as text: a device or passkey name comes from outside.
  function createRow({ name, detail }: Passkey | Device, kind: string, current: boolean | undefined, action: Action) {
    const row = document.createElement('li')
    row.dataset.kind = kind
    const text = document.createElement('div')
    const title = document.createElement('strong')
    const small = document.createElement('small')
    title.textContent = name
    const content = document.createElement('span')
    small.className = 'account-text'
    content.textContent = detail
    small.append(content)
    text.append(title, small)
    row.append(text)
    if (current) {
      const badge = document.createElement('c2-badge')
      badge.textContent = 'This device'
      row.append(badge)
      return { row, text: small, action }
    }
    const show = shown(state, options)
    if (action.does === 'delete' ? !show.remove : !show.logout) return { row, text: small, action }
    const button = document.createElement('c2-button')
    button.textContent = action.does === 'delete' ? 'Delete' : 'Log out'
    button.setAttribute('aria-label', `${button.textContent} ${name}`)
    button.addEventListener('click', (event) => act(event, action))
    row.append(button)
    return { row, text: small, button, action }
  }

  // Rows stay in place while they are in the list, so a button keeps its focus.
  function drawList(list: HTMLElement, items: { key: string; create: () => ReturnType<typeof createRow> }[]) {
    for (const { key, create } of items) {
      if (!rows.has(key)) rows.set(key, create())
      const { row } = rows.get(key)!
      if (row.parentElement !== list) list.append(row)
    }
    for (const row of [...list.children]) {
      if (items.some(({ key }) => rows.get(key)!.row === row)) continue
      row.remove()
      for (const [key, entry] of rows) if (entry.row === row) rows.delete(key)
    }
  }

  function draw(next: AccountState) {
    state = next
    const { account } = state
    drawList(
      passkeys,
      account.passkeys.map((item) => ({
        key: `passkey ${item.id}`,
        create: () => createRow(item, 'passkey', false, { does: 'delete', id: item.id, name: item.name }),
      })),
    )
    drawList(
      devices,
      account.devices.map((item) => ({
        key: `device ${item.id}`,
        create: () => createRow(item, item.kind, item.current, { does: 'logout', id: item.id, name: item.name }),
      })),
    )
    for (const { text, button, action } of rows.values()) {
      if (button) Object.assign(button, buttonState(state, action))
      drawNote(text, action)
    }
    Object.assign(add, buttonState(state, { does: 'add' }))
    Object.assign(others, buttonState(state, { does: 'others' }))
    drawNote(intros[0], { does: 'add' })
    intros[1].firstElementChild!.textContent = devicesIntro(state)
    drawNote(intros[1], { does: 'others' })
    const show = shown(state, options)
    add.hidden = !show.add
    others.hidden = !show.others
    sections[0].hidden = !show.passkeys
    sections[1].hidden = !show.devices
    empty.hidden = account.passkeys.length > 0
    status.textContent = state.message
    status.classList.toggle('loading', state.message === loading)
  }

  const onAdd = (event: Event) => act(event, { does: 'add' })
  const onOthers = (event: Event) => act(event, { does: 'others' })
  add.addEventListener('click', onAdd)
  others.addEventListener('click', onOthers)
  draw(state)
  return () => {
    life.abort()
    add.removeEventListener('click', onAdd)
    others.removeEventListener('click', onOthers)
    passkeys.replaceChildren()
    devices.replaceChildren()
  }
}
