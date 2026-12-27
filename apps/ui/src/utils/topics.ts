import type { MarkdownHeading } from 'astro'
import type { ComponentTopic } from '../data/component-topics.mjs'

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
