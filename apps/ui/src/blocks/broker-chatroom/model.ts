type Cell = string | number | { value: string | number; note?: string; tone?: 'changed' | 'up' | 'down' }
type ReferenceLine = { value: number; value2?: number; tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger'; label?: string }
type Dataset = { columns: string[]; value: Cell[][]; series?: string[] } & ({ type: 'table' } | { type: 'chart'; referenceLines?: ReferenceLine[] })
type LookingForward = { type: 'LF'; side: string; size: string; level: string; status: string; time: string }
type Trade = { type: 'trade'; size: string; level: string; desk: string; time: string; status: string; reference: string }
type Report = { title: string; link?: { label: string; href: string } } & (Dataset | { type: 'value'; value: string | number } | LookingForward | Trade)

type Author = { id: string; sender: string; mine: boolean; time: string; align?: 'left' | 'right' }
export type Message = Author & ({ type: 'text'; text: string; data?: never } | { type: 'json'; data: Report; text?: never })
export type ChatOptions = {
  initial?: Message[]
  currentUser?: string
  showTimes?: boolean
  leftOnly?: boolean
  onSend?: (message: Message, signal: AbortSignal) => Promise<void | Message>
  onEdit?: (id: string, text: string) => void
  onEditData?: (id: string, data: Report) => void
  subscribe?: (receive: (message: Message) => void) => () => void
}

export const defaults = { history: true, timestamps: true, leftOnly: false }
export function messageSide(message: Author, leftOnly = defaults.leftOnly) {
  return leftOnly ? 'left' : (message.align ?? (message.mine ? 'right' : 'left'))
}
const demoUser = 'Alex Morgan'
export const examples: Record<Report['type'], Report> = {
  table: {
    type: 'table',
    title: 'Orders',
    columns: ['Day', 'Placed', 'Filled'],
    value: [
      ['Mon', 14, 9],
      ['Tue', 21, 15],
      ['Wed', 17, 16],
    ],
  },
  chart: {
    type: 'chart',
    title: 'Orders',
    columns: ['Mon', 'Tue', 'Wed'],
    series: ['Placed', 'Filled'],
    referenceLines: [
      { value: 10, value2: 18, tone: 'success' },
      { value: 18, value2: 20, tone: 'warning' },
      { value: 20, label: 'Target', tone: 'info' },
    ],
    value: [
      [14, 21, 17],
      [9, 15, 16],
    ],
  },
  value: { type: 'value', title: 'Orders today', value: 52 },
  LF: {
    type: 'LF',
    title: 'ACOSS · EUR 5M',
    side: 'Treasury buys',
    size: '25m',
    level: '3.08%',
    status: 'Filled',
    time: '14:54',
    link: {
      label: 'Desk’s 5M · 14:49',
      href: 'https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_area_yield_curves/html/index.en.html',
    },
  },
  trade: { type: 'trade', title: 'ACOSS · EUR 5M', size: '25m', level: '3.08%', desk: 'Treasury', time: '14:54', status: 'In OMS', reference: 'A-20481' },
}

const desk = { sender: demoUser, mine: true }
const treasury = { sender: 'Maya Chen', mine: false }
export const tenors = ['1M', '2M', '3M', '4M', '5M', '6M', '9M', '12M']
export const rates = [2.585, 2.76, 2.91, 2.98, 3.08, 3.17, 3.315, 3.4]
const changes = [-1, 0, 1, -1, -2, 0, 1, 1]
const moves = changes.map((value) => (value === -2 ? { value, tone: 'changed' as const } : value))

export const sample: Message[] = [
  { ...treasury, id: '1', time: '14:47', type: 'text', text: 'We have **€25m** to place for Treasury. Can you send the latest ACOSS curve?' },
  { ...desk, id: '2', time: '14:48', type: 'text', text: 'Just updated it. The **5M** rate is down two basis points since noon.' },
  {
    ...desk,
    id: '3',
    time: '14:49',
    type: 'json',
    data: {
      type: 'table',
      title: 'ACOSS · EUR',
      link: { label: 'ECB curves', href: 'https://www.ecb.europa.eu/stats/financial_markets_and_interest_rates/euro_area_yield_curves/html/index.en.html' },
      columns: ['Tenor', 'Noon (%)', '14:49 (%)', 'Δ (bp)'],
      value: tenors.map((tenor, i) => [tenor, Number((rates[i] - changes[i] / 100).toFixed(3)), rates[i], moves[i]]),
    },
  },
  { ...treasury, id: '4', time: '14:50', type: 'text', text: 'Did the rest of the curve move too?' },
  {
    ...desk,
    id: '5',
    time: '14:50',
    type: 'json',
    data: {
      type: 'chart',
      title: 'Change since noon (bp)',
      columns: tenors,
      series: ['ACOSS', 'Market'],
      referenceLines: [
        { value: -2.5, value2: -1.5, tone: 'danger' },
        { value: -1.5, value2: -0.75, tone: 'warning' },
        { value: -0.75, value2: 0.75, tone: 'success' },
        { value: 0.75, value2: 1.5, tone: 'warning' },
        { value: 1.5, value2: 2.5, tone: 'danger' },
        { value: -1.5, tone: 'danger' },
        { value: 0, tone: 'neutral' },
        { value: 1.5, tone: 'danger' },
      ],
      value: [moves, [0, 1, 0, 0, -1, -1, 0, 0]],
    },
  },
  { ...treasury, id: '6', time: '14:51', type: 'text', text: 'Five months fits our cash schedule. What rate can you hold for the full amount?' },
  { ...desk, id: '7', time: '14:52', type: 'json', data: { type: 'value', title: 'ACOSS · EUR 5M · €25m', value: '3.08%' } },
  { ...treasury, id: '8', time: '14:53', type: 'text', text: 'That works. Please book it for Treasury.' },
  { ...treasury, id: '9', time: '14:53', type: 'json', data: examples.LF },
  { ...desk, id: '10', time: '14:54', type: 'json', data: examples.trade },
  { ...treasury, id: '11', time: '14:55', type: 'text', text: 'I see **A-20481** in OMS. Thanks, Alex.' },
]

const scalar = (v: unknown) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim())
const cellOf = (cell: Cell) => (typeof cell === 'object' ? cell : { value: cell })
const webLink = (href: string) => /^https?:$/.test(URL.parse(href)?.protocol ?? '')

