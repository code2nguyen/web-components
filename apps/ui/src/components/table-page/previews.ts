import { rawElement, type Attributes } from '../../utils/raw-element'

const column = (field: string, header: string, attributes: Attributes = {}) => rawElement('c2-table-column', { field, header, ...attributes })
const account = (attributes: Attributes = {}) => column('account', 'Account', attributes)
const money = (attributes: Attributes = {}) =>
  column('mrr', 'MRR', { width: '100px', align: 'end', format: 'currency', 'format-options': '{"maximumFractionDigits":0}', ...attributes })
const table = (attributes: Attributes, columns: string[], tag = 'c2-table') => rawElement(tag, { 'row-key': 'id', ...attributes }, columns.join(''))

/** A small table per topic of the Table page, by the topic's id. `TopicCards.ts` gives them their rows. */
export const previews: Record<string, string> = {
  columns: table({ 'header-groups': '[{"id":"billing","label":"Billing"}]' }, [
    account({ width: '140px', pinned: 'start' }),
    column('seats', 'Seats', { width: '1fr', align: 'end', format: 'number', 'header-group': 'billing' }),
    money({ width: '1fr', 'header-group': 'billing' }),
  ]),
  cells: table({}, [account(), column('status', 'Status', { width: '108px', format: 'status' })]),
  'sort-and-select': table({ sortable: true, selection: 'multiple', 'checkbox-selection': true, value: 'A-1003;A-1005', sort: 'mrr:desc' }, [
    account(),
    money(),
  ]),
  'filter-and-search': table({ filterable: true, 'inline-filters': true, class: 'has-filter-row' }, [
    account(),
    column('plan', 'Plan', { width: '120px', 'filter-type': 'set' }),
  ]),
  'totals-groups-and-details': table(
    { 'group-by': 'plan' },
    [account(), column('plan', 'Plan', { hidden: true }), money({ width: '110px', summary: 'sum' })],
    'c2-group-table',
  ),
  edit: table({}, [account(), column('seats', 'Seats', { width: '110px', align: 'end', format: 'number' })]),
  'large-and-live-data': table({ class: 'is-live' }, [account(), money()]),
  'loading-empty-and-error': table({ loading: true, rows: [] }, [
    `<div slot="loading" class="topic-card__loading">${`<div>${rawElement('c2-skeleton', {}).repeat(2)}</div>`.repeat(5)}</div>`,
    account(),
    money(),
  ]),
  'views-and-export': table({}, [
    `<div slot="toolbar" class="topic-card__toolbar">${rawElement('c2-button', { class: 'table-page-button' }, 'Renewing soon <c2-feather-chevron-down slot="suffix-icon"></c2-feather-chevron-down>')}<c2-feather-download></c2-feather-download></div>`,
    account(),
    column('renewal', 'Renews', { width: '120px', format: 'date' }),
  ]),
}
