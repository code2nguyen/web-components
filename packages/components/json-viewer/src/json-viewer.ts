import { LitElement, html, nothing, unsafeCSS, isServer, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit'
import { query, state } from 'lit/decorators.js'
import { repeat } from 'lit/directives/repeat.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import {
  copyText,
  filterVisible,
  flatten,
  formatPath,
  isBranch,
  kindOf,
  leafText,
  MORE_PREFIX,
  search,
  type JsonPathFormat,
  type JsonPathSegment,
  type JsonRow,
  type SearchResult,
  type SearchText,
} from './json-model.js'
import styles from './json-viewer.scss?inline'
import { jsonViewerMessages } from './messages.js'

export type { JsonPathFormat, JsonPathSegment, JsonValueKind } from './json-model.js'
export { formatPath } from './json-model.js'

const COPIED_DURATION = 1200
/** Lines rendered above and below the visible ones, so a fast scroll does not show blank space. */
const OVERSCAN = 12
/** Lines rendered before the viewer has measured where it is (and on the server). */
const INITIAL_WINDOW = 60
/**
 * Tallest the line box is allowed to be. Firefox stops an element at about 17.9M px, so beyond this the scroll space is
 * compressed: a pixel of scroll moves more than a pixel of lines, and every line stays reachable.
 */
const SCROLL_HEIGHT_LIMIT = 15_000_000
/** Longest text put in a truncated value's tooltip. */
const TITLE_LIMIT = 2000
/** Values longer than this get a tooltip, since a line never wraps. */
const TITLE_THRESHOLD = 60

export interface JsonViewerCopiedEventDetail {
  /** What reached the clipboard. */
  text: string
  /** `path` for a copied path, `value` for a copied value. */
  kind: 'path' | 'value'
  /** Path of the node, as segments. */
  path: JsonPathSegment[]
}

export interface JsonViewerExpansionChangeEventDetail {
  /** Path of the branch, written in `path-format`. */
  path: string
  /** Path of the branch, as segments. */
  segments: JsonPathSegment[]
  expanded: boolean
}

/** Events fired by {@link JsonViewer}, keyed for `addEventListener`. */
export interface JsonViewerEventMap {
  copied: CustomEvent<JsonViewerCopiedEventDetail>
  'copy-error': CustomEvent<{ error: unknown }>
  'expansion-change': CustomEvent<JsonViewerExpansionChangeEventDetail>
}

export interface JsonViewer {
  addEventListener: TypedAddEventListener<JsonViewer, JsonViewerEventMap>
  removeEventListener: TypedRemoveEventListener<JsonViewer, JsonViewerEventMap>
}