export const invalidJson = 'Invalid JSON. Check your quotes, commas and brackets.'

// Tickets have static fields. Matrices need a complete shape before we can build cell controls.
type DraftTicket<T extends Trade | LookingForward> = Pick<T, 'type'> & Partial<T> & { link?: Report['link'] }
type DraftReport = Dataset | DraftTicket<Trade> | DraftTicket<LookingForward> | { type: 'value' }
function parseReport(source: string): Report | string
function parseReport(source: string, purpose: 'draft'): DraftReport | string
function parseReport(source: string, purpose: 'draft' | 'send' = 'send'): DraftReport | string {
  let data
  try {
    data = JSON.parse(source)
  } catch {
    return invalidJson
  }
  if (!data || typeof data.type !== 'string' || !Object.keys(examples).includes(data.type)) return 'Set type to "table", "chart", "value", "LF" or "trade".'
  if ('sender' in data || 'mine' in data) return 'Your account supplies the sender. Remove sender and mine from the JSON.'
  if ('text' in data) return 'Send text separately in Text mode.'
  if (purpose === 'send' && (typeof data.title !== 'string' || !data.title.trim())) return 'Give the data a title.'
  if (
    data.link !== undefined &&
    (!data.link || typeof data.link.label !== 'string' || !data.link.label.trim() || typeof data.link.href !== 'string' || !webLink(data.link.href))
  )
    return 'Give the link a label and an HTTP or HTTPS address.'
  if (data.type === 'LF' || data.type === 'trade') {
    const required = ['size', 'level', 'time', 'status', ...(data.type === 'LF' ? ['side'] : ['desk', 'reference'])]
    const missing = required.filter((key) => typeof data[key] !== 'string' || !data[key].trim())
    if (purpose === 'send' && missing.length) return 'Provide text for ' + missing.join(', ') + '.'
    return data
  }
  if (data.type === 'value') {
    if (!scalar(data.value) || !String(data.value).trim()) return 'Provide a single number or text in value.'
    return data
  }
  if (data.referenceLines !== undefined) {
    if (data.type !== 'chart' || !Array.isArray(data.referenceLines)) return 'Use a referenceLines array on charts only.'
    for (const line of data.referenceLines) {
      if (!Number.isFinite(line?.value) || (line.value2 !== undefined && !Number.isFinite(line.value2)))
        return 'Reference lines need a numeric value and optional numeric value2.'
      if (line.label !== undefined && typeof line.label !== 'string') return 'A reference label must be text.'
      if (line.tone !== undefined && !['neutral', 'info', 'success', 'warning', 'danger'].includes(line.tone))
        return 'Choose neutral, info, success, warning or danger for a reference tone.'
    }
  }
  if (!strings(data.columns) || !data.columns.length) return 'Add column names in a columns array.'
  if (!Array.isArray(data.value) || !data.value.length) return 'Provide value as an array of rows, for example [[1, 2]].'
  for (const row of data.value) {
    if (!Array.isArray(row) || row.length !== data.columns.length) return 'Each row in value needs one cell per column.'
    for (const cell of row) {
      if (!scalar(cell) && (!cell || !scalar(cell.value))) return 'Use text, numbers or objects with a value for cells.'
      if (cell.note !== undefined && typeof cell.note !== 'string') return 'A cell note must be text.'
      if (cell.tone !== undefined && !['changed', 'up', 'down'].includes(cell.tone)) return 'Choose changed, up or down for tone.'
      if (data.type === 'chart' && !Number.isFinite(cellOf(cell).value)) return 'Charts need numeric values.'
    }
  }
  if (data.series !== undefined && (!strings(data.series) || data.series.length !== data.value.length)) return 'Provide one series name per row.'
  return data
}

