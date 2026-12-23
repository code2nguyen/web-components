import { requireViewer } from '../../../../lib/access.ts'
import { readJson, route } from '../../../../lib/http.ts'
import { importOrders } from '../../../../lib/orders.ts'

export const POST = route(async (request) => {
  const { organizationId } = await requireViewer(request, 'order:import')
  return importOrders(organizationId, await readJson(request, 5_000_000))
})
