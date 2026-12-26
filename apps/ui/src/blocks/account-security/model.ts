export type Passkey = { id: string; name: string; detail: string }
export type Device = { id: string; name: string; detail: string; kind: 'computer' | 'phone'; current?: boolean }
export type Account = { passkeys: Passkey[]; devices: Device[] }

// Each function resolves when the service accepted. Reject with { form: 'text' } to explain a refusal, or with an Error
// to ask for another try. The text of an Error is never shown.
export type AccountOptions = {
  initial?: Account | null
  onAddPasskey?: (signal: AbortSignal) => Promise<Passkey>
  onDeletePasskey?: (id: string, signal: AbortSignal) => Promise<void>
  onLogOut?: (id: string, signal: AbortSignal) => Promise<void>
  onLogOutOthers?: (signal: AbortSignal) => Promise<void>
}
type Entry = { id: string; name: string }
export type Action = { does: 'add' } | { does: 'others' } | ({ does: 'delete' } & Entry) | ({ does: 'logout' } & Entry)
/** What an action says where it was asked for: that it is at work, why it failed, or that it is done when nothing else shows it. */
export type Note = { text: string; busy?: boolean; failed?: boolean }
/** `notes` has what the actions say, by `keyOf`. `message` is for screen readers, or says that the lists load. */
export type AccountState = { account: Account; notes: Record<string, Note>; message: string }

export const sample: Account = {
  passkeys: [{ id: 'laptop', name: 'MacBook Pro', detail: 'Added on March 3' }],
  devices: [
    { id: 'this', name: 'Chrome on macOS', detail: 'Lyon · active now', kind: 'computer', current: true },
    { id: 'phone', name: 'Safari on iPhone', detail: 'Lyon · 2 hours ago', kind: 'phone' },
    { id: 'office', name: 'Firefox on Windows', detail: 'Paris · 6 days ago', kind: 'computer' },
  ],
}

// Pass the lists or a function, and the block offers only the actions that work. Pass neither and everything is a demo.
// Pass null as the lists while they load.
function connected({ initial, onAddPasskey, onDeletePasskey, onLogOut, onLogOutOthers }: AccountOptions) {
  return Boolean(initial !== undefined || onAddPasskey || onDeletePasskey || onLogOut || onLogOutOthers)
}

export const loading = 'Loading…'

export function startAccount(options: AccountOptions = {}): AccountState {
  const account = options.initial ?? (connected(options) ? { passkeys: [], devices: [] } : sample)
  return { account, notes: {}, message: options.initial === null ? loading : '' }
}

// The lists have loaded.
export function loadAccount(state: AccountState, account: Account): AccountState {
  // What has ended was about the lists before these.
  const notes = Object.fromEntries(Object.entries(state.notes).filter(([, { busy }]) => busy))
  return { account, notes, message: state.message === loading ? '' : state.message }
}

// What to show: the actions that are connected, and the lists that have an action or an entry.
export function shown({ account: { passkeys, devices } }: AccountState, options: AccountOptions) {
  if (options.initial === null) return { add: false, remove: false, logout: false, others: false, passkeys: false, devices: false }
  const demo = !connected(options)
  const add = demo || Boolean(options.onAddPasskey)
  const remove = demo || Boolean(options.onDeletePasskey)
  const logout = demo || Boolean(options.onLogOut)
  // A service may be able to log out the other devices without listing them.
  const others = (demo || Boolean(options.onLogOutOthers)) && (!devices.length || devices.some(({ current }) => !current))
  return { add, remove, logout, others, passkeys: add || remove || passkeys.length > 0, devices: others || devices.length > 0 }
}

/** The key of an action in the notes, such as "logout phone". */
export function keyOf(action: Action) {
  return 'id' in action ? `${action.does} ${action.id}` : action.does
}

// A button that runs keeps the focus, and one that is disabled loses it.
export function buttonState({ notes }: AccountState, action: Action) {
  return { running: Boolean(notes[keyOf(action)]?.busy), disabled: action.does === 'logout' && Boolean(notes['others']?.busy) }
}

