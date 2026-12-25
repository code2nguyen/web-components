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
export type AccountState = { account: Account; pending: string; error: boolean; message: string }

export const sample: Account = {
  passkeys: [{ id: 'laptop', name: 'MacBook Pro', detail: 'Added on March 3' }],
  devices: [
    { id: 'this', name: 'Chrome on macOS', detail: 'Lyon, France', kind: 'computer', current: true },
    { id: 'phone', name: 'Safari on iPhone', detail: 'Lyon, France · active 2 hours ago', kind: 'phone' },
    { id: 'office', name: 'Firefox on Windows', detail: 'Paris, France · active 6 days ago', kind: 'computer' },
  ],
}

// Pass the lists or a function, and the block offers only the actions that work. Pass neither and everything is a demo.
// Pass null as the lists while they load.
function connected({ initial, onAddPasskey, onDeletePasskey, onLogOut, onLogOutOthers }: AccountOptions) {
  return Boolean(initial !== undefined || onAddPasskey || onDeletePasskey || onLogOut || onLogOutOthers)
}

const loading = 'Loading your passkeys and devices…'

export function startAccount(options: AccountOptions = {}): AccountState {
  const account = options.initial ?? (connected(options) ? { passkeys: [], devices: [] } : sample)
  return { account, pending: '', error: false, message: options.initial === null ? loading : '' }
}

// The lists have loaded.
export function loadAccount(state: AccountState, account: Account): AccountState {
  return { ...state, account, message: state.message === loading ? '' : state.message }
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

// The action a button is waiting for, such as "logout phone".
export function keyOf(action: Action) {
  return 'id' in action ? `${action.does} ${action.id}` : action.does
}

export function buttonState(state: AccountState, action: Action) {
  const running = state.pending === keyOf(action)
  return { running, disabled: state.pending !== '' && !running }
}

const waiting = {
  add: 'Waiting for your passkey…',
  others: 'Logging out your other devices…',
  delete: 'Deleting the passkey…',
  logout: 'Logging out the device…',
}

function textOf(reason: unknown) {
  const text = reason && typeof reason === 'object' && 'form' in reason ? reason.form : ''
  return typeof text === 'string' ? text : ''
}

// Deleting a passkey cannot be undone, so it asks first. The dialog lives in the section, and leaves the page with it.
async function agreed(action: Action, container: HTMLElement, signal: AbortSignal) {
  if (action.does !== 'delete') return true
  const { confirm } = await import('@c2n/components/confirm-dialog')
  if (signal.aborted) return false
  return confirm({
    heading: `Delete the passkey “${action.name}”?`,
    message: 'You won’t be able to log in with it anymore.',
    confirmLabel: 'Delete',
    destructive: true,
    container,
  })
}

// Call it from the click of a button. It changes the list only once the service has answered. `update` gets a change to
// make to the current state, because the lists may load while an action runs.
export function runAction(event: Event, action: Action, options: AccountOptions, update: (change: (state: AccountState) => AccountState) => void) {
  const button = event.currentTarget as HTMLElement
  const section = button.closest('section')!
  const demo = !connected(options)
  const request = new AbortController()
  const { signal } = request

  // Returns the change to the account and what to say about it.
  async function send(): Promise<[(account: Account) => Account, string]> {
    const need = (answer: Promise<unknown> | undefined) => {
      if (!answer && !demo) throw new Error(`Nothing is connected to ${action.does}`)
      return answer
    }
    if (action.does === 'add') {
      const passkey = (await need(options.onAddPasskey?.(signal))) as Passkey | undefined
      if (!passkey && !demo) throw new Error('onAddPasskey resolved without the new passkey')
      const added = passkey ?? { id: crypto.randomUUID(), name: 'Demo passkey', detail: 'Added just now' }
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

  // A button that ran or went away may have lost the focus, and the confirmation holds it while it closes. Try on each frame
  // until the target has it, and stop when the visitor moved on.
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
      if (!(await agreed(action, section, signal)) || signal.aborted) return
      update(({ account }) => ({ account, pending: keyOf(action), error: false, message: waiting[action.does] }))
      const [change, message] = await send()
      if (signal.aborted) return
      update(({ account }) => ({ account: change(account), pending: '', error: false, message }))
      moveFocus(action.does === 'add' ? button : section.getElementsByTagName('h2')[0])
    } catch (reason) {
      if (signal.aborted) return
      // The browser reports a prompt that the visitor closed as an error. It needs no message.
      const closed = action.does === 'add' && reason instanceof Error && (reason.name === 'NotAllowedError' || reason.name === 'AbortError')
      const message = closed ? '' : textOf(reason) || 'That didn’t work. Check your connection, then try again.'
      update(({ account }) => ({ account, pending: '', error: !closed, message }))
      moveFocus(button)
    }
  }

  void run()
  return request
}
