/**
 * The application behind the examples of the text fields and their frame: it checks, sorts, filters, adds up and says
 * what was done. An element says what it is with `data-field-example`.
 *
 * Listeners are on the document, so they serve an element however late it hydrates and after a client navigation.
 */
import type { Checkbox } from '@c2n/components/checkbox'
import type { Fieldset } from '@c2n/components/fieldset'
import type { FormField } from '@c2n/components/form-field'
import type { NativeSelect } from '@c2n/components/select/native-select'
import type { PromoCodeField } from '@c2n/components/promo-code-field'
import type { SearchField, SearchFieldSearchDetail } from '@c2n/components/search-field'
import type { Switch } from '@c2n/components/switch'
import type { TextField } from '@c2n/components/text-field'
import type { ValidSubmitEventDetail } from '@c2n/components/form'

/** The example a target stands in, when it is the one named. */
const exampleOf = <T extends HTMLElement>(event: Event, name: string) => (event.target as Element).closest?.<T>(`[data-field-example="${name}"]`) ?? null

/** The line under an example (or in it) that tells what happened. */
const say = (inside: Element, text: string) => {
  const output = inside.closest('.example')?.querySelector('output')
  if (output) output.textContent = text
}

const ready = async (element: Element) => {
  await customElements.whenDefined(element.localName)
  await (element as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete
}

// --- Text field

/** An error is on the screen before the reader has done anything: the field is asked to check what it holds. */
async function showMistake(field: FormField) {
  await ready(field)
  await ready(field.querySelector('c2-text-field')!)
  field.validate()
}

const TAKEN = ['acme', 'quay-house', 'harbour', 'cups', 'shop']
let addressTimer: ReturnType<typeof setTimeout> | undefined

document.addEventListener('input', (event) => {
  const field = exampleOf<FormField>(event, 'address')
  if (!field) return
  const value = (event.target as TextField).value
  const tick = field.querySelector<HTMLElement>('c2-feather-check')!
  const answer = (hint: string, error = '') => {
    field.hint = hint
    field.errorText = error
    tick.hidden = !!error || hint !== 'This address is free.'
  }
  clearTimeout(addressTimer)
  if (!value) return answer('Lower-case letters, digits and hyphens.')
  if (!/^[a-z0-9-]+$/.test(value)) return answer('', 'Use lower-case letters, digits and hyphens.')
  answer('Checking')
  addressTimer = setTimeout(() => (TAKEN.includes(value) ? answer('', 'This address is taken.') : answer('This address is free.')), 500)
})

// --- Form field

document.addEventListener('input', (event) => {
  const field = exampleOf<FormField>(event, 'house')
  // A number alone is one the post knows.
  if (field) field.warningText = /^\d*$/.test((event.target as TextField).value.trim()) ? '' : 'We do not know this number. Check it, or go on.'
  const settings = exampleOf(event, 'save')
  if (settings) say(settings, '')
})

// --- Orders in a list: the toolbar of the label, the search field

interface Order {
  id: string
  name: string
  sum: string
  status: string
}

const ORDERS: Order[] = [
  { id: 'A-1042', name: 'Mira Olsen', sum: '€38.00', status: 'Paid' },
  { id: 'A-1041', name: 'Jonas Reyes', sum: '€18.00', status: 'To pack' },
  { id: 'A-1040', name: 'Amara Lind', sum: '€56.00', status: 'Sent' },
  { id: 'A-1039', name: 'Noor Haddad', sum: '€20.00', status: 'Not paid' },
  { id: 'A-1038', name: 'Elif Demir', sum: '€36.00', status: 'Refunded' },
  { id: 'A-1037', name: 'Tom Becker', sum: '€40.00', status: 'Paid' },
  { id: 'A-1036', name: 'Lea Fontaine', sum: '€58.00', status: 'Sent' },
]

function rowOf(...cells: (string | HTMLElement)[]) {
  const row = document.createElement('li')
  for (const cell of cells) {
    const element = typeof cell === 'string' ? document.createElement('span') : cell
    if (typeof cell === 'string') element.textContent = cell
    row.append(element, ' ')
  }
  return row
}

function numberOf({ id }: Order) {
  const number = document.createElement('strong')
  number.textContent = id
  return number
}

const SORT: Record<string, (a: Order, b: Order) => number> = {
  Newest: (a, b) => b.id.localeCompare(a.id),
  Oldest: (a, b) => a.id.localeCompare(b.id),
  Name: (a, b) => a.name.localeCompare(b.name),
}

document.addEventListener('change', (event) => {
  const toolbar = exampleOf(event, 'toolbar')
  if (toolbar) {
    const [rows, sort] = toolbar.querySelectorAll<NativeSelect>('c2-native-select')
    const list = toolbar.closest('.example')!.querySelector('ul')!
    list.replaceChildren(
      ...[...ORDERS]
        .sort(SORT[sort.value])
        .slice(0, Number(rows.value))
        .map((order) => rowOf(numberOf(order), order.name, order.sum)),
    )
  }

  const days = exampleOf<Fieldset>(event, 'days')
  if (days) days.errorText = [...days.querySelectorAll<Checkbox>('c2-checkbox')].some((day) => day.checked) ? '' : 'Choose at least one day.'

  const gift = exampleOf(event, 'gift')
  if (gift) gift.closest('.example')!.querySelector('c2-fieldset')!.disabled = !(event.target as Switch).checked

  const settings = exampleOf(event, 'settings')
  if (settings) {
    const toggle = event.target as Switch
    say(settings, `${toggle.closest('li')!.querySelector('c2-label')!.textContent} is ${toggle.checked ? 'on' : 'off'}.`)
  }
})

const DELIVERY = ['14 Harbour Street', '5003', 'Bergen']

document.addEventListener('click', (event) => {
  const invoice = (event.target as Element).closest('c2-link-button') && exampleOf(event, 'same')
  if (!invoice) return
  invoice.querySelectorAll('c2-text-field').forEach((field, index) => (field.value = DELIVERY[index]))
  say(invoice, `The invoice goes to ${DELIVERY[0]}.`)
})

// --- Search field: a list that follows what is typed

/** What the shop's server finds cups in. */
const CUPS = [
  ['Moss cup', '€20.00'],
  ['Moss cup, a set of two', '€38.00'],
  ['Moss espresso cup', '€18.00'],
  ['Clay cup', '€18.00'],
  ['Clay espresso cup', '€18.00'],
  ['Sea cup', '€18.00'],
  ['Corn cup', '€18.00'],
  ['Plum cup', '€20.00'],
  ['Chalk cup', '€18.00'],
]

const TONES: Record<string, string> = { Paid: 'primary', 'To pack': 'warning', Sent: 'success', 'Not paid': 'danger' }

function badgeRow(order: Order) {
  const badge = document.createElement('c2-badge')
  badge.textContent = order.status
  if (TONES[order.status]) badge.setAttribute('tone', TONES[order.status])
  return rowOf(numberOf(order), order.name, badge)
}

/** Every row of a list, also those that are not in it now. */
const allRows = new WeakMap<Element, HTMLElement[]>()

function rowsOf(list: Element, kind: string | undefined) {
  let rows = allRows.get(list)
  if (!rows) {
    rows = kind === 'server' ? CUPS.map((cup) => rowOf(...cup)) : kind === 'filters' ? ORDERS.map(badgeRow) : ([...list.children] as HTMLElement[])
    allRows.set(list, rows)
  }
  return rows
}

/** Marks the letters that were found, in the text of a row. */
function mark(row: HTMLElement, query: string) {
  for (const old of row.querySelectorAll('mark')) old.replaceWith(old.textContent!)
  row.normalize()
  if (!query) return
  const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const text = texts.currentNode as Text
    const index = text.data.toLowerCase().indexOf(query)
    if (index < 0) continue
    const found = document.createElement('mark')
    found.style.cssText = 'color: inherit; background: rgba(250, 204, 21, 0.4); border-radius: 2px'
    const match = text.splitText(index)
    match.splitText(query.length)
    match.replaceWith(found)
    found.append(match)
    return
  }
}

