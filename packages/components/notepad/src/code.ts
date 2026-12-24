import type { Node as ProseNode } from 'prosemirror-model'
import { Plugin, TextSelection, type Command, type Transaction } from 'prosemirror-state'
import { leadWidth } from './lists'
import { schema } from './schema'

/**
 * Code blocks on a page of lines: lines between two fences (three backticks), kept as they are typed, one block of the
 * page. The value writes the fences; the page draws none.
 */

/** An opening fence, at any level of a list: its white space, the marker of an item that starts with it, the fence and what follows it (a language, a title). One of backticks has none after it, or it is text. */
const OPEN = /^([ \t]*)((?:[-*+]|\d{1,9}[.)])[ \t]+)?(`{3,}(?=[^`]*$)|~{3,})[ \t]*(.*?)[ \t]*$/

/** Whether text reads as a fence, which a written line then has to escape. */
export const isFence = (text: string) => OPEN.test(text)

/** The length of the fence that is all a line holds, as the one that closes code is; 0 for any other line. */
const closing = (line: string, kind: string) => {
  // Of white space, only what `fenced` looks past: a no-break space is code.
  const text = line.replace(/^[ \t]+|[ \t]+$/g, '')
  return text.length > 2 && text === kind.repeat(text.length) ? text.length : 0
}

/** The lines of a value with each fenced code block read as one, its `indent` still in spaces; a fence nothing closes is text. */
export function splitCode(lines: readonly string[]): (string | ProseNode)[] {
  const parts: (string | ProseNode)[] = []
  /** The longest closing fence of a kind from each line on, so a page of fences nothing closes is read once. */
  const longest = (kind: string) => {
    const below = new Array<number>(lines.length + 1).fill(0)
    for (let index = lines.length - 1; index >= 0; index--) below[index] = Math.max(below[index + 1], closing(lines[index], kind))
    return below
  }
  const closes: Record<string, number[]> = {}
  for (let index = 0; index < lines.length; index++) {
    const [, space = '', marker = '', fence = '', language = ''] = OPEN.exec(lines[index]) ?? []
    const kind = fence[0]
    if (!kind || (closes[kind] ??= longest(kind))[index + 1] < fence.length) {
      parts.push(lines[index])
      continue
    }
    let end = index + 1
    while (closing(lines[end], kind) < fence.length) end++
    if (marker) parts.push(`${space}${marker.replace(/^[*+]/, '-').trimEnd()} `)
    // Code under an indented fence is indented with it.
    const lead = space + ' '.repeat(marker.length)
    const indent = new RegExp(`^[ \\t]{0,${lead.length}}`)
    const code = lines
      .slice(index + 1, end)
      .map((line) => line.replace(indent, ''))
      .join('\n')
    parts.push(schema.nodes.code_block.create({ language, indent: leadWidth(lead) }, code ? schema.text(code) : null))
    index = end
  }
  return parts
}