function forDisplay(message: Message) {
  if (message.type === 'text') return { ...message, grid: null, edited: false }
  const { data } = message
  const common = {
    title: data.title,
    link: data.link && webLink(data.link.href) ? data.link : undefined,
    json: JSON.stringify(data, null, 2),
    // A trade in the order system is corrected there, not in a chat.
    booked: data.type === 'trade' && (data.status === 'In OMS' || data.status === 'Settled'),
  }
  if (data.type === 'LF' || data.type === 'trade') {
    const trade = data.type === 'trade'
    const terms = [
      { label: 'Size', value: data.size },
      { label: 'Level', value: data.level },
    ]
    const done = data.status === (trade ? 'In OMS' : 'Filled')
    return {
      ...message,
      grid: {
        ...common,
        type: data.type,
        kind: trade ? 'Trade' : 'Request',
        fields:
          data.type === 'trade'
            ? [...terms, { label: 'Desk', value: data.desk }, { label: 'Reference', value: data.reference }]
            : [{ label: 'Side', value: data.side }, ...terms],
        status: (done ? '✓ ' : '') + data.status + ' ' + data.time,
        done,
      } as const,
    }
  }
  if (data.type === 'value') return { ...message, grid: { ...common, type: data.type, metric: String(data.value) } as const }
  const values = data.value.map((row) => row.map(cellOf))
  if (data.type === 'chart') {
    const series = values.map((_, i) => ({ field: 'v' + i, label: data.series?.[i] ?? 'Series ' + (i + 1) }))
    const highlights = values.flatMap((row, index) =>
      row.some((cell) => cell.tone === 'changed')
        ? [
            {
              field: 'highlight' + index,
              label: series[index].label + ' change',
              points: 'only' as const,
              color: '#dc2626',
              row,
            },
          ]
        : [],
    )
    const points = data.columns.map((label, i) => ({
      label,
      ...Object.fromEntries(values.map((row, j) => ['v' + j, row[i].value])),
      ...Object.fromEntries(highlights.map(({ field, row }) => [field, row[i].tone === 'changed' ? row[i].value : null])),
    }))
    const lines = [...series, ...highlights.map(({ field, label, points, color }) => ({ field, label, points, color }))]
    return { ...message, grid: { ...common, type: data.type, series: lines, points, references: JSON.stringify(data.referenceLines ?? []) } as const }
  }
  // Numbers line up on the right, with the same decimals all the way down their column.
  const formats = data.columns.map((header, i) => {
    const column = values.map((row) => row[i].value)
    const numeric = column.every((value) => typeof value === 'number')
    let texts = column.map(String)
    if (numeric && !texts.some((text) => text.includes('e'))) {
      // Drops the noise of a sum, such as 0.1 + 0.2: rounding it makes it much shorter. Any other number keeps all its digits.
      texts = texts.map((text) => {
        const rounded = String(Number(Number(text).toPrecision(15)))
        return rounded.length < text.length - 3 ? rounded : text
      })
      const decimals = texts.map((text) => text.split('.')[1]?.length ?? 0)
      const places = Math.max(...decimals)
      // Not for the endless decimals of a division.
      if (places > 0 && places <= 6) texts = texts.map((text, line) => text + (decimals[line] ? '' : '.') + '0'.repeat(places - decimals[line]))
    }
    // About the width of a character at each size: 11px for a header and a note, 13px and perhaps bold for a value.
    const longest = Math.max(
      header.length * 6.4,
      ...values.map((row, line) => Math.max((texts[line].length + (row[i].tone ? 2 : 0)) * 7.4, (row[i].note?.length ?? 0) * 6.4)),
    )
    return { numeric, texts, minWidth: Math.min(Math.max(44, Math.round(longest) + 18), 160) }
  })
  const columns = data.columns.map((header, i) => {
    const { numeric, minWidth } = formats[i]
    return { field: 'c' + i, header, minWidth, align: numeric ? 'end' : 'start', cellSlot: true }
  })
  const rows = values.map((row) => Object.fromEntries(columns.map(({ field }, i) => [field, row[i].value])))
  const cells = values.flatMap((row, line) =>
    row.map(({ note, tone }, i) => ({
      slot: 'cell:' + line + ':c' + i,
      value: formats[i].texts[line],
      numeric: formats[i].numeric,
      note,
      tone,
      marker: tone === 'changed' ? '◆ ' : tone === 'up' ? '↑ ' : tone === 'down' ? '↓ ' : '',
    })),
  )
  return {
    ...message,
    grid: { ...common, type: data.type, columns: JSON.stringify(columns), rows: JSON.stringify(rows), cells } as const,
  }
}

