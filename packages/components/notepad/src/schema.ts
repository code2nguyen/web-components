import { Schema, type Mark, type MarkSpec } from 'prosemirror-model'
import { imageFromHtml, isDataUrl } from '@c2n/core/image-helper.js'
import { checkboxOf } from '@c2n/core/paste-helper.js'

/**
 * The default inks, in order: ink `1` is blue, `2` black and so on. Each resolves to `--c2-notepad__ink-<name>--color`.
 * A page stores an ink by its position in the list (`<span data-ink="3">`), so these names are only read from older
 * values (`data-ink="red"`) and mapped to their position.
 */
export const INKS = ['blue', 'black', 'red', 'green'] as const
/** The default highlighters, in order. Each resolves to `--c2-notepad__highlight-<name>--background`. */
export const HIGHLIGHTS = ['yellow', 'green', 'pink'] as const

export type NotepadInk = (typeof INKS)[number]
export type NotepadHighlight = (typeof HIGHLIGHTS)[number]

/**
 * One colour of the `inks` or `highlights` list: its value, or the value with a name. A bare string is a value with
 * no name.
 */
export type NotepadColor = string | { value: string; name?: string }

/**
 * The 1-based position of a colour from what a page or a caller wrote: a number (`2`, `"2"`), or a default colour's
 * name (`red` → 3), which is how values written before positions were stored keep their colour.
 */
export function colorIndex(value: unknown, names: readonly string[]): number | null {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 1 ? value : null
  if (typeof value !== 'string') return null
  if (/^[1-9]\d*$/.test(value)) return Number(value)
  const named = names.indexOf(value)
  return named >= 0 ? named + 1 : null
}

/** Names accepted by `marks`, `format()` and reported by `format-change`. */
export const MARK_NAMES = ['bold', 'italic', 'underline', 'strike', 'ink', 'highlight'] as const
export type NotepadMark = (typeof MARK_NAMES)[number]

const inkIndex = (value: unknown) => colorIndex(value, INKS)
const highlightIndex = (value: unknown) => colorIndex(value, HIGHLIGHTS)

/** List items nest this deep: level 0 plus three indents. */
export const MAX_INDENT = 3

/** The level of an item in HTML: the lists around it, or the one an editor or a word processor wrote on it. */
export function indentFromDOM(item: HTMLElement): number {
  let depth = -1
  for (let parent = item.parentElement; parent; parent = parent.parentElement) if (parent.tagName === 'UL' || parent.tagName === 'OL') depth++
  return Math.min(MAX_INDENT, Math.max(0, depth, Math.floor(Number(item.dataset.indent)) || 0))
}

/** The level of the item code is in, plus one: the lists around it (see `prepare`), or the one a notepad wrote on it. */
const codeIndent = (block: HTMLElement): number => Math.min(MAX_INDENT + 1, Math.max(0, Math.floor(Number(block.dataset.indent)) || 0))

