import { DOMParser, DOMSerializer, Fragment, Slice, type Node as ProseNode, type ParseOptions, type ParseRule } from 'prosemirror-model'
import { cleanPastedHtml } from '@c2n/core/paste-helper.js'
import { listNumbers, schema, type TableAttrs } from './schema'

/**
 * Draws blocks into `root` with real nested `<ul>`/`<ol>` lists. For the clipboard (`clipboard` is the detached document it
 * is written in, where an image's `src` is not fetched), each item and table also carries what
 * its HTML cannot say (`data-indent`, `data-cell-styles`), so it pastes back into an editor as it was.
 */
function appendBlocks(content: ProseNode | Fragment, root: HTMLElement | DocumentFragment, clipboard?: Document) {
  const serializer = DOMSerializer.fromSchema(schema)
  const document = clipboard ?? globalThis.document
  const numbers = listNumbers(content)
  let stack: Array<{ list: HTMLElement; kind: string; last: HTMLElement | null }> = []
  content.forEach((node, _pos, index) => {
    if (node.type !== schema.nodes.item) {
      stack = []
      if (!clipboard && node.type === schema.nodes.paragraph && node.content.size === 0 && index === content.childCount - 1) return
      const block = root.appendChild(serializer.serializeNode(node, { document }))
      const styles = node.type === schema.nodes.table ? (node.attrs as TableAttrs).styles : {}
      if (clipboard && Object.keys(styles).length) (block as HTMLElement).dataset.cellStyles = JSON.stringify(styles)
      return
    }
    const indent = node.attrs.indent as number
    const kind = node.attrs.kind as string
    const tag = kind === 'ordered' ? 'ol' : 'ul'
    while (stack.length > indent + 1) stack.pop()
    let level: (typeof stack)[number] | undefined = stack[indent]
    if (level && level.kind !== kind) {
      stack.length = indent
      level = undefined
    }
    if (!level) {
      const list = document.createElement(tag)
      if (kind === 'todo') list.className = 'todo-list'
      if (kind === 'ordered' && numbers[index] > 1) list.setAttribute('start', String(numbers[index]))
      const parent = indent > 0 ? stack[indent - 1]?.last : null
      ;(parent ?? root).append(list)
      level = { list, kind, last: null }
      stack[indent] = level
    }
    const li = document.createElement('li')
    if (kind === 'todo') {
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.disabled = true
      if (node.attrs.checked) box.setAttribute('checked', '')
      li.append(box)
      // Pasted back, white space is kept as it is: this one would join the text.
      if (!clipboard) li.append(' ')
      li.dataset.checked = String(node.attrs.checked)
    }
    if (clipboard) li.dataset.indent = String(indent)
    li.append(serializer.serializeFragment(node.content, { document }))
    level.list.append(li)
    level.last = li
  })
}

/** Serializes a page to HTML with real nested `<ul>`/`<ol>` lists. */
export function pageToHTML(doc: ProseNode): string {
  const root = document.createElement('div')
  appendBlocks(doc, root)
  return root.innerHTML
}

/**
 * Writes copied blocks as the HTML other applications read: a list item in the page is a `<div>`, which they would paste
 * as a line without its bullet. Words copied out of a single item stay words, not a list of one.
 */
class ClipboardSerializer extends DOMSerializer {
  override serializeFragment(fragment: Fragment, options?: { document?: Document }, target?: HTMLElement | DocumentFragment): HTMLElement | DocumentFragment {
    if (!fragment.firstChild?.isBlock) return super.serializeFragment(fragment, options, target)
    const page = options?.document ?? document
    const root = page.createDocumentFragment()
    if (fragment.childCount < 2 && fragment.firstChild.type !== schema.nodes.table) super.serializeFragment(fragment, options, root)
    else appendBlocks(fragment, root, page)
    root.firstElementChild?.setAttribute('data-c2-clipboard', 'page-editor')
    if (!target) return root
    target.append(root)
    return target
  }
}

export const clipboardSerializer = new ClipboardSerializer(DOMSerializer.nodesFromSchema(schema), DOMSerializer.marksFromSchema(schema))

/** Reads pasted HTML, once its lists are written the way the page's items hold them. */
class PasteParser extends DOMParser {
  override parseSlice(dom: Node, options?: ParseOptions): Slice {
    cleanPastedHtml(dom as HTMLElement)
    return super.parseSlice(dom, options)
  }
}

export const clipboardParser = new PasteParser(schema, DOMParser.fromSchema(schema).rules as ParseRule[])

/** The blocks of pasted HTML source. */
export function blocksFromHTML(body: HTMLElement): Fragment {
  cleanPastedHtml(body)
  return splitPastedLines(new Slice(clipboardParser.parse(body).content, 0, 0)).content
}

/** A list marker a pasted line starts with: `-`, `*`, `•` or `–` for a bullet, `1.` or `1)` for a numbered item. */
const PASTED_MARKER = /^\s*(?:([-*•◦▪‣·–])|\d+[.)])\s+/

/** A pasted paragraph that starts with a list marker, as a list item without the marker; anything else as it is. */
function pastedListItem(node: ProseNode): ProseNode {
  const first = node.firstChild
  const match = node.type === schema.nodes.paragraph && first?.isText ? PASTED_MARKER.exec(first.text!) : null
  if (!match || first!.text!.length === match[0].length) return node
  const rest = first!.cut(match[0].length)
  return schema.nodes.item.create({ kind: match[1] ? 'bullet' : 'ordered' }, node.content.replaceChild(0, rest), node.marks)
}

/** Text with line breaks, or beside blocks, that has no block around it (a LinkedIn post), in a paragraph. */
function blocksAround(slice: Slice): Slice {
  const nodes: ProseNode[] = []
  slice.content.forEach((node) => nodes.push(node))
  if (!nodes.some((node) => node.isInline) || !nodes.some((node) => node.isBlock || node.type === schema.nodes.hard_break)) return slice
  const blocks: ProseNode[] = []
  let run: ProseNode[] = []
  const flush = () => {
    if (run.some((node) => !node.isText || node.text!.trim())) blocks.push(schema.nodes.paragraph.create(null, run))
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
  return new Slice(
    Fragment.fromArray(blocks),
    nodes[0].isInline && blocks[0]?.type === schema.nodes.paragraph ? 1 : slice.openStart,
    nodes[nodes.length - 1].isInline && blocks[blocks.length - 1]?.type === schema.nodes.paragraph ? 1 : slice.openEnd,
  )
}

/**
 * A web page's text often comes as one paragraph whose lines are `<br>`s: pasted as is, it is one block, so a heading
 * or a list made of one line takes them all. Each line of a pasted text block becomes a block of its own (the blank
 * ones a `<br><br>` leaves are dropped), and a line starting with a list marker a list item. A code block keeps its
 * lines.
 */
export function splitPastedLines(slice: Slice): Slice {
  const blocks: ProseNode[] = []
  const { content, openStart, openEnd } = blocksAround(slice)
  content.forEach((node) => {
    if (!node.isTextblock || node.type.spec.code) {
      blocks.push(node)
      return
    }
    const lines: ProseNode[][] = [[]]
    node.forEach((child) => (child.type === schema.nodes.hard_break ? lines.push([]) : lines[lines.length - 1].push(child)))
    const kept = lines.length > 1 ? lines.filter((line) => line.some((child) => !child.isText || child.text!.trim())) : lines
    for (const line of kept.length ? kept : [[]]) blocks.push(pastedListItem(node.type.create(node.attrs, line, node.marks)))
  })
  return new Slice(Fragment.fromArray(blocks), openStart, openEnd)
}
