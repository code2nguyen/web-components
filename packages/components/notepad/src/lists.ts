import { Fragment, type Node as ProseNode, type NodeType } from 'prosemirror-model'
import { Plugin, type Command, type EditorState, type Transaction } from 'prosemirror-state'
import { InputRule } from 'prosemirror-inputrules'
import { MAX_INDENT, schema } from './schema'

/**
 * Nested lists on a page of lines. A bullet or a checklist item holds its level; a numbered line (`1. `) is text, and its
 * level is the white space it starts with, two spaces each on the page (the value aligns every item with the text of the one it is in: see `toMarkdown`).
 */

const NUMBERED = /^([ \t]*)\d{1,9}[.)](?:\s|$)/

/** The width of leading white space, a tab counting for four spaces. */
export const leadWidth = (space: string) => space.replace(/\t/g, '    ').length

/** How far a numbered line is indented, in spaces; `null` for any other text. */
export function numberedWidth(text: string): number | null {
  const match = NUMBERED.exec(text)
  return match ? leadWidth(match[1]) : null
}

const isItem = (node: ProseNode) => node.type === schema.nodes.bullet || node.type === schema.nodes.task

/** Whether text goes on with the item above, as Markdown writes a second line of one: it is indented under it, and no item. */
export const goesOn = (text: string) => /^(?: {2}|\t)[ \t]*\S/.test(text)

/** What ends no list, as Markdown may write it between two items: an empty line, a further line of an item, code or a picture. */
const isBlank = (node: ProseNode) =>
  node.type === schema.nodes.code_block ||
  node.type === schema.nodes.image ||
  (node.type === schema.nodes.line && (!node.textContent.trim() || (goesOn(node.textContent) && numberedWidth(node.textContent) === null)))

/** The level of the item code is in, plus one; 0 for code in none, and for any other block. */
const codeLevel = (node: ProseNode): number => (node.type === schema.nodes.code_block ? (node.attrs.indent as number) : 0)

/** How far a block is indented, two spaces a level; `null` outside a list, `undefined` for an empty line. */
const widthOf = (node: ProseNode): number | null | undefined => {
  if (isBlank(node)) return undefined
  if (isItem(node)) return (node.attrs.indent as number) * 2
  return node.type === schema.nodes.line ? numberedWidth(node.textContent) : null
}

/** The level of a list line, numbered or not; -1 for any other. */
export const levelOf = (node: ProseNode): number => {
  const width = widthOf(node)
  return width == null ? -1 : Math.min(MAX_INDENT, Math.floor(width / 2))
}

/**
 * The level of each line from how far it is indented (`null` outside a list, `undefined` for an empty line, which ends none): one deeper than the closest line above
 * that is less indented, so lists indented by two spaces, four or a tab read alike, and items whose parent is gone move
 * out together.
 */
export function listLevels(widths: readonly (number | null | undefined)[]): number[] {
  let open: number[] = []
  return widths.map((width) => {
    if (width == null) {
      if (width === null) open = []
      return 0
    }
    while (open.length && open[open.length - 1] > width) open.pop()
    if (open[open.length - 1] !== width) open.push(width)
    return Math.min(open.length - 1, MAX_INDENT)
  })
}

/** The level of each block of a page as its value reads. */
export function pageLevels(doc: ProseNode): number[] {
  const widths: (number | null | undefined)[] = []
  doc.forEach((node) => {
    const width = widthOf(node)
    // White space half deleted before a number is still at its level.
    widths.push(width && width + (width % 2))
  })
  return listLevels(widths)
}

/** Set on a transaction that moves numbered lines: their level is text, which `sameBlocks` does not read. */
const MOVED = 'c2-list-moved'

/** Whether two pages have the same blocks at the same levels, whatever is written in them. */
const sameBlocks = (a: ProseNode, b: ProseNode) =>
  a.childCount === b.childCount && a.children.every((node, index) => node.type === b.child(index).type && node.attrs.indent === b.child(index).attrs.indent)

/**
 * Keeps every item at a level the value reads back, at most one under the line above it, when lines come, go or move.
 * Typing changes no level: a number half retyped (`. Pack`) would let go of the items under it for good.
 */
