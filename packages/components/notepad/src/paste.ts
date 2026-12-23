import { DOMParser, DOMSerializer, Fragment, Slice, type Node as ProseNode, type ParseOptions, type ParseRule } from 'prosemirror-model'
import { checkboxOf, cellText, cleanPastedHtml, htmlFromSource, normalizeBullets, readDelimited, tableCells } from '@c2n/core/paste-helper.js'
import { imageFromHtml } from '@c2n/core/image-helper.js'
import { splitCode } from './code'
import { blocksFromLines, parseInline } from './markdown'
import { indentFromDOM, schema } from './schema'

/**
 * The clipboard of a page of lines: what other applications copy, written as lines the page has, and the page's lines
 * written as HTML other applications read.
 */

/** A line of the list a table becomes: its level, the column it comes from and its text. */
interface ListLine {
  indent: 0 | 1
  label: string
  text: string
  /** The cell it comes from. */
  row: number
  column: number
}

/** A figure or a date rather than a name. */
const isFigure = (cell: string) => /^[-+$€£¥]*\s?\d[\d.,:/\s-]*[%$€£¥]?$/.test(cell)

/**
 * Whether the first row names the columns, which only figures all the way down under a name show. Any other row is kept
 * as data. A first row of words over figures reads the same as names (`Rent, Paid`): sheets mark no header, and theirs mostly is one.
 */
const isHeader = ([head, ...body]: string[][]) =>
  head.slice(1).every(Boolean) &&
  // `N/A` stands for a figure, it names none. Names are written alike, with a capital or without: `Coffee`, `large` is data.
  !(/^\p{Lu}/u.test(head[0]) && head.slice(1).some((cell) => /^\p{Ll}/u.test(cell))) &&
  !head.some((cell) => /^(?:n\/?a|tbd|none|null|unknown|[-–—?]+)$/i.test(cell)) &&
  head.every((cell, column) => !isFigure(cell) || (column > 0 && /^(?:19|20)\d\d$/.test(cell))) &&
  body.length > 1 &&
  head.some((_, column) => column > 0 && body.every((row) => isFigure(row[column] ?? '')))

/**
 * A table as a list, which a page of lines can hold: an item per row, named by its first cell, and the other cells nested
 * under it with their column's name (`Qty: 4`) when the table has a header.
 */
function listFromRows(source: readonly (string | null)[][], hasHeader = false): ListLine[] {
  const rows = source.map((row) => row.map((cell) => (cell ?? '').replace(/\s*\n\s*/g, ' ').trim()))
  const [head, ...body] = rows
  const named = head.length > 1 && body.some((row) => row.some(Boolean)) && ((hasHeader && head.slice(1).some(Boolean)) || isHeader(rows))
  return (named ? body : rows).flatMap((row, at) => {
    const index = named ? at + 1 : at
    // A row whose first cell is the one above, merged, goes on under that one.
    const goesOn = at > 0 && source[index][0] === null
    const cells = row.map((text, column) => ({ text, label: named && column ? head[column] : '', row: index, column })).filter(({ text }) => text)
    return cells.map((cell, place): ListLine => ({ ...cell, indent: place || goesOn ? 1 : 0 }))
  })
}

const labelled = ({ label, text }: ListLine) => (label ? `${label}: ${text}` : text)

/** Content that makes a cell more than a line of words. */
const CELL_BLOCKS = 'p, div, br, hr, ul, ol, dl, h1, h2, h3, h4, h5, h6, blockquote, pre, table, img, input, details, section, article, figure'

/** Content that makes a table a layout (an email, an old web page) rather than cells. */
const LAYOUT = 'table, ul, ol, h1, h2, h3, h4, h5, h6, blockquote, pre'

/** Whether a table lays out a page: a cell holds blocks, with no names over two columns or more, or a picture. An icon beside a name is a cell's. */
const isLayout = (table: HTMLElement, cells: readonly (HTMLElement | null)[]) =>
  !!table.querySelector(table.querySelector('tr > th + th') ? 'table' : LAYOUT) ||
  cells.some((cell) => cell && Array.from(cell.querySelectorAll('img')).some((image) => !cell.textContent!.trim() || imageFromHtml(image)))

/** Stands for a `<br>` while HTML is parsed: the parser reads a plain line break as a space. */
const LINE_BREAK = '\u2028'