type Format = Message['type']
type Delivery = { message: Message; failed: boolean }
type ChatRow = ReturnType<typeof forDisplay> & { delivery?: Delivery; sent?: boolean; edited?: boolean }
type Editor = import('@c2n/components/json-editor').JsonEditor
type JsonSchema = NonNullable<Editor['schema']>
type UiElement = NonNullable<Editor['uiSchema']>
type Composer = { mode: 'form' | 'code'; schema?: JsonSchema; uiSchema?: UiElement }
const codeOnly: Composer = { mode: 'code' }

function tuple(prefixItems: JsonSchema[]): JsonSchema {
  return { type: 'array', prefixItems, minItems: prefixItems.length, maxItems: prefixItems.length }
}

// Keep named rows aligned with their series. Ordinary tables can grow and reorder rows.
function matrixSchema(data: Dataset): JsonSchema {
  const kinds = data.value.map((row) => row.map((cell) => (typeof cellOf(cell).value === 'number' ? 'number' : 'string')))
  const fixed = data.type === 'chart' || !!data.series || kinds.some((row) => row.some((kind, i) => kind !== kinds[0][i]))
  function rowSchema(index: number): JsonSchema {
    const cells = data.columns.map((title, i): JsonSchema => {
      const kind = kinds[index][i]
      return { title, type: [kind, 'object'], properties: { value: { type: kind } }, required: ['value'] }
    })
    return tuple(cells)
  }
  if (fixed) return tuple(data.value.map((_, i) => ({ ...rowSchema(i), title: data.series?.[i] ?? 'Series ' + (i + 1) })))
  return { type: 'array', minItems: 1, items: { ...rowSchema(0), default: kinds[0].map((kind) => (kind === 'number' ? 0 : '')) } }
}