export const listNesting = () =>
  new Plugin({
    appendTransaction: (transactions, old, state) => {
      if (!transactions.some((tr) => tr.docChanged)) return null
      return sameBlocks(old.doc, state.doc) && !transactions.some((tr) => tr.getMeta(MOVED)) ? null : settledLevels(state)
    },
  })

/** The change that draws every item at the level the value gives it, if any is not: once writing is over, too. */
export function settledLevels(state: EditorState): Transaction | null {
  const levels = pageLevels(state.doc)
  const tr = state.tr
  // How deep code may be: in the item above it.
  let depth = 0
  state.doc.forEach((node, pos, index) => {
    if (levelOf(node) >= 0) depth = levels[index] + 1
    else if (!isBlank(node)) depth = 0
    if (codeLevel(node) > depth) tr.setNodeAttribute(tr.mapping.map(pos), 'indent', depth)
    const level = levels[index]
    if (isItem(node)) {
      if (node.attrs.indent !== level) tr.setNodeMarkup(tr.mapping.map(pos), undefined, { ...node.attrs, indent: level })
    } else if (level >= 0 && levelOf(node) >= 0 && (widthOf(node) ?? 0) > level * 2) {
      // A numbered line moves out with its white space, or what is nested in it would read as beside it.
      let next = index + 1
      while (next < state.doc.childCount && isBlank(state.doc.child(next))) next++
      if ((levels[next] ?? 0) > level) align(tr, tr.mapping.map(pos), node, level)
    }
  })
  return tr.docChanged ? tr : null
}

/** Writes the level of a numbered line at `at`, as the white space it starts with. */
function align(tr: Transaction, at: number, node: ProseNode, level: number) {
  const space = /^[ \t]*/.exec(node.textContent)![0].length
  if (space) tr.delete(at + 1, at + 1 + space)
  if (level) tr.insert(at + 1, schema.text('  '.repeat(level)))
}

/**
 * Moves the selected list lines one level in or out, with the lines nested under them. False outside a list, and when
 * there is nothing to move out, so Shift+Tab then leaves the notepad.
 */