/** Stands for one level of leading white space, which the parser drops. */
const LEAD = '\u2007'

const BLOCKS = new Set(['P', 'DIV', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'PRE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'])

/** Whether an element only holds other blocks: a wrapper, not a line. */
const isWrapper = (element: Element) =>
  element.children.length > 0 &&
  Array.from(element.children).every((child) => BLOCKS.has(child.nodeName) || child.nodeName === 'BR') &&
  Array.from(element.children).some((child) => child.nodeName !== 'BR') &&
  Array.from(element.childNodes).every((node) => node.nodeType !== Node.TEXT_NODE || !node.textContent!.trim())

/** Rewrites, in place, the HTML the page has no line for: line breaks, wrappers, tables, numbered lists and smaller headings. */
function prepare(root: HTMLElement) {
  // Code copied from an editor (VS Code) is one `<div>` of lines: a code block, or words when it is one line.
  for (const block of root.querySelectorAll<HTMLElement>('div[style*="white-space"]')) {
    if (!/white-space:\s*pre\s*(?:;|$)/i.test(block.getAttribute('style')!) || !/mono|consolas|menlo|courier/i.test(block.style.fontFamily)) continue
    if (block.children.length < 2 || block.closest('pre, table') || root.querySelector('[data-c2-clipboard]')) continue
    const pre = root.ownerDocument.createElement('pre')
    pre.append(...block.childNodes)
    block.replaceWith(pre)
  }
  cleanPastedHtml(root)
  for (const table of root.querySelectorAll('table')) {
    const rows = tableCells(table)
    if (!rows.length) {
      table.remove()
      continue
    }
    // One cell copied from a sheet is its text, on the line being written.
    if (rows.length === 1 && rows[0].length === 1) continue
    const page = root.ownerDocument
    for (const caption of table.querySelectorAll(':scope > caption')) {
      const line = page.createElement('p')
      line.append(...caption.childNodes)
      caption.remove()
      if (line.textContent!.trim()) table.before(line)
    }
    // Each cell of a layout is a part of the page of its own.
    if (isLayout(table, rows.flat())) {
      const parts = rows.flat().filter((cell) => cell && (cell.textContent!.trim() || cell.querySelector('img')))
      table.replaceWith(
        ...parts.flatMap((cell) => {
          const part = page.createElement('div')
          part.append(...cell!.childNodes)
          // A picture the cell starts with is a block before its text, not the end of an empty line.
          const pictures: Element[] = []
          for (
            let first = part.firstChild;
            first && (first.nodeName === 'IMG' || !first.textContent!.trim()) && !(first as Element).children?.length;
            first = part.firstChild
          ) {
            if (first.nodeName === 'IMG') pictures.push(first as Element)
            first.remove()
          }
          return part.childNodes.length ? [...pictures, part] : pictures
        }),
      )
      continue
    }
    const list = page.createElement('ul')
    // In an item, a level under it.
    const around = table.parentElement?.closest<HTMLElement>('li')
    const level = around ? indentFromDOM(around) + 1 : 0
    for (const line of listFromRows(
      rows.map((row) => row.map((cell) => cell && cellText(cell))),
      rows[0].every((cell) => !cell || cell.nodeName === 'TH' || cell.closest('thead')),
    )) {
      const item = page.createElement('li')
      const cell = rows[line.row][line.column]!
      // A cell of words alone keeps their formats.
      if (cell.querySelector(CELL_BLOCKS)) item.textContent = labelled(line)
      else {
        if (line.label) item.append(`${line.label}: `)
        item.append(...cell.childNodes)
      }
      item.dataset.indent = String(level + line.indent)
      list.append(item)
    }
    table.replaceWith(list)
  }
  // Code in an item keeps its level, whatever becomes of the lists.
  for (const block of root.querySelectorAll<HTMLElement>('li pre')) {
    const item = block.closest<HTMLElement>('li')!
    block.dataset.indent = String(indentFromDOM(item) + 1)
  }
  // A bullet's title is on its line, what follows on lines of their own.
  for (const item of root.querySelectorAll('ul > li')) {
    const first = Array.from(item.childNodes).find((node) => node.textContent!.trim())
    if (!first || !/^H[1-6]$/.test(first.nodeName)) continue
    const title = root.ownerDocument.createElement('strong')
    title.append(...first.childNodes)
    // Text right after it is on its line, not in its last word.
    const next = first.nextSibling
    if (next && (next.nodeType === Node.TEXT_NODE || /^(?:A|B|I|EM|STRONG|SPAN|CODE)$/.test(next.nodeName))) next.before(' ')
    first.replaceWith(title)
  }
  /** The last number of each level of lists written side by side, their level on their items (Slack). */
  const counts: number[] = []
  for (const list of root.querySelectorAll('ol')) {
    const flat = list.querySelector<HTMLElement>(':scope > li[data-indent]')
    const level = flat ? indentFromDOM(flat) : 0
    if (!flat || !/^[OU]L$/.test(list.previousElementSibling?.nodeName ?? '')) counts.length = 0
    // Bullets at the level of the numbers end them, as on the page they come from; deeper ones are in the last item.
    for (let before = list.previousElementSibling; before?.nodeName === 'UL'; before = before.previousElementSibling)
      for (const item of before.querySelectorAll<HTMLElement>(':scope > li')) counts.length = Math.min(counts.length, indentFromDOM(item))
    counts.length = Math.min(counts.length, level + 1)
    const next = (counts[level] ?? 0) + 1
    const start = Number(list.getAttribute('start') || next)
    let number = Number.isInteger(start) ? start : next
    counts[level] = number + list.querySelectorAll(':scope > li').length - 1
    for (const item of list.querySelectorAll<HTMLElement>(':scope > li')) {
      if (item.hasAttribute('data-checked') || checkboxOf(item)) continue
      const line = root.ownerDocument.createElement('p')
      const marker = `${LEAD.repeat(indentFromDOM(item))}${number++}. `
      const first = Array.from(item.childNodes).find((node) => node.textContent!.trim())
      // A step's title is on the line of its number.
      if (first && /^H[1-6]$/.test(first.nodeName)) {
        const title = root.ownerDocument.createElement('strong')
        title.append(...first.childNodes)
        first.remove()
        line.append(marker, title)
        item.replaceWith(line, ...item.childNodes)
      } else {
        line.append(marker, ...item.childNodes)
        item.replaceWith(line)
      }
    }
  }
  for (const heading of root.querySelectorAll('h2, h3, h4, h5, h6')) {
    const bold = root.ownerDocument.createElement('strong')
    bold.append(...heading.childNodes)
    heading.append(bold)
  }
  // The one a browser ends a copied selection with is no line.
  if (root.lastChild?.nodeName === 'BR') root.lastChild.remove()
  for (const wrapper of root.querySelectorAll('div')) {
    if (!isWrapper(wrapper)) continue
    // Its lines keep the white space it keeps.
    if (/^pre/.test(wrapper.style.whiteSpace)) for (const child of wrapper.children) (child as HTMLElement).style.whiteSpace ||= wrapper.style.whiteSpace
    wrapper.replaceWith(...wrapper.childNodes)
  }
  for (const end of root.querySelectorAll('br, img')) {
    // White space after a line break, or a picture on its own line, is the source's, and shows nowhere.
    if (end.nodeName === 'IMG' && !imageFromHtml(end as HTMLImageElement)) continue
    const next = end.nextSibling
    if (next?.nodeType === Node.TEXT_NODE && !end.closest('[style*="white-space: pre"], [style*="white-space:pre"]'))
      next.textContent = next.textContent!.replace(/^[ \t\r\n]+/, '')
    if (end.nodeName === 'BR') end.replaceWith(LINE_BREAK)
  }
}

