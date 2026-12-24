import { LitElement, html, nothing, render, unsafeCSS, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { styleMap } from 'lit/directives/style-map.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { composedSelectionRanges, disabledByAncestor, SlotPresenceController } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import { Fragment, Slice, type Mark, type MarkType, type Node as ProseNode } from 'prosemirror-model'
import { EditorState, NodeSelection, Plugin, TextSelection, type Command, type Transaction } from 'prosemirror-state'
import { Decoration, DecorationSet, EditorView, type NodeView } from 'prosemirror-view'
import { keymap } from 'prosemirror-keymap'
import { newlineInCode, baseKeymap, chainCommands, setBlockType, splitBlockAs, toggleMark } from 'prosemirror-commands'
import { closeHistory, history, redo, undo } from 'prosemirror-history'
import { InputRule, inputRules, textblockTypeInputRule, undoInputRule } from 'prosemirror-inputrules'
import { fromMarkdown, toMarkdown } from './markdown'
import { HIGHLIGHTS, INKS, MARK_NAMES, colorIndex, emptyFormat, formatOf, schema, type NotepadColor, type NotepadFormat, type NotepadMark } from './schema'
import { NOTEPAD_FONT_FAMILY, loadNotepadFont } from './font'
import { imageFiles, readPastedHtml, type ImageResolver, type ImageUploader } from '@c2n/core/image-helper.js'
import { adoptPastedImages, copySelectedImage, ImageView, insertImages, resizeSelectedImage, savedImages, type ImageHost } from './images'
import { showsNothing, textToPrefer, withoutPasteContext } from '@c2n/core/paste-helper.js'
import { clipboardParser, clipboardSerializer, linesFromText, literalLines } from './paste'
import { currentIndent, indentItems, itemInputRule, levelOf, listNesting, numberedWidth, outdented, settledLevels, shiftItems } from './lists'
import { backIntoCode, codeLines, exitCode, hasCaretLine, indentCode, joinCode, leaveCode, leaveForward, openCode, unwrapCode, valueLines } from './code'
import { hashtags, linkAtCaret, links } from './links'
import { notepadMessages } from './messages'
import styles from './notepad.scss?inline'

export { fromMarkdown, toMarkdown } from './markdown'
export { INKS, HIGHLIGHTS, MARK_NAMES, colorIndex } from './schema'
export type { NotepadColor, NotepadFormat, NotepadHighlight, NotepadInk, NotepadMark } from './schema'
export { NOTEPAD_FONT_FAMILY, loadNotepadFont } from './font'

/** Detail of `check-change`. */
export interface NotepadCheckChangeEventDetail {
  /** Zero-based line number of the checklist item in the value. */
  line: number
  checked: boolean
  /** The item's plain text. */
  text: string
}

/** Detail of `page-tear`. */
export interface NotepadPageTearEventDetail {
  /** The torn page, in the notepad Markdown dialect. */
  value: string
  /** Number of the page that was torn off, starting at 1. */
  page: number
}

/** Kind of pad: each one is a preset of the binding, corners, shadow, spacing and paper colour variables. */
export type NotepadPad = 'notebook' | 'legal' | 'sticky' | 'index-card' | 'memo'
/** Ruling of the page. */
export type NotepadPaper = 'lined' | 'grid' | 'dot' | 'blank'
/** Colour of the page; `default` is `--c2-notepad__sheet--background`. */
export type NotepadPaperColor = 'default' | 'yellow' | 'pink' | 'orange' | 'green' | 'blue' | 'violet' | 'red' | 'teal' | 'mint' | 'lavender' | 'night'
/** Side of the "Paper" and "Tear off" buttons the `actions` slot sits on. */
export type NotepadActionsPlacement = 'start' | 'end'
export const PADS: readonly NotepadPad[] = ['notebook', 'legal', 'sticky', 'index-card', 'memo']
const MEMO_ICONS = ['📄', '📋', '💡', '✅', '⭐', '❤️', '🎯', '📌', '🚀', '🔥', '💻', '📅', '⚠️', '📝', '📚', '🔖', '💬', '']
export const PAPERS: readonly NotepadPaper[] = ['lined', 'grid', 'dot', 'blank']
const defaultPaperForPad = (pad: NotepadPad): NotepadPaper => (pad === 'memo' ? 'blank' : 'lined')
export const PAPER_COLORS: readonly NotepadPaperColor[] = [
  'default',
  'yellow',
  'pink',
  'orange',
  'green',
  'blue',
  'violet',
  'red',
  'teal',
  'mint',
  'lavender',
  'night',
]

/** Detail of `paper-change`. */
export interface NotepadPaperChangeEventDetail {
  pad: NotepadPad
  paper: NotepadPaper
  paperColor: NotepadPaperColor
  /** Present while the chosen pad is a memo. */
  paperIcon?: string
}

export interface NotepadLinkOpenEventDetail {
  /** The address about to open, as the browser reads it (`www.example.com` is `https://www.example.com/`). */
  href: string
}

/** Events fired by {@link Notepad}, keyed for `addEventListener`. */
export interface NotepadEventMap {
  input: Event
  change: Event
  'format-change': CustomEvent<NotepadFormat>
  'check-change': CustomEvent<NotepadCheckChangeEventDetail>
  'page-tear': CustomEvent<NotepadPageTearEventDetail>
  'paper-change': CustomEvent<NotepadPaperChangeEventDetail>
  'image-error': CustomEvent<{ error: unknown }>
  'link-open': CustomEvent<NotepadLinkOpenEventDetail>
}

export interface Notepad {
  addEventListener: TypedAddEventListener<Notepad, NotepadEventMap>
  removeEventListener: TypedRemoveEventListener<Notepad, NotepadEventMap>
}

/**
 * The lists used while `inks` / `highlights` are unset, in the order a page stores them (`data-ink="3"` is red): the
 * documented `--c2-notepad__ink-*` and `--c2-notepad__highlight-*` variables. Spread them to extend the defaults. The
 * names here are the English ones; while the list is unset the toolbar names these colours in the notepad's language.
 */
export const DEFAULT_INKS: readonly NotepadColor[] = [
  { name: 'Blue ink', value: 'var(--c2-notepad__ink-blue--color, #2848b8)' },
  { name: 'Black ink', value: 'var(--c2-notepad__ink-black--color, #18181b)' },
  { name: 'Red ink', value: 'var(--c2-notepad__ink-red--color, #b8232b)' },
  { name: 'Green ink', value: 'var(--c2-notepad__ink-green--color, #22743a)' },
]
export const DEFAULT_HIGHLIGHTS: readonly NotepadColor[] = [
  { name: 'Yellow highlighter', value: 'var(--c2-notepad__highlight-yellow--background, rgba(255, 214, 64, 0.55))' },
  { name: 'Green highlighter', value: 'var(--c2-notepad__highlight-green--background, rgba(110, 220, 120, 0.4))' },
  { name: 'Pink highlighter', value: 'var(--c2-notepad__highlight-pink--background, rgba(255, 120, 170, 0.38))' },
]
/** Position of the default black ink, which on night paper becomes the paper's own ink rather than a lifted grey. */
const DEFAULT_BLACK_INK = 2
/** Messages naming the default inks and highlighters, in the order of `DEFAULT_INKS` / `DEFAULT_HIGHLIGHTS`. */
const DEFAULT_INK_NAMES = ['inkBlue', 'inkBlack', 'inkRed', 'inkGreen'] as const
const DEFAULT_HIGHLIGHT_NAMES = ['highlightYellow', 'highlightGreen', 'highlightPink'] as const

/** A colour of a list as the toolbar uses it: a value, and the name its swatch is announced and titled with. */
interface NamedColor {
  name: string
  value: string
}

const isColor = (entry: unknown): entry is NotepadColor =>
  (typeof entry === 'string' && entry.trim() !== '') ||
  (typeof entry === 'object' && entry !== null && typeof (entry as { value?: unknown }).value === 'string')

/**
 * A usable list, or the defaults: a malformed attribute must not leave the writer without colours. The defaults take
 * `defaultNames`, in the notepad's language; an entry with no name is called by its kind and position (`Ink 2`), so a
 * swatch always has an accessible name.
 */
const colorList = (
  value: unknown,
  defaults: readonly NotepadColor[],
  defaultNames: readonly string[],
  unnamed: (position: number) => string,
): readonly NamedColor[] => {
  const custom = Array.isArray(value) && value.some(isColor)
  const list = custom ? (value as unknown[]) : defaults
  return list.filter(isColor).map((entry, position) => {
    const name = (custom ? undefined : defaultNames[position]) || (typeof entry === 'string' ? '' : entry.name?.trim()) || unnamed(position + 1)
    return { name, value: typeof entry === 'string' ? entry : entry.value }
  })
}

/** Messages naming the pads, rulings and paper colours of the picker. */
const PAD_LABELS = { memo: 'padMemo', notebook: 'padNotebook', legal: 'padLegal', sticky: 'padSticky', 'index-card': 'padIndexCard' } as const satisfies Record<
  NotepadPad,
  string
>
/** Name of the `default` paper colour, which is the pad's own colour. */
const PAD_COLOR_LABELS = {
  memo: 'colorNotebook',
  notebook: 'colorNotebook',
  legal: 'colorLegal',
  sticky: 'colorSticky',
  'index-card': 'colorIndexCard',
} as const satisfies Record<NotepadPad, string>
const PAPER_LABELS = { lined: 'paperLined', grid: 'paperGrid', dot: 'paperDot', blank: 'paperBlank' } as const satisfies Record<NotepadPaper, string>
const PAPER_COLOR_LABELS = {
  yellow: 'colorYellow',
  pink: 'colorPink',
  orange: 'colorOrange',
  green: 'colorGreen',
  blue: 'colorBlue',
  violet: 'colorViolet',
  red: 'colorRed',
  teal: 'colorTeal',
  mint: 'colorMint',
  lavender: 'colorLavender',
  night: 'colorNight',
} as const satisfies Record<Exclude<NotepadPaperColor, 'default'>, string>
/** Range of the random tilt of a sticky note, in degrees either way. */
const STICKY_TILT_MIN = 1
const STICKY_TILT_MAX = 4
const HOVER_OPEN_DELAY = 150
const HOVER_CLOSE_DELAY = 250

const BOX = html`<svg viewBox="0 0 22 22" aria-hidden="true">
  <path
    d="M3.5 4.2c4.6-.6 10-.5 15 .2.6 4.5.5 9.6-.2 14.2-4.8.5-9.9.6-14.6.1-.6-4.7-.6-9.7-.2-14.5z"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
  />
  <path class="tick" d="M5.5 11.5l4 4.2L19 3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
</svg>`

const textLength = (doc: ProseNode) => doc.textContent.replace(/\n/g, '').length

/** Whether a page ends with an image or a code block, which then has an empty line after it, where the caret can go. */
const needsCaretLine = (doc: ProseNode) => doc.lastChild?.type === schema.nodes.image || doc.lastChild?.type === schema.nodes.code_block

function withCaretLine(doc: ProseNode): ProseNode {
  // An empty line the value ends with after code is its own: one more, for the caret, keeps it when the page is saved.
  return hasCaretLine(doc) || needsCaretLine(doc) ? doc.copy(doc.content.append(Fragment.from(schema.nodes.line.create()))) : doc
}

/** A pasted slice whose code stays a block: only words copied from a line of code in a notepad join the line they go in. */
function closeCode(slice: Slice, fromEditor: boolean): Slice {
  const stays = (node: ProseNode | null) =>
    node?.type === schema.nodes.code_block && (!fromEditor || slice.content.childCount > 1 || node.textContent.includes('\n'))
  const { content, openStart, openEnd } = slice
  return new Slice(content, stays(content.firstChild) ? 0 : openStart, stays(content.lastChild) ? 0 : openEnd)
}

/** Inserts lines in place of the selection, at the level of its item: in place of its line when that is empty, else before, after or between its two halves. */
function insertBetween(tr: Transaction, content: Fragment): Transaction {
  // An image is selected: they take its place.
  if (tr.selection instanceof NodeSelection) {
    const { from, to } = tr.selection
    tr.replaceWith(from, to, content)
    return tr.setSelection(TextSelection.near(tr.doc.resolve(from + content.size), -1))
  }
  const { $from } = tr.deleteSelection().selection
  const blocks = shiftItems(content, Math.max(0, levelOf($from.parent)))
  const { size } = $from.parent.content
  let at = $from.before()
  if (!size) tr.replaceWith(at, $from.after(), blocks)
  else {
    if ($from.parentOffset > 0 && $from.parentOffset < size) {
      // As Enter leaves them: text after a title is a line, and what is split from a ticked item is not ticked.
      const { type, attrs } = $from.parent
      tr.split($from.pos, 1, [
        type === schema.nodes.heading ? { type: schema.nodes.line } : { type, attrs: { ...attrs, ...('checked' in attrs ? { checked: false } : {}) } },
      ])
    }
    if ($from.parentOffset) at = tr.doc.resolve($from.pos).after()
    tr.insert(at, blocks)
  }
  return tr.setSelection(TextSelection.near(tr.doc.resolve(at + blocks.size), -1))
}

/** Wraps `inner` in the mark when the typed delimiter closes it: `**bold**`, `*italic*`, `~~strike~~`, `==hi==`. */
function markRule(pattern: RegExp, open: number, mark: () => Mark, enabled: () => boolean): InputRule {
  return new InputRule(pattern, (state, match, start, end) => {
    if (!enabled()) return null
    const [whole, lead = '', inner] = match
    const from = start + lead.length
    const innerFrom = from + open
    const innerTo = innerFrom + inner.length
    if (innerTo > end) return null
    const tr = state.tr
    // The last delimiter character is the one being typed and is not in the document yet.
    tr.delete(innerTo, Math.min(end, from + whole.length - lead.length - 1))
    tr.delete(from, innerFrom)
    const created = mark()
    tr.addMark(from, from + inner.length, created)
    tr.removeStoredMark(created.type)
    return tr
  })
}

class TaskView implements NodeView {
  readonly dom: HTMLElement
  readonly contentDOM: HTMLElement
  private readonly box: HTMLElement
  private node: ProseNode

  /** `label` names the checkbox in the notepad's language; the notepad renames every box when the language changes. */
  constructor(node: ProseNode, getPos: () => number | undefined, toggle: (pos: number) => void, label: string) {
    this.node = node
    this.dom = document.createElement('div')
    this.dom.className = 'task'
    this.box = document.createElement('span')
    this.box.className = 'box'
    this.box.contentEditable = 'false'
    this.box.setAttribute('role', 'checkbox')
    this.box.setAttribute('aria-label', label)
    // The SVG is a static Lit template, rendered by Lit rather than an HTML string sink (Trusted Types).
    render(BOX, this.box)
    this.box.addEventListener('mousedown', (event) => event.preventDefault())
    this.box.addEventListener('click', (event) => {
      event.preventDefault()
      const pos = getPos()
      if (pos !== undefined) toggle(pos)
    })
    this.contentDOM = document.createElement('span')
    this.contentDOM.className = 'task-text'
    this.dom.append(this.box, this.contentDOM)
    this.sync()
  }

  update(node: ProseNode) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.sync()
    return true
  }

  private sync() {
    const checked = String(this.node.attrs.checked)
    this.dom.dataset.checked = checked
    this.box.setAttribute('aria-checked', checked)
    const indent = this.node.attrs.indent as number
    if (indent) this.dom.dataset.indent = String(indent)
    else delete this.dom.dataset.indent
  }

  stopEvent(event: Event) {
    return this.box.contains(event.target as Node)
  }

  ignoreMutation(mutation: MutationRecord | { type: 'selection'; target: Node }) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target)
  }
}

