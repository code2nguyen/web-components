import { Schema, type DOMOutputSpec, type Mark, type Node as ProseNode } from 'prosemirror-model'
import { imageFromHtml, isDataUrl } from '@c2n/core/image-helper.js'
import { cellText, checkboxOf, tableCells } from '@c2n/core/paste-helper.js'

/** The named colours a writer can give text or its background. Each resolves to a CSS variable, so themes and dark mode recolour them. */
export const COLORS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'red'] as const
export type PageEditorColor = (typeof COLORS)[number]

/** Block types accepted by `blocks`, `setBlock()` and reported by `format-change`. */
export const BLOCK_NAMES = [
  'paragraph',
  'heading1',
  'heading2',
  'heading3',
  'bullet',
  'ordered',
  'todo',
  'quote',
  'code',
  'divider',
  'table',
  'sheet',
  'image',
] as const
export type PageEditorBlock = (typeof BLOCK_NAMES)[number]

/** Inline formats accepted by `toggleMark()`. */
export const MARK_NAMES = ['bold', 'italic', 'underline', 'strike', 'code'] as const
export type PageEditorMark = (typeof MARK_NAMES)[number]

export type ListKind = 'bullet' | 'ordered' | 'todo'

/** List items nest this deep: level 0 plus three indents. */
export const MAX_INDENT = 3

export const isColor = (value: unknown): value is PageEditorColor => COLORS.includes(value as PageEditorColor)

/**
 * Links keep web, mail, phone and relative addresses; anything else (`javascript:`) is dropped. Browsers remove tabs and
 * line breaks anywhere in a URL and control characters at its ends before reading its scheme, so those are removed
 * here first (`java<tab>script:` is `javascript:`), and an address still holding a control character is refused.
 */
export function safeHref(href: string | null | undefined): string | null {
  // oxlint-disable-next-line no-control-regex
  const value = (href ?? '').replace(/[\t\n\r]/g, '').replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, '')
  // oxlint-disable-next-line no-control-regex
  if (!value || /[\u0000-\u001f\u007f]/.test(value)) return null
  if (/^(https?:|mailto:|tel:)/i.test(value) || /^[/#?.]/.test(value)) return value
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null
  // A bare domain ("example.com/docs") is a web address.
  return /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(value) ? `https://${value}` : value
}

/** How a table column aligns its cells, as a Markdown delimiter row spells it (`:--`, `:-:`, `--:`); `null` leaves it to the value. */
export type TableAlign = 'start' | 'center' | 'end' | null

/** A table's attributes: raw cell inputs row by row (formulas as `=SUM(B2:B4)`), the first row being the header. */
export interface TableAttrs {
  rows: string[][]
  sheet: boolean
  align: TableAlign[]
  /** Preferred column widths in pixels; null leaves a column at the spreadsheet default. */
  widths: (number | null)[]
  formulaBar: boolean
  summary: boolean
  /** Cell styles keyed by address, `A1` being the first row under the header: a named colour and background, a size, bold. */
  styles: Record<string, TableCellStyle>
}

/** How a table cell looks, with the page's named colours. */
export interface TableCellStyle {
  color?: PageEditorColor
  background?: PageEditorColor
  size?: 'small' | 'large'
  bold?: boolean
}

/** A cell's address under the header: row 0, column 0 is `A1`. */
export function tableCellRef(row: number, column: number): string {
  let name = ''
  for (let index = column + 1; index > 0; index = Math.floor((index - 1) / 26)) name = String.fromCharCode(65 + ((index - 1) % 26)) + name
  return `${name}${row + 1}`
}

/** Older pages stored spreadsheet formulas without a block type. Keep those sheets working. */
export const hasTableFormula = (rows: string[][]): boolean => rows.slice(1).some((row) => row.some((cell) => /^=\s*\S/.test(cell.trimStart())))

/** A new table: three columns, a header row and two rows to fill. */
export const emptyTableRows = (): string[][] => Array.from({ length: 3 }, () => ['', '', ''])

/** Rows padded to one width, so every row has a cell per column. */
export function squareRows(rows: string[][]): string[][] {
  const width = Math.max(1, ...rows.map((row) => row.length))
  return (rows.length ? rows : [['']]).map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ''))
}

/** Preserve only valid pixel widths and their column positions; an entirely default-sized table needs no widths. */
export function tableWidths(widths: readonly (number | null | undefined)[], count: number): (number | null)[] {
  const normalized = Array.from({ length: count }, (_, index) => {
    const width = widths[index]
    return typeof width === 'number' && Number.isSafeInteger(width) && width > 0 ? width : null
  })
  return normalized.some(Boolean) ? normalized : []
}

