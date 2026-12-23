import type { Metadata } from 'next'
import { ImportOrders } from '@/components/ImportOrders'
import { MAX_IMPORT } from '@/lib/orders'
import { viewerWith } from '@/lib/page-access'

export const metadata: Metadata = { title: 'Import' }

export default async function ImportPage() {
  await viewerWith('order:import')
  return (
    <div className="page page--medium">
      <c2-page-header>
        <h1>Import orders</h1>
        <span slot="description">A CSV or Excel file of up to {MAX_IMPORT.toLocaleString('en')} rows, read in your browser.</span>
      </c2-page-header>
      <ImportOrders maxRows={MAX_IMPORT} />
    </div>
  )
}
