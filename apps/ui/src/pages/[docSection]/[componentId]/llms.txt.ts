import type { APIRoute, GetStaticPaths } from 'astro'
import { getCollection } from 'astro:content'
import markdown from '../../../../../../packages/tools/mcp/data/component-markdown.json?raw'

export const prerender = true

const { documents } = JSON.parse(markdown) as { c2nVersion: string; documents: Record<string, string> }

/** The same unabridged Markdown the MCP server serves as a resource, emitted for every public docs page. */
export const getStaticPaths: GetStaticPaths = async () => {
  const sections = ['components', 'icons'] as const
  const paths = await Promise.all(
    sections.map(async (section) =>
      (await getCollection(section)).map((entry) => {
        const document = documents[entry.id]
        if (!document) throw new Error(`Missing component Markdown for ${section}/${entry.id}; rebuild the MCP registry`)
        return { params: { docSection: section, componentId: entry.id }, props: { document } }
      }),
    ),
  )
  return paths.flat()
}

export const GET: APIRoute = ({ props }) => new Response(props.document as string, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