/** A code block as the value writes it, in fences longer than any it holds. */
export function fenced(block: ProseNode): string {
  const code = block.textContent
  const language = block.attrs.language as string
  // What follows a fence of backticks holds none.
  const kind = language.includes('`') ? '~' : '`'
  const longest = Math.max(2, ...Array.from(code.matchAll(/^[ \t]*(`{3,}|~{3,})/gm), ([, run]) => (run[0] === kind ? run.length : 0)))
  const fence = kind.repeat(longest + 1)
  return `${fence}${language.startsWith(kind) ? ' ' : ''}${language}\n${code}${code ? '\n' : ''}${fence}`
}

/** How many lines of the value a block takes. */
export const valueLines = (block: ProseNode) => (block.type === schema.nodes.code_block ? fenced(block).split('\n').length : 1)

/** Code as written lines, as far in as the item it is in, which so keeps what is nested after it. */
const linesOf = (code: ProseNode) =>
  code.textContent.split('\n').map((line) => schema.nodes.line.create(null, line ? schema.text('  '.repeat(code.attrs.indent as number) + line) : null))

/** Whether a page ends with code and empty lines after it: the last of them is where the caret rests, not a line of the value. */
export function hasCaretLine(doc: ProseNode): boolean {
  let last = doc.childCount - 1
  while (last > 0 && doc.child(last).type === schema.nodes.line && !doc.child(last).content.size) last--
  return last < doc.childCount - 1 && doc.child(last).type === schema.nodes.code_block
}

const inCode =
  (command: Command): Command =>
  (state, dispatch, view) => {
    const { $from, $to } = state.selection
    return $from.parent.type === schema.nodes.code_block && $from.sameParent($to) ? command(state, dispatch, view) : false
  }

/** Enter on a line that holds only an opening fence starts a code block. */
export const openCode: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  const match = /^`{3}([\w+#.-]*)$/.exec($from.parent.textContent)
  if (!empty || !match || $from.parent.type !== schema.nodes.line || $from.parentOffset < $from.parent.content.size) return false
  const at = $from.before()
  const tr = state.tr.replaceWith(at, $from.after(), schema.nodes.code_block.create({ language: match[1] }))
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView())
  return true
}

/** Goes on after the code block the selection is in: on the empty line that ends the page, or on a new one. */
const goOn = (tr: Transaction, dispatch?: (tr: Transaction) => void): boolean => {
  const after = tr.selection.$from.after()
  const next = tr.doc.nodeAt(after)
  if (!next || next.type !== schema.nodes.line || next.content.size || after + next.nodeSize < tr.doc.content.size) tr.insert(after, schema.nodes.line.create())
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView())
  return true
}

/** Goes on after the code block, from anywhere in it. */
export const exitCode: Command = inCode((state, dispatch) => goOn(state.tr, dispatch))

/** Enter on an empty last line of code ends the block, as it ends a list. */
export const leaveCode: Command = inCode((state, dispatch) => {
  const { $from, empty } = state.selection
  const text = $from.parent.textContent
  if (!empty || $from.parentOffset < text.length || !text.endsWith('\n')) return false
  return goOn(state.tr.delete($from.pos - 1, $from.pos), dispatch)
})

/** Backspace at the start of a code block makes its lines written ones. */
export const unwrapCode: Command = inCode((state, dispatch) => {
  const { $from, empty } = state.selection
  if (!empty || $from.parentOffset > 0) return false
  const at = $from.before()
  const tr = state.tr.replaceWith(at, $from.after(), linesOf($from.parent))
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView())
  return true
})

/** Delete at the end of a line above a code block makes its lines written ones, the first joined to that line. */
export const joinCode: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  // On an empty line, Delete takes that line away.
  if (!empty || !$from.depth || !$from.parent.content.size || $from.parentOffset < $from.parent.content.size || $from.parent.type.spec.code) return false
  const after = $from.after()
  const code = state.doc.nodeAt(after)
  if (code?.type !== schema.nodes.code_block) return false
  dispatch?.(
    state.tr
      .replaceWith(after, after + code.nodeSize, linesOf(code))
      .delete(after + 1, after + 1 + (/^\n|^$/.test(code.textContent) ? 0 : 2 * (code.attrs.indent as number)))
      .join(after)
      .scrollIntoView(),
  )
  return true
}

/** Backspace at the start of a line of text below a code block goes into the code, which cannot take the line's formats. */
export const backIntoCode: Command = (state, dispatch) => {
  const { $from, empty } = state.selection
  if (!empty || $from.parentOffset > 0 || $from.parent.type !== schema.nodes.line || !$from.parent.content.size) return false
  const before = $from.before()
  if (state.doc.resolve(before).nodeBefore?.type !== schema.nodes.code_block) return false
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, before - 1)).scrollIntoView())
  return true
}

/** Delete at the end of code goes on to the text below, whose formats the code cannot take. */
export const leaveForward: Command = inCode((state, dispatch) => {
  const { $from, empty } = state.selection
  const after = $from.after()
  const next = state.doc.nodeAt(after)
  if (!empty || $from.parentOffset < $from.parent.content.size || !next?.isTextblock || !next.content.size) return false
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, after + 1)).scrollIntoView())
  return true
})

/** Indents the selected lines of code by two spaces, or takes up to two, or a tab, away. */
export const indentCode = (delta: 1 | -1): Command =>
  inCode((state, dispatch) => {
    const { $from, $to, from, to, empty, anchor, head } = state.selection
    const tr = state.tr
    if (empty && delta > 0) {
      dispatch?.(tr.insertText('  ', from).scrollIntoView())
      return true
    }
    const text = $from.parent.textContent
    const start = $from.start()
    const starts = [$from.parentOffset ? text.lastIndexOf('\n', $from.parentOffset - 1) + 1 : 0]
    for (let next = text.indexOf('\n', starts[0]); next >= 0 && next + 1 < $to.parentOffset; next = text.indexOf('\n', next + 1)) starts.push(next + 1)
    for (const offset of starts.reverse()) {
      if (delta > 0) tr.insertText('  ', start + offset)
      else tr.delete(start + offset, start + offset + /^(?:\t| {0,2})/.exec(text.slice(offset))![0].length)
    }
    // The indented lines stay selected, the new spaces with them.
    const map = (pos: number) => tr.mapping.map(pos, pos === to ? 1 : -1)
    dispatch?.((empty ? tr : tr.setSelection(TextSelection.create(tr.doc, map(anchor), map(head)))).scrollIntoView())
    return true
  })

/** Only code holds line breaks: a line that takes some in, joined with code, becomes a line for each. */
export const codeLines = () =>
  new Plugin({
    appendTransaction: (transactions, _old, state) => {
      if (!transactions.some((tr) => tr.docChanged)) return null
      const tr = state.tr
      state.doc.forEach((node, pos) => {
        if (!node.isTextblock || node.type.spec.code || !node.textContent.includes('\n')) return
        const text = node.textContent
        for (let at = text.lastIndexOf('\n'); at >= 0; at = at ? text.lastIndexOf('\n', at - 1) : -1) {
          const from = tr.mapping.map(pos) + 1 + at
          tr.delete(from, from + 1).split(from, 1, [{ type: schema.nodes.line }])
        }
      })
      return tr.docChanged ? tr : null
    },
  })