/** What the devices section says under its title. */
export function devicesIntro({ account: { devices } }: AccountState) {
  const alone = devices.length > 0 && devices.every(({ current }) => current)
  return alone ? 'Only this device is logged in.' : 'Log out any device you don’t recognize or no longer use.'
}

const waiting = { add: 'Waiting for your passkey…', others: 'Logging out…', delete: 'Deleting…', logout: 'Logging out…' }

/** Why it failed: next to the button, which tries again, and for a screen reader, with the name. */
function failure(action: Action, reason: unknown) {
  const text = reason && typeof reason === 'object' && 'form' in reason ? reason.form : ''
  if (text && typeof text === 'string') return { text, message: text }
  if (action.does === 'add' || action.does === 'others') {
    const what = action.does === 'add' ? 'add a passkey' : 'log out your other devices'
    return { text: `Couldn’t ${what}.`, message: `Couldn’t ${what}. Try again.` }
  }
  const verb = action.does === 'delete' ? 'delete' : 'log out'
  return { text: action.does === 'delete' ? 'Couldn’t delete.' : 'Couldn’t log out.', message: `Couldn’t ${verb} ${action.name}. Try again.` }
}

// What a block was asked for and has not ended, and its last question. A second click may come before the confirmation is
// there to cover the page. It goes with the signal, so a block that starts again is free at once.
const asked = new WeakMap<AbortSignal, { keys: Set<string>; question?: string }>()

// Deleting a passkey cannot be undone, and logging out the other devices is about all of them, so both ask first. The
// dialog lives in the section, and leaves the page with it.
async function agreed(action: Action, container: HTMLElement, signal: AbortSignal) {
  if (action.does !== 'delete' && action.does !== 'others') return true
  const open = asked.get(signal)!
  open.question = keyOf(action)
  const { confirm } = await import('@c2n/components/confirm-dialog')
  // Another question asked while the dialog loaded takes its place.
  if (signal.aborted || open.question !== keyOf(action)) return false
  if (action.does === 'others')
    return confirm({ heading: 'Log out your other devices?', message: 'Each one will need to log in again.', confirmLabel: 'Log out', container })
  return confirm({
    heading: `Delete the passkey “${action.name}”?`,
    message: 'You won’t be able to log in with it anymore.',
    confirmLabel: 'Delete',
    destructive: true,
    container,
  })
}