/**
 * A rich-text notepad that reads as a sheet of paper: handwriting on ruled lines, a margin, a spiral binding and
 * paper grain. Selecting text opens a formatting toolbar drawn as a strip of washi tape (bold, italic, underline,
 * strikethrough, and one button each for the four inks and the three highlighters). Lines written as `[ ] ` become checklist items, and a tearable pad
 * can have its page torn off. The value is plain, line-based Markdown, and the element is a form control.
 *
 * The paper is presentation, so it is set entirely through CSS variables: set `--c2-notepad__grid--color` for graph
 * paper, `--c2-notepad__dot--color` (with `--c2-notepad__rule--color: transparent`) for a dot grid, and swap
 * `--c2-notepad__spiral--display` / `--c2-notepad__glue--display` for a glued legal pad. `pad` picks a ready-made
 * preset of those variables (notebook, legal pad, sticky note, index card, memo); a variable set on the element
 * still wins over the preset.
 *
 * Bullets and checklist items nest: Tab moves the item, with those under it, one level in and Shift+Tab one out, up to
 * four levels. Escape, then Tab, leaves the notepad.
 *
 * Three backticks (a language may follow) and Enter start a code block, where Enter and Tab write line breaks and spaces;
 * Enter on an empty last line, or Ctrl/⌘+Enter, goes on after it. Its text has no formatting, links or syntax colours.
 *
 * Pasted text is read as the format it is written in: HTML source, CSV and cells (a list, an item per row) or Markdown. Pasted
 * without formatting (Ctrl/⌘+Shift+V) it stays as written. Copied lines are Markdown, and HTML with real lists.
 *
 * An image pasted (a screenshot, a copied image) or dropped (a file) goes between the lines, written `![alt](src)` on
 * a line of its own, or `![alt|320](src)` once resized, and its height is rounded up to whole rules so the writing
 * after it stays on the lines. `imageUpload` saves the file and gives the `src` to store, so an application can keep
 * the image out of the text, and `imageResolver` turns that `src` back into a URL to draw; without them the image is
 * stored in the page as a data URL. `no-images` turns images off. Clicking an image selects it and shows a handle on
 * its edge: drag it to resize the image (double-click it for the natural size), or use Alt+ArrowLeft and
 * Alt+ArrowRight. Copying a selected image puts the image itself on the clipboard.
 *
 * A web address written on the page (`https://…`, `http://…` or `www.…`) is drawn as a link. On an editable memo, a
 * plain click places the caret; Ctrl/Cmd-click or middle-click opens the address. On other pads and read-only pages,
 * a click opens it. Alt+Enter with the caret in a link also opens it in a new tab. The address stays plain text in the
 * value. `link-open` fires first; cancel it to open the address your own way.
 *
 * The handwriting face is Patrick Hand (SIL Open Font License 1.1), bundled and registered with `document.fonts`
 * only when the writing surface uses it.
 *
 * @tag c2-notepad
 * @slot header - Printed heading at the top of the sheet: a title, a date, or the note's tags as a `c2-chip-group` of `c2-chip`s.
 * @slot margin - Content placed in the left margin column, such as a badge or a doodle.
 * @slot toolbar - Extra buttons appended to the selection toolbar.
 * @slot actions - Buttons at the top of the sheet, in the row of the "Paper" and "Tear off" buttons, e.g. a delete or a share button for the note. `actions-placement` puts them before (default) or after those buttons. A slotted `c2-icon-button` is shrunk to the height of that row.
 * @event {Event} input - Fired on each edit, after `value` is updated.
 * @event {Event} change - Fired when the notepad loses focus after its value changed, and after a page is torn off.
 * @event {CustomEvent<NotepadFormat>} format-change - Fired when the formatting at the selection changes. Does not bubble.
 * @event {CustomEvent<NotepadCheckChangeEventDetail>} check-change - Fired when a checklist item is ticked or unticked. Does not bubble.
 * @event {CustomEvent<NotepadPageTearEventDetail>} page-tear - Fired before a page is torn off; cancel it to keep the page. Does not bubble.
 * @event {CustomEvent<NotepadPaperChangeEventDetail>} paper-change - Fired when the writer picks another pad, ruling, memo icon or paper colour in the paper picker. Does not bubble.
 * @event {CustomEvent<{ error: unknown }>} image-error - A pasted or dropped image could not be saved: `imageUpload` rejected. Its image is removed, but a pasted web image keeps its address. Does not bubble.
 * @event {CustomEvent<NotepadLinkOpenEventDetail>} link-open - Fired before a web address written on the page opens in a new tab; cancel it to keep the tab closed and open `detail.href` yourself. Does not bubble.
 * @csspart sheet - The paper sheet.
 * @csspart writing - The editable writing surface.
 * @csspart toolbar - The selection formatting toolbar.
 * @csspart separator - The line between the emphasis buttons and the colour buttons of the toolbar. Hide it with `::part(separator) { display: none }`.
 * @csspart color-caret - The caret beside the swatch of the ink and highlighter buttons of the toolbar. Hide it with `::part(color-caret) { display: none }`: the swatch is then centred in the button, which keeps its minimum width.
 * @csspart tear-button - The "Tear off" button of a tearable pad.
 * @csspart paper-button - The "Paper" button that opens the paper picker.
 * @csspart paper-menu - The paper picker: pads, rulings and paper colours.
 * @csspart actions - Wrapper of the `actions` slot; assigned buttons keep their own styles.
 *
 * @cssproperty {color} [--c2-notepad__sheet--background=light-dark(#fdfcf7, #222227)] - Paper colour.
 * @cssproperty {border-radius} [--c2-notepad__sheet--border-radius=3px]
 * @cssproperty {box-shadow} [--c2-notepad__sheet--box-shadow=0 1px 2px rgba(24, 24, 27, 0.12), 0 10px 24px rgba(24, 24, 27, 0.1)]
 * @cssproperty {box-shadow} [--c2-notepad__sheet__focus--box-shadow=0 1px 2px rgba(24, 24, 27, 0.14), 0 16px 32px rgba(24, 24, 27, 0.16)] - The sheet lifts while it has focus.
 * @cssproperty {pixel} [--c2-notepad__sheet--min-height=224px]
 * @cssproperty {length} [--c2-notepad__sheet--max-height=none] - Past this height the page scrolls; the rules scroll with it.
 * @cssproperty {number} [--c2-notepad__texture--opacity=0.5] - Strength of the paper grain; 0 turns it off.
 * @cssproperty {pixel} [--c2-notepad__rule--spacing=28px] - Distance between ruled lines, which is also the line height (college ruled).
 * @cssproperty {color} [--c2-notepad__rule--color=light-dark(#c3d3ea, #414656)] - Horizontal rules; transparent for blank or dot paper.
 * @cssproperty {color} [--c2-notepad__grid--color=transparent] - Vertical rules; set it for graph paper.
 * @cssproperty {color} [--c2-notepad__dot--color=transparent] - Dot grid; set it for dotted paper.
 * @cssproperty {pixel} [--c2-notepad__margin--inset=56px] - Distance of the margin line from the left edge.
 * @cssproperty {color} [--c2-notepad__margin--color=light-dark(#eba6a6, #664045)] - Margin line; transparent to remove it.
 * @cssproperty {pixel} [--c2-notepad__margin--gap=0px] - Distance of a second margin line inside the first, as on a legal pad; 0 draws one line.
 * @cssproperty {color} [--c2-notepad__headline--color=transparent] - Rule under the top of the sheet, as on an index card.
 * @cssproperty {color} [--c2-notepad__writing--color=light-dark(#1e2a4a, #f4f4f5)] - Default ink.
 * @cssproperty {font-family} [--c2-notepad__writing--font-family='C2 Notepad Hand', 'Patrick Hand', 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive]
 * @cssproperty {font-size} [--c2-notepad__writing--font-size=18px]
 * @cssproperty {color} [--c2-notepad__placeholder--color=#8a909b] - Placeholder, written in faint pencil.
 * @cssproperty {color} [--c2-notepad__selection--background=rgba(255, 214, 64, 0.45)] - Selected text.
 * @cssproperty {color} [--c2-notepad__header--color=light-dark(#7a8494, #bbbcc6)]
 * @cssproperty {font-size} [--c2-notepad__header--font-size=12px]
 * @cssproperty {display} [--c2-notepad__spiral--display=block] - Spiral binding; none to remove it.
 * @cssproperty {color} [--c2-notepad__spiral--color=#9aa0a8] - Colour of the spiral binding's flat coils.
 * @cssproperty {display} [--c2-notepad__glue--display=none] - Glued top binding of a legal pad; block to show it.
 * @cssproperty {color} [--c2-notepad__glue--background=#3f444b]
 * @cssproperty {angle} [--c2-notepad__sheet--rotate=0deg] - Tilt of the sheet. A sticky note leans by a random angle (1°–4° either way, picked again each time the pad becomes a sticky note) unless this is set; 0deg keeps it straight.
 * @cssproperty {pixel} [--c2-notepad__top--padding-top=20px] - Space above the header row, which clears the spiral binding.
 * @cssproperty {pixel} [--c2-notepad__pad--padding-top=12px] - Space above the sheet, where the spiral's coils stand. The legal pad, the sticky note and the index card, which have no spiral, set it to 0, so their sheet starts at the top of the element; set it to 0 too when you hide the spiral of a notebook.
 * @cssproperty {pixel} [--c2-notepad__pad--padding-bottom=0px] - Space under the sheet. A `tearable` pad sets it to 8px, where the sheets underneath show; set it to 0 with `--c2-notepad__stack--display: none`.
 * @cssproperty {display} [--c2-notepad__stack--display=block] - Sheets drawn under the page of a `tearable` pad; none to show the page alone.
 * @cssproperty {opacity} [--c2-notepad__controls--opacity=1] - Opacity of the "Paper" button, the "Tear off" button and the `actions` slot while the notepad is neither hovered nor focused. Set it to 0 to show them only on the note being pointed at or written in (on a touch screen, once the writer taps into it), and while the paper picker is open. With `floating-controls`, the controls are hidden at rest whatever its value.
 * @cssproperty {background} [--c2-notepad__controls--background] - Background of the controls with `floating-controls`. Unset, it is the paper the writer picked, so they cover the end of the header cleanly on every paper.
 * @cssproperty {color} [--c2-notepad__link--color=oklch(from currentColor clamp(0.45, l, 0.9) 0.13 255)] - Colour of a web address written on the page. Blue adapts to the surrounding ink.
 * @cssproperty {text-decoration} [--c2-notepad__link--text-decoration=underline dotted] - Text decoration for web addresses on every pad.
 * @cssproperty {color} [--c2-notepad__hashtag--color] - Inline hashtag ink. By default a violet shade following the surrounding ink.
 * @cssproperty {color} [--c2-notepad__hashtag--background] - Inline hashtag background. Defaults to a tint of the hashtag ink.
 * @cssproperty {color} [--c2-notepad__ink-blue--color=#2848b8]
 * @cssproperty {color} [--c2-notepad__ink-black--color=#18181b]
 * @cssproperty {color} [--c2-notepad__ink-red--color=#b8232b]
 * @cssproperty {color} [--c2-notepad__ink-green--color=#22743a]
 * @cssproperty {color} [--c2-notepad__highlight-yellow--background=rgba(255, 214, 64, 0.55)]
 * @cssproperty {color} [--c2-notepad__highlight-green--background=rgba(110, 220, 120, 0.4)]
 * @cssproperty {color} [--c2-notepad__highlight-pink--background=rgba(255, 120, 170, 0.38)]
 * @cssproperty {color} [--c2-notepad__code-block--background=color-mix(in srgb, currentColor 8%, transparent)] - Behind a code block; the rules show through a translucent one.
 * @cssproperty {border-radius} [--c2-notepad__code-block--border-radius=4px]
 * @cssproperty {font-family} [--c2-notepad__code-block--font-family=ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, monospace]
 * @cssproperty {length} [--c2-notepad__code-block--font-size=0.8em] - Font size of a code block.
 * @cssproperty {length} [--c2-notepad__item--indent=1.25em] - Indentation of one level of a nested bullet, checklist item or code block. A numbered line is indented by the spaces it starts with.
 * @cssproperty {number} [--c2-notepad__task__checked--opacity=0.55] - Opacity of a ticked checklist item.
 * @cssproperty {border-radius} [--c2-notepad__image--border-radius=2px]
 * @cssproperty {outline} [--c2-notepad__image__selected--outline=2px solid rgba(2, 101, 220, 0.7)] - Around a selected image.
 * @cssproperty {color} [--c2-notepad__image-handle--background=rgb(2, 101, 220)] - The resize handle of a selected image.
 * @cssproperty {display} [--c2-notepad__image-handle--display=block] - `none` removes the resize handle of a selected image: the bar and its drag area. The image is still resized from the keyboard.
 * @cssproperty {display} [--c2-notepad__paper-menu-arrow--display=block] - `none` removes the arrow of the paper picker that points at the "Paper" button.
 * @cssproperty {color} [--c2-notepad__image-missing--background=rgba(60, 50, 30, 0.08)] - Placeholder of an image that cannot be drawn on this device.
 * @cssproperty {color} [--c2-notepad__toolbar--background] - The washi tape of the selection toolbar and the paper picker. Unset, it is cut from the page's paper, a shade towards its ink, so it follows the paper colour; set it for one tape on every paper.
 * @cssproperty {color} [--c2-notepad__toolbar--color] - Text and icons on the tape. Unset, the page's ink.
 * @cssproperty {color} [--c2-notepad__toolbar__button__active--background=rgba(60, 50, 30, 0.14)]
 * @cssproperty {color} [--c2-notepad__perforation--color=#b9bfc8] - Perforated line of a tearable pad.
 * @cssproperty {color} [--c2-notepad__paper-yellow--background=#fcf0bf] - Sheet colour for `paper-color="yellow"`.
 * @cssproperty {color} [--c2-notepad__paper-yellow--color=#2b2410] - Ink colour for `paper-color="yellow"`.
 * @cssproperty {color} [--c2-notepad__paper-green--background=#e8f3e4] - Sheet colour for `paper-color="green"`.
 * @cssproperty {color} [--c2-notepad__paper-green--color=#1d3324] - Ink colour for `paper-color="green"`.
 * @cssproperty {color} [--c2-notepad__paper-blue--background=#e6eef9] - Sheet colour for `paper-color="blue"`.
 * @cssproperty {color} [--c2-notepad__paper-blue--color=#1c2a4a] - Ink colour for `paper-color="blue"`.
 * @cssproperty {color} [--c2-notepad__paper-pink--background=#fbe6ea] - Sheet colour for `paper-color="pink"`.
 * @cssproperty {color} [--c2-notepad__paper-pink--color=#3d1f2b] - Ink colour for `paper-color="pink"`.
 * @cssproperty {color} [--c2-notepad__paper-orange--background=#fff0df] - Sheet colour for `paper-color="orange"`.
 * @cssproperty {color} [--c2-notepad__paper-orange--color=#482609] - Ink colour for `paper-color="orange"`.
 * @cssproperty {color} [--c2-notepad__paper-violet--background=#eee8ff] - Sheet colour for `paper-color="violet"`.
 * @cssproperty {color} [--c2-notepad__paper-violet--color=#342059] - Ink colour for `paper-color="violet"`.
 * @cssproperty {color} [--c2-notepad__paper-red--background=#ffe6e6] - Sheet colour for `paper-color="red"`.
 * @cssproperty {color} [--c2-notepad__paper-red--color=#4a1919] - Ink colour for `paper-color="red"`.
 * @cssproperty {color} [--c2-notepad__paper-teal--background=#daf6ef] - Sheet colour for `paper-color="teal"`.
 * @cssproperty {color} [--c2-notepad__paper-teal--color=#0b3832] - Ink colour for `paper-color="teal"`.
 * @cssproperty {color} [--c2-notepad__paper-mint--background=#e2fbf2] - Sheet colour for `paper-color="mint"`.
 * @cssproperty {color} [--c2-notepad__paper-mint--color=#133b31] - Ink colour for `paper-color="mint"`.
 * @cssproperty {color} [--c2-notepad__paper-lavender--background=#f4efff] - Sheet colour for `paper-color="lavender"`.
 * @cssproperty {color} [--c2-notepad__paper-lavender--color=#382954] - Ink colour for `paper-color="lavender"`.
 * @cssproperty {color} [--c2-notepad__paper-night--background=#232a33] - Sheet colour for `paper-color="night"`.
 * @cssproperty {color} [--c2-notepad__paper-night--color=#e9e4d4] - Ink colour for `paper-color="night"`.
 * @cssproperty {color} [--c2-notepad__pad-legal--background=light-dark(#fbf1a6, #332a1b)] - Sheet colour of `pad="legal"`.
 * @cssproperty {color} [--c2-notepad__memo--background] - First-line heading background on a memo. Follows the paper colour.
 * @cssproperty {color} [--c2-notepad__memo--color=light-dark(#211d14, #fff)] - Memo heading and control ink.
 * @cssproperty {color} [--c2-notepad__memo--placeholder-color=color-mix(in srgb, currentColor 60%, transparent)] - Ink of the empty memo title.
 * @cssproperty {color} [--c2-notepad__pad-sticky--background=light-dark(#ffe680, #382d1a)] - Sheet colour of `pad="sticky"`.
 * @cssproperty {color} [--c2-notepad__pad-index-card--background=light-dark(#ffffff, #222934)] - Sheet colour of `pad="index-card"`.
 * @cssproperty {color} [--c2-notepad__error--color=#dc2626] - Error note and margin of an invalid notepad.
 * @cssproperty {outline} [--c2-notepad__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {opacity} [--c2-notepad__disabled--opacity=0.38]
 * @cssproperty {time} [--c2-notepad__tear--duration=700ms] - Length of the tear-off animation.
 */