/** Text with line breaks, or beside blocks, that has no line around it (a LinkedIn post), in one. */
function linesAround(content: Fragment): Fragment {
  const nodes: ProseNode[] = []
  content.forEach((node) => nodes.push(node))
  if (!nodes.some((node) => node.isInline) || !nodes.some((node) => node.isBlock || node.text!.includes(LINE_BREAK))) return content
  const blocks: ProseNode[] = []
  let run: ProseNode[] = []
  const flush = () => {
    // White space between two blocks is no line; a line break is one.
    if (run.some((node) => node.text!.includes(LINE_BREAK) || node.text!.trim())) blocks.push(schema.nodes.line.create(null, run))
    run = []
  }
  for (const node of nodes) {
    if (node.isInline) run.push(node)
    else {
      flush()
      blocks.push(node)
    }
  }
  flush()
  return Fragment.fromArray(blocks)
}

/** Each line a `<br>` ends is a line of the page; one that ends its block adds none. */
function splitLines(content: Fragment): Fragment {
  const blocks: ProseNode[] = []
  linesAround(content).forEach((block) => {
    const lead = block.type === schema.nodes.line ? new RegExp(`^${LEAD}+`).exec(block.textContent)?.[0].length : 0
    if (lead) block = block.copy(block.content.cut(lead).addToStart(schema.text('  '.repeat(lead))))
    // In code the character is its own.
    if (!block.isTextblock || block.type.spec.code || !block.textContent.includes(LINE_BREAK)) return void blocks.push(block)
    const lines: ProseNode[][] = [[]]
    block.forEach((child) => {
      child.text!.split(LINE_BREAK).forEach((text, index) => {
        if (index) lines.push([])
        if (text) lines[lines.length - 1].push(schema.text(text, child.marks))
      })
    })
    if (!lines[lines.length - 1].length) lines.pop()
    lines.forEach((line, index) => {
      const bullet = block.type === schema.nodes.line && /^\s*[•◦▪‣·]\s+(?=\S)/.exec(line[0]?.text ?? '')
      if (bullet) blocks.push(schema.nodes.bullet.create(null, [line[0].cut(bullet[0].length), ...line.slice(1)]))
      else blocks.push(index ? schema.nodes.line.create(null, line) : block.copy(Fragment.fromArray(line)))
    })
  })
  return Fragment.fromArray(blocks)
}