function composerFor(data: DraftReport | string, mode: Composer['mode'] = 'form'): Composer {
  if (typeof data === 'string' || data.type === 'value') return codeOnly
  const field: JsonSchema = { type: 'string', minLength: 1 }
  const properties: Record<string, JsonSchema> = { type: { const: data.type }, title: field }
  const schema: JsonSchema = { type: 'object', properties }
  const control = (scope: string): UiElement => ({ type: 'Control', scope })
  if (data.type === 'table' || data.type === 'chart') {
    Object.assign(properties, { value: matrixSchema(data) })
    schema.required = ['type', 'title', 'value']
    return {
      mode,
      schema,
      uiSchema: { type: 'VerticalLayout', elements: [control('title'), { type: 'Control', scope: 'value', label: false, options: { arrayLayout: 'table' } }] },
    }
  }
  const choice = (current: unknown, ...choices: string[]): JsonSchema => {
    if (typeof current === 'string' && current.trim() && !choices.includes(current)) choices.push(current)
    return { type: 'string', enum: choices }
  }
  const select = (scope: string): UiElement => ({ type: 'Control', scope, options: { widget: 'select' } })
  const trade = data.type === 'trade'
  const terms: Record<string, JsonSchema> = {
    size: field,
    level: field,
    time: !data.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(data.time) ? { type: 'string', format: 'time' } : field,
    status: trade ? choice(data.status, 'In OMS', 'Confirmed', 'Settled') : choice(data.status, 'Open', 'Filled', 'Expired'),
    ...(trade ? { desk: choice(data.desk, 'Treasury', 'Trading'), reference: field } : { side: choice(data.side, 'Treasury buys', 'Treasury sells') }),
  }
  Object.assign(properties, terms)
  schema.required = Object.keys(properties)
  const elements: UiElement[] = trade
    ? [
        { type: 'Control', scope: 'title', options: { span: { medium: 2, large: 2 } } },
        control('size'),
        control('level'),
        select('desk'),
        control('time'),
        select('status'),
        control('reference'),
      ]
    : [control('title'), select('side'), control('size'), control('level'), control('time'), select('status')]
  const large = trade ? 4 : 3
  if (data.link) {
    const link: JsonSchema = { type: 'object', properties: { label: field, href: field }, required: ['label', 'href'] }
    Object.assign(properties, { link })
    elements.push({
      type: 'Group',
      label: 'Based on',
      options: { collapsible: true, expanded: false, span: large },
      elements: [
        { type: 'Control', scope: 'link.label', label: 'Link text' },
        { type: 'Control', scope: 'link.href', label: 'URL' },
      ],
    })
  }
  return {
    mode,
    schema,
    uiSchema: { type: 'GridLayout', options: { columns: { small: 1, medium: 2, large }, breakpoints: { medium: 380, large: trade ? 680 : 560 } }, elements },
  }
}

type DataEdit = { composer: Composer; id: string; format: Format; json: string; error: string }
export function startChat(initial = defaults.history ? sample : []) {
  return {
    messages: initial.map<ChatRow>(forDisplay),
    format: 'text' as Format,
    jsonOpened: false,
    composer: codeOnly,
    editing: null as DataEdit | null,
    drafts: { text: '', json: '' },
    error: '',
  }
}

type ChatState = ReturnType<typeof startChat>

