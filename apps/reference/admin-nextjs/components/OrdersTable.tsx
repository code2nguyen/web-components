'use client'

import { restTableSource } from '@c2n/data/rest.js'
import { useRouter } from 'next/navigation'
import { useMemo, useRef, useState } from 'react'
import type { OrderStatus } from '@/db/schema'
import { apiFetch, messageOf } from '@/lib/api'
import { formatCount, STATUSES } from '@/lib/format'
import { useElementProperties } from './c2n/element-bindings'
import { useCustomEvent } from './c2n/useCustomEvent'
import { amountCell, cityCell, customerCell, dayCell, numberCell, statusCell } from './order-cells'

const COLUMNS = [
  { field: 'number', header: 'Order', filterType: 'text', width: '8.5rem', renderCell: numberCell },
  { field: 'customer', header: 'Customer', filterType: 'text', width: '2.5fr', minWidth: 240, renderCell: customerCell },
  { field: 'status', header: 'Status', filterType: 'set', width: '8rem', renderCell: statusCell },
  { field: 'city', header: 'City', filterType: 'set', width: '1fr', minWidth: 110, renderCell: cityCell },
  { field: 'placedOn', header: 'Placed', filterType: 'date', width: '9rem', renderCell: dayCell },
  { field: 'amount', header: 'Total', filterType: 'number', align: 'end', width: '8.5rem', renderCell: amountCell },
  // Shown under the customer's name: a column of its own only to be searched and exported.
  { field: 'email', header: 'Email', filterType: 'text', hidden: true },
] as const
const FIELDS = COLUMNS.map(({ field }) => field)

export function OrdersTable({ statuses, canImport }: Readonly<{ statuses: Record<OrderStatus, number>; canImport: boolean }>) {
  const router = useRouter()
  const table = useRef<HTMLElementTagNameMap['c2-table']>(null)
  const search = useRef<HTMLElementTagNameMap['c2-search-field']>(null)
  const segments = useRef<HTMLElementTagNameMap['c2-button-group']>(null)
  const [total, setTotal] = useState<number>()
  const [segment, setSegment] = useState('all')
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState<string>()

  const dataSource = useMemo(
    () => restTableSource({ url: '/api/orders', filterValuesUrl: '/api/orders/values', exportUrl: '/api/orders/export', columns: COLUMNS, fetch: apiFetch }),
    [],
  )
  useElementProperties(
    table,
    'c2-table',
    {
      dataSource,
      columns: COLUMNS.map((column) => ({ ...column })),
      searchColumns: ['number', 'customer', 'email', 'city'],
      sortModel: [{ field: 'placedOn', direction: 'desc' }],
    },
    [dataSource],
  )
  useCustomEvent(table, 'row-activate', ({ detail }) => router.push(`/orders/${detail.key}`))
  useCustomEvent(table, 'range-change', () => setTotal(table.current?.totalRows))
  useCustomEvent(search, 'search', ({ detail }) => table.current?.setSearch(detail.value))
  useCustomEvent(segments, 'change', ({ detail }) => table.current?.setColumnFilter('status', detail.value === 'all' ? undefined : { include: [detail.value] }))
  // The status can be filtered from the column's own header too: the segments then show it, or none when it is a mix.
  useCustomEvent(table, 'filter-change', () => {
    const filter = table.current?.getColumnFilter('status')
    setSegment(!filter ? 'all' : filter.include?.length === 1 ? filter.include[0] : '')
  })

  const download = async () => {
    setExporting(true)
    setProblem(undefined)
    try {
      const csv = await table.current!.toCSV({ scope: 'filtered', columns: FIELDS })
      // The mark tells Excel the text is UTF-8.
      const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
      Object.assign(document.createElement('a'), { href: url, download: 'orders.csv' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setExporting(false)
    }
  }

  const all = Object.values(statuses).reduce((sum, count) => sum + count, 0)
  return (
    <>
      {problem && <c2-banner variant="error" message={problem} callout role="alert"></c2-banner>}
      <c2-table ref={table} className="orders-table" aria-label="Orders" row-key="id" row-height={60} sortable filterable>
        <div slot="toolbar" className="toolbar">
          <c2-button-group ref={segments} appearance="segmented" selection="single" value={segment} aria-label="Status">
            <c2-button value="all">
              All <span className="count">{formatCount(all)}</span>
            </c2-button>
            {(Object.keys(STATUSES) as OrderStatus[]).map((status) => (
              <c2-button key={status} value={status}>
                {STATUSES[status].label} <span className="count">{formatCount(statuses[status])}</span>
              </c2-button>
            ))}
          </c2-button-group>
          <c2-search-field
            ref={search}
            className="toolbar__search"
            aria-label="Search the orders"
            placeholder="Search by order, customer, email or city"
          ></c2-search-field>
          <div className="toolbar__actions">
            <c2-button className="button-outline" running={exporting || undefined} onClick={() => void download()}>
              <c2-feather-download slot="prefix-icon"></c2-feather-download>
              Export
            </c2-button>
            {canImport && (
              <c2-button onClick={() => router.push('/import')}>
                <c2-feather-upload slot="prefix-icon"></c2-feather-upload>
                Import
              </c2-button>
            )}
          </div>
        </div>
        <span slot="footer" className="muted" role="status">
          {total === undefined ? 'Loading…' : `${formatCount(total)} ${total === 1 ? 'order' : 'orders'}`}
        </span>
      </c2-table>
    </>
  )
}