/** A comma-separated width list, with 0 for a column that retains its default width. */
export function readTableWidths(value: string | null | undefined, count: number): (number | null)[] {
  return tableWidths(value?.split(',').map(Number) ?? [], count)
}

const ALIGN_STYLE: Record<string, TableAlign> = { left: 'start', start: 'start', center: 'center', right: 'end', end: 'end' }

/** The cell styles a copied table carries (`data-cell-styles`), keeping only what a cell can have. */
function readCellStyles(value: string | undefined): Record<string, TableCellStyle> {
  const styles: Record<string, TableCellStyle> = {}
  if (!value) return styles
  let entries: [string, unknown][] = []
  try {
    entries = Object.entries((JSON.parse(value) as object | null) ?? {})
  } catch {
    // Not what an editor wrote: the table is pasted plain.
  }
  for (const [ref, entry] of entries) {
    if (!/^[A-Z]+[1-9]\d*$/.test(ref) || !entry || typeof entry !== 'object') continue
    const { color, background, size, bold } = entry as Record<string, unknown>
    const style: TableCellStyle = {}
    if (isColor(color)) style.color = color
    if (isColor(background)) style.background = background
    if (size === 'small' || size === 'large') style.size = size
    if (bold === true) style.bold = true
    if (Object.keys(style).length) styles[ref] = style
  }
  return styles
}

/**
 * A pasted HTML table (Sheets, Excel, a web page) read as cell text. A single cell is not a table: it is pasted as
 * text, so copying one value from a sheet does not drop a grid into the page.
 */
function tableFromDOM(table: HTMLElement): TableAttrs | false {
  const cells = tableCells(table)
  // A table an editor copied holds each cell's raw input, line breaks included.
  const own = table.dataset.sheet !== undefined
  const rows = cells.map((row) => row.map((cell) => (own ? (cell?.textContent ?? '').replace(/\u00a0/g, ' ').trim() : cellText(cell))))
  const align = (cells[0] ?? []).map((cell) => ALIGN_STYLE[cell?.style.textAlign || cell?.getAttribute('align') || ''] ?? null)
  if (!rows.length || (rows.length === 1 && rows[0].length === 1)) return false
  const square = squareRows(rows)
  return {
    rows: square,
    sheet: table.dataset.sheet === 'true' || (table.dataset.sheet !== 'false' && (table.dataset.formulaBar === 'true' || table.dataset.summary === 'true')),
    align: align.some(Boolean) ? align : [],
    widths: readTableWidths(table.dataset.columnWidths, square[0].length),
    formulaBar: table.dataset.formulaBar === 'true',
    summary: table.dataset.summary === 'true',
    styles: readCellStyles(table.dataset.cellStyles),
  }
}

const TEXT_ALIGN = { start: 'left', center: 'center', end: 'right' } as const

/** An `<img>` read from pasted HTML, or nothing for an inline icon or an image only the copying application can open. */
const imageFromDOM = (dom: HTMLImageElement) => imageFromHtml(dom) ?? false

const listDepth = (dom: HTMLElement) => {
  let depth = 0
  for (let parent = dom.parentElement?.parentElement; parent; parent = parent.parentElement) {
    if (parent.tagName === 'UL' || parent.tagName === 'OL') depth++
  }
  return Math.min(depth, MAX_INDENT)
}

/** A merge field's token: `{{name}}`, or `{{name|fallback}}` with the text to use where the field has no value. */
export const mergeFieldToken = (name: string, fallback = '') => `{{${name}${fallback ? `|${fallback}` : ''}}}`

/** A merge field token in text: its name, then its fallback. Whitespace around either is not part of it. */
export const MERGE_FIELD_PATTERN = /\{\{\s*([^{}|]*?)\s*(?:\|\s*([^{}]*?)\s*)?\}\}/

/**
 * A page is a flat list of blocks. List items are not nested nodes: each carries its kind and indent, which keeps
 * Enter, Backspace and Tab to one rule each and lets a bullet turn into a to-do or a heading without restructuring.
 */