@customElement('c2-notepad')
export class Notepad extends LitElement {
  static formAssociated = true

  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, notepadMessages)
  /** Label and description handed down by an enclosing `c2-form-field`, which then draws the error line. */
  private readonly field = new FieldContextConsumer(this, { kind: 'text' })
  /** The surface attributes ProseMirror last read, so a change made only by an enclosing field still reaches the page. */
  private appliedSurfaceAttributes = ''
  /** Language the checklist boxes, which ProseMirror draws outside Lit, were last named in. */
  private boxLocale = ''

  /** The page, in the notepad Markdown dialect: `# ` headings, `- ` bullets, `- [ ]` checklist items (two more spaces before either nest it), code blocks between ` ``` ` lines, `**bold**`, `*italic*`, `~~strike~~`, `==highlight==`, `<u>`, `<span data-ink>` and `<mark data-color>`. */
  @property() value = ''
  /** Name submitted with the form. */
  @property({ reflect: true }) name = ''
  /** Accessible name of the writing surface. */
  @property() label = ''
  /** Accessible name forwarded from the host. */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null
  /** Text written in faint pencil while the page is empty. */
  @property() placeholder = ''
  /** Prevents editing and removes the notepad from keyboard navigation. */
  @property({ type: Boolean, reflect: true }) disabled = false
  /** Prevents editing while allowing selection. */
  @property({ type: Boolean, reflect: true }) readOnly = false
  /** Requires some text for form validation. */
  @property({ type: Boolean, reflect: true }) required = false
  /** Maximum number of characters of plain text; -1 means unlimited. */
  @property({ type: Number }) maxLength = -1
  /** Turns images off: a pasted or dropped image is ignored, and one in pasted HTML is left out. */
  @property({ type: Boolean, attribute: 'no-images', reflect: true }) noImages = false
  /**
   * Saves a pasted or dropped image and resolves to the `src` the page stores for it (an id, a URL). Unset, the image
   * is stored in the page as a data URL. A rejection fires `image-error`. Set, an image pasted from another page with
   * its web address is copied through it too, when its site lets the page read it (CORS); otherwise it keeps its
   * address.
   */
  @property({ attribute: false }) imageUpload: ImageUploader | null = null
  /** Turns a stored image `src` into a URL to draw (an object URL from the application's store). Unset, the `src` is drawn as it is. */
  @property({ attribute: false }) imageResolver: ImageResolver | null = null
  /** Shows the error margin and error note. */
  @property({ type: Boolean, reflect: true }) error = false
  /** Note written in red pen when `error` is set. */
  @property({ attribute: 'error-text' }) errorText = ''
  /** `auto` opens the formatting toolbar over a selection; `none` keeps the keyboard shortcuts and hides it. */
  @property() toolbar: 'auto' | 'none' = 'auto'
  /** Space-separated formats the writer may apply (`bold italic underline strike ink highlight`). Pasted formatting outside the list is dropped. Empty allows all. */
  @property() marks = ''
  /** Adds a perforated top edge with a "Tear off" button and a stack of sheets underneath. */
  @property({ type: Boolean, reflect: true }) tearable = false
  /** Number of the current page; it goes up by one each time a page is torn off. */
  @property({ type: Number }) page = 1
  /** Kind of pad: `notebook`, `legal`, `sticky`, `index-card` or `memo`. Each is a preset of the paper's CSS variables. The writer changes it through the paper picker. */
  @property({ reflect: true }) pad: NotepadPad = 'notebook'
  private chosenPaper?: NotepadPaper
  /**
   * Ruling of the page: `lined`, `grid`, `dot` or `blank`. Memos default to blank until a ruling is chosen.
   * @default 'lined'
   */
  @property({ reflect: true })
  get paper(): NotepadPaper {
    return this.chosenPaper ?? defaultPaperForPad(this.pad)
  }
  set paper(value: NotepadPaper) {
    this.chosenPaper = value
  }
  /** Emoji beside a memo's first-line heading. An empty string hides it. Stored separately from the Markdown. */
  @property({ attribute: 'paper-icon', reflect: true }) paperIcon = '💡'
  /** Colour of the page and its ink: `default`, `yellow`, `pink`, `orange`, `green`, `blue`, `violet`, `red`, `teal`, `mint`, `lavender` or `night`. The writer changes it through the paper picker. */
  @property({ attribute: 'paper-color', reflect: true }) paperColor: NotepadPaperColor = 'default'
  /**
   * The inks of the toolbar: each entry a CSS colour (`var()` included), or `{ value, name }` to give its swatch a
   * friendly name (`{ "value": "#b91c1c", "name": "Alert" }`); without one it is called `Ink 2`. The page stores an ink
   * by its 1-based position in this list (`<span data-ink="2">`), so give a dark theme a list of the same length and
   * order and the whole page recolours. Unset, the four documented `--c2-notepad__ink-*` inks, named in the notepad's
   * language (`Blue ink`, `Encre bleue`, …); the `Ink 2` of an unnamed entry is translated too. A list you give is used
   * as given, names included: its contrast on the paper is yours to choose.
   */
  @property({ converter: jsonPropertyConverter }) inks?: NotepadColor[]
  /** The highlighters of the toolbar, as colours or `{ value, name }` entries, stored by position like `inks`. `==text==` is the first one. Unset, the three documented `--c2-notepad__highlight-*` highlighters, named in the notepad's language. */
  @property({ converter: jsonPropertyConverter }) highlights?: NotepadColor[]
  /** Adds a "Paper" button to the top of the sheet, which lets the writer choose the pad, the ruling and the paper colour. */
  @property({ type: Boolean, attribute: 'paper-picker', reflect: true }) paperPicker = false
  /** Side of the "Paper" and "Tear off" buttons the `actions` slot sits on: `start` (before them, the default) or `end` (after them). The keyboard order follows. */
  @property({ attribute: 'actions-placement' }) actionsPlacement: NotepadActionsPlacement = 'start'
  /** Floats the "Paper" and "Tear off" buttons and the `actions` over the end of the header row instead of beside it, so a header with tags gets the whole row. Hidden at rest, they show while the note is pointed at or focused, and step aside while the pointer or the keyboard focus is on the header, so the tags under them stay reachable: a mouse reaches the controls from the writing area, a keyboard with Tab. An interaction mode, not a look, hence an attribute. */
  @property({ type: Boolean, attribute: 'floating-controls' }) floatingControls = false

  @state() private format: NotepadFormat = emptyFormat()
  @state() private disabledByForm = false
  /** Focus came from a pointer, so the keyboard focus ring stays off. */
  @state() private pointerFocus = false
  /** The keyboard focus is in the header: floating controls step aside so they do not cover it. A click on a tag is not. */
  @state() private headerKeyboardFocus = false
  /** Colour group whose flyout was opened by a click, a tap or the keyboard (hover opens it through CSS). */
  @state() private openGroup: 'ink' | 'highlight' | null = null
  /** Group whose colour was just picked by pointer: its hover flyout stays shut until the pointer leaves. */
  @state() private pickedGroup: 'ink' | 'highlight' | null = null

  @query('.writing') private surface!: HTMLElement
  @query('.toolbar') private toolbarEl!: HTMLElement
  @query('.sheet') private sheet!: HTMLElement
  @query('.paper-menu') private paperMenu?: HTMLElement
  @query('.paper-button') private paperButton?: HTMLElement
  @state() private paperMenuOpen = false
  /** Opened by a click, a tap or the keyboard, so it stays open when the pointer leaves. */
  private paperMenuPinned = false
  private hoverTimer?: ReturnType<typeof setTimeout>
  /** Pending frame of a scroll or resize while a popover is open. */
  private viewportFrame = 0
  private followingViewport = false

  private view?: EditorView
  /** The image views drawn, to rename and to show or hide their handle with the page. */
  private readonly imageViews = new Set<ImageView>()
  private readonly imageHost: ImageHost = {
    image: schema.nodes.image,
    line: schema.nodes.line,
    uploader: () => this.imageUpload,
    resolver: () => this.imageResolver,
    text: () => ({ resize: this.msg.t('resizeImage'), missing: this.msg.t('imageMissing'), saving: this.msg.t('imageSaving') }),
    maxWidth: () => {
      if (!this.surface) return 0
      const style = getComputedStyle(this.surface)
      return this.surface.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    },
    lineHeight: () => (this.surface ? parseFloat(getComputedStyle(this.surface).lineHeight) || 0 : 0),
    accepts: () => this.editable && !this.noImages,
    failed: (error) => this.dispatchEvent(new CustomEvent('image-error', { detail: { error } })),
  }
  private readonly slotPresence = new SlotPresenceController(this, ['header', 'actions'])
  /** The value the editor last produced, so writing it back (v-model) does not reset the page. */
  private serialized = ''
  @state() private emptyMemoTitle = false
  private dirty = false
  private changedSinceFocus = false
  private customValidityMessage = ''
  private dismissedSelection: { from: number; to: number } | null = null
  private formatKey = ''

  /** The containing form, when this control is associated with one. */
  get form() {
    return this.internals.form
  }
  /** Labels associated with this form control. */
  get labels() {
    return this.internals.labels
  }
  get validity() {
    return this.internals.validity
  }
  get validationMessage() {
    return this.internals.validationMessage
  }
  get willValidate() {
    return this.internals.willValidate
  }
  /** The page as plain text, one line per line, without formatting, block markers or the fences of a code block. */
  get text(): string {
    const doc = this.view?.state.doc ?? withCaretLine(fromMarkdown(this.value))
    const lines: string[] = []
    doc.forEach((block, _offset, index) => {
      const isCaretLine = index === doc.childCount - 1 && hasCaretLine(doc)
      if ((index || !this.isEmptyMemoTitle(doc)) && !isCaretLine) lines.push(block.textContent)
    })
    return lines.join('\n')
  }

  /** Distinct hashtags in reading order, including the leading # and preserving case. URL fragments are excluded. */
  get hashtags(): string[] {
    return hashtags(this.view && this.value === this.serialized ? this.view.state.doc : fromMarkdown(this.value))
  }

  private get allowedMarks(): Set<NotepadMark> {
    const listed = this.marks.split(/\s+/).filter((name): name is NotepadMark => MARK_NAMES.includes(name as NotepadMark))
    return new Set(listed.length ? listed : MARK_NAMES)
  }

  /**
   * An editable memo reserves an unmodified click for positioning the caret. Ctrl/Cmd-click or middle-click opens the address. A click that ends a text selection (a
   * drag, a double click) opens nothing, and no click is left to the browser.
   */
  private handleLinkClick(view: EditorView, event: MouseEvent): boolean {
    const link = (event.target as Element | null)?.closest?.('a.link[href]')
    if (!link || event.button > 1) return false
    event.preventDefault()
    if (this.pad === 'memo' && this.editable && event.button === 0) {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.detail > 1) return true
    } else if (!view.state.selection.empty || this.selectsText()) return true
    this.openLink(link.getAttribute('href') ?? '')
    return true
  }

  /** Whether text is selected in the page, which on a read-only page the editor's own selection does not follow. */
  private selectsText(): boolean {
    const selection = this.domSelection()
    return !!selection && (selection.anchorNode !== selection.focusNode || selection.anchorOffset !== selection.focusOffset)
  }

  /** Opens a web address of the page in a new tab, unless the notepad is disabled or `link-open` is cancelled. */
  private openLink(href: string): boolean {
    if (!href || this.disabled || this.disabledByForm) return false
    const event = new CustomEvent<NotepadLinkOpenEventDetail>('link-open', { detail: { href }, cancelable: true })
    if (this.dispatchEvent(event)) window.open(href, '_blank', 'noopener,noreferrer')
    return true
  }

  private get editable() {
    return !this.disabled && !this.disabledByForm && !this.readOnly
  }

  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    // The `value` attribute is the default value; once the writer has edited, it no longer drives the page.
    if (name === 'value' && this.dirty) return
    super.attributeChangedCallback(name, oldValue, newValue)
  }

  // The title remains in the editor. Reserve the actual width of the translated controls and slotted actions.
  private controlsObserver?: ResizeObserver

  override connectedCallback() {
    super.connectedCallback()
    if (this.hasUpdated) this.observeControls()
  }

  private observeControls() {
    this.controlsObserver?.disconnect()
    if (this.pad !== 'memo' || !this.isConnected) return
    this.controlsObserver ??= new ResizeObserver(([entry]) => {
      this.sheet.style.setProperty('--_controls-width', `${entry.borderBoxSize[0].inlineSize}px`)
    })
    this.controlsObserver.observe(this.renderRoot.querySelector('.controls')!)
  }

  override disconnectedCallback() {
    this.controlsObserver?.disconnect()
    clearTimeout(this.hoverTimer)
    super.disconnectedCallback()
    this.hideToolbar()
    this.followViewport(false)
  }

  // ---- popovers follow their anchor ----------------------------------------------------------------------------
  // The toolbar and the paper card are fixed-position popovers in the top layer, placed in viewport coordinates.
  // While one is open, a scroll anywhere (the page, a scrolling ancestor, a sheet with a max height) or a resize
  // moves its anchor, so it is placed again on the next frame.

  private readonly handleViewportChange = () => {
    if (this.viewportFrame) return
    this.viewportFrame = requestAnimationFrame(() => {
      this.viewportFrame = 0
      if (this.toolbarEl?.matches(':popover-open')) this.updateToolbar()
      if (this.paperMenu?.matches(':popover-open')) this.placePaperMenu()
    })
  }

  private followViewport(follow: boolean) {
    if (follow === this.followingViewport) return
    this.followingViewport = follow
    const method = follow ? 'addEventListener' : 'removeEventListener'
    // Capture: scroll does not bubble, and the scrolling element may be any ancestor or the sheet itself.
    window[method]('scroll', this.handleViewportChange, { capture: true, passive: true } as AddEventListenerOptions)
    window[method]('resize', this.handleViewportChange)
    if (!follow && this.viewportFrame) {
      cancelAnimationFrame(this.viewportFrame)
      this.viewportFrame = 0
    }
  }

  private handlePopoverToggle() {
    this.followViewport(Boolean(this.toolbarEl?.matches(':popover-open') || this.paperMenu?.matches(':popover-open')))
  }

  /** Focuses the writing surface. */
  override focus(options?: FocusOptions) {
    if (this.view) this.view.focus()
    else this.surface?.focus(options)
  }
  override blur() {
    this.surface?.blur()
  }
  /** Whether the writer has edited the page since the last reset. */
  isDirty(): boolean {
    return this.dirty
  }
  /** Restores the `value` attribute and clears the error state. */
  reset(): void {
    this.dirty = false
    this.value = this.getAttribute('value') ?? ''
    this.error = false
  }
  formResetCallback() {
    this.reset()
  }
  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }
  formStateRestoreCallback(restored: string | File | FormData | null) {
    if (typeof restored === 'string') this.value = restored
  }
  checkValidity(): boolean {
    return this.internals.checkValidity()
  }
  reportValidity(): boolean {
    return this.internals.reportValidity()
  }
  /** Sets or clears a custom validation message. */
  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncFormState()
  }

  /**
   * Applies a format to the selection, or to what is typed next when nothing is selected. Bold, italic, underline
   * and strike toggle. For `ink` and `highlight`, pass the colour's 1-based position in `inks` / `highlights` (a
   * default colour's name such as `red` also works) to apply it, or `null` to remove it; with no colour the first one
   * is toggled. Returns whether anything was applied.
   */
  formatSelection(mark: NotepadMark, color?: number | string | null): boolean {
    const view = this.view
    if (!view || !this.editable || !this.allowedMarks.has(mark)) return false
    const type = schema.marks[mark]
    if (mark !== 'ink' && mark !== 'highlight') {
      const applied = toggleMark(type)(view.state, view.dispatch)
      view.focus()
      return applied
    }
    const current = this.format[mark]
    let next: number | null
    if (color === undefined) next = current ? null : 1
    else if (color === null) next = null
    else {
      const index = colorIndex(color, mark === 'ink' ? INKS : HIGHLIGHTS)
      if (!index || index > this.colorsOf(mark).length) return false
      next = index === current ? null : index
    }
    this.applyColorMark(view, type, next)
    view.focus()
    return true
  }

  /** Removes every format from the selection. */
  clearFormatting(): boolean {
    const view = this.view
    if (!view || !this.editable) return false
    const { from, to, empty } = view.state.selection
    const tr = view.state.tr
    if (empty) tr.setStoredMarks([])
    else for (const name of MARK_NAMES) tr.removeMark(from, to, schema.marks[name])
    view.dispatch(tr)
    view.focus()
    return true
  }

  /**
   * Tears the page off: fires a cancelable `page-tear` with the page's value, plays the tear (skipped under
   * reduced motion), clears the page and turns to the next one. Resolves to the torn value, or `null` when the
   * notepad is not editable or the event was cancelled. The page stays undoable with Ctrl/⌘ Z.
   */
  async tearOff(): Promise<string | null> {
    const view = this.view
    if (!view || !this.editable) return null
    const value = this.value
    const detail: NotepadPageTearEventDetail = { value, page: this.page }
    if (!this.dispatchEvent(new CustomEvent('page-tear', { detail, cancelable: true }))) return null
    this.hideToolbar()
    const animation = this.animateTear()
    const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, schema.nodes.line.create())
    tr.setSelection(TextSelection.create(tr.doc, 1))
    view.dispatch(tr)
    this.page += 1
    this.changedSinceFocus = false
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
    await animation
    return value
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    // When no explicit ruling was picked, reflect the new pad's default along with the pad itself.
    if (changed.has('pad') && !this.chosenPaper && this.hasUpdated) {
      this.requestUpdate('paper', defaultPaperForPad(changed.get('pad') as NotepadPad))
    }
  }

  protected override firstUpdated() {
    this.view = new EditorView(
      { mount: this.surface },
      {
        state: this.createState(this.value),
        editable: () => this.editable,
        attributes: () => this.surfaceAttributes(),
        nodeViews: {
          task: (node, _view, getPos) => new TaskView(node, getPos, (pos) => this.toggleTask(pos), this.msg.t('done')),
          image: (node, view, getPos) => {
            const image = new ImageView(node, view, getPos, this.imageHost)
            this.imageViews.add(image)
            const destroy = image.destroy.bind(image)
            image.destroy = () => {
              this.imageViews.delete(image)
              destroy()
            }
            return image
          },
        },
        dispatchTransaction: (tr) => this.handleTransaction(tr),
        handleDOMEvents: {
          keydown: (view, event) => {
            if (!event.isComposing) this.syncSelectionFromDom(view)
            if (event.key !== 'Tab' && event.key !== 'Shift') this.tabLeaves = event.key === 'Escape'
            return false
          },
          blur: (view) => {
            const settled = settledLevels(view.state)
            if (settled) view.dispatch(settled.setMeta('addToHistory', false))
            return false
          },
          mousedown: () => {
            this.tabLeaves = false
            return false
          },
          focus: () => {
            this.tabLeaves = false
            this.changedSinceFocus = false
            this.updateToolbar()
            return false
          },
          // Every click on a link is ours: left to the browser, a read-only page would open it past `link-open`.
          click: (view, event) => {
            // A title-only memo still has a clickable writing area below its heading.
            const { doc } = view.state
            if (
              this.pad === 'memo' &&
              this.editable &&
              event.target === view.dom &&
              doc.childCount === 1 &&
              doc.firstChild?.type === schema.nodes.heading &&
              event.clientY >= view.dom.firstElementChild!.getBoundingClientRect().bottom &&
              !this.selectsText()
            ) {
              const tr = view.state.tr.insert(doc.content.size, schema.nodes.line.create())
              view.dispatch(tr.setSelection(TextSelection.atEnd(tr.doc)))
              view.focus()
              return true
            }
            return this.handleLinkClick(view, event)
          },
          auxclick: (view, event) => this.handleLinkClick(view, event),
          paste: (view, event) => {
            // The browser may not have told of a selection made just before. A selected image has none of its own.
            if (!(view.state.selection instanceof NodeSelection)) this.syncSelectionFromDom(view)
            this.pastesAsWritten = false
            this.pastedText = textToPrefer(event.clipboardData)
            return false
          },
          drop: (_view, event) => {
            this.pastedText = textToPrefer(event.dataTransfer)
            return false
          },
          copy: (view, event) => copySelectedImage(view, schema.nodes.image, event, false),
          cut: (view, event) => copySelectedImage(view, schema.nodes.image, event, true),
        },
        transformPastedHTML: (html) => {
          const own = withoutPasteContext(html)
          this.pastesOwnHtml = own.includes('data-c2-clipboard="notepad"')
          this.pastesWords = own.includes('data-pm-slice="')
          return own
        },
        transformPasted: (slice, view, plain) => {
          const text = plain || view.dragging ? null : this.pastedText
          const own = this.pastesOwnHtml
          this.pastedText = null
          this.pastesOwnHtml = false
          this.pastedOwn = own
          // Pasted into code, text stays text.
          if (plain && slice.content.firstChild?.isText) return slice
          if (text !== null) slice = this.parsePastedText(text)
          // Lines of code dragged within it stay in it.
          if (!view.dragging || slice.content.childCount > 1) slice = closeCode(slice, this.pastesWords || Boolean(view.dragging))
          this.pastesWords = false
          const filtered = this.filterSlice(slice)
          if (view.dragging) return filtered
          const nodes: ProseNode[] = []
          filtered.content.forEach((node) => nodes.push(node))
          return new Slice(Fragment.fromArray(adoptPastedImages(view, this.imageHost, nodes)), filtered.openStart, filtered.openEnd)
        },
        // A dropped image file goes in where it is dropped; an image dragged within the page moves.
        handleDrop: (view, event, slice, moved) => {
          const files = moved ? [] : imageFiles(event.dataTransfer)
          if (!files.length) {
            // Lists, titles and code from elsewhere go in whole, as when they are pasted.
            const first = slice.content.firstChild
            const at = view.dragging || this.pastedOwn ? undefined : view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
            if (at === undefined || !first?.isTextblock || (first.type === schema.nodes.line && numberedWidth(first.textContent) === null)) return false
            if (slice.content.childCount < 2 && slice.openStart > 0) return false
            const tr = view.state.tr
            tr.setSelection(TextSelection.near(tr.doc.resolve(at)))
            if (!tr.selection.$from.parent.isTextblock || tr.selection.$from.parent.type.spec.code) return false
            event.preventDefault()
            view.dispatch(insertBetween(tr, outdented(slice.content)).scrollIntoView())
            view.focus()
            return true
          }
          event.preventDefault()
          return insertImages(view, this.imageHost, files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos)
        },
        handlePaste: (view, event, slice) => {
          // A screenshot or a copied image goes in as an image. HTML an editor copied an image with brings that same
          // image back instead, and a document copied with its pictures is pasted as its text.
          const files = imageFiles(event.clipboardData)
          if (files.length) {
            const pasted = readPastedHtml(event.clipboardData?.getData('text/html') ?? '')
            if (!pasted.ownImage && pasted.onlyImages) return insertImages(view, this.imageHost, files)
          }
          const { $from, empty } = view.state.selection
          const first = slice.content.firstChild
          if (
            this.pastesAsWritten ||
            !first?.isTextblock ||
            (first.type === schema.nodes.line && numberedWidth(first.textContent) === null) ||
            $from.parent.type.spec.code
          )
            return false
          // One numbered line is text for the line it goes in.
          if (first.type === schema.nodes.line && slice.content.childCount === 1) return false
          // Words copied from a line of code join the line they go in, as text.
          if (first.type === schema.nodes.code_block && slice.openStart > 0 && slice.content.childCount === 1) {
            view.dispatch(view.state.tr.insertText(first.textContent).scrollIntoView())
            return true
          }
          // Pasted in a written line, a list or code goes after what comes before it, whole.
          if (!empty || $from.parent.content.size > 0) {
            // Items copied here join the item they go in, at its level.
            const level = levelOf($from.parent)
            if (this.pastedOwn && slice.content.childCount > 1 && level >= 0 && levelOf(first) >= 0) {
              const items = shiftItems(slice.content, level - levelOf(first))
              view.dispatch(view.state.tr.replaceSelection(new Slice(items, slice.openStart, slice.openEnd)).scrollIntoView())
              return true
            }
            if (this.pastedOwn || (slice.content.childCount < 2 && (slice.openStart > 0 || first.type !== schema.nodes.code_block))) return false
            view.dispatch(insertBetween(view.state.tr, outdented(slice.content)).scrollIntoView())
            return true
          }
          // Pasted onto an empty line, the pasted lines replace it whole, so a checklist item stays a checklist item.
          view.dispatch(insertBetween(view.state.tr, outdented(slice.content)).scrollIntoView())
          return true
        },
        clipboardParser,
        clipboardSerializer,
        clipboardTextParser: (text, _context, plain) => {
          this.pastesAsWritten = plain
          return plain ? new Slice(literalLines(text), 1, 1) : this.parsePastedText(text)
        },
        clipboardTextSerializer: (slice) => {
          try {
            const only = slice.content.childCount === 1 ? slice.content.firstChild! : null
            if (only?.type === schema.nodes.code_block) return only.textContent
            const doc = schema.nodes.doc.create(null, outdented(slice.content))
            return this.emptyMemoTitle && this.view!.state.selection.from <= 1
              ? this.serializePage(doc)
              : toMarkdown(doc, this.view!.state.selection.to >= this.view!.state.doc.content.size - 1)
          } catch {
            return slice.content.textBetween(0, slice.content.size, '\n')
          }
        },
      },
    )
    this.serialized = this.serializePage(this.view.state.doc)
    this.appliedSurfaceAttributes = JSON.stringify(this.surfaceAttributes())
    if (getComputedStyle(this.surface).fontFamily.includes(NOTEPAD_FONT_FAMILY)) void loadNotepadFont()
    this.syncFormState()
  }

  protected override updated(changed: PropertyValues<this>) {
    // Read on every update: an enclosing field changes `invalid` without changing a property of this element.
    if (this.field.invalid && !this.disabled && !this.disabledByForm) this.internals.states.add('error')
    else this.internals.states.delete('error')
    // Each time the pad becomes a sticky note it is stuck on again, at a new angle: 1°–4° either way, never quite
    // straight. The angle is set inside the shadow root, not on the host, and only applies under pad="sticky".
    if (changed.has('pad') && this.pad === 'sticky') {
      const tilt = (STICKY_TILT_MIN + Math.random() * (STICKY_TILT_MAX - STICKY_TILT_MIN)) * (Math.random() < 0.5 ? -1 : 1)
      this.renderRoot.querySelector<HTMLElement>('.pad')?.style.setProperty('--_tilt', `${tilt.toFixed(1)}deg`)
    }
    const view = this.view
    if (!view) return
    if (changed.has('pad')) {
      this.observeControls()
      if (this.paperMenu?.matches(':popover-open')) this.placePaperMenu()
    }
    this.renameBoxes()
    // Images drawn before the resolver was set are drawn again through it.
    if (changed.has('imageResolver') && changed.get('imageResolver') !== undefined) for (const image of this.imageViews) image.reload()
    if (changed.has('value') && this.value !== this.serialized) {
      view.updateState(this.createState(this.value))
      this.emptyMemoTitle = this.isEmptyMemoTitle(view.state.doc)
      this.serialized = this.value
      this.emitFormat()
    }
    // A blank, uncommitted title belongs only to a memo without a slotted header. Remove its editing line
    // when the pad or header changes, preserving the text that was there before.
    if (this.emptyMemoTitle && !this.hasMemoTitleBar && view.state.doc.firstChild?.type === schema.nodes.heading && !view.state.doc.firstChild.content.size) {
      const first = view.state.doc.firstChild
      const tr = view.state.doc.childCount === 1 ? view.state.tr.setNodeMarkup(0, schema.nodes.line) : view.state.tr.delete(0, first.nodeSize)
      view.dispatch(tr.setMeta('addToHistory', false))
    }
    const surfaceInputs = ['label', 'ariaLabel', 'placeholder', 'disabled', 'readOnly', 'required', 'error', 'errorText', 'disabledByForm']
    const surfaceAttributes = JSON.stringify(this.surfaceAttributes())
    if (surfaceInputs.some((key) => (changed as Map<PropertyKey, unknown>).has(key)) || surfaceAttributes !== this.appliedSurfaceAttributes) {
      this.appliedSurfaceAttributes = surfaceAttributes
      // Re-reads `editable`, the surface attributes and the placeholder decoration.
      view.setProps({})
      for (const image of this.imageViews) image.refresh()
      if (!this.editable) this.hideToolbar()
    }
    if (changed.has('toolbar') || changed.has('marks')) this.updateToolbar()
    this.syncFormState()
  }

  /** The checklist boxes are ProseMirror node views: a language change renames those already drawn. */
  private renameBoxes() {
    if (this.boxLocale === this.msg.locale) return
    this.boxLocale = this.msg.locale
    const label = this.msg.t('done')
    for (const box of this.surface.querySelectorAll('.task > .box')) box.setAttribute('aria-label', label)
    for (const image of this.imageViews) image.localize()
  }

  private get hasMemoTitleBar(): boolean {
    return this.pad === 'memo' && !this.slotPresence.has('header')
  }

  private isEmptyMemoTitle(doc: ProseNode): boolean {
    return this.hasMemoTitleBar && doc.firstChild?.type === schema.nodes.heading && doc.firstChild.content.size === 0
  }

  /** The empty editable title is UI only. It must not turn a blank memo into a written note. */
  private serializePage(doc: ProseNode): string {
    if (!this.isEmptyMemoTitle(doc)) return toMarkdown(doc, true)
    return doc.childCount === 1 ? '' : toMarkdown(doc.copy(doc.content.cut(doc.firstChild!.nodeSize)), true)
  }

  /** Clicking the title bar puts the caret in a heading without requiring a Markdown shortcut. */
  private editMemoTitle(): void {
    const view = this.view
    if (!view || !this.editable || !this.hasMemoTitleBar) return
    const { doc } = view.state
    const first = doc.firstChild
    const tr = view.state.tr
    if (first?.type !== schema.nodes.heading) {
      if (doc.childCount === 1 && first?.type === schema.nodes.line && !first.content.size) tr.setNodeMarkup(0, schema.nodes.heading)
      else tr.insert(0, schema.nodes.heading.create())
    }
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, 1)).setMeta('addToHistory', false))
    view.focus()
  }

  private createState(markdown: string) {
    return EditorState.create({ schema, doc: withCaretLine(fromMarkdown(markdown)), plugins: this.plugins() })
  }

  private plugins(): Plugin[] {
    const allowed =
      (mark: NotepadMark): Command =>
      (state, dispatch) =>
        this.allowedMarks.has(mark) ? toggleMark(schema.marks[mark])(state, dispatch) : false
    const task = schema.nodes.task
    const line = schema.nodes.line
    const { heading, bullet } = schema.nodes
    const enterBlock: Command = (state, dispatch) => {
      const type = state.selection.$from.parent.type
      if (type === heading) return splitBlockAs(() => ({ type: line }))(state, dispatch)
      if (type !== task && type !== bullet) return false
      // An empty item ends the list, as in every notes app.
      // A nested one moves out a level first.
      const indent = currentIndent(state)
      if (state.selection.empty && state.selection.$from.parent.content.size === 0) return (indent ? indentItems(-1) : setBlockType(line))(state, dispatch)
      return splitBlockAs(() => ({ type, attrs: type === task ? { checked: false, indent } : { indent } }))(state, dispatch)
    }
    const backspaceBlock: Command = (state, dispatch) => {
      const { $from, empty } = state.selection
      if (!empty || ![task, heading, bullet].includes($from.parent.type) || $from.parentOffset > 0) return false
      return (currentIndent(state) ? indentItems(-1) : setBlockType(line))(state, dispatch)
    }
    const toggleChecked: Command = (state, dispatch) => {
      const { $from } = state.selection
      if ($from.parent.type !== task || !this.editable) return false
      if (dispatch) this.toggleTask($from.before())
      return true
    }
    const toggleTaskLine: Command = (state, dispatch) => {
      const type = state.selection.$from.parent.type === task ? line : task
      let hasCode = false
      state.doc.nodesBetween(state.selection.from, state.selection.to, (node) => void (hasCode ||= !!node.type.spec.code))
      if (hasCode) return true
      if (type === line) return setBlockType(line)(state, dispatch)
      const { from, to } = state.selection
      const tr = state.tr.setBlockType(from, to, task, (node) => ({ checked: false, indent: Math.max(0, levelOf(node)) }))
      // The level of a numbered line was its white space.
      state.doc.nodesBetween(from, to, (node, pos) => {
        const space = node.type === line && levelOf(node) >= 0 ? /^[ \t]*/.exec(node.textContent)![0].length : 0
        if (space) tr.delete(tr.mapping.map(pos + 1), tr.mapping.map(pos + 1 + space))
      })
      dispatch?.(tr.scrollIntoView())
      return true
    }
    // Escape hands Tab back to the browser, so a keyboard can leave a page that is all list.
    const nest =
      (delta: 1 | -1): Command =>
      (state, dispatch) =>
        this.editable && !this.tabLeaves && (indentCode(delta)(state, dispatch) || indentItems(delta)(state, dispatch))
    const focusToolbar: Command = () => {
      if (!this.toolbarEl?.matches(':popover-open')) return false
      this.toolbarButtons()[0]?.focus()
      return true
    }
    const dismissToolbar: Command = (state) => {
      if (!this.toolbarEl?.matches(':popover-open')) return false
      this.dismissedSelection = { from: state.selection.from, to: state.selection.to }
      this.hideToolbar()
      return true
    }

    const enabled = (mark: NotepadMark) => () => this.editable && this.allowedMarks.has(mark)
    const rules = [
      textblockTypeInputRule(/^# $/, heading),
      itemInputRule(/^- $/, bullet),
      itemInputRule(/^(?:[-*+]\s)?\[([ xX]?)\]\s$/, task, (match) => ({ checked: /x/i.test(match[1]) })),
      markRule(/()\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, 2, () => schema.marks.bold.create(), enabled('bold')),
      markRule(/(^|[^*])\*([^*\s](?:[^*]*[^*\s])?)\*$/, 1, () => schema.marks.italic.create(), enabled('italic')),
      markRule(/()~~([^~\s](?:[^~]*[^~\s])?)~~$/, 2, () => schema.marks.strike.create(), enabled('strike')),
      markRule(/()==([^=\s](?:[^=]*[^=\s])?)==$/, 2, () => schema.marks.highlight.create({ color: 1 }), enabled('highlight')),
    ]

    const placeholder = new Plugin({
      props: {
        decorations: (state) => {
          const first = state.doc.firstChild
          if (this.isEmptyMemoTitle(state.doc)) {
            return DecorationSet.create(state.doc, [
              Decoration.node(0, first!.nodeSize, { class: 'placeholder memo-title-placeholder', 'data-placeholder': this.msg.t('memoTitle') }),
            ])
          }
          if (first?.type !== line || !this.placeholder || state.doc.childCount !== 1 || first.content.size > 0) return null
          return DecorationSet.create(state.doc, [Decoration.node(0, first.nodeSize, { class: 'placeholder', 'data-placeholder': this.placeholder })])
        },
      },
    })

    const caretLine = new Plugin({
      appendTransaction: (transactions, _old, state) => {
        if (!transactions.some((tr) => tr.docChanged) || !needsCaretLine(state.doc)) return null
        return state.tr.insert(state.doc.content.size, line.create())
      },
    })

    const limit = new Plugin({
      filterTransaction: (tr) => !(this.maxLength >= 0 && tr.docChanged && textLength(tr.doc) > this.maxLength && textLength(tr.doc) > textLength(tr.before)),
    })

    return [
      history(),
      inputRules({ rules }),
      keymap({
        'Mod-z': undo,
        'Shift-Mod-z': redo,
        'Mod-y': redo,
        'Mod-b': allowed('bold'),
        'Mod-i': allowed('italic'),
        'Mod-u': allowed('underline'),
        'Shift-Mod-x': allowed('strike'),
        'Shift-Mod-h': () => this.formatSelection('highlight'),
        'Mod-\\': () => this.clearFormatting(),
        'Mod-Enter': chainCommands(toggleChecked, exitCode),
        'Alt-Enter': (state) => {
          const href = linkAtCaret(state)
          return href ? this.openLink(href) : false
        },
        'Shift-Mod-l': toggleTaskLine,
        'Shift-Enter': (state, dispatch) => this.editable && newlineInCode(state, dispatch),
        Enter: chainCommands(openCode, leaveCode, enterBlock),
        Delete: chainCommands(leaveForward, joinCode),
        Backspace: chainCommands(undoInputRule, unwrapCode, backspaceBlock, backIntoCode),
        Tab: nest(1),
        'Shift-Tab': nest(-1),
        'Alt-F10': focusToolbar,
        'Alt-ArrowLeft': resizeSelectedImage(this.imageHost, -1),
        'Alt-ArrowRight': resizeSelectedImage(this.imageHost, 1),
        Escape: dismissToolbar,
      }),
      keymap(baseKeymap),
      placeholder,
      links(() => !this.disabled && !this.disabledByForm),
      limit,
      codeLines(),
      caretLine,
      listNesting(),
      savedImages(schema.nodes.image),
    ]
  }

  private surfaceAttributes(): Record<string, string> {
    const attributes: Record<string, string> = {
      class: 'writing',
      part: 'writing',
      role: 'textbox',
      'aria-multiline': 'true',
      autocorrect: 'off',
      spellcheck: 'false',
      translate: 'no',
    }
    const name = this.label || this.ariaLabel || this.field.label
    if (name) attributes['aria-label'] = name
    if (this.placeholder) attributes['aria-placeholder'] = this.placeholder
    if (this.required) attributes['aria-required'] = 'true'
    if (this.readOnly) {
      attributes['aria-readonly'] = 'true'
      // A read-only page is still reachable by keyboard, to read and select.
      attributes.tabindex = '0'
    }
    if (this.disabled || this.disabledByForm) attributes['aria-disabled'] = 'true'
    const describedBy = this.field.describedBy(this.showsErrorNote && 'error-note')
    if (describedBy !== nothing) attributes['aria-describedby'] = describedBy
    if (this.error || this.field.invalid) attributes['aria-invalid'] = 'true'
    return attributes
  }

  /** The red-pen note under the page; inside a `c2-form-field` the field draws the error instead. */
  private get showsErrorNote() {
    return this.error && !!this.errorText && !this.field.managed
  }

  private handleTransaction(tr: Transaction) {
    const view = this.view!
    // A replacement across blocks is a separate undo step even immediately after typing.
    if (
      tr.docChanged &&
      !view.state.selection.empty &&
      (view.state.selection.$from.depth === 0 || !view.state.selection.$from.sameParent(view.state.selection.$to))
    )
      closeHistory(tr)
    view.updateState(view.state.apply(tr))
    if (tr.docChanged) {
      this.emptyMemoTitle = this.isEmptyMemoTitle(view.state.doc)
      const markdown = this.serializePage(view.state.doc)
      if (markdown !== this.serialized) {
        this.serialized = markdown
        this.value = markdown
        this.dirty = true
        this.changedSinceFocus = true
        this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      }
    }
    if (tr.selectionSet && this.dismissedSelection) {
      const { from, to } = view.state.selection
      if (from !== this.dismissedSelection.from || to !== this.dismissedSelection.to) this.dismissedSelection = null
    }
    this.emitFormat()
    this.updateToolbar()
  }

  private applyColorMark(view: EditorView, type: MarkType, color: number | null) {
    const { from, to, empty } = view.state.selection
    const tr = view.state.tr
    if (empty) {
      const marks = type.removeFromSet(view.state.storedMarks ?? view.state.selection.$from.marks())
      tr.setStoredMarks(color ? type.create({ color }).addToSet(marks) : marks)
    } else {
      tr.removeMark(from, to, type)
      if (color) tr.addMark(from, to, type.create({ color }))
    }
    view.dispatch(tr)
  }

  private toggleTask(pos: number) {
    const view = this.view
    if (!view || !this.editable) return
    const node = view.state.doc.nodeAt(pos)
    if (!node || node.type !== schema.nodes.task) return
    const checked = !node.attrs.checked
    view.dispatch(view.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked }))
    let line = 0
    view.state.doc.forEach((child, offset) => {
      if (offset < pos) line += valueLines(child)
    })
    if (this.isEmptyMemoTitle(view.state.doc)) line--
    this.dispatchEvent(new CustomEvent<NotepadCheckChangeEventDetail>('check-change', { detail: { line, checked, text: node.textContent } }))
  }

  /** Escape was the last key pressed: the next Tab leaves the page rather than nesting a list item. */
  private tabLeaves = false

  /** The HTML of the paste under way was copied from a notepad. */
  private pastesOwnHtml = false
  /** Or from any editor of this library, which says where in a block the copy starts and ends. */
  private pastesWords = false
  /** The text of the paste under way goes in as it is. */
  private pastesAsWritten = false
  /** And the slice made from it, which may start and end inside a line. */
  private pastedOwn = false

  /** The text of the paste under way to read in place of its HTML (see `textToPrefer`). */
  private pastedText: string | null = null

  /**
   * Pasted text is read as the format it is written in: HTML source, CSV or Markdown (see `linesFromText`). Its first and last lines join the line being written on, unless
   * they have a block marker, which keeps them on their own line.
   */
  private parsePastedText(text: string): Slice {
    // An icon, or an image the notepad does not take, leaves its source.
    const read = linesFromText(text)
    const content = text.trim() && showsNothing(this.filterSlice(new Slice(read, 0, 0)).content) ? literalLines(text) : read
    const open = (node: ProseNode | null) => (node?.type === schema.nodes.line ? 1 : 0)
    return new Slice(content, open(content.firstChild), open(content.lastChild))
  }

  /**
   * ProseMirror learns where a click put the caret from `selectionchange`, which the browser fires asynchronously. A
   * key pressed before it arrives (Enter, a shortcut) would run against the old selection, so read the real one first.
   */
  private syncSelectionFromDom(view: EditorView) {
    const dom = this.domSelection()
    if (!dom || !view.dom.contains(dom.anchorNode) || !view.dom.contains(dom.focusNode)) return
    try {
      const anchor = view.posAtDOM(dom.anchorNode, dom.anchorOffset)
      const head = view.posAtDOM(dom.focusNode, dom.focusOffset)
      const { selection } = view.state
      if (selection.anchor === anchor && selection.head === head) return
      const next = TextSelection.between(view.state.doc.resolve(anchor), view.state.doc.resolve(head))
      if (!view.state.selection.eq(next)) view.dispatch(view.state.tr.setSelection(next))
    } catch {
      // A stale DOM position may no longer correspond to the current document; keep the editor’s selection.
    }
  }

  /**
   * The caret and selection inside the shadow root. The standard way is `getComposedRanges` with this shadow root
   * (Chromium, WebKit, Firefox), whose `direction` tells the anchor from the focus. WebKit's `shadowRoot.getSelection()`
   * can lag behind a selection set from script, so it is only the fallback for browsers without composed ranges.
   */
  private domSelection(): { anchorNode: Node; anchorOffset: number; focusNode: Node; focusOffset: number } | null {
    const root = this.renderRoot as ShadowRoot & { getSelection?: () => Selection | null }
    const selection = document.getSelection() as (Selection & { direction?: string }) | null
    if (selection && typeof selection.getComposedRanges === 'function' && root instanceof ShadowRoot) {
      if (!selection.rangeCount) return null
      // `undefined` is an engine that answers neither form of the call: it falls through to `getSelection()` below.
      const ranges = composedSelectionRanges(selection, [root])
      if (ranges && !ranges[0]) return null
      const range = ranges?.[0]
      if (range)
        return selection.direction === 'backward'
          ? { anchorNode: range.endContainer, anchorOffset: range.endOffset, focusNode: range.startContainer, focusOffset: range.startOffset }
          : { anchorNode: range.startContainer, anchorOffset: range.startOffset, focusNode: range.endContainer, focusOffset: range.endOffset }
    }
    const fallback = root.getSelection?.() ?? selection
    return fallback?.anchorNode && fallback.focusNode ? (fallback as Selection & { anchorNode: Node; focusNode: Node }) : null
  }

  /** Drops the formats `marks` does not allow from pasted content. */
  private filterSlice(slice: Slice): Slice {
    const allowed = this.allowedMarks
    if (allowed.size === MARK_NAMES.length && !this.noImages) return slice
    const strip = (fragment: Fragment): Fragment => {
      const nodes: ProseNode[] = []
      fragment.forEach((node) => {
        if (node.type === schema.nodes.image) {
          if (!this.noImages) nodes.push(node)
        } else if (node.isText) nodes.push(node.mark(node.marks.filter((mark) => allowed.has(mark.type.name as NotepadMark))))
        else nodes.push(node.copy(strip(node.content)))
      })
      return Fragment.fromArray(nodes)
    }
    return new Slice(strip(slice.content), slice.openStart, slice.openEnd)
  }

  private emitFormat() {
    const state = this.view?.state
    if (!state) return
    const { $from, from, to, empty } = state.selection
    let format: NotepadFormat
    if (empty) {
      format = formatOf(state.storedMarks ?? $from.marks())
    } else {
      // A format is active when all of the selected text carries it.
      const formats: NotepadFormat[] = []
      // Code carries none.
      state.doc.nodesBetween(from, to, (node, _pos, parent) => {
        if (node.isText && !parent?.type.spec.code) formats.push(formatOf(node.marks))
      })
      format = formats.reduce(
        (all, each) => ({
          bold: all.bold && each.bold,
          italic: all.italic && each.italic,
          underline: all.underline && each.underline,
          strike: all.strike && each.strike,
          ink: all.ink === each.ink ? all.ink : null,
          highlight: all.highlight === each.highlight ? all.highlight : null,
        }),
        formats[0] ?? emptyFormat(),
      )
    }
    const key = JSON.stringify(format)
    if (key === this.formatKey) return
    this.formatKey = key
    this.format = format
    this.dispatchEvent(new CustomEvent<NotepadFormat>('format-change', { detail: { ...format } }))
  }

  // ---- selection toolbar ----------------------------------------------------------------------------------------

  /** The toolbar's own row of buttons, in roving order; the colour swatches live in their group's flyout. */
  private toolbarButtons(): HTMLElement[] {
    return [...(this.toolbarEl?.querySelectorAll<HTMLElement>('button:not([hidden])') ?? [])].filter(
      (button) => !button.closest('.flyout') && !button.closest('.group[hidden]'),
    )
  }

  private flyoutButtons(group: 'ink' | 'highlight'): HTMLElement[] {
    return [...(this.toolbarEl?.querySelectorAll<HTMLElement>(`.group[data-group='${group}'] .flyout button`) ?? [])]
  }

  private openFlyout(group: 'ink' | 'highlight') {
    this.openGroup = group
    void this.updateComplete.then(() => {
      const swatches = this.flyoutButtons(group)
      ;(swatches.find((each) => each.getAttribute('aria-pressed') === 'true') ?? swatches[0])?.focus()
    })
  }

  private closeFlyout(focusTrigger: boolean) {
    const group = this.openGroup
    this.openGroup = null
    if (focusTrigger && group) void this.updateComplete.then(() => this.toolbarEl.querySelector<HTMLElement>(`.group[data-group='${group}'] .trigger`)?.focus())
  }

  private updateToolbar() {
    const view = this.view
    const toolbar = this.toolbarEl
    if (!view || !toolbar) return
    const selection = view.state.selection
    const focused = view.hasFocus() || toolbar.contains(this.renderRoot instanceof ShadowRoot ? this.renderRoot.activeElement : null)
    const show =
      this.toolbar !== 'none' &&
      this.editable &&
      focused &&
      !selection.empty &&
      selection instanceof TextSelection &&
      !this.dismissedSelection &&
      this.allowedMarks.size > 0
    const { $from, $to } = selection
    // Code takes no formatting.
    if (!show || ($from.parent.type.spec.code && $from.sameParent($to))) {
      this.hideToolbar()
      return
    }
    if (!toolbar.matches(':popover-open')) toolbar.showPopover()
    const start = view.coordsAtPos(selection.from)
    const end = view.coordsAtPos(selection.to)
    const top = Math.min(start.top, end.top)
    const bottom = Math.max(start.bottom, end.bottom)
    const center = Math.abs(start.top - end.top) < 2 ? (start.left + end.right) / 2 : this.surface.getBoundingClientRect().left + this.surface.clientWidth / 2
    const width = toolbar.offsetWidth
    const height = toolbar.offsetHeight
    const coarse = matchMedia('(pointer: coarse)').matches
    let y = top - height - 10
    // On touch screens the system's copy/paste menu sits above the selection: stay out of its way.
    if (y < 8 || coarse) y = bottom + 12
    const x = Math.min(Math.max(8, center - width / 2), innerWidth - width - 8)
    toolbar.style.left = `${Math.round(x)}px`
    toolbar.style.top = `${Math.round(y)}px`
  }

  private hideToolbar() {
    this.openGroup = null
    if (this.toolbarEl?.matches(':popover-open')) this.toolbarEl.hidePopover()
  }

  private handleFocusOut(event: FocusEvent) {
    const next = event.relatedTarget as Node | null
    if (next && this.renderRoot.contains(next)) return
    this.pointerFocus = false
    this.hideToolbar()
    if (this.changedSinceFocus) {
      this.changedSinceFocus = false
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
    }
  }

  private handleToolbarKeydown(event: KeyboardEvent) {
    const active = (this.renderRoot instanceof ShadowRoot ? this.renderRoot.activeElement : event.target) as HTMLElement | null
    const stop = () => {
      event.preventDefault()
      event.stopPropagation()
    }
    const flyoutGroup = active?.closest<HTMLElement>('.flyout') ? (active.closest<HTMLElement>('.group')?.dataset.group as 'ink' | 'highlight') : null
    if (flyoutGroup) {
      // Inside a colour flyout: the arrows move between swatches, Escape or ArrowUp goes back to its button.
      const swatches = this.flyoutButtons(flyoutGroup)
      const index = swatches.indexOf(active!)
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        stop()
        swatches[(index + (event.key === 'ArrowRight' ? 1 : -1) + swatches.length) % swatches.length]?.focus()
      } else if (event.key === 'Escape' || event.key === 'ArrowUp') {
        stop()
        this.closeFlyout(true)
      }
      return
    }
    const trigger = active?.classList.contains('trigger') ? (active.closest<HTMLElement>('.group')?.dataset.group as 'ink' | 'highlight') : null
    // modern-web-ignore: ime-enter the toolbar handler only sees keys on its buttons (a colour trigger here), never the text surface
    if (trigger && (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ')) {
      stop()
      this.openFlyout(trigger)
      return
    }
    const buttons = this.toolbarButtons()
    const index = buttons.indexOf(active!)
    const move = (to: number) => {
      event.preventDefault()
      this.openGroup = null
      buttons[(to + buttons.length) % buttons.length]?.focus()
    }
    if (event.key === 'ArrowRight') move(index + 1)
    else if (event.key === 'ArrowLeft') move(index - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(buttons.length - 1)
    else if (event.key === 'Escape') {
      stop()
      this.view?.focus()
    }
  }

  private handleToolbarClick(event: MouseEvent) {
    const button = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!button) return
    const fromKeyboard = event.detail === 0
    const group = button.closest<HTMLElement>('.group')?.dataset.group as 'ink' | 'highlight' | undefined
    if (button.classList.contains('trigger') && group) {
      // A tap or click opens the flyout too: touch screens have no hover.
      this.openGroup = this.openGroup === group ? null : group
      return
    }
    const mark = button.dataset.mark as NotepadMark | undefined
    if (!mark) return
    const color = Number(button.dataset.color) || null
    this.formatSelection(mark, mark === 'ink' || mark === 'highlight' ? color : undefined)
    if (group) {
      this.openGroup = null
      if (!fromKeyboard) this.pickedGroup = group
    }
    // A keyboard user stays on the toolbar to apply another format; formatting refocused the page.
    if (fromKeyboard) {
      const key = group ? null : button.dataset.key
      void this.updateComplete.then(() =>
        (group
          ? this.toolbarEl.querySelector<HTMLElement>(`.group[data-group='${group}'] .trigger`)
          : this.toolbarButtons().find((each) => each.dataset.key === key)
        )?.focus(),
      )
    }
  }

  // ---- paper picker ---------------------------------------------------------------------------------------------

  /** The picker behaves as a hover card: the pointer opens it, a click, a tap or the keyboard pins it open. */
  private openPaperMenu(focus: boolean) {
    const menu = this.paperMenu
    const button = this.paperButton
    if (!menu || !button) return
    clearTimeout(this.hoverTimer)
    if (!menu.matches(':popover-open')) {
      menu.showPopover()
      this.placePaperMenu()
    }
    if (focus) void this.updateComplete.then(() => menu.querySelector<HTMLElement>('[role=radio][aria-checked=true]')?.focus())
  }

  /** Places the card under the Paper button, or above it when there is no room below. */
  private placePaperMenu() {
    const menu = this.paperMenu
    const button = this.paperButton
    if (!menu || !button) return
    const box = button.getBoundingClientRect()
    const x = Math.min(Math.max(8, box.left + box.width / 2 - menu.offsetWidth / 2), innerWidth - menu.offsetWidth - 8)
    // Room for the arrow between the button and the card.
    const below = box.bottom + 10
    const above = below + menu.offsetHeight > innerHeight - 8 && box.top - menu.offsetHeight - 10 >= 8
    const y = above ? box.top - menu.offsetHeight - 10 : Math.max(8, Math.min(below, innerHeight - menu.offsetHeight - 8))
    menu.style.left = `${Math.round(x)}px`
    menu.style.top = `${Math.round(y)}px`
    menu.dataset.side = above ? 'top' : 'bottom'
    menu.style.setProperty('--_arrow-x', `${Math.round(box.left + box.width / 2 - x)}px`)
  }

  private closePaperMenu() {
    clearTimeout(this.hoverTimer)
    this.paperMenuPinned = false
    if (this.paperMenu?.matches(':popover-open')) this.paperMenu.hidePopover()
  }

  private openIcons() {
    this.paperMenuPinned = true
    this.openPaperMenu(false)
    this.paperMenu?.querySelector<HTMLElement>('.icons [tabindex="0"]')?.focus()
  }

  private handlePaperButtonClick(event: MouseEvent) {
    if (this.paperMenuPinned) {
      this.closePaperMenu()
      return
    }
    this.paperMenuPinned = true
    // From the keyboard (detail 0) the focus moves into the card; a click leaves it on the button.
    this.openPaperMenu(event.detail === 0)
  }

  private handlePaperHover(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return
    clearTimeout(this.hoverTimer)
    if (event.type === 'pointerenter') {
      if (!this.paperMenu?.matches(':popover-open')) this.hoverTimer = setTimeout(() => this.openPaperMenu(false), HOVER_OPEN_DELAY)
    } else if (!this.paperMenuPinned) {
      this.hoverTimer = setTimeout(() => this.closePaperMenu(), HOVER_CLOSE_DELAY)
    }
  }

  private handlePaperMenuToggle(event: ToggleEvent) {
    this.handlePopoverToggle()
    this.paperMenuOpen = event.newState === 'open'
    if (!this.paperMenuOpen) this.paperMenuPinned = false
    // Closed by Escape or a pick from the keyboard: give focus back to the button that opened it.
    if (!this.paperMenuOpen && this.paperMenu?.contains(this.renderRoot instanceof ShadowRoot ? this.renderRoot.activeElement : null)) this.paperButton?.focus()
  }

  private choosePaper(choice: Partial<NotepadPaperChangeEventDetail>) {
    const { pad = this.pad, paperColor = this.paperColor, paperIcon = this.paperIcon } = choice
    // The picker changes the preset's default ruling along with its binding. A different ruling chosen by the
    // writer (such as grid or dot grid) stays selected. Apps may reflect the old pad's default as an explicit paper.
    const paper = choice.paper ?? (pad !== this.pad && this.paper === defaultPaperForPad(this.pad) ? defaultPaperForPad(pad) : this.paper)
    if (pad === this.pad && paper === this.paper && paperColor === this.paperColor && paperIcon === this.paperIcon) return
    this.pad = pad
    if (choice.paper || paper !== this.paper) this.paper = paper
    this.paperIcon = paperIcon
    this.paperColor = paperColor
    this.dispatchEvent(
      new CustomEvent<NotepadPaperChangeEventDetail>('paper-change', {
        detail: { pad, paper: this.paper, paperColor, ...(pad === 'memo' ? { paperIcon } : {}) },
      }),
    )
  }

  private handlePaperMenuKeydown(event: KeyboardEvent) {
    const radio = (event.target as Element).closest<HTMLElement>('[role=radio]')
    if (!radio) return
    const group = [...(radio.parentElement?.querySelectorAll<HTMLElement>('[role=radio]') ?? [])]
    // Move a whole row in the pad, colour and icon grids.
    const columns = radio.parentElement?.classList.contains('grid6') ? 6 : radio.parentElement?.classList.contains('grid3') ? 3 : 1
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowDown' ? columns : event.key === 'ArrowUp' ? -columns : 0
    if (!step) return
    event.preventDefault()
    // Radio semantics: moving to a choice selects it.
    const next = group[(group.indexOf(radio) + step + group.length) % group.length]
    next.click()
    void this.updateComplete.then(() => next.focus())
  }

  private renderPaperMenu() {
    return html`<div
      class="paper-menu"
      part="paper-menu"
      popover="auto"
      role="dialog"
      aria-label=${this.msg.t('paper')}
      @toggle=${this.handlePaperMenuToggle}
      @keydown=${this.handlePaperMenuKeydown}
      @pointerenter=${this.handlePaperHover}
      @pointerleave=${this.handlePaperHover}
    >
      <span class="label" id="paper-pads">${this.msg.t('pad')}</span>
      <div class="row grid3 pads" role="radiogroup" aria-labelledby="paper-pads">
        ${PADS.map(
          (pad) =>
            html`<button
              type="button"
              role="radio"
              aria-checked=${String(this.pad === pad)}
              aria-label=${this.msg.t(PAD_LABELS[pad])}
              title=${this.msg.t(PAD_LABELS[pad])}
              tabindex=${this.pad === pad ? 0 : -1}
              @click=${() => this.choosePaper({ pad })}
            >
              <span class="pad-thumb ${pad}"></span>
              <span class="name">${this.msg.t(PAD_LABELS[pad])}</span>
            </button>`,
        )}
      </div>
      <span class="label" id="paper-lines">${this.msg.t('lines')}</span>
      <div class="row" role="radiogroup" aria-labelledby="paper-lines">
        ${PAPERS.map(
          (paper) =>
            html`<button
              type="button"
              role="radio"
              aria-checked=${String(this.paper === paper)}
              aria-label=${this.msg.t(PAPER_LABELS[paper])}
              title=${this.msg.t(PAPER_LABELS[paper])}
              tabindex=${this.paper === paper ? 0 : -1}
              @click=${() => this.choosePaper({ paper })}
            >
              <span class="thumb ${paper}"></span>
            </button>`,
        )}
      </div>
      <span class="label" id="paper-colors">${this.msg.t('paperColors')}</span>
      <div class="row grid6 colors" role="radiogroup" aria-labelledby="paper-colors">
        ${PAPER_COLORS.map((color) => {
          const name = this.msg.t(color === 'default' ? PAD_COLOR_LABELS[this.pad] : PAPER_COLOR_LABELS[color])
          return html`<button
            type="button"
            role="radio"
            aria-checked=${String(this.paperColor === color)}
            aria-label=${name}
            title=${name}
            tabindex=${this.paperColor === color ? 0 : -1}
            @click=${() => this.choosePaper({ paperColor: color })}
          >
            <span class="swatch" data-color=${color}></span>
          </button>`
        })}
      </div>
      ${this.pad === 'memo' ? this.renderIcons() : nothing}
    </div>`
  }

  private renderIcons() {
    const current = MEMO_ICONS.includes(this.paperIcon) ? this.paperIcon : ''
    return html`
      <span class="label" id="memo-icons">${this.msg.t('icon')}</span>
      <div class="row grid6 icons" role="radiogroup" aria-labelledby="memo-icons">
        ${MEMO_ICONS.map(
          (icon) =>
            html`<button
              type="button"
              role="radio"
              aria-label=${icon || this.msg.t('noIcon')}
              aria-checked=${String(this.paperIcon === icon)}
              tabindex=${current === icon ? 0 : -1}
              @click=${() => this.choosePaper({ paperIcon: icon })}
            >
              <span>${icon || '∅'}</span>
            </button>`,
        )}
      </div>
    `
  }

  /** Stops the editing surface's own `input` / `beforeinput`: the element fires its own `input` with `value` up to date. */
  private stopNativeEditing(event: Event) {
    event.stopPropagation()
  }

  private animateTear(): Promise<void> {
    const sheet = this.sheet
    const pad = sheet?.parentElement
    if (!sheet || !pad || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve()
    const ghost = sheet.cloneNode(true) as HTMLElement
    ghost.classList.add('torn')
    ghost.removeAttribute('part')
    ghost.setAttribute('aria-hidden', 'true')
    ghost.inert = true
    ghost.querySelector('.writing')?.removeAttribute('contenteditable')
    const sheetBox = sheet.getBoundingClientRect()
    const padBox = pad.getBoundingClientRect()
    Object.assign(ghost.style, {
      left: `${sheetBox.left - padBox.left}px`,
      top: `${sheetBox.top - padBox.top}px`,
      width: `${sheetBox.width}px`,
      height: `${sheetBox.height}px`,
    })
    pad.append(ghost)
    return new Promise((resolve) => {
      const done = () => {
        ghost.remove()
        resolve()
      }
      ghost.addEventListener('animationend', done, { once: true })
      ghost.addEventListener('animationcancel', done, { once: true })
      // A zero duration, or a theme that switched animations off, never fires animationend.
      if (!ghost.getAnimations().length) done()
    })
  }

  private syncFormState() {
    this.internals.setFormValue(this.value, this.value)
    if (this.disabled || this.disabledByForm) {
      this.internals.setValidity({})
      return
    }
    const text = this.text
    const flags: ValidityStateFlags = {}
    let message = ''
    if (this.customValidityMessage) {
      flags.customError = true
      message = this.customValidityMessage
    } else if (this.required && !text.trim()) {
      flags.valueMissing = true
      message = this.msg.validity('valueMissing')
    } else if (this.maxLength >= 0 && text.replace(/\n/g, '').length > this.maxLength) {
      flags.tooLong = true
      message = this.msg.validity('tooLong', this.maxLength)
    }
    this.internals.setValidity(flags, message, this.surface)
  }

  private colorsOf(group: 'ink' | 'highlight'): readonly NamedColor[] {
    return group === 'ink'
      ? colorList(
          this.inks,
          DEFAULT_INKS,
          DEFAULT_INK_NAMES.map((key) => this.msg.t(key)),
          (position) => this.msg.t('inkN', position),
        )
      : colorList(
          this.highlights,
          DEFAULT_HIGHLIGHTS,
          DEFAULT_HIGHLIGHT_NAMES.map((key) => this.msg.t(key)),
          (position) => this.msg.t('highlighterN', position),
        )
  }

  /**
   * `--_ink-<n>`, `--_ink-<n>-night` and `--_highlight-<n>` for every colour of the lists: the marks on the page and
   * the swatches read them, so a new list recolours both in place, and a position the list does not have stays unset
   * (its marks fall back to the page's ink). On night paper an ink is lifted towards white so it stays readable.
   */
  private colorVars(): Record<string, string> {
    const vars: Record<string, string> = {}
    const custom = Array.isArray(this.inks) && this.inks.some(isColor)
    this.colorsOf('ink').forEach(({ value }, position) => {
      const index = position + 1
      vars[`--_ink-${index}`] = value
      vars[`--_ink-${index}-night`] = !custom && index === DEFAULT_BLACK_INK ? 'var(--_ink)' : `color-mix(in srgb, ${value} 55%, #ffffff)`
    })
    this.colorsOf('highlight').forEach(({ value }, position) => (vars[`--_highlight-${position + 1}`] = value))
    return vars
  }

  private renderColorGroup(group: 'ink' | 'highlight') {
    const ink = group === 'ink'
    const colors = this.colorsOf(group)
    // A page may hold a position the current list does not have: it shows as no colour rather than a wrong one.
    const picked = this.format[group]
    const current = picked && picked <= colors.length ? picked : null
    const label = this.msg.t(ink ? 'inkColor' : 'highlighter')
    const none = this.msg.t(ink ? 'defaultInk' : 'noHighlighter')
    const currentLabel = current ? colors[current - 1].name : none
    const swatch = (index: number) => html`<span class=${ink ? 'ink' : 'hi'} style=${styleMap({ '--_swatch': `var(--_${group}-${index})` })}></span>`
    const open = this.openGroup === group
    return html`<div
      class="group ${open ? 'open' : ''} ${this.pickedGroup === group ? 'picked' : ''}"
      data-group=${group}
      ?hidden=${!this.allowedMarks.has(group)}
      @mouseleave=${() => {
        if (this.pickedGroup === group) this.pickedGroup = null
      }}
    >
      <button
        type="button"
        class="trigger"
        tabindex="-1"
        data-key=${group}
        aria-label=${this.msg.t('colorButton', label, currentLabel)}
        aria-haspopup="true"
        aria-expanded=${String(open)}
        title=${label}
      >
        ${current ? swatch(current) : ink ? html`<span class="ink default"></span>` : html`<span class="hi none"></span>`}
        <svg class="caret" part="color-caret" viewBox="0 0 10 6" aria-hidden="true">
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      <div class="flyout">
        <div class="scrap" role="group" aria-label=${this.msg.t(ink ? 'inkColors' : 'highlighters')}>
          <button type="button" tabindex="-1" data-mark=${group} data-color="" aria-label=${none} aria-pressed=${String(!current)} title=${none}>
            ${ink ? html`<span class="ink default"></span>` : html`<span class="hi none"></span>`}
          </button>
          ${colors.map((color, position) => {
            const index = position + 1
            return html`<button
              type="button"
              tabindex="-1"
              data-mark=${group}
              data-color=${index}
              aria-label=${color.name}
              aria-pressed=${String(current === index)}
              title=${color.name}
            >
              ${swatch(index)}
            </button>`
          })}
        </div>
      </div>
    </div>`
  }

  override render() {
    const allowed = this.allowedMarks
    const markButton = (mark: NotepadMark, label: string, glyph: unknown, shortcut: string) =>
      html`<button
        type="button"
        tabindex=${mark === 'bold' ? 0 : -1}
        data-mark=${mark}
        data-key=${mark}
        aria-label=${label}
        aria-pressed=${String(Boolean(this.format[mark]))}
        title=${`${label} (${shortcut})`}
        ?hidden=${!allowed.has(mark)}
      >
        ${glyph}
      </button>`
    const hasEmphasis = ['bold', 'italic', 'underline', 'strike'].some((mark) => allowed.has(mark as NotepadMark))
    const showError = this.showsErrorNote
    const colorVars = this.colorVars()
    const memoTitle = this.hasMemoTitleBar
    const memoHasHeading = memoTitle && (this.value?.startsWith('# ') || this.emptyMemoTitle)
    const paperButton = this.paperPicker
      ? html`<button
          class="paper-button"
          part="paper-button"
          type="button"
          aria-haspopup="dialog"
          aria-expanded=${String(this.paperMenuOpen)}
          ?disabled=${this.disabled || this.disabledByForm}
          @click=${this.handlePaperButtonClick}
          @pointerenter=${this.handlePaperHover}
          @pointerleave=${this.handlePaperHover}
        >
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">
            <rect x="2" y="1" width="8" height="10" rx="1" />
            <path d="M4 4h4M4 6h4M4 8h3" />
          </svg>
          ${this.msg.t('paper')}
        </button>`
      : nothing
    const tearButton = this.tearable
      ? html`<button class="tear" part="tear-button" type="button" ?disabled=${!this.editable} @click=${() => void this.tearOff()}>
          ${this.msg.t('tearOff')}
        </button>`
      : nothing
    // The slot stays put and the built-in buttons move around it: a re-created slot would report its stale assignment.
    const builtIns = html`${paperButton}${tearButton}`
    return html`
      <div
        class="pad ${this.disabledByForm ? 'form-disabled' : ''} ${this.pointerFocus ? 'pointer-focus' : ''}"
        style=${styleMap(colorVars)}
        @pointerdown=${() => (this.pointerFocus = true)}
        @focusout=${this.handleFocusOut}
      >
        <div class="stack" aria-hidden="true"></div>
        <div class="spiral" aria-hidden="true"></div>
        <div class="glue" aria-hidden="true"></div>
        <div class="sheet ${memoTitle ? 'memo-title' : ''}" part="sheet">
          <div class="holes" aria-hidden="true"></div>
          ${this.tearable ? html`<div class="perforation" aria-hidden="true"></div>` : nothing}
          ${
            memoTitle && this.paperIcon
              ? this.paperPicker
                ? html`<button
                    class="memo-icon"
                    type="button"
                    aria-label=${this.msg.t('icon')}
                    aria-haspopup="dialog"
                    aria-expanded=${String(this.paperMenuOpen)}
                    ?disabled=${this.disabled || this.disabledByForm}
                    @click=${this.openIcons}
                  >
                    ${this.paperIcon}
                  </button>`
                : html`<span class="memo-icon" aria-hidden="true">${this.paperIcon}</span>`
              : nothing
          }
          ${
            memoTitle && !memoHasHeading
              ? html`<div class="memo-empty-title">
                  ${
                    this.editable
                      ? html`<button class="memo-title-button" type="button" @click=${this.editMemoTitle}><span>${this.msg.t('memoTitle')}</span></button>`
                      : html`<span>${this.msg.t('memoTitle')}</span>`
                  }
                </div>`
              : nothing
          }
          <div class="top ${this.floatingControls ? 'floating' : ''} ${this.headerKeyboardFocus ? 'header-keyboard-focus' : ''}">
            <div
              class="header"
              ?hidden=${!this.slotPresence.has('header')}
              @focusin=${(event: FocusEvent) => (this.headerKeyboardFocus = (event.composedPath()[0] as Element).matches(':focus-visible'))}
              @focusout=${() => (this.headerKeyboardFocus = false)}
            >
              <slot name="header" @slotchange=${this.slotPresence.handleSlotChange}></slot>
            </div>
            <div class="controls ${this.paperMenuOpen ? 'open' : ''}">
              ${this.actionsPlacement === 'end' ? builtIns : nothing}
              <div class="actions" part="actions" ?hidden=${!this.slotPresence.has('actions')}>
                <slot name="actions" @slotchange=${this.slotPresence.handleSlotChange}></slot>
              </div>
              ${this.actionsPlacement === 'end' ? nothing : builtIns}
            </div>
          </div>
          <div class="margin"><slot name="margin"></slot></div>
          <div class="writing" @input=${this.stopNativeEditing} @beforeinput=${this.stopNativeEditing}></div>
          ${showError ? html`<div class="error-note" id="error-note" role="alert">${this.errorText}</div>` : nothing}
        </div>
      </div>
      <div
        class="toolbar"
        part="toolbar"
        popover="manual"
        role="toolbar"
        aria-label=${this.msg.t('formatting')}
        style=${styleMap(colorVars)}
        @toggle=${this.handlePopoverToggle}
        @mousedown=${(event: Event) => event.preventDefault()}
        @click=${this.handleToolbarClick}
        @keydown=${this.handleToolbarKeydown}
        @focusout=${this.handleFocusOut}
      >
        ${markButton('bold', this.msg.t('bold'), html`<b>B</b>`, 'Ctrl+B')} ${markButton('italic', this.msg.t('italic'), html`<i>I</i>`, 'Ctrl+I')}
        ${markButton('underline', this.msg.t('underline'), html`<u>U</u>`, 'Ctrl+U')}
        ${markButton('strike', this.msg.t('strikethrough'), html`<s>S</s>`, 'Ctrl+Shift+X')}
        ${hasEmphasis && (allowed.has('ink') || allowed.has('highlight')) ? html`<span class="sep" part="separator" aria-hidden="true"></span>` : nothing}
        ${this.renderColorGroup('ink')} ${this.renderColorGroup('highlight')}
        <slot name="toolbar"></slot>
      </div>
      ${this.paperPicker ? this.renderPaperMenu() : nothing} ${this.field.renderDescription()}
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-notepad': Notepad
  }
}