/** The language of pasted code, from its class (`language-ts`), or all a notepad's fence says after it (`data-language`). */
const languageFromDOM = (block: HTMLElement): string => {
  const source = `${block.className} ${block.querySelector('code')?.className ?? ''}`
  return /(?:^|\s)lang(?:uage)?-([\w+#.-]+)/.exec(source)?.[1] ?? (block.dataset.language ?? '').replace(/\s+/g, ' ').trim()
}

const indentAttr = (indent: number): Record<string, string> => (indent ? { 'data-indent': String(indent) } : {})

/** An `<img>` read from pasted HTML, or nothing for an inline icon or an image only the copying application can open. */
const imageFromDOM = (dom: HTMLImageElement) => imageFromHtml(dom) ?? false

const tagMark = (tags: string[], tag: string): MarkSpec => ({
  parseDOM: tags.map((name) => ({ tag: name })),
  toDOM: () => [tag, 0],
})

/**
 * A page is a list of lines. Every mark keeps the line height, so nothing a writer applies can push text off the
 * ruled lines: there are no arbitrary sizes or colours, only the inks and highlighters of the component's lists, stored by
 * position. A mark draws its colour from `--_ink-<n>` / `--_highlight-<n>`, which the component sets from its lists,
 * so replacing a list recolours the page without touching the document.
 */
export const schema = new Schema({
  nodes: {
    doc: { content: '(line | heading | bullet | task | code_block | image)+' },
    line: {
      content: 'text*',
      marks: '_',
      parseDOM: [{ tag: 'p' }, { tag: 'div' }, { tag: 'h2' }, { tag: 'h3' }, { tag: 'h4' }, { tag: 'h5' }, { tag: 'h6' }],
      toDOM: () => ['p', 0],
    },
    heading: {
      content: 'text*',
      parseDOM: [{ tag: 'h1' }],
      toDOM: () => ['h1', 0],
    },
    bullet: {
      content: 'text*',
      attrs: { indent: { default: 0 } },
      parseDOM: [
        { tag: 'li', getAttrs: (dom) => ({ indent: indentFromDOM(dom as HTMLElement) }) },
        { tag: 'p[data-bullet]', priority: 60, getAttrs: (dom) => ({ indent: indentFromDOM(dom as HTMLElement) }) },
      ],
      toDOM: (node) => ['p', { 'data-bullet': '', ...indentAttr(node.attrs.indent) }, 0],
    },
    task: {
      content: 'text*',
      marks: '_',
      attrs: { checked: { default: false }, indent: { default: 0 } },
      parseDOM: [
        {
          tag: 'li',
          priority: 60,
          getAttrs: (dom) => {
            const box = checkboxOf(dom as HTMLElement)
            const indent = indentFromDOM(dom as HTMLElement)
            if (!box && !(dom as HTMLElement).hasAttribute('data-checked')) return false
            return { checked: box ? box.checked : (dom as HTMLElement).getAttribute('data-checked') === 'true', indent }
          },
        },
      ],
      toDOM: (node) => ['li', { 'data-checked': String(node.attrs.checked), ...indentAttr(node.attrs.indent) }, 0],
    },
    code_block: {
      content: 'text*',
      marks: '',
      code: true,
      defining: true,
      // Kept for other Markdown editors; the page draws no colours for it.
      // `indent` is the level of the item it is written in, plus one.
      attrs: { language: { default: '' }, indent: { default: 0 } },
      parseDOM: [
        {
          tag: 'pre',
          preserveWhitespace: 'full',
          getAttrs: (dom) => ({ language: languageFromDOM(dom as HTMLElement), indent: codeIndent(dom as HTMLElement) }),
        },
      ],
      toDOM: (node) => [
        'pre',
        { spellcheck: 'false', ...(node.attrs.language ? { 'data-language': node.attrs.language } : {}), ...indentAttr(node.attrs.indent) },
        ['code', 0],
      ],
    },
    // A picture between the lines, pasted or dropped: its `src` is the application's (see `imageUpload`), its width
    // the one it was resized to. `pending` is the id of a pasted image still being saved, which no Markdown is written
    // for yet (a web image's address is, until its copy is saved). `web` marks an image pasted from another page with
    // its web address, to copy into the application's store (see `adoptPastedImages`); it is never written.
    image: {
      atom: true,
      selectable: true,
      draggable: true,
      attrs: { src: { default: '' }, alt: { default: '' }, width: { default: null }, pending: { default: null }, web: { default: false } },
      parseDOM: [{ tag: 'img[src]', getAttrs: (dom) => imageFromDOM(dom as HTMLImageElement) }],
      toDOM: (node) => {
        const { src, alt, width } = node.attrs
        // Copied, it keeps its stored `src` and where it was copied (see `ownImageSrc`); a data URL is its own `src`.
        const own = isDataUrl(src) ? {} : { 'data-c2-image-src': src, 'data-c2-image-origin': location.origin }
        return ['img', { src, alt, ...own, ...(width ? { width: String(width) } : {}) }]
      },
    },
    text: {},
  },
  marks: {
    // The order is the nesting order: ink and highlight wrap the emphasis marks.
    ink: {
      attrs: { color: { default: 1 } },
      parseDOM: [
        {
          tag: 'span[data-ink]',
          getAttrs: (dom) => {
            const color = inkIndex((dom as HTMLElement).dataset.ink)
            return color ? { color } : false
          },
        },
      ],
      toDOM: (mark) => [
        'span',
        { 'data-ink': String(mark.attrs.color), style: `--_mark-day: var(--_ink-${mark.attrs.color}); --_mark-night: var(--_ink-${mark.attrs.color}-night)` },
        0,
      ],
    },
    highlight: {
      attrs: { color: { default: 1 } },
      parseDOM: [
        {
          tag: 'mark',
          getAttrs: (dom) => ({ color: highlightIndex((dom as HTMLElement).dataset.color) ?? 1 }),
        },
      ],
      toDOM: (mark) => ['mark', { 'data-color': String(mark.attrs.color), style: `--_highlight: var(--_highlight-${mark.attrs.color})` }, 0],
    },
    bold: {
      parseDOM: [
        { tag: 'strong' },
        // Google Docs wraps a whole paste in <b style="font-weight: normal">.
        { tag: 'b', getAttrs: (dom) => ((dom as HTMLElement).style.fontWeight !== 'normal' ? null : false) },
        { style: 'font-weight', getAttrs: (value) => (/^(bold(er)?|[6-9]\d{2})$/.test(value as string) ? null : false) },
      ],
      toDOM: () => ['strong', 0],
    },
    italic: {
      parseDOM: [{ tag: 'em' }, { tag: 'i' }, { style: 'font-style=italic' }],
      toDOM: () => ['em', 0],
    },
    underline: tagMark(['u'], 'u'),
    strike: {
      ...tagMark(['s', 'del', 'strike'], 's'),
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }, { style: 'text-decoration=line-through' }],
    },
  },
})

export { inkIndex, highlightIndex }

/** The `format-change` detail: what the selection currently carries. */
export interface NotepadFormat {
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  /** 1-based position of the ink in the `inks` list. */
  ink: number | null
  /** 1-based position of the highlighter in the `highlights` list. */
  highlight: number | null
}

export const emptyFormat = (): NotepadFormat => ({ bold: false, italic: false, underline: false, strike: false, ink: null, highlight: null })

export function formatOf(marks: readonly Mark[]): NotepadFormat {
  const format = emptyFormat()
  for (const mark of marks) {
    const name = mark.type.name
    if (name === 'ink') format.ink = mark.attrs.color
    else if (name === 'highlight') format.highlight = mark.attrs.color
    else if (name in format) format[name as 'bold' | 'italic' | 'underline' | 'strike'] = true
  }
  return format
}
