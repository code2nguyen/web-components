import { html, nothing, svg, unsafeCSS } from 'lit'
import { styleMap } from 'lit/directives/style-map.js'
import type { ClassInfo } from 'lit/directives/class-map.js'
import { customElement } from '@c2n/core/element-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { isComposingKey } from '@c2n/core/dom-helper.js'
import { isApplePlatform } from '@c2n/core/shortcut-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type { TopicEntry } from './entry'
import { resolveSides } from './layout'
import { MindMap, type MindMapEventMap } from './mind-map'
import { mindMapEditorMessages } from './mind-map-editor-messages'
import type { MindMapAction, MindMapNode, MindMapSide } from './mind-map-types'
import { childrenOf, labelOf, newId, parseOutline, pathTo, updateNode } from './tree'
import { countDescendants, insertNodes, moveNode, removeNode } from './tree-edits'
import styles from './mind-map-editor.scss?inline'

/** Events fired by {@link MindMapEditor}, keyed for `addEventListener`: those of `c2-mind-map`, for every edit. */
export type MindMapEditorEventMap = MindMapEventMap

export interface MindMapEditor {
  addEventListener: TypedAddEventListener<MindMapEditor, MindMapEditorEventMap>
  removeEventListener: TypedRemoveEventListener<MindMapEditor, MindMapEditorEventMap>
}

interface Snapshot {
  doc: MindMapNode
  selected: string
}

interface Editing {
  id: string
  draft: string
  /** Where the caret goes when the editor opens: `all` selects the text, `end` puts the caret after it. */
  caret: 'all' | 'end'
}

interface Drag {
  id: string
  pointerId: number
  startX: number
  startY: number
  active: boolean
  /** The pointer, relative to the centre of the central topic. */
  point: { x: number; y: number }
  target: { id: string; mode: 'into' | 'before' | 'after' } | null
}

const HISTORY_LIMIT = 100
/** Pointer travel before a press on a topic becomes a drag. */
const DRAG_THRESHOLD = 4

const plusIcon = svg`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8M8 4v8" /></svg>`

/**
 * A `c2-mind-map` the user edits, with the keyboard as in XMind and Miro: add, rename, move, colour and delete topics,
 * undo, and paste an outline. Everything else is `c2-mind-map`: the same `data`, layouts, folding and variables.
 *
 * The map keeps its own copy, so typing and undo never wait for the app: every edit fires a cancelable `before-change`
 * and then `change` with the new `data`, which is where an app saves it. Setting `data` again replaces the map and
 * clears the undo history.
 *
 * ```html
 * <c2-mind-map-editor label="Q3 launch plan" controls data='{"id":"root","label":"Q3 launch"}'></c2-mind-map-editor>
 * ```
 *
 * ### Keyboard
 *
 * On top of the keys of `c2-mind-map`: Tab or Insert adds a subtopic, Enter a sibling after (Shift+Enter before), F2 or
 * typing edits the label, Delete or Backspace removes the topic, Alt + the arrows move it (↑ ↓ reorder, toward the
 * centre promotes, away from it nests it in the previous sibling), Ctrl/⌘+Z undoes and Ctrl/⌘+Shift+Z redoes, and
 * paste adds an indented list as subtopics. **Because Tab adds a subtopic, it does not leave the map: Escape moves
 * focus to the canvas, and from there Tab leaves.** Insert is the alternative to Tab. While typing a label, Enter
 * commits, Shift+Enter adds a line break, Tab commits and adds a subtopic and Escape cancels.
 *
 * A drag on a topic moves it: onto another topic makes it that topic's last subtopic, onto the upper or lower edge of
 * one puts it before or after it. Escape cancels the drag; `no-drag` turns it off.
 *
 * @tag c2-mind-map-editor
 *
 * @csspart editor - The text field a label is typed in.
 * @csspart add - The round "+" on the selected topic.
 * @csspart ghost - The label that follows the pointer while a topic is dragged.
 *
 * @event {CustomEvent<MindMapBeforeChangeEventDetail>} before-change - Fired before an edit, with `{ action }`. Cancelable: `preventDefault()` vetoes the edit.
 * @event {CustomEvent<MindMapChangeEventDetail>} change - Fired after an edit, with `{ data, action }`: `data` is the new map, to save. `action` is `{ type, node, parent, index }`; `type` is `add`, `edit`, `delete`, `move`, `collapse`, `expand`, `color`, `paste`, `undo` or `redo`.
 * @event {CustomEvent<MindMapNodeEventDetail>} node-click - Fired when a topic is clicked, with `{ node }`.
 *
 * @cssproperty {opacity} [--c2-mind-map__topic__dragging--opacity=0.4] - The topic being dragged, at its old place.
 * @cssproperty {background} [--c2-mind-map__drop-target--background=#edf1fe] - The topic a dragged topic would land in.
 * @cssproperty {color} [--c2-mind-map__drop-line--color=#0265dc] - The dashed line and outline that show where a dragged topic lands.
 * @cssproperty {background} [--c2-mind-map__ghost--background=#ffffff] - The label following the pointer during a drag.
 * @cssproperty {color} [--c2-mind-map__ghost--color=#18181b]
 * @cssproperty {box-shadow} [--c2-mind-map__ghost--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {pixel} [--c2-mind-map__add--size=20px] - The round "+" on the selected topic.
 * @cssproperty {background} [--c2-mind-map__add--background=#0265dc]
 * @cssproperty {color} [--c2-mind-map__add--color=#ffffff]
 * @cssproperty {background} [--c2-mind-map__editor--background=#ffffff]
 * @cssproperty {color} [--c2-mind-map__editor--color=#18181b]
 * @cssproperty {color} [--c2-mind-map__editor--caret-color=#0265dc]
 * @cssproperty {outline} [--c2-mind-map__board__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Focus ring of the canvas, which holds focus after Escape.
 */