/**
 * Adds what is around each message: the name above the first of a row, when the side does not already say who writes, and
 * the line under it. Only a line whose delivery can still change is `live`, for a screen reader.
 */
export function toRows({ messages, editing }: ChatState, showTimes = defaults.timestamps, leftOnly = defaults.leftOnly) {
  const sided = !leftOnly && messages.every((message) => message.mine === (messageSide(message, leftOnly) === 'right'))
  const others = new Set(messages.filter(({ mine }) => !mine).map(({ sender }) => sender))
  const latest = messages.filter(({ sent }) => sent).pop()?.id
  return messages.map((message, index) => {
    const { id, sender, mine, time, edited } = message
    const failed = !!message.delivery?.failed
    const delivery = failed ? 'Not sent' : message.delivery ? 'Sending…' : id === latest ? 'Sent' : ''
    return {
      ...message,
      named: (!sided || (!mine && others.size > 1)) && messages[index - 1]?.sender !== sender,
      failed,
      live: !!delivery,
      editable: mine && !!message.grid && !message.grid.booked && !editing,
      info: [showTimes && !failed && time, ...(editing?.id === id ? ['Editing…'] : [edited && 'Edited', delivery])].filter(Boolean).join(' · '),
    }
  })
}

/** Enter saves an edited message, as it sends a new one. Shift+Enter and Alt+Enter add a line, as in the composer. */
export function saveOnEnter(event: Event) {
  const { key, shiftKey, altKey, isComposing, keyCode } = event as KeyboardEvent
  const field = event.composedPath()[0]
  // Safari ends a composition before the Enter that accepts it, and gives that key the code 229.
  if (key !== 'Enter' || shiftKey || isComposing || keyCode === 229 || event.defaultPrevented || !(field instanceof HTMLTextAreaElement)) return
  event.preventDefault()
  if (altKey) {
    field.setRangeText('\n', field.selectionStart, field.selectionEnd, 'end')
    field.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: '\n', inputType: 'insertLineBreak' }))
  } else (event.currentTarget as HTMLElementTagNameMap['c2-inline-edit']).commit()
}

/** Try again and Discard go away once pressed. Not on touch, where the focus would open the keyboard over the conversation. */
export function returnFocus(field?: HTMLElement | null) {
  if (!matchMedia('(pointer: coarse)').matches) field?.focus()
}

/** A UUID like `crypto.randomUUID()`, also on a page served over plain HTTP, such as one opened from a phone during development. */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  return Array.from(bytes, (byte, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + byte.toString(16).padStart(2, '0')).join('')
}

function setDelivery(messages: ChatRow[], id: string, delivery?: Delivery): ChatRow[] {
  return messages.map((row) => (row.id === id && row.delivery ? { ...row, delivery, sent: !delivery } : row))
}

// A subscription can echo our own message before the send promise resolves.
function mergeReceived(messages: ChatRow[], message: Message) {
  if (messages.some((row) => row.id === message.id)) return setDelivery(messages, message.id)
  return [...messages, forDisplay(message)]
}

function restoreDraft(state: ChatState): ChatState {
  const { editing } = state
  if (!editing) return state
  return { ...state, editing: null, composer: editing.composer, format: editing.format, error: editing.error, drafts: { ...state.drafts, json: editing.json } }
}