/**
 * A collapsible, searchable JSON tree. Every line can copy its path or its value.
 *
 * Hand it any JSON value through `data`, as a property or as a JSON string in the attribute:
 *
 * ```html
 * <c2-json-viewer data='{"user":{"name":"Ada","roles":["admin"]}}'></c2-json-viewer>
 * ```
 *
 * The top-level entries of an object or array are the first lines; a branch shows its size while collapsed.
 * `expand-depth` decides how many levels start open, and `expandAll()` / `collapseAll()` reset every branch.
 * A branch with more than `page-size` children shows that many and a "show more" line for the rest.
 *
 * `search` highlights every key and value containing the text (case-insensitive) and opens the branches on the
 * way to each match; `filter` also hides the lines that lead to no match. The viewer has no search box of its
 * own, so pair it with `c2-search-field`. `searchMatches` lists the paths that matched.
 *
 * Only the lines in view are rendered, so a document with hundreds of thousands of visible lines scrolls like a short
 * one; each line is one row high and a long value is cut off with an ellipsis (its full text is in the tooltip and in
 * "copy value"). Treat `data` as immutable: assign a new value rather than mutating the current one, since the viewer
 * caches each object's keys.
 *
 * Paths are written as JSONPath (`$.user.roles[0]`) or, with `path-format="pointer"`, as JSON Pointer
 * (`/user/roles/0`). A circular reference shows as `[Circular]` rather than recursing.
 *
 * ### Keyboard
 *
 * Arrow Up and Down walk the lines. Arrow Right opens a branch, then moves to its first child; Arrow Left closes
 * it, then moves to its parent. Page Up and Page Down move a screen at a time, Home and End jump to the ends, Enter and Space toggle a branch (or reveal the
 * rest of a long one), `*` opens every sibling. `C` (or Ctrl/Cmd + C) copies the focused line's value, `P` its path.
 *
 * @tag c2-json-viewer
 *
 * @slot empty - Shown instead of the tree while `data` is undefined.
 *
 * @csspart tree - The scrolling container holding the lines.
 * @csspart row - One line of the tree: a key with its value or its fold toggle, or the "show more" line of a long list.
 * @csspart key - The key of a line.
 * @csspart value - The value of a leaf, or the size summary of a branch.
 * @csspart twisty - The box at the start of every line that holds the expand arrow of a branch (empty on a leaf, so keys line up). Hide it with `::part(twisty) { display: none }`: its width and gap go with it.
 * @csspart actions - The copy buttons at the end of a line, shown on hover and focus. Hide both with `::part(actions) { display: none }`; the `C` and `P` keys still copy.
 * @csspart copy-path-button - The "copy path" button of a line. Hide it with `::part(copy-path-button) { display: none }`.
 * @csspart copy-value-button - The "copy value" button of a line. Hide it with `::part(copy-value-button) { display: none }`.
 *
 * @event {CustomEvent<JsonViewerCopiedEventDetail>} copied - Fired after a path or value reached the clipboard.
 * @event {CustomEvent<{ error: unknown }>} copy-error - Fired when the clipboard write failed.
 * @event {CustomEvent<JsonViewerExpansionChangeEventDetail>} expansion-change - Fired after the user opens or closes a branch. Does not bubble.
 *
 * @cssproperty {color} [--c2-json-viewer--background-color=#ffffff] - Background of the viewer.
 * @cssproperty {color} [--c2-json-viewer--color=#18181b] - Text colour, and the colour of punctuation.
 * @cssproperty {font-family} [--c2-json-viewer--font-family=ui-monospace, SFMono-Regular, Menlo, Consolas, monospace] - Font of every line.
 * @cssproperty {font-size} [--c2-json-viewer--font-size=12px] - Font size of every line.
 * @cssproperty {line-height} [--c2-json-viewer--line-height=1.6] - Line height of every line.
 * @cssproperty {border} [--c2-json-viewer--border=1px solid #e4e4e7] - Border around the viewer.
 * @cssproperty {border-radius} [--c2-json-viewer--border-radius=8px] - Corner radius of the viewer.
 * @cssproperty {padding} [--c2-json-viewer--padding=6px] - Space around the lines.
 * @cssproperty {pixel} --c2-json-viewer--max-height - Height at which the viewer starts scrolling.
 * @cssproperty {pixel} [--c2-json-viewer__row--height=24px] - Height of every line. Lines never wrap, which is what lets the viewer render only the ones in view.
 * @cssproperty {padding} [--c2-json-viewer__row--padding-inline=6px] - Horizontal space inside a line.
 * @cssproperty {pixel} [--c2-json-viewer__row--indent=16px] - Indentation per level of depth.
 * @cssproperty {border-radius} [--c2-json-viewer__row--border-radius=4px] - Corner radius of a hovered or focused line.
 * @cssproperty {color} [--c2-json-viewer__row__hover--background-color=#f4f4f5] - Background of the hovered line.
 * @cssproperty {outline} [--c2-json-viewer__row__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Ring around the keyboard-focused line.
 * @cssproperty {color} [--c2-json-viewer__twisty--color=#71717a] - Colour of the expand arrow.
 * @cssproperty {color} [--c2-json-viewer__key--color=#6f42c1] - Colour of object keys.
 * @cssproperty {color} [--c2-json-viewer__index--color=#71717a] - Colour of array indexes.
 * @cssproperty {color} [--c2-json-viewer__string--color=#116329] - Colour of string values.
 * @cssproperty {color} [--c2-json-viewer__number--color=#0550ae] - Colour of number values.
 * @cssproperty {color} [--c2-json-viewer__boolean--color=#b35900] - Colour of `true` and `false`.
 * @cssproperty {color} [--c2-json-viewer__null--color=#71717a] - Colour of `null` and `[Circular]`.
 * @cssproperty {color} [--c2-json-viewer__summary--color=#71717a] - Colour of a branch's size summary.
 * @cssproperty {color} [--c2-json-viewer__match--background-color=rgba(250, 204, 21, 0.4)] - Highlight behind search matches.
 * @cssproperty {color} --c2-json-viewer__match--color - Text colour of search matches. Defaults to the token colour.
 * @cssproperty {color} [--c2-json-viewer__more--color=rgb(2, 101, 220)] - Colour of the "show more" line.
 * @cssproperty {color} [--c2-json-viewer__action--color=#71717a] - Colour of the copy buttons.
 * @cssproperty {color} [--c2-json-viewer__action__hover--background-color=#e4e4e7] - Background of a hovered copy button.
 * @cssproperty {color} [--c2-json-viewer__action__copied--color=rgb(0, 122, 77)] - Colour of a copy button after a successful copy.
 * @cssproperty {color} [--c2-json-viewer__empty--color=#71717a] - Colour of the empty message.
 * @cssproperty {padding} [--c2-json-viewer__empty--padding=18px] - Space around the empty message.
 */