@customElement('c2-mind-map-editor')
export class MindMapEditor extends MindMap {
  static override styles = [MindMap.styles, unsafeCSS(styles)]

  private readonly editorMsg = new LocalizeController(this, mindMapEditorMessages)

  /** Turns off drag to move a topic, so a drag on a topic pans like a drag on the canvas. */
  @property({ type: Boolean, attribute: 'no-drag' }) noDrag = false

  #past: Snapshot[] = []
  #future: Snapshot[] = []
  #editing: Editing | null = null
  /** The editor is open but does not hold focus yet. */
  #editorOpening = false
  /** Escape moved focus to the canvas: no topic is a tab stop, so Tab leaves the map. */
  #escaped = false
  #drag: Drag | null = null
  #suppressClick = false

  // The base listens for what a map to read needs; the rest is listened for on the shadow root, which lives as long as
  // the element.
  protected override createRenderRoot() {
    const root = super.createRenderRoot()
    // In the capture phase, so that `c2-pan-zoom` already sees whether the topic is dragged or the canvas panned.
    root.addEventListener('pointerdown', this.#handlePointerDown as EventListener, { capture: true })
    root.addEventListener('pointermove', this.#handlePointerMove as EventListener)
    root.addEventListener('pointerup', this.#handlePointerUp as EventListener)
    root.addEventListener('pointercancel', this.#handlePointerCancel as EventListener)
    root.addEventListener('lostpointercapture', this.#handlePointerCancel as EventListener)
    root.addEventListener('dblclick', this.#handleDoubleClick as EventListener)
    root.addEventListener('focusin', this.#handleFocusIn as EventListener)
    root.addEventListener('focusout', this.#handleFocusOut as EventListener)
    return root
  }

  override connectedCallback(): void {
    super.connectedCallback()
    document.addEventListener('paste', this.#handlePaste)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    document.removeEventListener('paste', this.#handlePaste)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Public methods

  /** Adds a subtopic to `id` (the selected topic by default) and opens it in the editor. Returns the new id. */
  addChild(id: string = this.selectedId): string | null {
    this.sync()
    const entry = this.entries.get(id)
    if (!entry || !this.doc) return null
    const node: MindMapNode = { id: newId(), label: this.editorMsg.t('newTopic') }
    let doc = entry.level === 0 ? this.#pinSides(this.doc) : this.doc
    doc = insertNodes(doc, id, childrenOf(entry.node).length, [node])
    doc = unfolded(doc, id)
    const parent = pathTo(doc, id)!.pop()!
    const action: MindMapAction = { type: 'add', node, parent, index: childrenOf(parent).length - 1 }
    if (!this.commit(doc, action, this.editorMsg.t('added', labelOf(entry.node)))) return null
    this.#openEditor(node.id, node.label, 'all')
    return node.id
  }

  /**
   * Adds a sibling after `id` (the selected topic by default), or before it with `before`, and opens it in the
   * editor. On the central topic it adds a subtopic. Returns the new id.
   */
  addSibling(id: string = this.selectedId, before: boolean = false): string | null {
    this.sync()
    const entry = this.entries.get(id)
    if (!entry || !this.doc) return null
    if (!entry.parent) return this.addChild(id)
    const node: MindMapNode = { id: newId(), label: this.editorMsg.t('newTopic') }
    let doc = this.doc
    if (entry.level === 1) {
      doc = this.#pinSides(doc)
      if (this.layout === 'both') node.side = entry.side as MindMapSide
    }
    const index = entry.index + (before ? 0 : 1)
    doc = insertNodes(doc, entry.parent.id, index, [node])
    const parent = pathTo(doc, entry.parent.id)!.pop()!
    if (!this.commit(doc, { type: 'add', node, parent, index }, this.editorMsg.t('addedSibling', labelOf(entry.node)))) return null
    this.#openEditor(node.id, node.label, 'all')
    return node.id
  }

  /** Opens the inline editor on `id` (the selected topic by default). */
  edit(id: string = this.selectedId): void {
    this.sync()
    if (!this.entries.has(id)) return
    this.unfoldTo(id)
    this.selectTopic(id, true)
    this.#openEditor(id, this.entries.get(id)!.node.label, 'all')
  }

  /**
   * Removes `id` (the selected topic by default) and its subtopics. The central topic cannot be removed. (Named
   * `removeTopic` because `remove()` takes the element itself out of the page.)
   */
  removeTopic(id: string = this.selectedId): boolean {
    this.sync()
    const entry = this.entries.get(id)
    if (!entry?.parent || !this.doc) return false
    const siblings = this.siblingsOnSide(entry)
    const previous = siblings[siblings.indexOf(entry) - 1]
    const next = previous?.node.id ?? entry.parent.id
    const doc = removeNode(entry.level === 1 ? this.#pinSides(this.doc) : this.doc, id)
    const parent = pathTo(doc, entry.parent.id)!.pop()!
    const mod = isApplePlatform() ? '⌘' : this.editorMsg.t('ctrlKey')
    const announcement = this.editorMsg.t('deleted', labelOf(entry.node), entry.descendants, mod)
    return this.commit(doc, { type: 'delete', node: entry.node, parent, index: entry.index }, announcement, next)
  }

  /**
   * Sets the colour of the branch `id` belongs to (the selected topic by default): a colour is read on first-level
   * topics only, so a deeper topic colours its first-level ancestor's whole branch. `null` goes back to the branch
   * colours in turn. The central topic has no branch: it returns false.
   */
  setColor(id: string = this.selectedId, color: string | null = null): boolean {
    this.sync()
    let entry = this.entries.get(id)
    while (entry && entry.level > 1) entry = entry.parent ? this.entries.get(entry.parent.id) : undefined
    if (!entry || entry.level !== 1 || !this.doc) return false
    id = entry.node.id
    const doc = updateNode(this.doc, id, (node) => {
      const next = { ...node }
      if (color) next.color = color
      else delete next.color
      return next
    })
    const node = pathTo(doc, id)!.pop()!
    const parent = entry.parent ? pathTo(doc, entry.parent.id)!.pop()! : null
    return this.commit(doc, { type: 'color', node, parent, index: entry.index }, this.editorMsg.t('recoloured', labelOf(node)))
  }

  /** Undoes the last edit. Up to 100 edits are kept. */
  undo(): boolean {
    return this.#travel('undo')
  }

  /** Redoes the last undone edit. */
  redo(): boolean {
    return this.#travel('redo')
  }

  // ---------------------------------------------------------------------------------------------------------------
  // History

  /** @internal */
  protected override dataReplaced(): void {
    this.#past = []
    this.#future = []
    this.#editing = null
  }

  /** @internal Keeps the map as it was before each change, folds included. */
  protected override beforeCommit(action: MindMapAction): void {
    if (!this.doc) return
    const step = { doc: this.doc, selected: this.selectedId }
    if (action.type === 'undo' || action.type === 'redo') {
      const [from, to] = action.type === 'undo' ? [this.#past, this.#future] : [this.#future, this.#past]
      from.pop()
      to.push(step)
      this.#editing = null
      return
    }
    this.#past.push(step)
    if (this.#past.length > HISTORY_LIMIT) this.#past.shift()
    this.#future = []
  }

  #travel(direction: 'undo' | 'redo'): boolean {
    this.sync()
    const undo = direction === 'undo'
    const steps = undo ? this.#past : this.#future
    const step = steps[steps.length - 1]
    if (!step) {
      this.announce(this.editorMsg.t(undo ? 'nothingToUndo' : 'nothingToRedo'))
      return false
    }
    const action: MindMapAction = { type: direction, node: step.doc, parent: null, index: 0 }
    return this.commit(step.doc, action, this.editorMsg.t(undo ? 'undone' : 'redone'), step.selected)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Labels

  #openEditor(id: string, text: string, caret: Editing['caret']) {
    this.#editing = { id, draft: text, caret }
    this.#editorOpening = true
    this.focusTopic(id, true)
  }

  /** Closes the editor; `commit` saves the draft as the label when it changed and is not blank. */
  #closeEditor(commit: boolean, focus = true) {
    const editing = this.#editing
    if (!editing) return
    this.#editing = null
    if (focus) this.focusTopic(editing.id)
    this.requestUpdate()
    const entry = this.entries.get(editing.id)
    const label = editing.draft.trim()
    if (!commit || !entry || !this.doc || !label || label === entry.node.label) return
    const doc = updateNode(this.doc, editing.id, (node) => ({ ...node, label }))
    const node = pathTo(doc, editing.id)!.pop()!
    const parent = entry.parent ? pathTo(doc, entry.parent.id)!.pop()! : null
    this.commit(doc, { type: 'edit', node, parent, index: entry.index }, this.editorMsg.t('edited', label))
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Moves

  /** Gives every first-level topic an explicit side, so an edit among them does not rebalance the others. */
  #pinSides(doc: MindMapNode): MindMapNode {
    if (this.layout !== 'both') return doc
    const children = childrenOf(doc)
    if (children.every((child) => child.side === 'left' || child.side === 'right')) return doc
    return { ...doc, children: children.map((child) => ({ ...child, side: (this.entries.get(child.id)?.side as MindMapSide) ?? 'right' })) }
  }

  #move(entry: TopicEntry, parentId: string, index: number, side?: MindMapSide): boolean {
    if (!entry.parent || !this.doc) return false
    const touchesRoot = entry.level === 1 || parentId === this.doc.id
    let doc = touchesRoot ? this.#pinSides(this.doc) : this.doc
    doc = moveNode(doc, entry.node.id, parentId, index)
    if (doc === this.doc) return false
    doc = unfolded(doc, parentId)
    if (parentId === doc.id && this.layout === 'both')
      doc = updateNode(doc, entry.node.id, (node) => ({ ...node, side: side ?? (entry.side === 'center' ? 'right' : entry.side) }))
    const parent = pathTo(doc, parentId)!.pop()!
    const node = childrenOf(parent).find((child) => child.id === entry.node.id)!
    const newIndex = childrenOf(parent).indexOf(node)
    const reordered = parentId === entry.parent.id
    // Dropped where it already was (same parent, place and side): nothing to change, and no undo step.
    if (reordered && newIndex === entry.index && (parentId !== doc.id || (node.side ?? entry.side) === entry.side)) return false
    const action: MindMapAction = { type: 'move', node, parent, index: newIndex, from: { parent: entry.parent, index: entry.index } }
    let announcement = this.editorMsg.t('movedInto', labelOf(node), labelOf(parent))
    if (reordered) {
      const siblings = this.#sameSide(doc, node, parent)
      announcement = this.editorMsg.t('movedTo', labelOf(node), siblings.indexOf(node) + 1, siblings.length)
    }
    return this.commit(doc, action, announcement)
  }

  /** The siblings of `node` on its side of the map in `doc`, with the sides resolved as the layout will draw them. */
  #sameSide(doc: MindMapNode, node: MindMapNode, parent: MindMapNode): MindMapNode[] {
    const children = childrenOf(parent)
    if (parent.id !== doc.id) return children
    const sides = resolveSides(
      children.map((child) => ({ side: child.side, weight: 1 + countDescendants(child) })),
      this.layout,
    )
    const own = sides[children.indexOf(node)]
    return children.filter((_, i) => sides[i] === own)
  }

  /** Alt+↑ / Alt+↓: swaps places with the previous or next sibling on the same side. */
  #reorder(entry: TopicEntry, step: -1 | 1) {
    const siblings = this.siblingsOnSide(entry)
    const neighbour = siblings[siblings.indexOf(entry) + step]
    if (!neighbour || !entry.parent) return
    this.#move(entry, entry.parent.id, step < 0 ? neighbour.index : neighbour.index + 1, sideOf(entry))
  }

  /** Alt + the arrow toward the centre: the topic becomes the sibling after its parent. */
  #promote(entry: TopicEntry) {
    const parent = entry.parent ? this.entries.get(entry.parent.id) : undefined
    if (parent?.parent) this.#move(entry, parent.parent.id, parent.index + 1, sideOf(parent))
  }

  /** Alt + the arrow away from the centre: the topic becomes the last subtopic of its previous sibling. */
  #demote(entry: TopicEntry) {
    const siblings = this.siblingsOnSide(entry)
    const previous = siblings[siblings.indexOf(entry) - 1]
    if (previous) this.#move(entry, previous.node.id, childrenOf(previous.node).length)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Rendering

  protected override updated(): void {
    super.updated()
    // After Escape the canvas holds focus, with a role and a name while it does.
    const board = this.#board
    board?.classList.toggle('dragging', !!this.#drag?.active)
    for (const [name, value] of Object.entries({ tabindex: '-1', role: 'group', 'aria-label': this.editorMsg.t('canvas') })) {
      if (this.#escaped) board?.setAttribute(name, value)
      else board?.removeAttribute(name)
    }
  }

  get #board(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.board')
  }

  /** @internal */
  protected override get keyHelp(): string {
    return this.editorMsg.t('keyHelp')
  }

  /** @internal */
  protected override get tabStop(): string {
    return this.#escaped ? '' : super.tabStop
  }

  /** @internal Focuses the editor of the topic, when it is the one just opened. */
  protected override moveFocus(topic: HTMLElement): void {
    const field = topic.querySelector('textarea')
    if (!this.#editorOpening || !field) {
      super.moveFocus(topic)
      return
    }
    this.#editorOpening = false
    field.focus({ preventScroll: true })
    if (this.#editing?.caret === 'all') field.select()
    else field.setSelectionRange(field.value.length, field.value.length)
  }

  #canDrag(entry: TopicEntry): boolean {
    return !this.noDrag && entry.level > 0 && this.#editing?.id !== entry.node.id
  }

  /** @internal */
  protected override stateClasses(entry: TopicEntry): ClassInfo {
    const id = entry.node.id
    const drag = this.#drag?.active ? this.#drag : null
    return {
      'outer-left': entry.level === 0 && this.layout === 'left',
      editing: this.#editing?.id === id,
      draggable: this.#canDrag(entry),
      'drag-source': drag?.id === id,
      'drop-into': drag?.target?.id === id && drag.target.mode === 'into',
    }
  }

  /** @internal */
  protected override renderLabel(entry: TopicEntry): unknown {
    const editing = this.#editing
    if (editing?.id !== entry.node.id) return super.renderLabel(entry)
    return html`<span class="text" part="label">${`${editing.draft}\u200b`}</span
      ><textarea
        class="editor"
        part="editor"
        rows="1"
        aria-label=${this.editorMsg.t('editTopic')}
        .value=${editing.draft}
        @input=${this.#handleEditorInput}
        @keydown=${this.#handleEditorKeydown}
        @blur=${this.#handleEditorBlur}
      ></textarea>`
  }

  /** @internal */
  protected override renderTools(entry: TopicEntry): unknown {
    if (entry.node.id !== this.selectedId || this.#editing?.id === entry.node.id) return nothing
    return html`<span class="add" part="add" aria-hidden="true" title=${this.editorMsg.t('addSubtopic')}>${plusIcon}</span>`
  }

  /** @internal The label that follows the pointer, and the line that shows where the topic would land. */
  protected override renderOverlay(): unknown {
    const drag = this.#drag
    const entry = drag?.active ? this.entries.get(drag.id) : undefined
    if (!drag || !entry) return nothing
    const point = drag.point
    let line: unknown = nothing
    const target = drag.target ? this.entries.get(drag.target.id) : undefined
    const box = target ? this.boxes.get(target.node.id) : undefined
    if (target && box && drag.target) {
      if (drag.target.mode === 'into') {
        const start = this.outerAnchor(box, sideOf(target) ?? (point.x < 0 ? 'left' : 'right'))
        const middle = (start.x + point.x) / 2
        line = svg`<path class="drop-line" d=${`M ${start.x} ${start.y} C ${middle} ${start.y}, ${middle} ${point.y}, ${point.x} ${point.y}`} />`
      } else {
        const y = drag.target.mode === 'before' ? box.y - 4 : box.y + box.height + 4
        line = svg`<path class="drop-line" d=${`M ${box.x} ${y} H ${box.x + box.width}`} />`
      }
    }
    return html`<svg class="connectors drop" aria-hidden="true">${line}</svg>
      <div class="ghost" part="ghost" aria-hidden="true" style=${styleMap({ transform: `translate(${point.x + 12}px, ${point.y - 12}px)` })}>
        ${labelOf(entry.node)}
      </div>`
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Events

  #setEscaped(escaped: boolean) {
    if (this.#escaped === escaped) return
    this.#escaped = escaped
    this.requestUpdate()
  }

  #handleFocusIn = (event: FocusEvent) => {
    if ((event.target as Element).classList.contains('topic')) this.#setEscaped(false)
  }

  #handleFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null
    // Focus leaving the map gives the selected topic its tab stop back, so Tab comes back to it.
    if (!next || !this.shadowRoot?.contains(next)) this.#setEscaped(false)
  }

  /** @internal */
  protected override handleClick(event: MouseEvent): void {
    if (this.#suppressClick) {
      this.#suppressClick = false
      return
    }
    const path = event.composedPath()[0] as Element
    if (path.closest('textarea')) return
    if (path.closest('.add')) this.addChild(this.entryOf(event)?.node.id)
    else super.handleClick(event)
  }

  #handleDoubleClick = (event: MouseEvent) => {
    const path = event.composedPath()[0] as Element
    const entry = this.entryOf(event)
    if (!entry || path.closest('.toggle, .add, textarea')) return
    this.#openEditor(entry.node.id, entry.node.label, 'all')
  }

  /** @internal */
  protected override handleKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isComposingKey(event)) return
    const target = event.composedPath()[0] as HTMLElement
    if (target.classList.contains('board')) {
      // The canvas after Escape: Tab leaves as usual, any other key goes back to the selected topic.
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Home'].includes(event.key)) {
        event.preventDefault()
        this.#setEscaped(false)
        this.focusTopic(this.selectedId)
      }
      return
    }
    const entry = this.entryOf(event)
    if (!entry || !target.classList.contains('topic')) return
    if (this.#drag) {
      if (event.key === 'Escape') {
        event.preventDefault()
        this.#cancelDrag(true)
      }
    } else if (this.#handleEditingKey(event, entry)) event.preventDefault()
    else super.handleKeydown(event)
  }

  /** The keys that edit the map. False leaves the key to the map itself. */
  #handleEditingKey(event: KeyboardEvent, entry: TopicEntry): boolean {
    const { key, altKey, ctrlKey, metaKey, shiftKey } = event
    const id = entry.node.id
    if (altKey) {
      if (ctrlKey || metaKey || entry.level === 0) return false
      const left = entry.side === 'left'
      if (key === 'ArrowUp') this.#reorder(entry, -1)
      else if (key === 'ArrowDown') this.#reorder(entry, 1)
      else if (key === (left ? 'ArrowRight' : 'ArrowLeft')) this.#promote(entry)
      else if (key === (left ? 'ArrowLeft' : 'ArrowRight')) this.#demote(entry)
      else return false
      return true
    }
    if (ctrlKey || metaKey) {
      const apple = isApplePlatform()
      if (!(apple ? metaKey : ctrlKey)) return false
      const letter = key.toLowerCase()
      if (letter === 'z') this.#travel(shiftKey ? 'redo' : 'undo')
      else if (letter === 'y' && !apple) this.redo()
      else return false
      return true
    }
    if ((key === 'Tab' && !shiftKey) || key === 'Insert') this.addChild(id)
    else if (key === 'Enter') this.addSibling(id, shiftKey)
    else if (key === 'F2') this.#openEditor(id, entry.node.label, 'end')
    else if (key === 'Delete' || key === 'Backspace') this.removeTopic(id)
    else if (key === 'Escape') {
      this.#setEscaped(true)
      this.updateComplete.then(() => this.#board?.focus({ preventScroll: true }))
    } else if (key.length === 1 && key.trim()) {
      // Typing starts editing with that character, as in a spreadsheet.
      this.#openEditor(id, key, 'end')
    } else return false
    return true
  }

  #handleEditorInput = (event: InputEvent) => {
    if (!this.#editing) return
    this.#editing = { ...this.#editing, draft: (event.target as HTMLTextAreaElement).value }
    this.requestUpdate()
  }

  #handleEditorKeydown = (event: KeyboardEvent) => {
    event.stopPropagation()
    if (isComposingKey(event) || !this.#editing) return
    const id = this.#editing.id
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      this.#closeEditor(true)
    } else if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault()
      this.#closeEditor(true)
      if (this.entries.has(id)) this.addChild(id)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      this.#closeEditor(false)
    }
  }

  #handleEditorBlur = () => {
    // Leaving the field commits, without pulling focus back.
    if (this.#editing && !this.#editorOpening) this.#closeEditor(true, false)
  }

  #handlePointerDown = (event: PointerEvent) => {
    const path = event.composedPath()[0] as Element
    const entry = this.entryOf(event)
    const topic = entry && this.topicEl(entry.node.id)
    if (!entry || !topic) return
    const draggable = this.#canDrag(entry)
    // The canvas pans on a drag, unless the topic itself is dragged.
    if (draggable) topic.dataset.panZoom = 'ignore'
    else delete topic.dataset.panZoom
    if (!draggable || event.button !== 0 || !event.isPrimary || path.closest('.toggle, .add')) return
    topic.setPointerCapture?.(event.pointerId)
    this.#drag = {
      id: entry.node.id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      point: { x: 0, y: 0 },
      target: null,
    }
  }

  #handlePointerMove = (event: PointerEvent) => {
    const drag = this.#drag
    if (!drag || event.pointerId !== drag.pointerId) return
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD) return
      drag.active = true
      if (this.#editing) this.#closeEditor(true, false)
    }
    const point = this.panZoom?.toContentPoint(event.clientX, event.clientY) ?? { x: 0, y: 0 }
    drag.point = { x: point.x - this.origin.x, y: point.y - this.origin.y }
    drag.target = this.#dropTarget(drag)
    this.requestUpdate()
  }

  /** The topic under the pointer and where the dragged topic would land: into it, or before or after it. */
  #dropTarget(drag: Drag): Drag['target'] {
    const source = this.entries.get(drag.id)
    if (!source) return null
    for (const entry of this.drawn) {
      const box = this.boxes.get(entry.node.id)
      if (!box || pathTo(source.node, entry.node.id)) continue
      const { x, y } = drag.point
      if (x < box.x - 4 || x > box.x + box.width + 4 || y < box.y - 4 || y > box.y + box.height + 4) continue
      const share = (y - box.y) / box.height
      return { id: entry.node.id, mode: entry.level > 0 && share < 0.25 ? 'before' : entry.level > 0 && share > 0.75 ? 'after' : 'into' }
    }
    return null
  }

  #handlePointerUp = (event: PointerEvent) => {
    const drag = this.#drag
    if (!drag || event.pointerId !== drag.pointerId) return
    this.#endDrag(drag)
    const entry = this.entries.get(drag.id)
    const target = drag.target ? this.entries.get(drag.target.id) : undefined
    if (!drag.active || !entry || !target || !drag.target) return
    if (drag.target.mode === 'into')
      this.#move(entry, target.node.id, childrenOf(target.node).length, target.level === 0 ? (drag.point.x < 0 ? 'left' : 'right') : undefined)
    else if (target.parent) this.#move(entry, target.parent.id, target.index + (drag.target.mode === 'after' ? 1 : 0), sideOf(target))
  }

  #handlePointerCancel = (event: PointerEvent) => {
    if (!this.#drag || event.pointerId !== this.#drag.pointerId) return
    if (event.type === 'pointercancel') this.#cancelDrag(false)
    else if (!this.#drag.active) this.#drag = null
  }

  #cancelDrag(announce: boolean) {
    const drag = this.#drag
    if (!drag) return
    this.#endDrag(drag)
    const topic = this.topicEl(drag.id)
    if (topic?.hasPointerCapture?.(drag.pointerId)) topic.releasePointerCapture(drag.pointerId)
    if (drag.active && announce) this.announce(this.editorMsg.t('cancelled'))
  }

  /** Forgets the drag. The click that follows a real one is not a click on the topic. */
  #endDrag(drag: Drag) {
    this.#drag = null
    if (!drag.active) return
    this.#suppressClick = true
    setTimeout(() => (this.#suppressClick = false), 0)
    this.requestUpdate()
  }

  #handlePaste = (event: ClipboardEvent) => {
    const entry = this.focusedEntry()
    if (!entry || !this.doc || !event.clipboardData) return
    const nodes = parseOutline(event.clipboardData.getData('text/plain'))
    if (!nodes.length) return
    event.preventDefault()
    const index = childrenOf(entry.node).length
    const doc = unfolded(insertNodes(entry.level === 0 ? this.#pinSides(this.doc) : this.doc, entry.node.id, index, nodes), entry.node.id)
    const parent = pathTo(doc, entry.node.id)!.pop()!
    const count = nodes.reduce((sum, node) => sum + 1 + countDescendants(node), 0)
    this.commit(doc, { type: 'paste', node: nodes[0], parent, index, nodes }, this.editorMsg.t('pasted', count, labelOf(entry.node)))
  }
}

/** The side a topic is on; none for the central topic. */
function sideOf(entry: TopicEntry): MindMapSide | undefined {
  return entry.side === 'center' ? undefined : entry.side
}

/** A new root with the topic `id` unfolded, so that what was put in it shows. */
function unfolded(doc: MindMapNode, id: string): MindMapNode {
  return updateNode(doc, id, (node) => (node.collapsed ? { ...node, collapsed: false } : node))
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-mind-map-editor': MindMapEditor
  }
}
