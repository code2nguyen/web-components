import '@c2n/components/table/group-table'
import '@c2n/components/table/table-column'
import '@c2n/components/switch'
import '@c2n/components/menu'
import '@c2n/components/tabs'
import '@c2n/components/search-field'
import '@c2n/components/button'
import '@c2n/components/icon-button'
import '@c2n/components/skeleton'
import '@c2n/feather-icons/icons/download.js'
import type { GroupTable } from '@c2n/components/table/group-table'
import type { TableColumn } from '@c2n/components/table/table-column'
import type { SearchField } from '@c2n/components/search-field'
import { html } from 'lit'
import { accounts, PLANS, STATUSES } from './accounts'
import { htmlOf, importsOf, jsOf, type Feature, type Line } from './code'

const root = document.querySelector<HTMLElement>('.table-example')!
const table = root.querySelector<GroupTable>('c2-group-table')!
const column = (field: string) => table.querySelector<TableColumn>(`c2-table-column[field=${field}]`)!
const search = table.querySelector<SearchField>('c2-search-field')!
const rows = accounts()
const on = new Set<Feature>()

column('status').options = STATUSES
column('plan').options = PLANS
column('seats').validate = ({ value }) => ((value as number) >= 1 ? null : 'At least 1 seat')
table.renderDetail = ({ row }) => html`<span>${row.contact}. Last invoice ${row.invoice}. ${row.used} of ${row.seats} seats in use.</span>`
// A pasted block can add rows, which need a key too.
table.addEventListener('rows-change', ({ detail }) => {
  for (const row of detail.rows) row.id ??= crypto.randomUUID()
})
table.updateDuration = 1100
table.rows = rows
table.loading = false

search.addEventListener('search', ({ detail }) => (table.search = detail.value))
table.querySelector('.table-example__empty c2-button')!.addEventListener('click', () => {
  table.search = search.value = ''
  table.filters = {}
})
table.querySelector('.table-example__toolbar c2-icon-button')!.addEventListener('click', async () => {
  const url = URL.createObjectURL(new Blob([await table.toCSV()], { type: 'text/csv' }))
  Object.assign(document.createElement('a'), { href: url, download: 'accounts.csv' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
})

/** Leaves out the columns the width has no room for, so none is cut. */
let width = table.clientWidth
function fit() {
  const phone = width < 560
  const wide = width >= 900
  const shown: Record<string, boolean> = {
    plan: !phone && !on.has('groups'),
    status: !phone || !(on.has('groups') || on.has('edit')),
    owner: wide,
    seats: !phone || on.has('edit'),
    growth: wide,
    renewal: !phone,
  }
  for (const [id, visible] of Object.entries(shown)) table.setColumnVisibility(id, visible)
  table.checkboxSelection = !phone
  const widths = phone ? { status: '100px', seats: '84px', mrr: on.has('groups') ? '114px' : '84px' } : { status: '1fr', seats: '0.8fr', mrr: '1fr' }
  for (const [field, track] of Object.entries(widths)) column(field).width = track
  column('account').minWidth = phone && on.has('groups') && on.has('edit') ? 128 : 140
  column('status').minWidth = phone ? 100 : 112
  column('seats').minWidth = phone ? 84 : 88
  column('mrr').minWidth = phone ? 84 : 92
  for (const field of ['plan', 'status', 'owner']) column(field).filterable = !phone || on.has('filters')
  // A filter leaves with what shows it: the column, its funnel or the filter row.
  const filters = Object.entries(table.filters)
  const kept = filters.filter(([id]) => (shown[id] ?? true) && column(id).filterable)
  if (kept.length < filters.length) table.filters = Object.fromEntries(kept)
  // On a phone the sentence of a row wraps.
  table.detailHeight = on.has('detail') ? (phone ? 84 : 44) : 0
}
new ResizeObserver(([entry]) => {
  if (entry!.contentRect.width === width) return
  width = entry!.contentRect.width
  fit()
}).observe(table)

// ---- The code ------------------------------------------------------------------------------------------------------

const coloured = JSON.parse(root.querySelector('.table-example__lines')!.textContent!) as Record<string, string>
const code = [root.querySelector('.table-example__code > .code-block code')!, ...root.querySelectorAll('[data-code]')]
/** The lines were escaped and coloured by the build (`TableExample.astro`): none of it comes from the page or its reader. */
const draw = (target: Element, lines: Line[]) =>
  (target.innerHTML = lines.map(({ text, marked }) => `<span class="line${marked ? ' is-marked' : ''}">${coloured[text]}</span>`).join('\n'))

// ---- The switches --------------------------------------------------------------------------------------------------

let feed: number | undefined
/** Every few seconds, two of the first accounts change plan size: their revenue goes up or down. */
function live() {
  let turn = 0
  return window.setInterval(() => {
    if (document.hidden) return
    turn++
    const changed = new Set([(turn * 3 + 2) % 9, (turn * 5 + 1) % 9])
    // A row a person is changing is theirs until it is saved.
    const edited = new Set(table.getChanges().updated.map(({ row }) => row.id))
    const update = table.rows
      .filter((row, index) => changed.has(index) && row.mrr && !edited.has(row.id))
      .map((row) => ({ ...row, mrr: Math.round((row.mrr as number) * (turn % 2 ? 1.03 : 0.98)) }))
    if (update.length) table.applyRowTransaction({ update })
  }, 2400)
}

function apply() {
  table.inlineFilters = on.has('filters')
  table.classList.toggle('has-filter-row', on.has('filters'))
  for (const field of ['account', 'seats', 'mrr']) column(field).filterable = on.has('filters')
  table.groupBy = on.has('groups') ? ['plan'] : []
  column('account').summaryLabel = on.has('groups') ? 'Total' : undefined
  column('mrr').summary = on.has('groups') ? 'sum' : undefined
  table.expandedDetails = on.has('detail') ? [table.rows[1]!.id as string] : []
  table.editable = on.has('edit')
  table.animateUpdates = table.highlightUpdates = on.has('live')
  clearInterval(feed)
  feed = on.has('live') ? live() : undefined
  fit()

  draw(code[0]!, importsOf(on))
  draw(code[1]!, htmlOf(on))
  draw(code[2]!, jsOf(on))
  for (const control of root.querySelectorAll<HTMLElement & { checked: boolean }>('[data-feature]'))
    control.checked = on.has(control.dataset.feature as Feature)
  root.querySelector('.table-example__count')!.textContent = on.size ? `\u00a0· ${on.size}` : ''
}
function turn(control: HTMLElement, checked: boolean) {
  const feature = control.dataset.feature as Feature
  if (checked) on.add(feature)
  else on.delete(feature)
  // Grouped rows have no details: one takes the place of the other.
  if (checked && feature === 'groups') on.delete('detail')
  if (checked && feature === 'detail') on.delete('groups')
  apply()
}
for (const control of root.querySelectorAll<HTMLElement & { checked: boolean }>('c2-switch'))
  control.addEventListener('change', () => turn(control, control.checked))
for (const item of root.querySelectorAll<HTMLElement>('c2-menu-item'))
  item.addEventListener('checked-change', (event) => turn(item, (event as CustomEvent<{ checked: boolean }>).detail.checked))
apply()