class PasteParser extends DOMParser {
  override parseSlice(dom: Node, options?: ParseOptions): Slice {
    const root = dom as HTMLElement
    if (!root.querySelector('[data-c2-clipboard="notepad"]')) prepare(root)
    const slice = super.parseSlice(dom, options)
    const lines = splitLines(slice.content)
    const isWrapped = (inner: ProseNode | null, outer: ProseNode | null) => inner?.isInline && outer?.type === schema.nodes.line
    return new Slice(
      lines,
      isWrapped(slice.content.firstChild, lines.firstChild) ? 1 : slice.openStart,
      isWrapped(slice.content.lastChild, lines.lastChild) ? 1 : slice.openEnd,
    )
  }
}

export const clipboardParser = new PasteParser(schema, DOMParser.fromSchema(schema).rules as ParseRule[])

/**
 * Writes copied lines as the HTML other applications read: bullets and checklist items in a `<ul>`. Words copied out of
 * a single line stay words, not a list of one.
 */
class ClipboardSerializer extends DOMSerializer {
  override serializeFragment(fragment: Fragment, options?: { document?: Document }, target?: HTMLElement | DocumentFragment): HTMLElement | DocumentFragment {
    if (!fragment.firstChild?.isBlock) return super.serializeFragment(fragment, options, target)
    const serializer = DOMSerializer.fromSchema(schema)
    // Written in the detached document it is given: there an image's `src` is not fetched.
    const page = options?.document ?? document
    const root = page.createDocumentFragment()
    /** The open list of each level, with its last item. */
    let open: { list: HTMLElement; last: HTMLElement }[] = []
    const isWords = fragment.childCount < 2
    fragment.forEach((block) => {
      if (isWords || (block.type !== schema.nodes.bullet && block.type !== schema.nodes.task)) {
        open = []
        root.append(serializer.serializeNode(block, { document: page }))
        return
      }
      const indent = block.attrs.indent as number
      const item = page.createElement('li')
      if (indent) item.dataset.indent = String(indent)
      open.length = Math.min(open.length, indent + 1)
      let level = open[indent]
      if (!level) {
        level = { list: page.createElement('ul'), last: item }
        ;(open[indent - 1]?.last ?? root).append(level.list)
        open[indent] = level
      }
      if (block.type === schema.nodes.task) {
        item.dataset.checked = String(block.attrs.checked)
        const box = page.createElement('input')
        box.type = 'checkbox'
        if (block.attrs.checked) box.setAttribute('checked', '')
        item.append(box)
      }
      item.append(serializer.serializeFragment(block.content, { document: page }))
      level.list.append(item)
      level.last = item
    })
    root.firstElementChild?.setAttribute('data-c2-clipboard', 'notepad')
    if (!target) return root
    target.append(root)
    return target
  }
}

