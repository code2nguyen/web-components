import type { MarkdownHeading } from 'astro'
import { getEntry } from 'astro:content'
import type { ComponentTopic } from '../data/component-topics.mjs'

/** The page the topics are of: a component's, or the overview of a family of components. */
export async function topicsPage(id: string) {
  const page = (await getEntry('components', id)) ?? (await getEntry('overviews', id))
  if (!page) throw new Error(`component-topics.mjs: no page "${id}"`)
  return page
}

const plain = (text: string) => text.replaceAll('’', "'").trim()

/** The headings of the sections a topic shows, each with those under it. */
export function headingsOfTopic(headings: MarkdownHeading[], topic: ComponentTopic): MarkdownHeading[] {
  const titles = new Set(topic.sections.map((section) => plain(section.title)))
  let inside = false
  return headings.filter((heading) => {
    if (heading.depth <= 2) inside = titles.has(plain(heading.text))
    return inside
  })
}
