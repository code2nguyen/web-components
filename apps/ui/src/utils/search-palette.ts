import '@c2n/components/command'
import '@c2n/components/modal'
import '@c2n/components/kbd'
import '@c2n/feather-icons/icons/search.js'
import type { Modal } from '@c2n/components/modal'
import type { Command } from '@c2n/components/command'
import { escapeHtml, rawElement } from '../utils/raw-element'
import type { searchIndex } from '../data/search-index'

type Groups = Awaited<ReturnType<typeof searchIndex>>
type Entry = Groups[number]['entries'][number]

/** Every word of the query must be there, as in the default search. An entry with the words side by side comes first. */
function scoreEntry(query: string, text: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.every((word) => text.includes(word))) return 0
  return ` ${text}`.includes(` ${words.join(' ')}`) ? 2 : 1
}

export async function createSearchPalette() {
  const response = await fetch(`${import.meta.env.BASE_URL}/search-index.json`)
  if (!response.ok) throw new Error(`Could not load search index: ${response.status}`)
  const groups: Groups = await response.json()
  // Raw HTML (see utils/raw-element.ts): written as tags, Astro would server-render these registered elements and drop
  // `href` / `placeholder`, which are Lit properties. The row matches its label, `value` and `keywords`, so the
  // description and category go into `keywords` to stay searchable.
  const row = (entry: Entry) =>
    rawElement(
      'c2-command-item',
      { value: entry.href, href: entry.href, keywords: entry.keywords.toLowerCase() },
      `${escapeHtml(entry.title)}<span slot="description">${escapeHtml(entry.description)}</span><span slot="shortcut">${escapeHtml(entry.meta)}</span>`,
    )
  const rows = groups.map((group) => rawElement('c2-command-group', { heading: group.heading }, group.entries.map(row).join(''))).join('')
  const hint = (keys: string, text: string) => `<span class="search-palette__hint">${keys}${escapeHtml(text)}</span>`
  const footer =
    `<div slot="footer" class="search-palette__footer">` +
    hint('<c2-kbd>↑</c2-kbd><c2-kbd>↓</c2-kbd>', 'navigate') +
    hint('<c2-kbd>↵</c2-kbd>', 'open') +
    hint('<c2-kbd>esc</c2-kbd>', 'close') +
    `</div>`
  const command = rawElement(
    'c2-command',
    { class: 'search-palette__command', label: 'Search the documentation', placeholder: 'Search documentation…' },
    `<c2-feather-search slot="prefix-icon"></c2-feather-search>${rows}<span slot="empty">No results.</span>${footer}`,
  )
  const palette = rawElement('c2-modal', { class: 'search-palette', label: 'Search documentation', 'hide-close': true }, command)

  const template = document.createElement('template')
  template.innerHTML = palette
  const modal = template.content.firstElementChild as Modal
  document.body.append(modal)
  const commandElement = modal.querySelector<Command>('.search-palette__command')
  if (commandElement) commandElement.scoreItem = ({ query, item }) => scoreEntry(query, item.searchText)
  modal.addEventListener('open', () => commandElement?.focus())
  // A result on this very page only changes the `#section`: nothing would take the dialog away.
  commandElement?.addEventListener('command-select', () => modal.close())
  return { modal, command: commandElement }
}