export const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: {
      group: 'block',
      content: 'inline*',
      parseDOM: [{ tag: 'p' }],
      toDOM: () => ['p', 0],
    },
    heading: {
      group: 'block',
      content: 'inline*',
      attrs: { level: { default: 1 } },
      defining: true,
      parseDOM: [
        { tag: 'h1', attrs: { level: 1 } },
        { tag: 'h2', attrs: { level: 2 } },
        { tag: 'h3', attrs: { level: 3 } },
        { tag: 'h4', attrs: { level: 3 } },
        { tag: 'h5', attrs: { level: 3 } },
        { tag: 'h6', attrs: { level: 3 } },
      ],
      // The level is checked: a pasted node's attributes may come from another page, and this one names an element.
      toDOM: (node) => [node.attrs.level === 3 ? 'h3' : node.attrs.level === 2 ? 'h2' : 'h1', 0],
    },
    item: {
      group: 'block',
      content: 'inline*',
      attrs: { kind: { default: 'bullet' }, indent: { default: 0 }, checked: { default: false } },
      defining: true,
      parseDOM: [
        {
          tag: 'li',
          getAttrs: (dom) => {
            const element = dom as HTMLElement
            const box = checkboxOf(element)
            const todo = box || element.hasAttribute('data-checked')
            const kind = todo ? 'todo' : element.parentElement?.tagName === 'OL' ? 'ordered' : 'bullet'
            const checked = box ? box.checked || box.hasAttribute('checked') : element.getAttribute('data-checked') === 'true'
            // A list copied from an editor may start at an indent, with no list around it to count.
            const indent = Math.max(listDepth(element), Math.min(MAX_INDENT, Math.trunc(Number(element.dataset.indent)) || 0))
            return { kind, checked, indent }
          },
        },
        {
          tag: 'div[data-kind]',
          getAttrs: (dom) => {
            const element = dom as HTMLElement
            const kind = element.dataset.kind
            if (kind !== 'bullet' && kind !== 'ordered' && kind !== 'todo') return false
            const indent = Math.max(0, Math.min(MAX_INDENT, Math.trunc(Number(element.dataset.indent)) || 0))
            return { kind, indent, checked: element.dataset.checked === 'true' }
          },
        },
      ],
      toDOM: (node) => [
        'div',
        { class: 'item', 'data-kind': node.attrs.kind, 'data-indent': String(node.attrs.indent), 'data-checked': String(node.attrs.checked) },
        0,
      ],
    },
    quote: {
      group: 'block',
      content: 'inline*',
      defining: true,
      parseDOM: [
        // A quote of several paragraphs becomes one quote per paragraph.
        { tag: 'blockquote > p', priority: 60 },
        {
          tag: 'blockquote',
          getAttrs: (dom) => ((dom as HTMLElement).querySelector('p') ? false : null),
        },
      ],
      toDOM: () => ['blockquote', 0],
    },
    code_block: {
      group: 'block',
      content: 'text*',
      marks: '',
      code: true,
      defining: true,
      attrs: { language: { default: '' } },
      parseDOM: [
        {
          tag: 'pre',
          preserveWhitespace: 'full',
          getAttrs: (dom) => {
            const element = dom as HTMLElement
            const source = `${element.className} ${element.querySelector('code')?.className ?? ''} ${element.dataset.language ?? ''}`
            const language = /(?:^|\s)(?:language|lang)-([\w+#-]+)/.exec(source)?.[1] ?? element.dataset.language ?? ''
            return { language }
          },
        },
      ],
      toDOM: (node) => ['pre', { 'data-language': node.attrs.language }, ['code', 0]],
    },
    divider: {
      group: 'block',
      parseDOM: [{ tag: 'hr' }],
      toDOM: () => ['hr'],
    },
    // A grid the caret never enters: a c2-spreadsheet edits it, and the page holds its raw inputs.
    table: {
      group: 'block',
      atom: true,
      selectable: true,
      attrs: {
        rows: { default: emptyTableRows() },
        sheet: { default: false },
        align: { default: [] },
        widths: { default: [] },
        formulaBar: { default: false },
        summary: { default: false },
        styles: { default: {} },
      },
      parseDOM: [{ tag: 'table', getAttrs: (dom) => tableFromDOM(dom as HTMLElement) }],
      toDOM: (node) => {
        const { rows, sheet, align, widths, formulaBar, summary } = node.attrs as TableAttrs
        const cell = (tag: 'th' | 'td', text: string, index: number) => {
          const side = align[index]
          return side ? [tag, { style: `text-align: ${TEXT_ALIGN[side]}` }, text] : [tag, text]
        }
        const [head = [], ...body] = rows
        return [
          'table',
          {
            'data-sheet': String(sheet),
            'data-formula-bar': String(formulaBar),
            'data-summary': String(summary),
            ...(widths.length ? { 'data-column-widths': widths.map((width) => width ?? 0).join(',') } : {}),
          },
          ['thead', ['tr', ...head.map((text, index) => cell('th', text, index))]],
          ['tbody', ...body.map((row) => ['tr', ...row.map((text, index) => cell('td', text, index))])],
        ] as unknown as DOMOutputSpec
      },
    },
    // A picture on a line of its own, pasted or dropped: its `src` is the application's (see `imageUpload`), its width
    // the one it was resized to. `pending` is the id of a pasted image still being saved, which no Markdown is written
    // for yet (a web image's address is, until its copy is saved). `web` marks an image pasted from another page with
    // its web address, to copy into the application's store (see `adoptPastedImages`); it is never written.
    image: {
      group: 'block',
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
    text: { group: 'inline' },
    hard_break: {
      group: 'inline',
      inline: true,
      selectable: false,
      parseDOM: [{ tag: 'br' }],
      toDOM: () => ['br'],
    },
    // A merge field (`{{first_name}}`, `{{first_name|there}}`): a template token `c2-rich-text-editor` draws as a chip
    // the caret steps over. Its text and its Markdown are the token, its HTML the token in a `<span data-merge-field>`.
    // Nothing parses one from HTML: a pasted token comes in as text, which the editor turns back into a chip.
    merge_field: {
      group: 'inline',
      inline: true,
      atom: true,
      attrs: { name: {}, fallback: { default: '' } },
      leafText: (node) => mergeFieldToken(node.attrs.name, node.attrs.fallback),
      toDOM: (node) => ['span', { 'data-merge-field': node.attrs.name }, mergeFieldToken(node.attrs.name, node.attrs.fallback)],
    },
  },
  marks: {
    // The order is the nesting order: a link wraps colours, colours wrap emphasis, code is innermost.
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a[href]',
          getAttrs: (dom) => {
            const href = safeHref((dom as HTMLElement).getAttribute('href'))
            return href ? { href } : false
          },
        },
      ],
      toDOM: (mark) => ['a', { href: mark.attrs.href, rel: 'noopener noreferrer nofollow' }, 0],
    },
    color: {
      attrs: { name: {} },
      parseDOM: [
        {
          tag: 'span[data-color]',
          getAttrs: (dom) => {
            const name = (dom as HTMLElement).dataset.color
            return isColor(name) ? { name } : false
          },
        },
      ],
      toDOM: (mark) => ['span', { 'data-color': mark.attrs.name }, 0],
    },
    background: {
      attrs: { name: {} },
      parseDOM: [
        {
          tag: 'mark',
          getAttrs: (dom) => {
            const name = (dom as HTMLElement).dataset.color ?? 'yellow'
            return { name: isColor(name) ? name : 'yellow' }
          },
        },
      ],
      toDOM: (mark) => ['mark', { 'data-color': mark.attrs.name }, 0],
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
    underline: {
      parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }],
      toDOM: () => ['u', 0],
    },
    strike: {
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }, { style: 'text-decoration=line-through' }],
      toDOM: () => ['s', 0],
    },
    code: {
      parseDOM: [{ tag: 'code' }],
      toDOM: () => ['code', 0],
    },
  },
})

