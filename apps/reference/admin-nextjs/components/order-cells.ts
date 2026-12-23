import { html } from 'lit'
import { formatDay, formatMoney, STATUSES } from '@/lib/format'
import type { Order } from '@/lib/orders'

/**
 * The cells of the orders table. They are drawn inside its shadow root, where the page's classes do not reach: each
 * element has a `part`, which `globals.css` styles through `c2-table::part()`.
 */
type Cell = { row: Record<string, unknown> }
const order = ({ row }: Cell) => row as unknown as Order

export function customerCell(cell: Cell) {
  const { customer, email } = order(cell)
  return html`<span part="customer">
    <c2-avatar name=${customer} initial-count="2" auto-color aria-hidden="true"></c2-avatar>
    <span part="customer-text"><span part="strong">${customer}</span><span part="muted">${email}</span></span>
  </span>`
}

export function statusCell(cell: Cell) {
  const { label, tone } = STATUSES[order(cell).status]
  return html`<c2-badge tone=${tone}>${label}</c2-badge>`
}

export const numberCell = (cell: Cell) => html`<span part="strong number">${order(cell).number}</span>`
export const amountCell = (cell: Cell) => html`<span part="strong number">${formatMoney(order(cell).amount)}</span>`
export const dayCell = (cell: Cell) => formatDay(order(cell).placedOn)
export const cityCell = (cell: Cell) => order(cell).city || html`<span part="muted">—</span>`
