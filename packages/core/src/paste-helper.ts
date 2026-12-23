/**
 * What a paste holds, for the text editors (`c2-notepad`, `c2-page-editor`): telling HTML source, CSV and Markdown
 * from prose, and reading the HTML other applications write. Nothing here knows ProseMirror, and nothing runs the
 * pasted content: HTML is only parsed into a document of its own.
 */

/** The most columns a pasted table may have: a hostile `colspan` cannot ask for more. */
const MAX_TABLE_COLUMNS = 1000
/** Nor may merged cells and short rows need more empty cells than this to make it square: the rows after that are left out. */
const MAX_TABLE_CELLS = 100_000

// ---- tables as text -------------------------------------------------------------------------------------------------

/** Splits delimited text into rows (RFC 4180: `"a ""quoted"" cell"`, which may hold line breaks), or `null` for an unclosed quote. */
function splitDelimited(text: string, delimiter: string): { cells: string[][]; quoted: Set<string> } | null {
  const cells: string[][] = [['']]
  const quoted = new Set<string>()
  let i = 0
  while (i < text.length) {
    const row = cells[cells.length - 1]
    const column = row.length - 1
    if (row[column] === '' && text[i] === '"' && !quoted.has(`${cells.length - 1}:${column}`)) {
      let value = ''
      let end = i + 1
      for (; end < text.length; end++) {
        if (text[end] !== '"') value += text[end]
        else if (text[end + 1] === '"') value += text[end++]
        else break
      }
      // A quoted cell ends at a delimiter, a line end or the end of the text.
      if (end >= text.length || !['\n', delimiter, undefined].includes(text[end + 1])) return null
      row[column] = value
      quoted.add(`${cells.length - 1}:${column}`)
      i = end + 1
    } else if (text[i] === delimiter) {
      row.push('')
      i++
    } else if (text[i] === '\n') {
      cells.push([''])
      i++
    } else row[column] += text[i++]
  }
  return { cells, quoted }
}

const isTable = (rows: string[][]) => rows[0].length > 1 && rows.every((row) => row.length === rows[0].length)

/** A line that starts as Markdown does is a list, a heading or a table of its own, not a row of cells. */
const BLOCK_START = /^\s*(?:[-*+>|]|#{1,6}|\d+[.)])(?:\s|$)|^\s*(?:```|~~~)/

/** A figure, with its sign, currency or unit: `1,200`, `$1`, `50 €`, `12 kg`. */
const NUMBER = /^[-+]?(?:[$€£¥]|[A-Z]{3} )?\s?\d[\d.,\s]*(?:%|[$€£¥]|[a-zA-Z]{1,3})?$/

/** How a line of SQL, a script or a shell starts, before the first comma or semicolon. */
const CODE_LINE = /^(?:select|where|insert|update|delete|from|import|export|const|let|var|return|echo|cd|ls|sudo|git|npm|pnpm)\s+\S/i

/** The start of a bullet. A number may be the rank of a row. */
const LIST_ITEM = /^\s*[-*+•◦▪‣·] +\S/

/** A list written with a tab after each marker, as Word and PDFs copy it to text. */
const TABBED_ITEM = /^\s*(?:[-*+•◦▪‣·o]|\d+[.)])\t/

/** Whether a bracket opened in a cell closes in a later one: the comma between them is inside a call. One alone (`:)`) is text. */
function splitsCall(row: readonly string[]): boolean {
  let depth = 0
  for (const cell of row) {
    const outer = depth
    for (const ch of cell) {
      if ('([{'.includes(ch)) depth++
      else if (')]}'.includes(ch) && depth > 0 && --depth < outer) return true
    }
  }
  return false
}

/**
 * The rows of tab-separated text (cells copied from a sheet) or of CSV, separated by commas or semicolons; `null` for
 * anything else. Tabs are rarely typed, so any even grid of them is a table. Commas are everywhere in prose, so CSV must
 * look like it: two lines or more with as many cells each, a header row with a name in every column (not only numbers:
 * `1,000` over `2,500` are amounts), no cell that starts with a space as the comma of a sentence leaves, and no bracket
 * a comma splits, as one in code does.
 */
