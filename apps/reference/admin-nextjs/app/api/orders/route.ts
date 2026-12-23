import { requireViewer } from '../../../lib/access.ts'
import { route } from '../../../lib/http.ts'
import { listOrders } from '../../../lib/orders.ts'
import { parseRowsQuery } from '../../../lib/table-query.ts'

export const GET = route(async (request) => {
  const { organizationId } = await requireViewer(request, 'order:read')
  return listOrders(organizationId, parseRowsQuery(new URL(request.url).searchParams))
})