export const clipboardSerializer = new ClipboardSerializer(DOMSerializer.nodesFromSchema(schema), DOMSerializer.marksFromSchema(schema))

/** The cells of a pipe-table row. */
const pipeCells = (line: string) =>
  line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) =>
      cell
        .trim()
        .replace(/\\\|/g, '|')
        .replace(/<br\s*\/?>/gi, ' '),
    )

const isPipeRow = (line: string | ProseNode | undefined): line is string => typeof line === 'string' && !!line.trim() && /(?<!\\)\|/.test(line)

/** Whether `lines[index]` heads a pipe table: a row, then a delimiter row with as many cells. */
function isPipeTable(lines: readonly (string | ProseNode)[], index: number): boolean {
  const [head, rule] = [lines[index], lines[index + 1]]
  if (!isPipeRow(head) || !isPipeRow(rule)) return false
  const cells = pipeCells(rule)
  return cells.length === pipeCells(head).length && cells.every((cell) => /^:?-+:?$/.test(cell))
}

/** A line that starts a block of its own, whatever it is under. */
const BLOCK_START = /^[ \t]*(?:[-*+][ \t]|\d+[.)][ \t]|#{1,6}[ \t]|>|`{3}|~{3})/

/** A divider (`* * *`), which the page has none of: it stays text. */
const DIVIDER = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/

/**
 * Markdown from elsewhere, in the page's dialect: `*` and `+` bullets are bullets, a smaller heading is a bold line, a
 * table a list.
 */
function linesFromMarkdown(markdown: string): Fragment {
  const source = splitCode(markdown.replace(/\r\n?/g, '\n').split('\n'))
  const lines: (string | ProseNode)[] = []
  for (let index = 0; index < source.length; index++) {
    const line = source[index]
    if (typeof line !== 'string') {
      lines.push(line)
      continue
    }
    // The options a page editor writes above its tables.
    if (/^ {0,3}<!--\s*table:.*-->\s*$/.test(line) && isPipeTable(source, index + 1)) continue
    if (isPipeTable(source, index)) {
      const rows = [pipeCells(line)]
      const lead = /^[ \t]*/.exec(line)![0]
      for (index += 2; ; index++) {
        const row = source[index]
        if (!isPipeRow(row) || BLOCK_START.test(row)) break
        rows.push(pipeCells(row))
      }
      index--
      for (const { indent, label, text } of listFromRows(rows, true)) lines.push(`${lead}${'  '.repeat(indent)}- ${label ? `${label}: ${text}` : text}`)
      continue
    }
    const heading = /^ {0,3}#{2,6}\s+(.*?)(?:\s+#+)?\s*$/.exec(line)
    if (heading?.[1]) {
      const bold = schema.marks.bold.create()
      lines.push(
        schema.nodes.line.create(
          null,
          parseInline(heading[1]).map((text) => text.mark(bold.addToSet(text.marks))),
        ),
      )
      continue
    }
    lines.push(DIVIDER.test(line) ? line : line.replace(/^([ \t]*)[-*+][ \t]+(?=\S)/, '$1- ').replace(/^([ \t]*\d+[.)])\t+/, '$1 '))
  }
  return Fragment.fromArray(blocksFromLines(lines))
}

/** The lines pasted text holds; a table with nothing in it is the text it is written as. */
export function linesFromText(text: string): Fragment {
  const lines = readLines(text)
  return lines.childCount ? lines : literalLines(text)
}

/** Reads text as HTML source, as cells separated by tabs, commas or semicolons (a list), else as Markdown. */
function readLines(text: string): Fragment {
  const body = htmlFromSource(text)
  if (body) {
    prepare(body)
    return splitLines(clipboardParser.parse(body).content)
  }
  const rows = readDelimited(text)
  // One row is words set apart by a tab, for the line being written.
  if (rows && rows.length > 1)
    return Fragment.fromArray(listFromRows(rows).map((line) => schema.nodes.bullet.create({ indent: line.indent }, schema.text(labelled(line)))))
  return linesFromMarkdown(normalizeBullets(text))
}

/** Text as it is, a line of the page for each of its lines. */
export function literalLines(text: string): Fragment {
  return Fragment.fromArray(text.split(/\r\n?|\n/).map((line) => schema.nodes.line.create(null, line ? schema.text(line) : null)))
}
