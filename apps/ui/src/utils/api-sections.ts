import type { ComponentManifest } from '../store/manifest-declaration-item'
import type { ComponentMessages } from '../store/component-messages'

export interface ApiSection {
  /** The end of the heading's id, after the prefix of the element. Links from elsewhere use it: do not rename one. */
  id: 'attributes' | 'properties' | 'methods' | 'events' | 'slots' | 'parts' | 'css' | 'text'
  title: string
  count: number
}

/** The sections of an element's API, in the order of the page; an empty one is left out. */
export function apiSections(manifest: ComponentManifest, messages?: ComponentMessages): ApiSection[] {
  const catalogs = messages ? [messages, ...(messages.more ?? [])] : []
  const sections: ApiSection[] = [
    { id: 'attributes', title: 'Attributes', count: manifest.attributes.length },
    { id: 'properties', title: 'Properties', count: manifest.script.filter((item) => item.kind === 'property').length },
    { id: 'methods', title: 'Methods', count: manifest.script.filter((item) => item.kind === 'method').length },
    { id: 'events', title: 'Events', count: manifest.events.length },
    { id: 'slots', title: 'Slots', count: manifest.slots.length },
    { id: 'parts', title: 'CSS parts', count: manifest.cssParts.length },
    { id: 'css', title: 'CSS variables', count: manifest.cssProperties.length },
    { id: 'text', title: 'Messages', count: catalogs.reduce((total, catalog) => total + catalog.messages.length, 0) },
  ]
  return sections.filter((section) => section.count > 0)
}
