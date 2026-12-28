/**
 * The code beside the example of the Table page, for the switches that are on. It has to produce the example: the test
 * `test/table-page.spec.ts` runs what the page shows. A line a switch added or changed is marked.
 */
export const FEATURES = {
  filters: 'Filter row',
  groups: 'Groups',
  detail: 'Row details',
  edit: 'Editing',
  live: 'Live updates',
} as const
export type Feature = keyof typeof FEATURES
export interface Line {
  text: string
  marked: boolean
}

const line = (text: string, marked = false): Line => ({ text, marked })

export function importsOf(on: ReadonlySet<Feature>): Line[] {
  return [
    line(`import '@c2n/components/table${on.has('groups') ? '/group-table' : ''}'`, on.has('groups')),
    line("import '@c2n/components/search-field'"),
    line("import '@c2n/components/button'"),
    line("import '@c2n/components/icon-button'"),
    line("import '@c2n/feather-icons/icons/download.js'"),
    ...(on.has('detail') ? [line("import { html } from 'lit'", true)] : []),
  ]
}

export function htmlOf(on: ReadonlySet<Feature>): Line[] {
  const [filters, groups, detail, edit, live] = (['filters', 'groups', 'detail', 'edit', 'live'] as const).map((feature) => on.has(feature))
  const tag = groups ? 'c2-group-table' : 'c2-table'
  const column = (field: string, header: string, attributes: (string | false | undefined)[], marked = false) =>
    line(`  <c2-table-column field="${field}" header="${header}" ${attributes.filter(Boolean).join(' ')}></c2-table-column>`, marked)
  const table = [
    line(`<${tag} row-key="id" aria-label="Accounts" sortable selection="multiple" checkbox-selection`, groups),
    ...(filters ? [line('  inline-filters', true)] : []),
    ...(groups ? [line('  group-by="plan"', true)] : []),
    ...(detail ? [line('  detail-height="44" style="--c2-table__detail--padding: 12px 52px"', true)] : []),
    ...(edit ? [line('  editable', true)] : []),
    ...(live ? [line('  animate-updates highlight-updates update-highlight-field="mrr" update-duration="1100"', true)] : []),
  ]
  table[table.length - 1]!.text += '>'
  return [
    // The filters of the row take the place of the buttons in the header.
    ...(filters ? [line(`<style>${tag}::part(filter-button) { display: none }</style>`, true)] : []),
    ...table,
    line('  <div slot="toolbar" style="display: flex; align-items: center; gap: 8px">'),
    line('    <strong style="flex: 1">Accounts</strong>'),
    line('    <c2-search-field placeholder="Search accounts"></c2-search-field>'),
    line('    <c2-icon-button tooltip="Download CSV"><c2-feather-download></c2-feather-download></c2-icon-button>'),
    line('  </div>'),
    line('  <c2-button slot="empty">Clear search and filters</c2-button>'),
    column(
      'account',
      'Account',
      ['width="2fr"', 'pinned="start"', filters && 'filterable', groups && 'summary-label="Total"', edit && 'editor="text" required'],
      filters || groups || edit,
    ),
    column('plan', 'Plan', ['filterable', groups && 'hidden', edit && 'editor="select"'], groups || edit),
    column('status', 'Status', ['format="status"', 'filterable']),
    column('owner', 'Owner', ['filterable', edit && 'editor="text"'], edit),
    column('seats', 'Seats', ['format="number"', 'align="end"', filters && 'filterable', edit && 'editor="number"'], filters || edit),
    column(
      'mrr',
      'MRR',
      ['format="currency"', `format-options='{"maximumFractionDigits":0}'`, 'align="end"', filters && 'filterable', groups && 'summary="sum"'],
      filters || groups,
    ),
    column('growth', 'Growth', ['format="percent"', `format-options='{"signDisplay":"exceptZero"}'`, 'align="end"']),
    column('renewal', 'Renews', ['format="date"', edit && 'editor="date"'], edit),
    line(`</${tag}>`, groups),
  ]
}

export function jsOf(on: ReadonlySet<Feature>): Line[] {
  const groups = on.has('groups')
  return [
    line(`const table = document.querySelector('${groups ? 'c2-group-table' : 'c2-table'}')`, groups),
    line('const column = (field) => table.querySelector(`c2-table-column[field=${field}]`)'),
    line("const search = table.querySelector('c2-search-field')"),
    line(''),
    line("table.rows = await fetch('/api/accounts').then((response) => response.json())"),
    line("column('status').options = ["),
    line("  { value: 'active', label: 'Active', color: '#16a34a' },"),
    line("  { value: 'trial', label: 'Trial', color: '#2563eb' },"),
    line("  { value: 'pastdue', label: 'Past due', color: '#d97706' },"),
    line("  { value: 'churned', label: 'Churned', color: '#71717a' },"),
    line(']'),
    line(''),
    line("search.addEventListener('search', ({ detail }) => (table.search = detail.value))"),
    line("table.querySelector('c2-button').addEventListener('click', () => {"),
    line("  table.search = search.value = ''"),
    line('  table.filters = {}'),
    line('})'),
    line("table.querySelector('c2-icon-button').addEventListener('click', async () => {"),
    line("  const url = URL.createObjectURL(new Blob([await table.toCSV()], { type: 'text/csv' }))"),
    line("  Object.assign(document.createElement('a'), { href: url, download: 'accounts.csv' }).click()"),
    line('})'),
    ...(on.has('detail')
      ? [
          line(''),
          line('table.renderDetail = ({ row }) =>', true),
          line('  html`<span>${row.contact}. Last invoice ${row.invoice}. ${row.used} of ${row.seats} seats in use.</span>`', true),
        ]
      : []),
    ...(on.has('edit')
      ? [
          line(''),
          line("column('plan').options = ['Enterprise', 'Business', 'Team']", true),
          line("column('seats').validate = ({ value }) => (value >= 1 ? null : 'At least 1 seat')", true),
          line('// Save the changes when you choose: "Saving changes", under Edit, shows how.', true),
          line("table.addEventListener('rows-change', ({ detail }) => {", true),
          line('  // A pasted block can add rows, which need a key too.', true),
          line('  for (const row of detail.rows) row.id ??= crypto.randomUUID()', true),
          line('})', true),
        ]
      : []),
    ...(on.has('live')
      ? [
          line(''),
          ...(on.has('edit')
            ? [
                line("new WebSocket('/api/accounts').onmessage = ({ data }) => {", true),
                line('  const row = JSON.parse(data)', true),
                line('  // A row a person has changed is theirs until it is saved.', true),
                line('  const changed = table.getChanges().updated.some((change) => change.row.id === row.id)', true),
                line('  if (!changed) table.applyRowTransaction({ update: [row] })', true),
                line('}', true),
              ]
            : [line("new WebSocket('/api/accounts').onmessage = ({ data }) => table.applyRowTransaction({ update: [JSON.parse(data)] })", true)]),
        ]
      : []),
  ]
}