/** A phone has no such key. */
const START = () => (matchMedia('(hover: none)').matches ? 'Type what you look for.' : 'Press / to start.')

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

function find(field: SearchField) {
  const example = field.closest('.example')!
  const list = example.querySelector<HTMLElement>('[data-field-list]') ?? example.querySelector<HTMLElement>('ul.rows')!
  const kind = field.dataset.fieldExample
  const noun = field.dataset.noun!
  const typed = field.value.trim()
  const query = typed.toLowerCase()
  const rows = rowsOf(list, kind)
  const statuses = kind === 'filters' ? [...example.querySelectorAll('c2-menu-item')].filter((item) => item.checked).map((item) => item.value) : []
  const found = rows.filter(
    (row) => row.textContent!.toLowerCase().includes(query) && (!statuses.length || statuses.includes(row.querySelector('c2-badge')!.textContent!)),
  )
  for (const row of rows) mark(row, query)

  const none = `No ${noun} with “${typed}”.`
  const empty = example.querySelector<HTMLElement>('.search-field-empty')
  if (empty) {
    empty.hidden = found.length > 0
    list.hidden = !found.length
    empty.querySelector('strong')!.textContent = none
  }
  const nothing = document.createElement(list.localName === 'ul' ? 'li' : 'p')
  nothing.textContent = none
  // The server answers with the first few.
  list.replaceChildren(...(found.length ? found.slice(0, kind === 'server' ? 3 : undefined) : [nothing]))
  say(field, kind === 'server' || found.length === rows.length ? plural(found.length, noun) : `${found.length} of ${plural(rows.length, noun)}`)
}