export function indentItems(delta: 1 | -1): Command {
  return (state, dispatch) => {
    const { doc, selection } = state
    // As the value reads it, not from the white space alone: `  1. a` with nothing above it is at the first level.
    const read = pageLevels(doc)
    const levelAt = (index: number) => (levelOf(doc.child(index)) < 0 ? -1 : read[index])
    const first = selection.$from.index(0)
    // Selected as a whole (the page, an image), or up to the start of a line, a selection ends before the block its end points at.
    let last = Math.max(first, selection.$to.index(0) - (selection.$to.depth && (selection.empty || selection.$to.parentOffset) ? 0 : 1))
    if (!Array.from({ length: last - first + 1 }, (_, index) => levelAt(first + index)).some((level) => level >= 0)) return false
    // Ending in the code of an item, a selection ends in that item.
    let selected = last
    while (selected > first && levelAt(selected) < 0 && isBlank(doc.child(selected))) selected--
    const base = levelAt(selected)
    for (let next = last + 1; base >= 0 && next < doc.childCount; next++) {
      const node = doc.child(next)
      if (levelAt(next) > base || codeLevel(node) > base) last = next
      else if (!isBlank(node)) break
    }
    const tr = state.tr
    let moved = false
    /** The level of an item that could not move in. */
    let stuck: number | null = null
    let before = first - 1
    while (before >= 0 && isBlank(doc.child(before))) before--
    /** The items passed, the closest first, with their old and new levels: code goes with the one it is in. */
    const passed: { level: number; next: number }[] = []
    /** The numbered lines written at their new level. */
    const aligned = new Set<number>()
    let above = before >= 0 ? levelAt(before) : -1
    doc.forEach((node, pos, index) => {
      if (index < first || index > last) return
      const level = levelAt(index)
      if (level < 0) {
        if (!isBlank(node)) above = -1
        const code = codeLevel(node)
        const owner = code ? passed.find((item) => item.level < code) : undefined
        if (owner && owner.next !== owner.level) tr.setNodeAttribute(tr.mapping.map(pos), 'indent', code + owner.next - owner.level)
        return
      }
      // The items under the last selected one follow it: when it stays, so do they.
      let by = index <= selected || moved ? delta : 0
      if (stuck !== null && level < stuck) stuck = null
      if (by > 0 && (stuck !== null || level >= Math.min(MAX_INDENT, above + 1))) {
        // One that cannot go deeper keeps its siblings beside it; the first of a list has none to hold back.
        if (above >= 0) stuck ??= level
        by = 0
      }
      const next = Math.max(delta > 0 ? level : 0, Math.min(level + by, MAX_INDENT, above + 1))
      above = next
      passed.unshift({ level, next })
      if (index === selected) moved = next !== level
      // Moved out, a numbered line has no white space of its own left.
      // And an item whose parent stopped being one is still drawn where it was.
      if (next === level && (isItem(node) ? node.attrs.indent === next : delta > 0 || widthOf(node) === next * 2)) return
      const at = tr.mapping.map(pos)
      if (isItem(node)) {
        tr.setNodeMarkup(at, undefined, { ...node.attrs, indent: next })
        return
      }
      align(tr, at, node, next)
      aligned.add(index)
    })
    if (tr.docChanged) {
      // The numbered lines around them at the white space of their level, which the moved ones are measured against.
      let start = first
      while (start > 0 && (levelAt(start - 1) >= 0 || isBlank(doc.child(start - 1)))) start--
      let end = last
      while (end + 1 < doc.childCount && (levelAt(end + 1) >= 0 || isBlank(doc.child(end + 1)))) end++
      doc.forEach((node, pos, index) => {
        if (index < start || index > end || aligned.has(index)) return
        if (levelAt(index) >= 0 && !isItem(node) && widthOf(node) !== levelAt(index) * 2) align(tr, tr.mapping.map(pos), node, levelAt(index))
      })
    }
    if (!tr.docChanged) return delta > 0
    dispatch?.(tr.setMeta(MOVED, true).scrollIntoView())
    return true
  }
}

/** Lines with their list items moved by some levels, the numbered ones by the white space they start with. */
export function shiftItems(content: Fragment, by: number): Fragment {
  if (!by) return content
  const nodes: ProseNode[] = []
  content.forEach((node) => {
    const level = levelOf(node)
    const code = codeLevel(node)
    if (code) nodes.push(node.type.create({ ...node.attrs, indent: Math.max(0, Math.min(MAX_INDENT + 1, code + by)) }, node.content))
    else if (level < 0) nodes.push(node)
    else if (isItem(node)) nodes.push(node.type.create({ ...node.attrs, indent: Math.max(0, Math.min(MAX_INDENT, level + by)) }, node.content, node.marks))
    else {
      const space = /^[ \t]*/.exec(node.textContent)![0].length
      const lead = '  '.repeat(Math.max(0, Math.min(MAX_INDENT, level + by)))
      const text = node.content.cut(space)
      nodes.push(node.copy(lead ? Fragment.from(schema.text(lead)).append(text) : text))
    }
  })
  return Fragment.fromArray(nodes)
}

/** Copied lines without the levels all their list items share: the items they were nested under are not copied. */
export function outdented(content: Fragment): Fragment {
  let least = MAX_INDENT
  content.forEach((node) => {
    const level = levelOf(node)
    if (level >= 0) least = Math.min(least, level)
  })
  return shiftItems(content, -least)
}

/** The level of the item the selection starts in, 0 elsewhere. */
export const currentIndent = (state: EditorState): number => Math.max(0, levelOf(state.selection.$from.parent))

/** Turns the line into a list item when its marker is typed; one already in a list keeps its level. */
export const itemInputRule = (pattern: RegExp, type: NodeType, attrs?: (match: RegExpMatchArray) => Record<string, unknown>) =>
  new InputRule(pattern, (state, match, start, end) => {
    const indent = (state.doc.resolve(start).parent.attrs.indent as number | undefined) ?? 0
    return state.tr.delete(start, end).setBlockType(start, start, type, { ...attrs?.(match), indent })
  })
