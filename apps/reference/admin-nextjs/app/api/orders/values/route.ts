import { requireViewer } from '../../../../lib/access.ts'
import { route } from '../../../../lib/http.ts'
import { listOrderValues } from '../../../../lib/orders.ts'
import { parseValuesQuery } from '../../../../lib/table-query.ts'

export const GET = route(async (request) => {
  const { organizationId } = await requireViewer(request, 'order:read')
  return listOrderValues(organizationId, parseValuesQuery(new URL(request.url).searchParams))
})
