import type { APIRoute } from 'astro'
import { targets } from '../../../blocks/catalog'
import { sourceFor } from '../../../blocks/notification-settings/source'

export function getStaticPaths() {
  return targets.map((framework) => ({ params: { framework }, props: { framework } }))
}

export const GET: APIRoute = ({ props }) => Response.json(sourceFor(props.framework))
