import { blocks } from '../blocks/catalog'
import { getCollection } from 'astro:content'

type Entry = { href: string; title: string; meta: string; description: string; keywords: string }

export async function searchIndex() {
  const base = import.meta.env.BASE_URL
  const components = (await getCollection('components')).sort((a, b) => a.data.title.localeCompare(b.data.title))
  const iconSets = (await getCollection('icons')).sort((a, b) => a.data.title.localeCompare(b.data.title))
  const guides = (await getCollection('guides')).sort((a, b) => a.data.order - b.data.order)
  const groups: { heading: string; entries: Entry[] }[] = [
    {
      heading: 'Components',
      entries: components.map((c) => ({
        href: `${base}/components/${c.id}`,
        title: c.data.title,
        meta: c.data.category,
        description: c.data.description,
        keywords: `${c.data.description} ${c.data.category} c2-${c.id}`,
      })),
    },
    {
      heading: 'Blocks',
      entries: blocks.map((b) => ({
        href: `${base}/blocks/${b.id}/`,
        title: b.title,
        meta: 'Block',
        description: b.description,
        keywords: 'blocks ' + b.keywords,
      })),
    },
    {
      heading: 'Icons',
      entries: iconSets.map((s) => ({
        href: `${base}/icons/${s.id}`,
        title: s.data.title,
        meta: 'Icons',
        description: s.data.description,
        keywords: `${s.data.description} icons c2-${s.id}`,
      })),
    },
    {
      heading: 'Guides',
      entries: guides.map((g) => ({
        href: `${base}/guides/${g.id}`,
        title: g.data.title,
        meta: 'Guide',
        description: g.data.description,
        keywords: `${g.data.description} guide`,
      })),
    },
  ]

  return groups
}
