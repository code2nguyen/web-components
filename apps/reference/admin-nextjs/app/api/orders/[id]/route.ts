import { requireViewer } from '../../../../lib/access.ts'
import { readJson, route } from '../../../../lib/http.ts'
import { updateOrder } from '../../../../lib/orders.ts'

export const PATCH = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const { organizationId } = await requireViewer(request, 'order:update')
  return updateOrder(organizationId, Number((await params).id), await readJson(request))
})