@customElement('c2-json-viewer')
export class JsonViewer extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** The JSON value to show. As an attribute it is parsed as JSON. */
  @property({ converter: jsonPropertyConverter }) data: unknown

  /** How many levels start open: 1 shows the top-level entries closed, 2 also opens them. Applied when `data` changes. */
  @property({ type: Number, attribute: 'expand-depth' }) expandDepth = 2

  /** Highlights the keys and values containing this text and opens the branches leading to them. */
  @property({ type: String }) search = ''

  /** With `search`, hides every line that leads to no match. */
  @property({ type: Boolean }) filter = false

  /** Shows object keys in alphabetical order rather than insertion order. */
  @property({ type: Boolean, attribute: 'sort-keys' }) sortKeys = false

  /** How copied and reported paths are written: `jsonpath` (`$.a[0]`) or `pointer` (`/a/0`). */
  @property({ type: String, attribute: 'path-format' }) pathFormat: JsonPathFormat = 'jsonpath'

  /** How many children of a branch are shown before a "show more" line. */
  @property({ type: Number, attribute: 'page-size' }) pageSize = 100

  /** Accessible name of the tree. "JSON" (its `label` message) when empty. */
  @property({ type: String }) label = ''

  /** The viewer's interface text, in the language of the nearest `lang`; shared with companion elements. */
  protected readonly msg = new LocalizeController(this, jsonViewerMessages)

  /** Branches opened or closed by the user, overriding the depth rule. */
  @state() private overrides = new Map<string, boolean>()
  /** Branches toggled while a search is active; dropped with the search so the earlier expansion comes back. */
  @state() private searchOverrides = new Map<string, boolean>()
  /** Branches below this level start closed. Reset from `expandDepth` with the data. */
  @state() private openDepth = 2
  @state() private pages = new Map<string, number>()
  @state() private focusedId: string | undefined
  @state() private copied: { id: string; kind: 'path' | 'value' } | undefined

  /** Measured from a rendered line, so a themed `--c2-json-viewer__row--height` or font size is honoured. */
  @state() private rowHeight = 24
  @state() private windowStart = 0
  @state() private windowEnd = INITIAL_WINDOW
  /** Where the first windowed line is drawn, in pixels from the top of the line box. */
  @state() private windowOffset = 0
  /** Height of the visible part of the line box, from the last window update. */
  private viewportHeight = 0

  @query('.tree') private treeElement?: HTMLElement
  @query('.scroller') private scrollerElement?: HTMLElement

  private searchResult: SearchResult | undefined
  private matchSet = new Set<string>()
  private visible: Set<string> | undefined
  private rows: JsonRow[] = []
  /** Index of the focused line in `rows`, kept with `focusedId`. */
  private focusedIndex = -1
  private rowsChanged = false
  private copiedTimer: ReturnType<typeof setTimeout> | undefined
  private frame = 0
  private resizeObserver: ResizeObserver | undefined

  /**
   * The value the lines are built from: `data` here. A companion element overrides it (with {@link sourceChanged}) to
   * show a value derived from its own input, as `c2-schema-tree` shows the properties of a schema.
   */
  protected get source(): unknown {
    return this.data
  }

  /** Whether an update brings a new {@link source}, which resets the expansion. */
  protected sourceChanged(changed: PropertyValues<this>): boolean {
    return changed.has('data')
  }

  /** The tree's accessible name. */
  protected get treeLabel(): string {
    return this.label || this.msg.t('label')
  }

  /** What `search` matches for a line in place of its key and value; unset here. */
  protected searchText?: SearchText

  /** Paths of the nodes matching `search`, in document order, written in `path-format`. */
  get searchMatches(): string[] {
    return (this.searchResult?.matches ?? []).map((id) => formatPath(this.segmentsOf(id), this.pathFormat))
  }

  /** `page-size` as a positive whole number, so a zero, negative or fractional value still pages forward. */
  private get pageStep(): number {
    const size = Math.floor(this.pageSize)
    return size >= 1 ? size : 100
  }

  /** Opens every branch. */
  expandAll(): void {
    this.openDepth = Number.POSITIVE_INFINITY
    this.overrides = new Map()
    this.searchOverrides = new Map()
  }

  /** Closes every branch, leaving the top-level entries. */
  collapseAll(): void {
    this.openDepth = 1
    this.overrides = new Map()
    this.searchOverrides = new Map()
  }

  override connectedCallback() {
    super.connectedCallback()
    if (isServer) return
    // Capture catches the scroll of any ancestor (and of the host itself), since scroll events do not bubble.
    // modern-web-ignore: scroll-listener-visual drives the virtualized line window (which rows are rendered), not a visual effect
    window.addEventListener('scroll', this.scheduleWindow, { capture: true, passive: true })
    window.addEventListener('resize', this.scheduleWindow, { passive: true })
    this.resizeObserver ??= new ResizeObserver(this.scheduleWindow)
    this.resizeObserver.observe(this)
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    clearTimeout(this.copiedTimer)
    cancelAnimationFrame(this.frame)
    this.frame = 0
    window.removeEventListener('scroll', this.scheduleWindow, { capture: true })
    window.removeEventListener('resize', this.scheduleWindow)
    this.resizeObserver?.disconnect()
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    const sourceChanged = this.sourceChanged(changed)
    if (sourceChanged || changed.has('expandDepth')) {
      this.openDepth = this.expandDepth
      this.overrides = new Map()
      this.pages = new Map()
    }
    const source = this.source
    if (sourceChanged || changed.has('search') || changed.has('sortKeys') || changed.has('filter')) {
      const query = this.search.trim()
      this.searchOverrides = new Map()
      this.searchResult = query ? search(source, query, this.sortKeys, this.searchText) : undefined
      this.matchSet = new Set(this.searchResult?.matches)
      this.visible = this.searchResult && this.filter ? filterVisible(source, this.searchResult, this.sortKeys) : undefined
    }
    // Focus, copy feedback and scrolling change none of the lines, so they skip the flatten.
    const structural = ['data', 'expandDepth', 'search', 'filter', 'sortKeys', 'pageSize', 'overrides', 'searchOverrides', 'openDepth', 'pages']
    this.rowsChanged = sourceChanged || structural.some((key) => changed.has(key as keyof JsonViewer))
    if (!this.rowsChanged) return
    this.rows = flatten(
      source,
      {
        isExpanded: (id, level) => this.isExpanded(id, level),
        limit: (id) => Math.max(this.pages.get(id) ?? this.pageStep, (this.searchResult?.deepest.get(id) ?? -1) + 1),
        visible: this.visible,
      },
      this.sortKeys,
    )
    // One scan per structural change; a map from id to index would cost more than the flatten itself.
    this.focusedIndex = this.focusedId === undefined ? -1 : this.rows.findIndex((row) => row.id === this.focusedId)
    if (this.focusedIndex === -1) {
      this.focusedIndex = this.rows.length ? 0 : -1
      this.focusedId = this.rows[0]?.id
    }
  }

  private setFocused(row: JsonRow) {
    this.focusedId = row.id
    this.focusedIndex = row.index
  }

  protected override updated() {
    const line = this.treeElement?.querySelector<HTMLElement>('.row')
    const height = line?.offsetHeight
    if (height && height !== this.rowHeight) this.rowHeight = height
    if (this.rowsChanged) {
      this.rowsChanged = false
      this.scheduleWindow()
    }
  }

  private scheduleWindow = () => {
    if (!this.frame) this.frame = requestAnimationFrame(this.updateWindow)
  }

  /** Height of the line box: every line, until that outgrows {@link SCROLL_HEIGHT_LIMIT}. */
  private get boxHeight(): number {
    return Math.min(this.rows.length * this.rowHeight, SCROLL_HEIGHT_LIMIT)
  }

  /**
   * Which line (fractional) sits at scroll offset `y`. The scroll range maps onto the line range, so the top shows the
   * first line and the bottom the last; without compression this is simply `y / rowHeight`.
   */
  private lineAt(y: number, viewport: number): number {
    const range = this.boxHeight - viewport
    const lines = this.rows.length * this.rowHeight - viewport
    return range > 0 && lines > 0 ? (y * lines) / (range * this.rowHeight) : y / this.rowHeight
  }

  /** The inverse of {@link lineAt}: the scroll offset at which `line` is the first one shown. */
  private offsetOf(line: number, viewport: number): number {
    const range = this.boxHeight - viewport
    const lines = this.rows.length * this.rowHeight - viewport
    return range > 0 && lines > 0 ? (line * this.rowHeight * range) / lines : line * this.rowHeight
  }

  /** Works out which lines intersect both the viewport and the viewer's own scroll box. */
  private updateWindow = () => {
    this.frame = 0
    const tree = this.treeElement
    const scroller = this.scrollerElement
    if (!tree || !scroller) return
    const box = tree.getBoundingClientRect()
    const clip = scroller.getBoundingClientRect()
    const top = Math.max(0, clip.top)
    const bottom = Math.min(window.innerHeight, clip.bottom)
    // Off screen: keep the current lines until it scrolls back into view.
    if (bottom <= top) return
    const viewport = Math.min(clip.height, bottom - top)
    const y = top - box.top
    const first = this.lineAt(y, viewport)
    const start = Math.max(0, Math.floor(first) - OVERSCAN)
    const end = Math.min(this.rows.length, Math.ceil(first + viewport / this.rowHeight) + OVERSCAN)
    // The window is drawn so that line `first` lands exactly at `y`; lines then scroll 1:1 until the next update.
    const offset = Math.max(0, Math.round(y - (first - start) * this.rowHeight))
    this.viewportHeight = viewport
    if (start !== this.windowStart) this.windowStart = start
    if (end !== this.windowEnd) this.windowEnd = end
    if (offset !== this.windowOffset) this.windowOffset = offset
  }

  private isExpanded(id: string, level: number): boolean {
    if (this.searchResult) {
      const toggled = this.searchOverrides.get(id)
      if (toggled !== undefined) return toggled
      if (this.searchResult.deepest.has(id)) return true
    }
    return this.overrides.get(id) ?? level < this.openDepth
  }

  override render() {
    const source = this.source
    if (source === undefined) {
      return html`<div class="empty" part="tree"><slot name="empty">${this.msg.t('noData')}</slot></div>`
    }
    const rootKind = kindOf(source)
    if (isBranch(rootKind) && this.rows.length === 0 && !this.searchResult) {
      return html`<div class="empty" part="tree">${rootKind === 'array' ? '[]' : '{}'}</div>`
    }
    if (this.rows.length === 0) {
      return html`<div class="tree" part="tree" role="tree" aria-label=${this.treeLabel}><div class="empty" role="none">${this.msg.t('noMatch')}</div></div>`
    }
    // The window's lines sit in normal flow between padding standing for the lines above and below, so the viewer
    // still takes its width from its content. The focused line is rendered too wherever it is, so keyboard focus
    // survives scrolling it out of view; outside the window it is placed absolutely.
    const end = Math.min(this.windowEnd, this.rows.length)
    const start = Math.min(this.windowStart, end)
    const indices: number[] = []
    for (let i = start; i < end; i++) indices.push(i)
    // Kept in document order: if it were appended, `repeat` would move its node once the window reaches it, and
    // moving a focused node drops focus.
    const focused = this.focusedIndex
    if (focused >= 0 && focused < start) indices.unshift(focused)
    else if (focused >= end && focused < this.rows.length) indices.push(focused)
    const h = this.rowHeight
    // Before the first measurement (and on the server) the window starts at the top, where the offset is 0.
    const before = start === this.windowStart ? this.windowOffset : Math.round(this.offsetOf(start, this.viewportHeight))
    const after = Math.max(0, this.boxHeight - before - (end - start) * h)
    // The scroller lives in the shadow root, with `tabindex="-1"`: Firefox makes any scroll container a tab stop, and
    // the host must not become one (nor carry an attribute the author did not write).
    return html`
      <div class="scroller" part="tree" tabindex="-1" @scroll=${this.scheduleWindow}>
        <div
          class="tree"
          role="tree"
          aria-label=${this.treeLabel}
          style="padding-top: ${before}px; padding-bottom: ${after}px"
          @keydown=${this.onKeydown}
          @click=${this.onClick}
          @focusin=${this.onFocusin}
        >
          ${repeat(
            indices,
            (index) => this.rows[index].id,
            (index) => this.renderRow(this.rows[index], index, index < start || index >= end),
          )}
        </div>
      </div>
    `
  }

  private renderRow(row: JsonRow, index: number, pinned: boolean): TemplateResult {
    const matched = this.matchSet.has(row.id)
    const style = pinned ? `--level: ${row.level}; transform: translateY(${Math.round(this.offsetOf(index, this.viewportHeight))}px)` : `--level: ${row.level}`
    const branch = isBranch(row.kind)
    const focused = row.id === this.focusedId
    if (row.more !== undefined) {
      return html`<div
        class="row more ${pinned ? 'pinned' : ''}"
        part="row"
        role="treeitem"
        data-id=${row.id}
        data-index=${index}
        aria-level=${row.level}
        aria-posinset=${row.posinset}
        aria-setsize=${row.setsize}
        tabindex=${focused ? 0 : -1}
        style=${style}
      >
        <span class="twisty" part="twisty" aria-hidden="true"></span>
        <span class="more-label">${this.msg.t('showMore', Math.min(row.more, this.pageStep), row.more)}</span>
      </div>`
    }
    const copied = this.copied?.id === row.id ? this.copied.kind : undefined
    return html`<div
      class="row ${matched ? 'matched' : ''} ${pinned ? 'pinned' : ''}"
      part="row"
      role="treeitem"
      data-id=${row.id}
      data-index=${index}
      aria-level=${row.level}
      aria-posinset=${row.posinset}
      aria-setsize=${row.setsize}
      aria-expanded=${branch && row.size > 0 ? String(row.expanded) : nothing}
      aria-keyshortcuts="C P"
      tabindex=${focused ? 0 : -1}
      style=${style}
    >
      <span class="twisty ${branch && row.size > 0 ? 'branch' : ''}" part="twisty" aria-hidden="true">
        ${
          branch && row.size > 0
            ? html`<svg viewBox="0 0 16 16" width="12" height="12">
                <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
              </svg>`
            : nothing
        }
      </span>
      ${this.renderKey(row)} ${this.renderValue(row)}
      <span class="actions" part="actions" aria-hidden="true">
        ${this.renderAction('path', copied === 'path')} ${this.renderAction('value', copied === 'value')}
      </span>
    </div>`
  }

  /** The key of a line and its colon; nothing for the root. */
  protected renderKey(row: JsonRow): TemplateResult | typeof nothing {
    return row.key === undefined
      ? nothing
      : html`<span class="key ${typeof row.key === 'number' ? 'index' : ''}" part="key">${this.highlight(String(row.key))}</span><span class="colon">:</span>`
  }

  /** What follows the key: a leaf's value or a branch's size summary. */
  protected renderValue(row: JsonRow): TemplateResult {
    switch (row.kind) {
      case 'object':
      case 'array': {
        const [open, close] = row.kind === 'array' ? ['[', ']'] : ['{', '}']
        const count = row.kind === 'array' ? this.msg.t('itemCount', row.size) : this.msg.t('keyCount', row.size)
        if (row.size === 0) return html`<span class="value summary" part="value">${open}${close}</span>`
        return html`<span class="value summary" part="value">${open}${row.expanded ? nothing : html`…${close}`} <span class="count">${count}</span></span>`
      }
      default: {
        const text = leafText(row.value, row.kind)
        const title = text.length > TITLE_THRESHOLD ? text.slice(0, TITLE_LIMIT) : nothing
        if (row.kind === 'string') return html`<span class="value string" part="value" title=${title}>"${this.highlight(text)}"</span>`
        return html`<span class="value ${row.kind}" part="value" title=${title}>${this.highlight(text)}</span>`
      }
    }
  }

  private renderAction(kind: 'path' | 'value', copied: boolean): TemplateResult {
    const label = kind === 'path' ? this.msg.t('copyPath') : this.msg.t('copyValue')
    return html`<span
      class="action ${copied ? 'copied' : ''}"
      part=${kind === 'path' ? 'copy-path-button' : 'copy-value-button'}
      data-action=${kind}
      title=${copied ? this.msg.t('copied') : label}
    >
      ${
        copied
          ? html`<svg viewBox="0 0 16 16" width="12" height="12">
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>`
          : kind === 'path'
            ? html`<svg viewBox="0 0 16 16" width="12" height="12">
                <path
                  d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 014.5 9l1-1"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.4"
                  stroke-linecap="round"
                />
              </svg>`
            : html`<svg viewBox="0 0 16 16" width="12" height="12">
                <rect x="5.5" y="5.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4" />
                <path d="M10.5 3.5h-6a1 1 0 00-1 1v6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
              </svg>`
      }
    </span>`
  }

  /** Wraps each case-insensitive occurrence of the search text in a `<mark>`. */
  protected highlight(text: string): TemplateResult | string {
    const query = this.search.trim().toLowerCase()
    if (!query) return text
    const lower = text.toLowerCase()
    const parts: (TemplateResult | string)[] = []
    let from = 0
    for (let at = lower.indexOf(query); at !== -1; at = lower.indexOf(query, from)) {
      parts.push(text.slice(from, at), html`<mark part="match">${text.slice(at, at + query.length)}</mark>`)
      from = at + query.length
    }
    if (from === 0) return text
    parts.push(text.slice(from))
    return html`${parts}`
  }

  private rowOf(event: Event): JsonRow | undefined {
    const element = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.dataset.id !== undefined)
    const row = element ? this.rows[Number(element.dataset.index)] : undefined
    return row?.id === element?.dataset.id ? row : undefined
  }

  private onFocusin = (event: FocusEvent) => {
    const row = this.rowOf(event)
    if (row) this.setFocused(row)
  }

  private onClick = (event: MouseEvent) => {
    const row = this.rowOf(event)
    if (!row) return
    this.setFocused(row)
    const action = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.dataset.action !== undefined)?.dataset.action
    if (action === 'path' || action === 'value') {
      void this.copy(row, action)
      return
    }
    this.activate(row)
  }

  private onKeydown = (event: KeyboardEvent) => {
    const index = this.focusedIndex
    const row = this.rows[index]
    if (!row) return
    const page = Math.max(1, Math.floor((this.scrollerElement?.clientHeight ?? 0) / this.rowHeight) - 1)
    const branch = isBranch(row.kind) && row.size > 0
    const modifier = event.ctrlKey || event.metaKey
    let target: JsonRow | undefined
    switch (event.key) {
      case 'ArrowDown':
        target = this.rows[index + 1]
        break
      case 'ArrowUp':
        target = this.rows[index - 1]
        break
      case 'PageDown':
        target = this.rows[Math.min(this.rows.length - 1, index + page)]
        break
      case 'PageUp':
        target = this.rows[Math.max(0, index - page)]
        break
      case 'Home':
        target = this.rows[0]
        break
      case 'End':
        target = this.rows[this.rows.length - 1]
        break
      case 'ArrowRight':
        if (branch && !row.expanded) this.toggle(row, true)
        else if (branch && this.rows[index + 1]?.level === row.level + 1) target = this.rows[index + 1]
        break
      case 'ArrowLeft':
        if (branch && row.expanded) this.toggle(row, false)
        else target = this.parentOf(index)
        break
      case 'Enter':
      case ' ':
        this.activate(row)
        break
      case '*':
        for (const sibling of this.siblingsOf(index)) if (isBranch(sibling.kind) && sibling.size > 0 && !sibling.expanded) this.toggle(sibling, true)
        break
      case 'c':
      case 'C':
        // Leave Ctrl/Cmd + C alone while the user has text selected: they are copying that.
        if (row.more !== undefined || event.altKey || (modifier && getSelection()?.toString())) return
        void this.copy(row, 'value')
        break
      case 'p':
      case 'P':
        if (modifier || row.more !== undefined || event.altKey) return
        void this.copy(row, 'path')
        break
      default:
        return
    }
    event.preventDefault()
    if (target) void this.focusRow(target)
  }

  private parentOf(index: number): JsonRow | undefined {
    return this.rows[index].parent
  }

  private siblingsOf(index: number): JsonRow[] {
    const level = this.rows[index].level
    const parent = this.parentOf(index)
    const start = parent ? parent.index + 1 : 0
    const siblings: JsonRow[] = []
    for (let i = start; i < this.rows.length && this.rows[i].level >= level; i++) if (this.rows[i].level === level) siblings.push(this.rows[i])
    return siblings
  }

  private activate(row: JsonRow) {
    if (row.more !== undefined) {
      const parentId = row.id.slice(MORE_PREFIX.length)
      const shown = row.setsize - 1
      this.pages = new Map(this.pages).set(parentId, shown + this.pageStep)
      // The "show more" line is replaced by the first line it revealed; move focus there rather than losing it.
      void this.updateComplete.then(() => {
        const next = this.rows[row.index]
        if (next) void this.focusRow(next)
      })
      return
    }
    if (isBranch(row.kind) && row.size > 0) this.toggle(row, !row.expanded)
  }

  private toggle(row: JsonRow, expanded: boolean) {
    if (this.searchResult) this.searchOverrides = new Map(this.searchOverrides).set(row.id, expanded)
    else this.overrides = new Map(this.overrides).set(row.id, expanded)
    const segments = this.segmentsOf(row.id)
    this.dispatchEvent(
      new CustomEvent<JsonViewerExpansionChangeEventDetail>('expansion-change', {
        detail: { path: formatPath(segments, this.pathFormat), segments, expanded },
      }),
    )
  }

  private async focusRow(row: JsonRow) {
    this.setFocused(row)
    await this.updateComplete
    const line = this.renderRoot.querySelector<HTMLElement>(`[data-id="${CSS.escape(row.id)}"]`)
    line?.focus({ preventScroll: true })
    line?.scrollIntoView({ block: 'nearest' })
  }

  private async copy(row: JsonRow, kind: 'path' | 'value') {
    const path = this.segmentsOf(row.id)
    const text = kind === 'path' ? formatPath(path, this.pathFormat) : this.copyValue(row)
    try {
      if (!navigator.clipboard) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(text)
    } catch (error) {
      this.dispatchEvent(new CustomEvent('copy-error', { detail: { error }, bubbles: true, composed: true }))
      return
    }
    this.copied = { id: row.id, kind }
    clearTimeout(this.copiedTimer)
    this.copiedTimer = setTimeout(() => (this.copied = undefined), COPIED_DURATION)
    this.dispatchEvent(new CustomEvent<JsonViewerCopiedEventDetail>('copied', { detail: { text, kind, path }, bubbles: true, composed: true }))
  }

  /** What "copy value" puts on the clipboard for a line. */
  protected copyValue(row: JsonRow): string {
    return copyText(row.value)
  }

  /** The path a line reports (copied, in `expansion-change`, in `searchMatches`), from its pointer. */
  protected segmentsOf(id: string): JsonPathSegment[] {
    const segments: JsonPathSegment[] = []
    let node: unknown = this.data
    for (const raw of id.split('/').slice(1)) {
      const key = raw.replace(/~1/g, '/').replace(/~0/g, '~')
      if (Array.isArray(node)) {
        segments.push(Number(key))
        node = node[Number(key)]
      } else {
        segments.push(key)
        node = node !== null && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined
      }
    }
    return segments
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-json-viewer': JsonViewer
  }
}
