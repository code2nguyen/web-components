import { requireViewer } from '../../../../lib/access.ts'
import { readJson, route } from '../../../../lib/http.ts'
import { exportOrders } from '../../../../lib/orders.ts'
import { parseExportQuery } from '../../../../lib/table-query.ts'

export const POST = route(async (request) => {
  const { organizationId } = await requireViewer(request, 'order:read')
  return exportOrders(organizationId, parseExportQuery(await readJson(request)))
})