let serverTimer: ReturnType<typeof setTimeout> | undefined

// `search` does not bubble: it is heard on its way down.
document.addEventListener(
  'search',
  (event) => {
    const field = event.target as SearchField
    const { value, trigger } = (event as CustomEvent<SearchFieldSearchDetail>).detail ?? {}
    switch (field.dataset?.fieldExample) {
      case 'find':
      case 'filters':
        find(field)
        // What the field keeps by itself (`history-key`) is worth a word.
        if (field.hasAttribute('history-key') && trigger === 'submit' && value) say(field, `“${value}” is remembered on this device.`)
        break
      case 'server':
        field.loading = true
        say(field, 'Looking')
        clearTimeout(serverTimer)
        serverTimer = setTimeout(() => {
          field.loading = false
          find(field)
        }, 900)
        break
      case 'header':
        say(field, !value ? START() : trigger === 'submit' ? `The shop looks for “${value}”.` : 'Press Enter to search.')
    }
  },
  true,
)

document.addEventListener('click', (event) => {
  const empty = (event.target as Element).closest('c2-button')?.closest('.search-field-empty')
  empty?.closest('.example')!.querySelector<SearchField>('c2-search-field')!.clear()
})

document.addEventListener('checked-change', (event) => {
  const example = (event.target as Element).closest('.example')
  const field = example?.querySelector<SearchField>('[data-field-example="filters"]')
  if (!example || !field) return
  const count = [...example.querySelectorAll('c2-menu-item')].filter((item) => item.checked).length
  const badge = example.querySelector<HTMLElement & { count: number }>('c2-button[slot="trigger"] c2-badge')!
  badge.count = count
  badge.hidden = !count
  find(field)
})

// --- Native select

const CITIES: Record<string, string[]> = {
  DK: ['Aarhus', 'Copenhagen'],
  NO: ['Bergen', 'Oslo', 'Trondheim'],
  SE: ['Gothenburg', 'Malmö', 'Stockholm'],
}
let citiesTimer: ReturnType<typeof setTimeout> | undefined
/** The order the cups came in: the one of the markup. */
const newest = new WeakMap<Element, HTMLElement[]>()

document.addEventListener('change', (event) => {
  const country = exampleOf<NativeSelect>(event, 'country')
  if (country) {
    const city = country.closest('.example')!.querySelector<NativeSelect>('c2-native-select[name="city"]')!
    city.disabled = true
    city.options = []
    city.value = ''
    city.placeholder = country.value ? 'Loading' : 'First the country'
    clearTimeout(citiesTimer)
    if (!country.value) return
    citiesTimer = setTimeout(() => {
      city.options = CITIES[country.value]
      city.placeholder = 'Choose a city'
      city.disabled = false
    }, 600)
  }

  const sort = exampleOf(event, 'sort')
  if (sort) {
    const list = sort.closest('.example')!.querySelector('ul')!
    if (!newest.has(list)) newest.set(list, [...list.querySelectorAll('li')])
    const name = (row: HTMLElement) => row.textContent!.trim()
    const cups = [...newest.get(list)!]
    const order = (event.target as NativeSelect).value
    if (order !== 'Newest') cups.sort((a, b) => (order === 'Price' && Number(a.dataset.price) - Number(b.dataset.price)) || name(a).localeCompare(name(b)))
    list.replaceChildren(...cups)
  }

  const size = exampleOf(event, 'size')
  if (size) size.querySelector('c2-form-field')!.hint = ''
})

// --- Promo code

