import type { Metadata } from 'next'
import { OrderFigures } from '@/components/OrderFigures'
import { OrdersTable } from '@/components/OrdersTable'
import { summarizeOrders } from '@/lib/orders'
import { viewerWith } from '@/lib/page-access'
import { can } from '@/lib/permissions'

export const metadata: Metadata = { title: 'Orders' }

export default async function OrdersPage() {
  const { organizationId, role } = await viewerWith('order:read')
  const summary = await summarizeOrders(organizationId)
  return (
    <div className="page">
      <c2-page-header>
        <h1>Orders</h1>
        <span slot="description">Follow what was sold, what is waiting to leave, and what it brought in.</span>
      </c2-page-header>
      <OrderFigures summary={summary} />
      <OrdersTable statuses={summary.statuses} canImport={can(role, 'order:import')} />
    </div>
  )
}