// Folds a row away before it leaves the list. Meanwhile the list takes no click: the button of the next row moves under the
// pointer, and a late second click would log out another device.
async function fold(row: HTMLElement | null, signal: AbortSignal) {
  if (!row || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  row.style.height = `${row.offsetHeight}px`
  // Reading the size applies the height, so that there is something to shrink from.
  void row.offsetHeight
  row.toggleAttribute('data-leaving', true)
  await new Promise((resolve) => setTimeout(resolve, 200))
  if (!signal.aborted) return
  // The row stays after all, or a later one reuses its element.
  row.style.height = ''
  row.removeAttribute('data-leaving')
}

/** The message of the reason to abort with when the block can come back with the same lists. */
export const hidden = 'The block is hidden.'

// Call it from the click of a button. It changes the list only once the service has answered. `update` gets a change to
// make to the current state, because the lists may load, and other actions end, while this one runs. Abort `signal` when
// the block leaves the page, with an AbortError whose message is `hidden` if it can come back with the same lists: what the
// service accepts in the meantime still leaves them.
export function runAction(
  event: Event,
  action: Action,
  options: AccountOptions,
  update: (change: (state: AccountState) => AccountState) => void,
  signal: AbortSignal,
) {
  const button = event.currentTarget as HTMLElement
  const section = button.closest('section')!
  const demo = !connected(options)
  const key = keyOf(action)
  const title = section.getElementsByTagName('h2')[0]
  const opener = () => (button.isConnected && !button.hidden ? button : title)
  const open = asked.get(signal) ?? { keys: new Set<string>() }
  asked.set(signal, open)
  if (open.keys.has(key)) return
  open.keys.add(key)

  // Returns the change to the account and what to say about it.
  async function send(): Promise<[(account: Account) => Account, string]> {
    const need = (answer: Promise<unknown> | undefined) => {
      if (!answer && !demo) throw new Error(`Nothing is connected to ${action.does}`)
      return answer
    }
    if (action.does === 'add') {
      const passkey = (await need(options.onAddPasskey?.(signal))) as Passkey | undefined
      if (!passkey && !demo) throw new Error('onAddPasskey resolved without the new passkey')
      const added = passkey ?? { id: `demo-${Date.now()}`, name: 'Demo passkey', detail: 'Added just now' }
      return [(account) => ({ ...account, passkeys: [...account.passkeys.filter(({ id }) => id !== added.id), added] }), `Added the passkey “${added.name}”.`]
    }
    if (action.does === 'others') {
      await need(options.onLogOutOthers?.(signal))
      return [(account) => ({ ...account, devices: account.devices.filter((device) => device.current) }), 'Logged out your other devices.']
    }
    if (action.does === 'delete') {
      await need(options.onDeletePasskey?.(action.id, signal))
      return [(account) => ({ ...account, passkeys: account.passkeys.filter(({ id }) => id !== action.id) }), `Deleted the passkey “${action.name}”.`]
    }
    await need(options.onLogOut?.(action.id, signal))
    return [(account) => ({ ...account, devices: account.devices.filter(({ id }) => id !== action.id) }), `Logged out ${action.name}.`]
  }

  /** Sets or clears the note of this action. One whose button went away in the meantime gets none. */
  function say(message: string, note?: Note, change?: (account: Account) => Account) {
    update((state) => {
      const account = change ? change(state.account) : state.account
      const notes = Object.fromEntries(Object.entries(state.notes).filter(([other]) => other !== key))
      const alone = account.devices.length > 0 && account.devices.every(({ current }) => current)
      if (alone) delete notes['others']
      const gone = 'id' in action ? ![...account.passkeys, ...account.devices].some(({ id }) => id === action.id) : action.does === 'others' && alone
      if (gone && note) return { account, notes, message: state.message }
      if (note) notes[key] = note
      // Without this device in the list, nothing on the page says that the others left.
      else if (action.does === 'others' && change && !account.devices.length) notes[key] = { text: message }
      return { account, notes, message }
    })
  }

  // A button that worked or went away may have lost the focus, and the confirmation holds it while it closes. Try on each
  // frame until the target has it, and stop when the visitor moved on.
  function moveFocus(target: HTMLElement, frames = 90) {
    requestAnimationFrame(() => {
      const page = section.ownerDocument
      const active = (section.getRootNode() as Document | ShadowRoot).activeElement ?? page.activeElement
      const free = !active || active === page.body || active === button || active.localName === 'c2-confirm-dialog'
      if (signal.aborted || !frames || active === target || !free) return
      target.focus()
      moveFocus(target, frames - 1)
    })
  }

  async function run() {
    try {
      const agrees = await agreed(action, section, signal)
      if (signal.aborted) return
      if (!agrees) {
        // The dialog gives the focus back to the button, unless that one went away behind it.
        if (opener() !== button) moveFocus(opener())
        return
      }
      say(waiting[action.does], { text: waiting[action.does], busy: true })
      const [change, message] = await send()
      if ('id' in action && !signal.aborted) await fold(button.closest('li'), signal)
      if (signal.aborted) {
        if (signal.reason?.message === hidden) update((state) => ({ ...state, account: change(state.account) }))
        return
      }
      say(message, undefined, change)
      moveFocus(action.does === 'add' ? button : title)
    } catch (reason) {
      if (signal.aborted) return
      // The browser reports a prompt that the visitor closed as an error. It needs no message.
      const closed = action.does === 'add' && reason instanceof Error && (reason.name === 'NotAllowedError' || reason.name === 'AbortError')
      const { text, message } = failure(action, reason)
      if (closed) say('')
      else say(message, { text, failed: true })
      moveFocus(opener())
    }
  }

  void run().finally(() => open.keys.delete(key))
}