/** The block type of a node, as `blocks` spells it. */
export function blockOf(node: ProseNode): PageEditorBlock {
  switch (node.type.name) {
    case 'heading':
      return `heading${node.attrs.level as 1 | 2 | 3}`
    case 'item':
      return node.attrs.kind as ListKind
    case 'quote':
      return 'quote'
    case 'code_block':
      return 'code'
    case 'divider':
      return 'divider'
    case 'table':
      return node.attrs.sheet ? 'sheet' : 'table'
    case 'image':
      return 'image'
    default:
      return 'paragraph'
  }
}

/** The `format-change` detail: the block at the caret and what the selected text carries. */
export interface PageEditorFormat {
  block: PageEditorBlock
  bold: boolean
  italic: boolean
  underline: boolean
  strike: boolean
  code: boolean
  /** Address of the link at the selection, or `null`. */
  link: string | null
  color: PageEditorColor | null
  background: PageEditorColor | null
}

export const emptyFormat = (block: PageEditorBlock = 'paragraph'): PageEditorFormat => ({
  block,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  code: false,
  link: null,
  color: null,
  background: null,
})

export function formatOf(marks: readonly Mark[], block: PageEditorBlock): PageEditorFormat {
  const format = emptyFormat(block)
  for (const mark of marks) {
    const name = mark.type.name
    if (name === 'link') format.link = mark.attrs.href
    else if (name === 'color') format.color = mark.attrs.name
    else if (name === 'background') format.background = mark.attrs.name
    else if (name in format) format[name as PageEditorMark] = true
  }
  return format
}

/**
 * The number each ordered item shows, by block index (0 for every other block). A run counts up per indent and
 * restarts after anything that is not a deeper list item.
 */
export function listNumbers(doc: Pick<ProseNode, 'forEach'>): number[] {
  const numbers: number[] = []
  let counters: number[] = []
  doc.forEach((block) => {
    if (block.type.name !== 'item') {
      counters = []
      numbers.push(0)
      return
    }
    const indent = block.attrs.indent as number
    counters.length = indent + 1
    if (block.attrs.kind === 'ordered') {
      counters[indent] = (counters[indent] ?? 0) + 1
      numbers.push(counters[indent])
    } else {
      counters[indent] = 0
      numbers.push(0)
    }
  })
  return numbers
}