/** What the shop's server knows: the words of a code, and what it takes off a basket of €38.00 and €4.90 delivery. */
const PROMOS: Record<string, { label: string; saving: number }> = {
  WELCOME10: { label: '10% off', saving: 3.8 },
  FREESHIP: { label: 'Free delivery', saving: 4.9 },
}
const BASKET = 42.9
const euro = (sum: number) => `€${sum.toFixed(2)}`

async function setUpPromo(field: PromoCodeField) {
  await ready(field)
  const shown = field.dataset.try
  let wait = shown ? 0 : 700
  field.validate = async (code) => {
    await new Promise((done) => setTimeout(done, wait))
    if (PROMOS[code]) return { code, label: PROMOS[code].label }
    return { error: code === 'SUMMER' ? 'This code ended on 31 May.' : 'We do not know this code.' }
  }
  if (!shown) return
  // A code that was tried is on the screen before the reader has done anything.
  const input = field.shadowRoot!.querySelector('c2-text-field')!
  await ready(input)
  input.value = shown
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await field.apply()
  wait = 700
}

/** The sum under a field follows its codes. */
function addUp(event: Event) {
  const field = event.target as PromoCodeField
  if (field.dataset?.fieldExample !== 'promo') return
  const total = field.closest('.example')?.querySelector('[data-total]')
  if (!total) return
  total.textContent = euro(BASKET - field.codes.reduce((sum, { code }) => sum + PROMOS[code].saving, 0))
  const sum = field.closest('.promo-code-sum')
  if (!sum) return
  for (const old of sum.querySelectorAll('[data-saving]')) old.remove()
  for (const { code } of field.codes) {
    const line = document.createElement('div')
    line.dataset.saving = ''
    const name = document.createElement('span')
    name.textContent = code
    const saving = document.createElement('span')
    saving.textContent = `−${euro(PROMOS[code].saving)}`
    line.append(name, saving)
    total.parentElement!.before(line)
  }
  say(field, field.codes.length ? `You save ${euro(PROMOS[field.codes[0].code].saving)}.` : 'Try WELCOME10, FREESHIP or SUMMER.')
}

// Neither bubbles: they are heard on their way down.
for (const type of ['apply', 'remove']) document.addEventListener(type, addUp, true)

// --- Forms: what was sent is answered in the page

/** The form gives way to what the reader gets for it. */
function answer(form: HTMLElement, text: string) {
  const thanks = document.createElement('strong')
  thanks.setAttribute('role', 'status')
  thanks.style.color = 'var(--c2-theme--color-on-surface, #18181b)'
  thanks.textContent = text
  form.replaceChildren(thanks)
}

const SENT: Record<string, (form: HTMLElement, detail: ValidSubmitEventDetail) => void> = {
  letters(form, { values }) {
    answer(form, `Thank you. Look for a letter at ${values.email}.`)
  },
  send(form, { values }) {
    answer(form, `Thank you, ${values.name}. We write to ${values.email}.`)
  },
  size(form, { values }) {
    form.querySelector('c2-form-field')!.hint = `${String(values.size).split(',')[0]} is in your basket.`
  },
  save(form) {
    say(form, 'Saved.')
  },
  review(form, { values }) {
    // The cup and its stars stay, and the reader's words take the place of the fields.
    const product = form.querySelector<HTMLElement>('.textarea-product')!
    product.querySelector('c2-rate')!.readOnly = true
    const text = document.createElement('p')
    text.style.margin = '20px 0'
    text.textContent = `${values.review}`
    answer(form, 'Thank you, Mira. Your review is posted.')
    form.prepend(product, text)
  },
}

document.addEventListener(
  'valid-submit',
  (event) => {
    const form = event.target as HTMLElement
    SENT[form.dataset.fieldExample ?? '']?.(form, (event as CustomEvent<ValidSubmitEventDetail>).detail)
  },
  true,
)

// --- What an example shows before anything is pressed

const done = new WeakSet<Element>()

/** The examples with this name that were not prepared yet. */
function* fresh<T extends Element>(name: string) {
  for (const element of document.querySelectorAll<T>(`[data-field-example="${name}"]`)) {
    if (done.has(element)) continue
    done.add(element)
    yield element
  }
}

function setUp() {
  for (const field of fresh<FormField>('mistake')) void showMistake(field)
  for (const field of fresh('header')) say(field, START())
  for (const field of fresh<PromoCodeField>('promo')) void setUpPromo(field)
}

setUp()
document.addEventListener('astro:page-load', setUp)
