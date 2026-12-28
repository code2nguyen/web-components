import { blocks } from '../blocks/catalog'
import { getCollection, render } from 'astro:content'
import { COMPONENT_TOPICS } from './component-topics.mjs'
import { headingsOfTopic, topicsPage } from '../utils/topics'

type Entry = { href: string; title: string; meta: string; description: string; keywords: string }

export async function searchIndex() {
  const base = import.meta.env.BASE_URL
  const components = (await getCollection('components')).sort((a, b) => a.data.title.localeCompare(b.data.title))
  const overviews = await getCollection('overviews')
  const iconSets = (await getCollection('icons')).sort((a, b) => a.data.title.localeCompare(b.data.title))
  const guides = (await getCollection('guides')).sort((a, b) => a.data.order - b.data.order)
  // The sections of a component split into topics, by their title: where they are is not something to guess.
  const sections = await Promise.all(
    Object.entries(COMPONENT_TOPICS).map(async ([id, topics]) => {
      const component = await topicsPage(id)
      const { headings } = await render(component)
      return topics.flatMap((topic) =>
        headingsOfTopic(headings, topic).map((heading) => ({
          href: `${base}/components/${id}/${topic.id}/#${heading.slug}`,
          title: heading.text,
          meta: component.data.title,
          description: `${component.data.title}: ${topic.title}`,
          keywords: `${component.data.title} ${topic.title} ${topic.keywords ?? ''}`,
        })),
      )
    }),
  )
  const groups: { heading: string; entries: Entry[] }[] = [
    {
      heading: 'Components',
      entries: [
        ...overviews.map((o) => ({
          href: `${base}/components/${o.id}/`,
          title: o.data.title,
          meta: 'Overview',
          description: o.data.description,
          keywords: `${o.data.description} overview`,
        })),
        ...components.map((c) => ({
          href: `${base}/components/${c.id}`,
          title: c.data.title,
          meta: c.data.category,
          description: c.data.description,
          keywords: `${c.data.description} ${c.data.category} c2-${c.id}`,
        })),
      ],
    },
    { heading: 'Component features', entries: sections.flat() },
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
