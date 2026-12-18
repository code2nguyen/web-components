import type { APIRoute } from 'astro'
import { searchIndex } from '../data/search-index'

export const GET: APIRoute = async () => Response.json(await searchIndex())
