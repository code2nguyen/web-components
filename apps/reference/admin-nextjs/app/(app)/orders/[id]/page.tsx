import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { OrderForm } from '@/components/OrderForm'
import { findOrder } from '@/lib/orders'
import { viewerWith } from '@/lib/page-access'

export const metadata: Metadata = { title: 'Order' }

export default async function OrderPage({ params }: Readonly<{ params: Promise<{ id: string }> }>) {
  const { organizationId } = await viewerWith('order:read')
  const order = await findOrder(organizationId, Number((await params).id))
  if (!order) notFound()
  return <OrderForm order={{ ...order, updatedAt: order.updatedAt.toISOString() }} />
}
