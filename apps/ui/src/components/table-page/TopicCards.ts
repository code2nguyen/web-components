import '@c2n/components/table/group-table'
import '@c2n/components/table/table-column'
import '@c2n/components/skeleton'
import '@c2n/components/button'
import '@c2n/feather-icons/icons/chevron-down.js'
import '@c2n/feather-icons/icons/download.js'
import type { Table } from '@c2n/components/table'
import { html } from 'lit'
import type { TableColumn } from '@c2n/components/table/table-column'
import { accounts, STATUSES } from './accounts'

const rows = accounts(6)
for (const table of document.querySelectorAll<Table>('.topic-card__preview > *')) {
  const topic = table.parentElement!.dataset.topic
  const status = table.querySelector<TableColumn>('c2-table-column[field=status]')
  if (status) status.options = STATUSES
  if (topic === 'cells')
    table.querySelector<TableColumn>('c2-table-column[field=account]')!.renderCell = ({ value }) =>
      html`<span part="preview-account"><span part="preview-initial">${String(value)[0]}</span>${value}</span>`
  // A picture of the feature, which nobody can type in: a cell being edited, a row that has just changed.
  if (topic === 'edit') table.cellPart = ({ row, column }) => (row.id === rows[1]!.id && column.field === 'seats' ? 'preview-editing' : undefined)
  if (topic === 'large-and-live-data') table.rowPart = ({ row }) => (row.id === rows[1]!.id ? 'preview-changed' : undefined)
  if (topic !== 'loading-empty-and-error') table.rows = rows
}