export function createSender(update: (change: (state: ChatState) => ChatState) => void) {
  const pending = new Map<string, AbortController>()
  let discarded = 0
  return {
    receive(message: Message) {
      update((state) => ({ ...state, messages: mergeReceived(state.messages, message) }))
    },
    cancel() {
      for (const request of pending.values()) request.abort()
      pending.clear()
    },
    input(format: Format, value: string) {
      update((state) => ({
        ...state,
        error: '',
        drafts: { ...state.drafts, [format]: value },
        composer: format === 'json' && state.composer.mode === 'code' ? composerFor(parseReport(value, 'draft'), 'code') : state.composer,
      }))
    },
    format(event: Event) {
      const format = (event as CustomEvent<{ value: Format }>).detail.value
      update((state) => ({ ...state, format, jsonOpened: state.jsonOpened || format === 'json', error: '' }))
    },
    example(type: Report['type']) {
      const source = JSON.stringify(examples[type], null, 2)
      update((state) => ({ ...state, composer: composerFor(examples[type]), error: '', drafts: { ...state.drafts, json: source } }))
    },
    mode(event: Event) {
      const { mode } = (event as CustomEvent<Pick<Composer, 'mode'>>).detail
      update((state) => ({ ...state, composer: { ...state.composer, mode } }))
    },
    editData(id: string) {
      update((state) => {
        const row = state.messages.find((m) => m.id === id)
        if (!row?.mine || !row.grid || row.grid.booked || row.delivery || state.editing) return state
        const editing = { id, composer: state.composer, format: state.format, json: state.drafts.json, error: state.error }
        return {
          ...state,
          editing,
          composer: composerFor(parseReport(row.grid.json)),
          jsonOpened: true,
          format: 'json',
          error: '',
          drafts: { ...state.drafts, json: row.grid.json },
        }
      })
    },
    cancelEdit() {
      update(restoreDraft)
    },
    edit(id: string, event: Event, onEdit?: ChatOptions['onEdit']) {
      const { value } = (event as CustomEvent<{ value: string }>).detail
      update((state) => ({
        ...state,
        messages: state.messages.map((m) => (m.id === id && m.type === 'text' && m.mine ? { ...m, text: value, edited: true } : m)),
      }))
      onEdit?.(id, value)
    },
    discard(id: string) {
      // The second click of a double click can land on another message.
      if (Date.now() - discarded < 500) return
      discarded = Date.now()
      update((state) => ({ ...state, messages: state.messages.filter((row) => row.id !== id || !row.delivery?.failed) }))
    },
    async send(chat: ChatState, { onSend, onEditData, currentUser = demoUser }: ChatOptions, retryId?: string) {
      const format = chat.format
      let message: Message
      if (retryId) {
        const previous = chat.messages.find((row) => row.id === retryId)?.delivery
        if (!previous?.failed || pending.has(retryId)) return
        message = previous.message
      } else {
        const source = chat.drafts[format]
        if (!source.trim()) return
        const author = {
          id: newId(),
          sender: currentUser,
          mine: true,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
        }
        if (format === 'json') {
          const data = parseReport(source)
          if (typeof data === 'string') {
            update((state) => ({ ...state, error: data }))
            return
          }
          if (chat.editing) {
            const { id } = chat.editing
            update((state) => ({
              ...restoreDraft(state),
              messages: state.messages.map((row) => {
                if (row.id !== id || row.type !== 'json') return row
                const { sender, time, mine, align, sent } = row
                return { ...forDisplay({ id, sender, time, mine, align, type: 'json', data }), sent, edited: true }
              }),
            }))
            onEditData?.(id, structuredClone(data))
            return
          }
          message = { ...author, type: 'json', data }
        } else message = { ...author, type: 'text', text: source }
      }

      const request = new AbortController()
      const delivery = { message, failed: false }
      pending.set(message.id, request)
      update((state) =>
        retryId
          ? { ...state, messages: setDelivery(state.messages, retryId, delivery) }
          : {
              ...state,
              composer: format === 'json' ? codeOnly : state.composer,
              messages: [...state.messages, { ...forDisplay(message), delivery }],
              drafts: { ...state.drafts, [format]: '' },
              error: '',
            },
      )
      try {
        const reply = await onSend?.(structuredClone(message), request.signal)
        if (request.signal.aborted) return
        update((state) => {
          const messages = setDelivery(state.messages, message.id)
          return { ...state, messages: reply ? mergeReceived(messages, reply) : messages }
        })
      } catch {
        if (!request.signal.aborted) update((state) => ({ ...state, messages: setDelivery(state.messages, message.id, { message, failed: true }) }))
      } finally {
        if (pending.get(message.id) === request) pending.delete(message.id)
      }
    },
  }
}