export function readDelimited(source: string): string[][] | null {
  const text = source
    .replace(/\r\n?/g, '\n')
    .replace(/^\ufeff/, '')
    .replace(/\n+$/, '')
  if (text.includes('\t')) {
    const plain = text.split('\n').map((line) => line.split('\t'))
    const quoted = splitDelimited(text, '\t')?.cells
    const rows = quoted && isTable(quoted) ? quoted : plain
    if (plain.every((row) => row.length === 2 && TABBED_ITEM.test(`${row[0]}\t`))) return null
    if (plain.every(([cell]) => LIST_ITEM.test(cell))) return null
    // Lines that all start with a tab are indented text.
    if (isTable(rows) && !rows.every((row) => row[0] === '')) return rows.map((row) => row.map((cell) => cell.trim()))
  }
  if (BLOCK_START.test(text)) return null
  // Semicolons first: they are written where a comma is the decimal sign (`Brot;2,50;1,10`).
  for (const delimiter of [';', ',']) {
    const parsed = splitDelimited(text, delimiter)
    if (!parsed) continue
    const { cells, quoted } = parsed
    if (cells.length < 2 || !isTable(cells)) continue
    // Two lines of two words each are as likely code or prose (`SELECT a,b`): a figure, a quote or more cells say otherwise.
    const [head, ...body] = cells
    const isSmall = cells.length < 3 && head.length < 3
    const hasFigures = body.some((row) => row.slice(1).some((cell) => NUMBER.test(cell.trim())))
    if (isSmall && !quoted.size && !hasFigures) continue
    // Two parts that read on as a sentence (`Bye,see you`, `roses are red,violets are blue`) are prose, on any number of lines.
    const isPhrase = ([first, ...rest]: string[]) => /^(?:\p{Lu}|\S+ \S+ \S)/u.test(first) && rest.every((part) => /^\p{Ll}[\p{L}' ]*[.!?]?$/u.test(part))
    // Names of columns above them (`Name,Role`, `name,role`) say they are cells.
    const isNamed =
      head.every((cell) => cell.split(' ').length < 4) && (head.every((cell) => /^\p{Lu}/u.test(cell)) || head.every((cell) => /^\p{Ll}\S*$/u.test(cell)))
    if (!hasFigures && !quoted.size && !isNamed && body.some(isPhrase)) continue
    // `import a,b` on every line.
    const word = /^\w+ /.exec(head[0])?.[0]
    if (word && !quoted.size && !hasFigures && cells.every((row) => row[0].startsWith(word))) continue
    // `mov eax,ebx` on every line.
    if (!quoted.size && (head.length < 3 || !hasFigures) && cells.every((row) => /^[a-z]+ +\S+$/.test(row[0]))) continue
    // `Return date,City` names a column too: figures, quotes or lone matches in a wide table say so.
    const code = cells.filter((row) => CODE_LINE.test(row[0])).length
    if ((!quoted.size && !hasFigures && CODE_LINE.test(head[0]) && (head.length < 3 || code > 1)) || head.every((cell) => /^[\w-]+:\S/.test(cell))) continue
    if (head.some((cell, c) => !quoted.has(`0:${c}`) && /[={}]/.test(cell))) continue
    // `Bread 2,50 €` on every line: the comma is a decimal one.
    if (cells.every((row) => row.length === 2 && /\d$/.test(row[0]) && /^\d/.test(row[1]))) continue
    if (cells[0].some((cell) => !cell.trim()) || cells[0].every((cell) => NUMBER.test(cell))) continue
    if (cells.some((row, r) => splitsCall(row.map((cell, c) => (quoted.has(`${r}:${c}`) ? '' : cell))))) continue
    if (cells.every((row, r) => row.every((cell, c) => quoted.has(`${r}:${c}`) || !/^\s/.test(cell)))) return cells
  }
  return null
}

// ---- telling the formats apart --------------------------------------------------------------------------------------

/** What only Markdown writes: one of these is enough. */
const MARKDOWN = [
  /^ {0,3}#{2,6} +\S/m,
  /^ {0,3}(`{3,}|~{3,})[^`\n]*\n[\s\S]*?^ {0,3}\1/m,
  /^[ \t]*[-*+] \[[ xX]\] /m,
  /^ {0,3}\|?(?:[ \t]*:?-{3,}:?[ \t]*\|)+(?:[ \t]*:?-{3,}:?[ \t]*)?$/m,
  /\*\*[^\s*](?:[^*\n]*[^\s*])?\*\*/,
  /\[[^\][\n]+\]\((?:https?:|mailto:|[/#.])[^)\s]{0,2000}\)/,
]
/** What other text has too (a `#` comment, a `-` in a chat): two kinds of them are Markdown. */
const MAYBE_MARKDOWN = [/^# +\S/m, /^[ \t]*[-*+] +\S/m, /^[ \t]*\d+[.)] +\S/m, /^> ?\S/m, /`[^`\n]+`/]

/** Whether text reads as Markdown source rather than as prose. */
export function looksLikeMarkdown(text: string): boolean {
  return MARKDOWN.some((sign) => sign.test(text)) || MAYBE_MARKDOWN.filter((sign) => sign.test(text)).length > 1
}

const HTML_START =
  /^(?:\s|<!--(?!\s*table:)(?:(?!-->)[\s\S])*-->)*<(?:!doctype\s+html|html|head|body|meta|style|title|div|p|h[1-6]|ul|ol|dl|table|blockquote|pre|section|article|header|footer|main|nav|aside|figure)\b[^>]*>/i

interface HtmlPolicy {
  createHTML(html: string): string
}
let policy: HtmlPolicy | null | undefined

/**
 * Pasted HTML as a document of its own, where nothing runs or loads. A page that enforces Trusted Types takes it through
 * the `c2n-paste` policy; `null` where its rules allow no such policy, and the paste is then read without it.
 */
export function parseHtml(html: string): Document | null {
  if (policy === undefined) {
    const types = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: HtmlPolicy): HtmlPolicy } }).trustedTypes
    try {
      policy = types?.createPolicy('c2n-paste', { createHTML: (source) => source }) ?? null
    } catch {
      policy = null
    }
  }
  try {
    return new DOMParser().parseFromString(policy ? policy.createHTML(html) : html, 'text/html')
  } catch {
    return null
  }
}

/** Template code, which only looks like HTML: an HTML parser drops its expressions and its components. */
const TEMPLATE_CODE = /\{\{|\{%|<[a-z]\w*-\w|\sclassName=|\w=\{|<[A-Z][a-z]|=>\s*(?:\(\s*)?<\w|\{[^{}<>]*<\w/

/** A directive among the names of a tag's attributes, their values left out (`v-if`, `:a`, `@b`, `*ngFor`, `(c)`). */
const DIRECTIVE = /<[a-z][^<>]*\s(?:v-[a-z]|[:@*#][a-z]|[([][\w.]+[)\]]=)/
const hasDirective = (html: string) => DIRECTIVE.test(html.replace(/=\s*(?:"[^"]*"|'[^']*')/g, '='))

/** Lines of text inside an element that are Markdown, as in a README's centred header. */
const holdsMarkdown = (root: Element): boolean =>
  Array.from(root.childNodes).some((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) return !/^(PRE|CODE|SCRIPT|STYLE|TEXTAREA)$/.test(node.nodeName) && holdsMarkdown(node as Element)
    const text = node.nodeType === Node.TEXT_NODE ? node.textContent!.trim() : ''
    return /^#{1,6} +\S/m.test(text) || (text.includes('\n') && (looksLikeMarkdown(text) || /^[-*+] +\S.*\n+[-*+] +\S/m.test(text)))
  })

/**
 * The body of text that is HTML source (`<h1>Title</h1><p>…`), or `null`: text that starts with a block's tag, with
 * everything it shows inside elements. Markdown that only opens with some HTML is not, nor is markup that shows nothing.
 */
export function htmlFromSource(text: string): HTMLElement | null {
  if (!HTML_START.test(text) || !text.trimEnd().endsWith('>') || TEMPLATE_CODE.test(text) || hasDirective(text)) return null
  const body = parseHtml(text)?.body
  if (!body) return null
  const loose = Array.from(body.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim())
  if (loose || holdsMarkdown(body)) return null
  const shown = body.cloneNode(true) as HTMLElement
  for (const hidden of shown.querySelectorAll('script, style, template, noscript')) hidden.remove()
  // An image the page cannot open (a relative address) shows nothing.
  return shown.textContent!.trim() ||
    Array.from(shown.querySelectorAll('img')).some((image) => /^(?:https?:\/\/|data:image\/)/i.test(image.getAttribute('src') ?? ''))
    ? body
    : null
}

/** Elements that give pasted HTML a structure or an emphasis its text lacks. */
const STRUCTURE =
  'h1, h2, h3, h4, h5, h6, ul, ol, li, dl, table, blockquote, pre, code, strong, b, em, i, u, s, del, mark, a[href], img, hr, input, [data-pm-slice]'

/** An emphasis written as a style. */
const EMPHASIS = /font-weight:\s*(?:bold|[6-9]00)|font-style:\s*italic|text-decoration[^;"]*(?:underline|line-through)/i
/** What a code editor gives the text it colours, whose bold and italics are its theme's. */
const CODE_STYLE = /white-space:\s*pre|font-family:[^;]*mono/i

/** The languages of a VS Code selection whose text is a document to read; any other is code, to keep as it is. */
const DOCUMENT_MODES = ['markdown', 'mdx', 'html', 'csv', 'tsv', 'plaintext']

/**
 * The text of a paste to read in place of its HTML, or `null` to keep the HTML. A code editor puts Markdown, HTML source
 * or CSV on the clipboard as text beside HTML that only colours it: that HTML shows the syntax, the text is the
 * document. A `text/markdown` entry says so itself. What an editor of this library copied is always its HTML.
 */
export function textToPrefer(data: DataTransfer | null | undefined): string | null {
  const html = data?.getData('text/html')
  if (!data || !html || html.includes('data-pm-slice') || html.includes('data-c2-image-src')) return null
  // Word writes a list as paragraphs, whose text (a marker, a tab, the item) reads as cells.
  if (/mso-list:|schemas-microsoft-com/.test(html)) return null
  const markdown = data.getData('text/markdown')
  if (markdown.trim()) return markdown
  const text = data.getData('text/plain')
  if (!text.trim()) return null
  let mode: unknown
  try {
    mode = (JSON.parse(data.getData('vscode-editor-data') || '{}') as { mode?: unknown } | null)?.mode
  } catch {
    // Not what VS Code writes: judged like any other text.
  }
  if (typeof mode === 'string' && !DOCUMENT_MODES.includes(mode)) return null
  const isSource = typeof mode === 'string' || looksLikeMarkdown(text) || (readDelimited(text)?.length ?? 0) > 1 || htmlFromSource(text) !== null
  if (!isSource) return null
  if (!mode && EMPHASIS.test(html) && !CODE_STYLE.test(html)) return null
  const page = parseHtml(html)
  return page && !page.querySelector(STRUCTURE) ? text : null
}

// ---- reading HTML ---------------------------------------------------------------------------------------------------

/**
 * Pasted HTML without the context ProseMirror reads from `data-pm-slice`: it makes nodes from the names and attributes
 * written there, which no parse rule checks and any web page can put on the clipboard. An editor whose blocks do not nest
 * copies an empty context, so any other is read as plain HTML.
 */
export function withoutPasteContext(html: string): string {
  // Word's `mso-list` moves out of `style`: ProseMirror applies the page's `<style>` to each element, and a browser then
  // drops the properties it does not know.
  if (html.includes('mso-list:'))
    html = html.replace(/(<[a-z][^<>]*?\s)style=("|')((?:(?!\2)[^<>])*?mso-list:\s*([^;'"<>]+))/gi, '$1data-mso-list="$4" style=$2$3')
  // Written with an entity, the name reads the same in text and names nothing as an attribute.
  return html.replace(/(data-pm)-(slice)(?!="\d+ \d+ \[\]")/gi, '$1&#45;$2')
}

/** The checkbox of a list item: its own, not one of an item nested in it nor one its text only mentions (`Tick [ ] Remember me`). */
export const checkboxOf = (item: Element): HTMLInputElement | null =>
  Array.from(item.querySelectorAll<HTMLInputElement>('input[type=checkbox]')).find((box) => {
    if (box.closest('li') !== item) return false
    if (box.matches('li > input, li > p > input, li > label > input')) return true
    const before = item.ownerDocument.createRange()
    before.setStart(item, 0)
    before.setEndBefore(box)
    return !before.toString().trim()
  }) ?? null

/** A checklist item's box, alone or in a label with no text of its own (TipTap). */
const isBox = (element: Element) =>
  element.nodeName === 'INPUT' || (element.nodeName === 'LABEL' && !element.textContent!.trim() && !!element.querySelector('input[type=checkbox]'))

/**
 * Takes the first paragraph of each list item out of its `<p>` or `<div>` (Google Docs, and lists with blank lines
 * between items, write `<li><p>text</p></li>`): an editor whose items hold text alone would read an empty item, then a
 * paragraph.
 */
function unwrapListItems(root: ParentNode): void {
  for (const item of root.querySelectorAll('li')) {
    for (;;) {
      const first = Array.from(item.childNodes).find(
        (node) => (node.nodeType === Node.TEXT_NODE && node.textContent!.trim()) || (node.nodeType === Node.ELEMENT_NODE && !isBox(node as Element)),
      )
      if (!first || (first.nodeName !== 'P' && first.nodeName !== 'DIV')) break
      // What follows on the line of the item is not part of its last word.
      const next = first.nextSibling
      if (next && !/^(?:P|DIV|UL|OL|PRE|TABLE|BLOCKQUOTE|H[1-6]|BR)$/.test(next.nodeName)) next.before(' ')
      first.replaceWith(...first.childNodes)
    }
  }
}

/** Preformatted text with its lines apart, whether a line break, a `<br>` or an element of its own ends each. */
function preformattedText(root: Element): string {
  let text = ''
  let hasEnded = false
  const endLine = () => {
    if (text && !text.endsWith('\n')) text += '\n'
  }
  const read = (node: Node) => {
    // The line break after an element that is a line only sets it apart in the source.
    if (node.nodeType === Node.TEXT_NODE) {
      text += hasEnded ? node.textContent!.replace(/^\n/, '') : node.textContent
      hasEnded = false
    } else if (node.nodeName === 'BR') text += '\n'
    else if (node.nodeType === Node.ELEMENT_NODE) {
      const isLine = /^(DIV|P|LI|TR)$/.test(node.nodeName) || /display:\s*(?:block|flex|grid)/i.test((node as Element).getAttribute('style') ?? '')
      if (isLine) endLine()
      const start = text.length
      node.childNodes.forEach(read)
      if (isLine && (text.length === start || !text.endsWith('\n'))) text += '\n'
      if (isLine) hasEnded = true
    }
  }
  root.childNodes.forEach(read)
  return text.replace(/\n$/, '')
}

/** Whether a button is a control of the page it was copied from (a code block's Copy) rather than text, as a FAQ's questions are. */
function isControl(button: Element): boolean {
  if (button.closest('pre')) return true
  if (button.closest('h1, h2, h3, h4, h5, h6') || button.hasAttribute('aria-expanded')) return false
  // In a sentence, a button is a word of it; in the title bar of a code block, it is not.
  const holder = button.closest('p, li, td, th, div')
  const textOf = (node: Node | null) => (node?.nodeType === Node.TEXT_NODE ? node.textContent! : '')
  // `Press Save` ends a sentence; `bash` right before Copy is a label.
  const isWord = !!textOf(button.nextSibling).trim() || /\S[ \u00a0]$|\S\s+\S/.test(textOf(button.previousSibling))
  if (!isWord && holder?.nodeName === 'DIV' && holder.parentElement?.querySelector(':scope > pre, :scope > div > pre')) return true
  // One with a picture opens it larger.
  return !button.textContent!.trim() && !button.querySelector('img')
}

/** The list an item is in (`l0 … lfo1`) and its level. */
const LIST_LEVEL = /^(.*)\blevel(\d+)(.*)$/is

/**
 * Word's lists, which are paragraphs with a level in their style and their marker as text, as real lists: one per run of
 * items of the same kind and level, each item with its level in `data-indent`.
 */
function readWordLists(root: HTMLElement) {
  const runs = new WeakMap<Element, string>()
  /** How many items each level of a list has so far, for markers with no digits (`b.`). */
  const counts = new Map<string, number[]>()
  for (const line of root.querySelectorAll<HTMLElement>('[data-mso-list]')) {
    const [, id = '', written, instance = ''] = LIST_LEVEL.exec(line.dataset.msoList!) ?? []
    if (!written || !/^(P|H[1-6]|DIV)$/.test(line.nodeName)) continue
    // Word has nine levels; a page can write any number.
    const level = Math.min(9, Math.max(1, Number(written)))
    const marker = Array.from(line.querySelectorAll<HTMLElement>('[data-mso-list]')).find((part) => /^ignore/i.test(part.dataset.msoList!))
    // A numbered heading is a heading: its number is Word's.
    if (line.nodeName.startsWith('H')) {
      marker?.remove()
      continue
    }
    const text = marker?.textContent?.trim() ?? ''
    marker?.remove()
    const kind = /^\(?[\da-z]+[.)]/i.test(text) ? 'ol' : 'ul'
    const run = `${kind}${level} ${id.trim()} ${instance.trim()}`
    const key = `${id.trim()} ${instance.trim()}`
    const count = counts.get(key) ?? []
    // A shallower item starts its deeper levels over.
    count.length = level
    count[level - 1] = (count[level - 1] ?? 0) + 1
    counts.set(key, count)
    let list = line.previousElementSibling
    if (!list || runs.get(list) !== run) {
      list = root.ownerDocument.createElement(kind)
      // `2.1.` is the first of its level.
      const start = /(\d+)\D*$/.exec(text)?.[1] ?? String(count[level - 1])
      if (kind === 'ol') list.setAttribute('start', start)
      runs.set(list, run)
      line.before(list)
    }
    const item = root.ownerDocument.createElement('li')
    item.dataset.indent = String(level - 1)
    item.append(...line.childNodes)
    list.append(item)
    line.remove()
  }
}

/**
 * Rewrites, in place, what applications write their own way as plain HTML: Word's lists and blank lines, the levels Word
 * for the web and Slack keep beside flat lists, Notion's `[ ]` to-dos, and the code blocks of AI chats, which hold a title
 * bar and a copy button. HTML an editor of this library copied (`data-c2-clipboard`) needs none of it.
 */
export function cleanPastedHtml(root: HTMLElement): void {
  if (root.querySelector('[data-c2-clipboard]')) return
  /** The parts of code blocks that hold a control, and the label beside one that holds nothing else: their title bars. */
  const bars = new Set<Node>()
  for (const button of root.querySelectorAll('button')) {
    const pre = button.closest('pre')
    for (let part = button.parentElement; pre && part && part !== pre && !part.querySelector('code'); part = part.parentElement) {
      bars.add(part)
      if (part.textContent!.trim() !== button.textContent!.trim()) continue
      for (const label of [part.previousElementSibling, part.nextElementSibling]) if (label?.nodeName === 'DIV' && !label.querySelector('code')) bars.add(label)
    }
    if (isControl(button)) button.remove()
    else button.replaceWith(...button.childNodes)
  }
  // Text only a screen reader reads (LinkedIn's "hashtag" before each one).
  for (const extra of root.querySelectorAll('.visually-hidden, .sr-only, .EOP'))
    // A native checkbox is hidden so behind a drawn one.
    if (!extra.matches('input') && !extra.querySelector('input')) extra.remove()
  for (const block of root.querySelectorAll('pre')) {
    const code = block.querySelectorAll('code')
    // Its language stays when the element that names it goes.
    const language = Array.from(code, ({ className }) => /(?:^|\s)language-\S+/.exec(className)?.[0].trim()).find(Boolean)
    if (language && !/language-/.test(block.className)) block.classList.add(language)
    if (code.length !== 1) {
      if (!block.querySelector('img')) block.textContent = preformattedText(block)
      continue
    }
    // A title bar is an element of its own that holds a control or the language: any other text beside the code is part of it.
    const label = /(?:^|\s)lang(?:uage)?-(\S+)/.exec(`${block.className} ${code[0].className}`)?.[1].toLowerCase()
    const isBar = (node: Node) =>
      /^(HEADER|FIGCAPTION)$/.test(node.nodeName) ||
      (!!(node.compareDocumentPosition(code[0]) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        (bars.has(node) || (node.nodeName === 'DIV' && node.textContent!.trim().toLowerCase() === label)))
    const isBeside = (node: Node): boolean =>
      node !== code[0] &&
      (node.contains(code[0]) || !isBar(node)) &&
      (node.contains(code[0]) ? Array.from(node.childNodes).some(isBeside) : !!node.textContent!.trim())
    const holder = code[0].parentElement!
    if (Array.from(block.childNodes).some(isBeside) || (holder !== block && Array.from(holder.childNodes).some(isBeside))) {
      block.textContent = preformattedText(block)
      continue
    }
    code[0].textContent = preformattedText(code[0])
    block.replaceChildren(code[0])
  }
  readWordLists(root)
  for (const line of root.querySelectorAll('p')) if (line.textContent && !line.textContent.trim() && !line.querySelector('img, br')) line.replaceChildren()
  unwrapListItems(root)
  for (const item of root.querySelectorAll('li')) {
    const level = item.dataset.stringifyIndent ?? (item.dataset.ariaLevel ? String(Number(item.dataset.ariaLevel) - 1) : undefined)
    if (level !== undefined) item.dataset.indent = level
    const first = Array.from(item.childNodes).find((node) => node.nodeType !== Node.TEXT_NODE || node.textContent!.trim())
    const box = first?.nodeType === Node.TEXT_NODE ? /^\s*\[([ xX])\]\s+/.exec(first.textContent!) : null
    if (box) {
      item.dataset.checked = String(box[1] !== ' ')
      first!.textContent = first!.textContent!.slice(box[0].length)
    }
  }
}

/** A line that starts with a bullet character, as a list copied as text has it (LinkedIn, a PDF, a terminal). */
const BULLET = /^([ \t]*)(?:[•◦▪‣·][ \t]+|o\t+)(?=\S)/

/** Pasted Markdown, its bullet characters written as Markdown's own. Code keeps them. */
export function normalizeBullets(markdown: string): string {
  return /^ {0,3}(?:```|~~~)/m.test(markdown) ? markdown : markdown.replace(new RegExp(BULLET, 'gm'), '$1- ')
}

/**
 * A table's cells by row and column, a cell that spans several in the first of them and `null` in the rest, so what is
 * beside or below a merged cell stays in its column.
 */
export function tableCells(table: HTMLElement): (HTMLElement | null)[][] {
  const lines = Array.from(table.querySelectorAll('tr')).filter((line) => line.closest('table') === table)
  const grid: (HTMLElement | null)[][] = []
  /** The rows each column is still covered for by a cell above. */
  let covered: number[] = []
  let widest = 0
  let filled = 0
  for (const line of lines) {
    // Every row is made as wide as the widest. The cells the table really has are all kept.
    if (grid.length * widest - filled > MAX_TABLE_CELLS) break
    const row: (HTMLElement | null)[] = []
    const next = covered.map((rows) => Math.max(0, rows - 1))
    const skip = () => {
      while (covered[row.length]) row.push(null)
    }
    for (const cell of line.querySelectorAll<HTMLElement>(':scope > td, :scope > th')) {
      skip()
      filled++
      const columns = Math.max(1, Number(cell.getAttribute('colspan')) || 1)
      const rows = Math.max(1, Number(cell.getAttribute('rowspan')) || 1)
      for (let span = 0; span < columns && row.length < MAX_TABLE_COLUMNS; span++) {
        if (rows > 1) next[row.length] = rows - 1
        row.push(span ? null : cell)
      }
    }
    skip()
    if (row.length) {
      widest = Math.max(widest, row.length)
      grid.push(row)
      covered = Array.from(next, (rows) => rows ?? 0)
    }
  }
  return grid
}

/** A cell's text as it reads on screen: a `<br>` or a new paragraph is a line break, a line break in the source a space. */
export function cellText(cell: HTMLElement | null): string {
  if (!cell) return ''
  const read = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent!.replace(/[\s\u00a0]+/g, ' ')
    if (node.nodeName === 'BR') return '\n'
    if (node.nodeName === 'PRE') return `\n${preformattedText(node as Element)}\n`
    if (node.nodeType !== Node.ELEMENT_NODE || node.nodeName === 'STYLE' || node.nodeName === 'SCRIPT') return ''
    const text = Array.from(node.childNodes, read).join('')
    return /^(P|DIV|LI|H[1-6])$/.test(node.nodeName) ? `\n${text}\n` : text
  }
  return read(cell)
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

/** Whether read content shows nothing: no text, and no block that stands without any (an image, a line, code). */
export function showsNothing(content: {
  descendants(visit: (node: { isText: boolean; isLeaf: boolean; type: { spec: { code?: boolean } } }) => boolean): void
}) {
  let empty = true
  content.descendants((node) => {
    if (node.isText || node.isLeaf || node.type.spec.code) empty = false
    return empty
  })
  return empty
}
