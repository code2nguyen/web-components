import type { APIRoute } from 'astro'
import { blocks, targets } from '../../blocks/catalog'

export const GET: APIRoute = () =>
  Response.json({
    blocks: blocks.map(({ id, title, description }) => ({
      id,
      title,
      description,
      sources: Object.fromEntries(targets.map((target) => [target, `./${id}/${target}.json`])),
    })),
  })
