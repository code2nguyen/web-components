import { rawElement } from '../../utils/raw-element'
import { FEATURES } from './code'

const icon = (name: string) => `<c2-feather-${name}></c2-feather-${name}>`
const features = Object.entries(FEATURES)

/** The features to turn on: a row of switches, and a menu of the same where the row has no room. */
export const switches =
  features.map(([feature, label]) => rawElement('c2-switch', { 'data-feature': feature }, label)).join('') +
  rawElement(
    'c2-menu',
    { 'keep-open': true, 'aria-label': 'Options of the example' },
    rawElement('c2-button', { slot: 'trigger', class: 'table-page-button' }, 'Options<span class="table-example__count"></span>') +
      features.map(([feature, label]) => rawElement('c2-menu-item', { type: 'checkbox', 'data-feature': feature }, label)).join(''),
  )

const column = (field: string, header: string, attributes: Record<string, string | boolean>) => rawElement('c2-table-column', { field, header, ...attributes })
/** The grid of accounts; `TableExample.ts` gives it its rows and what a function has to say. */
export const grid = rawElement(
  'c2-group-table',
  {
    'aria-label': 'Accounts',
    'row-key': 'id',
    sortable: true,
    selection: 'multiple',
    'checkbox-selection': true,
    'update-highlight-field': 'mrr',
    loading: true,
  },
  `<div slot="toolbar" class="table-example__toolbar"><strong>Accounts</strong>${rawElement('c2-search-field', { placeholder: 'Search accounts' })}${rawElement(
    'c2-icon-button',
    { class: 'site-icon-button site-icon-button--sm', tooltip: 'Download CSV' },
    icon('download'),
  )}</div>` +
    `<div slot="empty" class="table-example__empty"><span>No account matches</span>${rawElement(
      'c2-button',
      { class: 'table-page-button' },
      'Clear search and filters',
    )}</div>` +
    `<div slot="loading" class="table-example__loading">${`<div>${rawElement('c2-skeleton', {}).repeat(8)}</div>`.repeat(11)}</div>` +
    [
      column('account', 'Account', { width: '2fr', 'min-width': '140', pinned: 'start', editor: 'text', required: true }),
      column('plan', 'Plan', { 'min-width': '104', editor: 'select' }),
      column('status', 'Status', { 'min-width': '112', format: 'status' }),
      column('owner', 'Owner', { width: '1.2fr', 'min-width': '120', editor: 'text' }),
      column('seats', 'Seats', { width: '0.8fr', 'min-width': '88', format: 'number', align: 'end', editor: 'number' }),
      column('mrr', 'MRR', { 'min-width': '92', format: 'currency', 'format-options': '{"maximumFractionDigits":0}', align: 'end' }),
      column('growth', 'Growth', { width: '0.8fr', 'min-width': '92', format: 'percent', 'format-options': '{"signDisplay":"exceptZero"}', align: 'end' }),
      column('renewal', 'Renews', { 'min-width': '120', format: 'date', editor: 'date' }),
    ].join(''),
)
