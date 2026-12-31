import { LitElement, html, nothing, svg, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { repeat } from 'lit/directives/repeat.js'
import { classMap, type ClassInfo } from 'lit/directives/class-map.js'
import { styleMap } from 'lit/directives/style-map.js'
import { customElement } from '@c2n/core/element-helper.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { isComposingKey } from '@c2n/core/dom-helper.js'
import { isApplePlatform } from '@c2n/core/shortcut-helper.js'
import { easeOutCubic, prefersReducedMotion } from '@c2n/core/pan-zoom.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import '@c2n/pan-zoom'
import type { PanZoom, PanZoomGestures, PanZoomPoint, PanZoomView } from '@c2n/pan-zoom'
import { mindMapMessages } from './messages'
import { boundsOf, layoutMindMap, resolveSides, type LayoutTopic, type TopicBox, type TopicSize } from './layout'
import type { TopicEntry } from './entry'
import { childrenOf, labelOf, normalize, pathTo, toOutline, updateNode } from './tree'
import type {
  MindMapAction,
  MindMapBeforeChangeEventDetail,
  MindMapChangeEventDetail,
  MindMapLayout,
  MindMapNode,
  MindMapNodeEventDetail,
  MindMapSide,
} from './mind-map-types'
import styles from './mind-map.scss?inline'

export type * from './mind-map-types'
export { toOutline, fromOutline, parseOutline } from './tree'
export { layoutMindMap, resolveSides, boundsOf } from './layout'
export type { LayoutTopic, TopicBox, TopicSize, LayoutOptions } from './layout'

/** Events fired by {@link MindMap}, keyed for `addEventListener`. */
export interface MindMapEventMap {
  'before-change': CustomEvent<MindMapBeforeChangeEventDetail>
  change: CustomEvent<MindMapChangeEventDetail>
  'selection-change': CustomEvent<MindMapNodeEventDetail>
  'node-click': CustomEvent<MindMapNodeEventDetail>
}

export interface MindMap {
  addEventListener: TypedAddEventListener<MindMap, MindMapEventMap>
  removeEventListener: TypedRemoveEventListener<MindMap, MindMapEventMap>
}

/** Room round the drawn topics, for what sits beside them. */
const BOARD_PADDING = 48
const BRANCH_COLOURS = 8
/**
 * A colour from data is written into a style property and used as an SVG paint: only colour syntax is accepted (hex, a
 * name, or a colour function such as `rgb()`, `oklch()`, `color-mix()` or `var()`), never `url()`, which would make
 * the map fetch a third-party paint server. The browser then checks it with `CSS.supports`.
 */
const COLOUR_SYNTAX = /^(?:#[0-9a-f]{3,8}|[a-z]+|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|var)\([-a-z0-9#%.,\s/()]*\))$/i

function safeColour(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const colour = value.trim()
  if (!colour || colour.length > 200 || /url\s*\(|image|[;{}<>\\'"]/i.test(colour) || !COLOUR_SYNTAX.test(colour)) return null
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && !CSS.supports('color', colour)) return null
  return colour
}

/**
 * An idea tree laid out around a central topic, to read and explore: the arrows follow the drawing, branches fold, and
 * a click opens a topic. The map draws itself from a JSON tree (`data`, one root node
 * `{ id, label, children?, collapsed?, side?, color?, icon? }`). To let the user add, edit, move and delete topics, use
 * `c2-mind-map-editor` (`@c2n/components/mind-map/mind-map-editor`), which extends this element.
 *
 * The central topic is a filled card, first-level topics are boxes tinted with their branch colour, and deeper
 * topics are text on a line, joined by curves that thin at each level. `layout="both"` (the default) balances the
 * branches on either side of the centre, and `left` or `right` draws a one-sided logic chart. Topics are measured in
 * the page, so long labels wrap at `--c2-mind-map__topic--max-width` and the layout follows; after a change they glide
 * to their new place (not under reduced motion).
 *
 * Folding is part of the map: it fires a cancelable `before-change`, then `change` with the new `data`, for an app that
 * saves it.
 *
 * The canvas is a `c2-pan-zoom`: a drag on empty canvas pans, Ctrl/⌘ + wheel and a pinch zoom, and the plain wheel and
 * one finger scroll the page, unless `gestures` says otherwise. `controls` adds the zoom toolbar and `minimap` an
 * overview. A map too large to be read in its box opens on the central topic at `fit-min-zoom`, and the fit button shows
 * all of it. The focused topic is always brought into view.
 *
 * ### Keyboard
 *
 * The map is one tab stop and an ARIA tree. The arrows follow the drawing: on the right side → goes to the first
 * subtopic (unfolding a folded topic) and ← to the parent, mirrored on the left; ↑ and ↓ go to the previous and next
 * sibling, then to the nearest topic on the same level. Home goes to the central topic, Space folds, Enter fires
 * `node-click`, Ctrl/⌘ + `+`, `-` and `0` zoom and fit, and copy puts the topic and its subtopics on the clipboard as
 * an indented list.
 *
 * The server cannot measure text, so it renders the topics as an indented outline; the browser lays the map out on
 * its second render.
 *
 * @tag c2-mind-map
 *
 * @internalcomponent c2-pan-zoom
 *
 * @csspart canvas - The `c2-pan-zoom` the map is drawn in.
 * @csspart board - The drawing inside the canvas.
 * @csspart topic - The box of every topic.
 * @csspart root - The central topic, in addition to `topic`.
 * @csspart main-topic - Each first-level topic, in addition to `topic`.
 * @csspart subtopic - Each deeper topic, in addition to `topic`.
 * @csspart selected - The selected topic, in addition to `topic`.
 * @csspart icon - The icon before a label.
 * @csspart label - The text of a topic.
 * @csspart toggle - The fold dot, which shows the hidden count while folded.
 * @csspart connector - Each connecting curve.
 *
 * @event {CustomEvent<MindMapBeforeChangeEventDetail>} before-change - Fired before a topic folds or unfolds, with `{ action }`. Cancelable: `preventDefault()` vetoes it.
 * @event {CustomEvent<MindMapChangeEventDetail>} change - Fired after a topic folded or unfolded, with `{ data, action }`: `data` is the new map, to save. `action` is `{ type, node, parent, index }`; `type` is `collapse` or `expand`.
 * @event {CustomEvent<MindMapNodeEventDetail>} selection-change - Fired when the user selects another topic, with `{ node }`. Does not bubble: several components fire `selection-change`, so a listener belongs on the element itself.
 * @event {CustomEvent<MindMapNodeEventDetail>} node-click - Fired when a topic is clicked, or activated with Enter, with `{ node }`: open its details here.
 *
 * @cssproperty {length} [--c2-mind-map--width=100%] - Width of the canvas; it is kept even as a flex item, which would otherwise shrink it to nothing.
 * @cssproperty {pixel} [--c2-mind-map--height=480px] - Height of the canvas.
 * @cssproperty {background} [--c2-mind-map--background=#fafafa] - The canvas.
 * @cssproperty {border} [--c2-mind-map--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-mind-map--border-radius=8px]
 * @cssproperty {display} [--c2-mind-map__grid--display=block] - `none` hides the dot grid.
 * @cssproperty {color} [--c2-mind-map__grid--color=#e4e4e7]
 * @cssproperty {pixel} [--c2-mind-map__grid--gap=20px]
 * @cssproperty {font-family} [--c2-mind-map--font-family=inherit]
 * @cssproperty {duration} [--c2-mind-map--transition-duration=200ms] - How long topics take to glide to their new place after a change. Topics jump under reduced motion.
 * @cssproperty {color} [--c2-mind-map__branch-1--color=#0265dc] - The branch colours, taken in turn by the first-level topics.
 * @cssproperty {color} [--c2-mind-map__branch-2--color=#ea580c]
 * @cssproperty {color} [--c2-mind-map__branch-3--color=#0f766e]
 * @cssproperty {color} [--c2-mind-map__branch-4--color=#db2777]
 * @cssproperty {color} [--c2-mind-map__branch-5--color=#a16207]
 * @cssproperty {color} [--c2-mind-map__branch-6--color=#7c3aed]
 * @cssproperty {color} [--c2-mind-map__branch-7--color=#0891b2]
 * @cssproperty {color} [--c2-mind-map__branch-8--color=#52525b]
 * @cssproperty {background} [--c2-mind-map__root--background=#18181b] - The central topic's fill.
 * @cssproperty {color} [--c2-mind-map__root--color=#fafafa]
 * @cssproperty {pixel} [--c2-mind-map__root--font-size=16px]
 * @cssproperty {font-weight} [--c2-mind-map__root--font-weight=600]
 * @cssproperty {padding} [--c2-mind-map__root--padding=10px 18px]
 * @cssproperty {border-radius} [--c2-mind-map__root--border-radius=8px]
 * @cssproperty {percentage} [--c2-mind-map__topic--tint=14%] - Share of the branch colour in a first-level topic's background.
 * @cssproperty {background} [--c2-mind-map__topic--background=#ffffff] - The surface the branch colour is mixed into.
 * @cssproperty {color} [--c2-mind-map__topic--color=#18181b] - Text of a first-level topic.
 * @cssproperty {pixel} [--c2-mind-map__topic--font-size=14px]
 * @cssproperty {font-weight} [--c2-mind-map__topic--font-weight=500]
 * @cssproperty {line-height} [--c2-mind-map__topic--line-height=20px] - Line height of every topic but the central one.
 * @cssproperty {padding} [--c2-mind-map__topic--padding=6px 12px]
 * @cssproperty {pixel} [--c2-mind-map__topic--border-width=1px] - Width of a first-level topic's border, drawn in its branch colour.
 * @cssproperty {border-radius} [--c2-mind-map__topic--border-radius=6px]
 * @cssproperty {pixel} [--c2-mind-map__topic--max-width=220px] - Longer labels wrap.
 * @cssproperty {color} [--c2-mind-map__subtopic--color=#18181b] - Text of the deeper topics, drawn on a line.
 * @cssproperty {pixel} [--c2-mind-map__subtopic--font-size=14px]
 * @cssproperty {font-weight} [--c2-mind-map__subtopic--font-weight=400]
 * @cssproperty {padding} [--c2-mind-map__subtopic--padding=4px 2px]
 * @cssproperty {pixel} [--c2-mind-map__connector--width=2.5px] - Width of the first-level connectors.
 * @cssproperty {pixel} [--c2-mind-map__connector--taper=0.5px] - How much thinner each deeper level is.
 * @cssproperty {pixel} [--c2-mind-map__connector--min-width=1px]
 * @cssproperty {pixel} [--c2-mind-map__level--gap=56px] - Horizontal room between a topic and its subtopics.
 * @cssproperty {pixel} [--c2-mind-map__sibling--gap=12px] - Vertical room between neighbouring subtrees.
 * @cssproperty {outline} [--c2-mind-map__topic__selected--outline=2px solid #0265dc]
 * @cssproperty {outline} [--c2-mind-map__topic__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Keyboard focus ring, drawn round the selection outline.
 * @cssproperty {pixel} [--c2-mind-map__toggle--size=18px] - The fold dot.
 * @cssproperty {background} [--c2-mind-map__toggle--background=#ffffff]
 * @cssproperty {color} [--c2-mind-map__toggle--color=#18181b]
 * @cssproperty {pixel} [--c2-mind-map__toggle--font-size=12px]
 */
@customElement('c2-mind-map')
export class MindMap extends LitElement {
  static override styles: CSSResultGroup = unsafeCSS(styles)

  // Semantics live on ElementInternals, not host attributes: an attribute the element writes on itself is one the
  // server never rendered, and React reports it as a hydration mismatch. An author-set attribute still wins.
  private readonly internals = this.attachInternals()

  private readonly msg = new LocalizeController(this, mindMapMessages)

  /**
   * The map: one root node `{ id, label, children?, collapsed?, side?, color?, icon? }`. Unknown fields are kept. The
   * map changes its own copy and fires `change` with the new object; setting `data` again replaces the map.
   */
  @property({ converter: jsonPropertyConverter }) data: MindMapNode | null = null

  /** Accessible name of the map. Default: "Mind map". */
  @property() label = ''

  /** `both` puts branches on either side of the central topic; `left` and `right` put them all on one side. */
  @property() layout: MindMapLayout = 'both'

  /** Draws the zoom toolbar: zoom out, the zoom percent, zoom in and fit. */
  @property({ type: Boolean }) controls = false

  /** Draws an overview of the map in the corner while it overflows the canvas. */
  @property({ type: Boolean }) minimap = false

  /**
   * What the wheel and one finger do on the canvas. `cooperative`: they scroll the page, and Ctrl/⌘ + wheel, a pinch, two
   * fingers or a mouse drag move the map. `pan`: the wheel and one finger pan, for a map that has the page to itself.
   * `zoom`: the wheel zooms. `none`: only the buttons, the keys and the methods move it.
   */
  @property() gestures: PanZoomGestures = 'cooperative'

  /** The least zoom a map opens with: one that would only fit smaller opens at this zoom on its central topic. `0` always shows all of it. */
  @property({ type: Number, attribute: 'fit-min-zoom' }) fitMinZoom = 0.75

  /** The data `data` held when the map last adopted it, or the map's own last change. */
  #own: MindMapNode | null | undefined = undefined
  /** @internal */
  protected doc: MindMapNode | null = null
  /** @internal */
  protected entries = new Map<string, TopicEntry>()
  /** @internal The drawn topics, in drawing order. */
  protected drawn: TopicEntry[] = []
  /** @internal */
  protected selectedId = ''
  #announcement = ''

  /** False on the server and in the first client render, which draw the indented outline. */
  #laidOut = false
  /** Whether the render being finished drew the map rather than the outline. */
  #renderedLaidOut = false
  #layoutDirty = true
  #sizes = new Map<string, TopicSize>()
  /** @internal Where every drawn topic goes, relative to the centre of the central topic. */
  protected boxes = new Map<string, TopicBox>()
  /** Where every drawn topic is now: the same as `boxes`, except while topics glide to a new layout. */
  #gliding = new Map<string, TopicBox>()
  /** @internal */
  protected origin = { x: 0, y: 0 }
  #boardSize = { width: 0, height: 0 }
  /** The middle of the central topic on the board: where a map too large for its box opens. */
  #anchor: PanZoomPoint | null = null
  #hasLayout = false
  #motionFrame = 0
  /** A topic to bring into view once the next layout is done. */
  #revealId = ''
  /** The frame that topic waits for. */
  #revealFrame = 0
  /** A topic to focus once the next render is done. */
  #focusId = ''
  #refit = false
  /** `fit()` was called for a map that is not laid out yet. */
  #fitAll = false
  /** New data for the map on show, which keeps its view. */
  #updated = false
  /** A change of the map itself waits for its layout. */
  #changed = false
  #resizeObserver?: ResizeObserver
  #observed = new WeakSet<Element>()

  /** The inner `c2-pan-zoom`, for `zoomTo()`, `centerOn()` or `view-change`. Null before the first render. */
  get panZoom(): PanZoom | null {
    return this.renderRoot?.querySelector?.('c2-pan-zoom') ?? null
  }

  /** The selected topic. */
  get selectedNode(): MindMapNode | null {
    this.sync()
    return this.entries.get(this.selectedId)?.node ?? null
  }

  /** The topic with the given id, wherever it sits. */
  getNode(id: string): MindMapNode | null {
    this.sync()
    return this.entries.get(id)?.node ?? null
  }

  override connectedCallback(): void {
    super.connectedCallback()
    // Moved in the page: a topic asked for just before still has to come into view.
    if (this.#revealId) this.requestUpdate()
    document.addEventListener('copy', this.#handleCopy)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    document.removeEventListener('copy', this.#handleCopy)
    cancelAnimationFrame(this.#motionFrame)
    this.#motionFrame = 0
    cancelAnimationFrame(this.#revealFrame)
    this.#revealFrame = 0
    this.#gliding = new Map(this.boxes)
    this.#resizeObserver?.disconnect()
    this.#resizeObserver = undefined
    this.#observed = new WeakSet()
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Public methods

  /** Selects `id` and brings it into view, without `selection-change`. Focus moves to it when the map holds focus. */
  select(id: string): void {
    this.sync()
    if (!this.entries.has(id)) return
    this.unfoldTo(id)
    this.selectTopic(id, true)
    if (this.shadowRoot?.activeElement) this.#focusId = id
    this.#revealId = id
    this.requestUpdate()
  }

  /** Folds `id` (the selected topic by default), unfolds it with `folded = false`, or toggles it. */
  fold(id: string = this.selectedId, folded?: boolean): boolean {
    this.sync()
    const entry = this.entries.get(id)
    if (!entry?.parent || !childrenOf(entry.node).length || !this.doc) return false
    const collapse = folded ?? !entry.node.collapsed
    if (collapse === !!entry.node.collapsed) return false
    const doc = updateNode(this.doc, id, (node) => ({ ...node, collapsed: collapse }))
    const node = pathTo(doc, id)!.pop()!
    const parent = pathTo(doc, entry.parent.id)!.pop()!
    const announcement = this.msg.t(collapse ? 'folded' : 'unfolded', entry.descendants)
    // Folding hides the selection when it sits below: the folded topic takes it.
    const hidesSelection = collapse && !!pathTo(entry.node, this.selectedId) && this.selectedId !== id
    return this.commit(doc, { type: collapse ? 'collapse' : 'expand', node, parent, index: entry.index }, announcement, hidesSelection ? id : undefined)
  }

  /** Fits the whole map in the canvas. */
  fit(): void {
    this.sync()
    // New data that waits for its layout is fitted whole then.
    if (this.#refit || !this.#hasLayout) this.#fitAll = true
    this.panZoom?.fit()
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Document

  /**
   * Whether most topics are those of the map before, with the same words. Maps can share their title and, with ids made
   * from the place of each topic, their ids.
   */
  #sharesTopics(before: Map<string, string>): boolean {
    let shared = 0
    for (const [id, { node }] of this.entries) if (before.get(id) === node.label) shared++
    return shared * 2 > Math.min(before.size, this.entries.size)
  }

  /** Whether the canvas shows a part of `box`, or all of it. */
  #inView(panZoom: PanZoom, box: TopicBox, all = false): boolean {
    const { x, y, zoom } = panZoom.view
    const [right, bottom] = [x + panZoom.clientWidth / zoom, y + panZoom.clientHeight / zoom]
    const [left, top] = [box.x + this.origin.x, box.y + this.origin.y]
    if (all) return left >= x && left + box.width <= right && top >= y && top + box.height <= bottom
    return left < right && left + box.width > x && top < bottom && top + box.height > y
  }

  /**
   * Brings the topic asked for into view. In a hidden map it waits for the layout made when the map shows. A view nobody
   * moved can be about to fit a new map, which the canvas measures in the next frame, or glide to its fit: the topic waits
   * until it is at rest, and one in view then leaves the map fitted.
   */
  #reveal() {
    const { panZoom } = this
    if (!this.#revealId || !panZoom?.clientWidth) return
    cancelAnimationFrame(this.#revealFrame)
    this.#revealFrame = 0
    if (panZoom.moved) return this.#revealNow(panZoom)
    let last: PanZoomView | null = null
    const atRest = () => {
      const { view } = panZoom
      if (last && view.x === last.x && view.y === last.y && view.zoom === last.zoom) {
        this.#revealFrame = 0
        this.#revealNow(panZoom)
        return
      }
      last = view
      this.#revealFrame = requestAnimationFrame(atRest)
    }
    this.#revealFrame = requestAnimationFrame(atRest)
  }

  #revealNow(panZoom: PanZoom) {
    const box = this.boxes.get(this.#revealId)
    this.#revealId = ''
    if (!box || (!panZoom.moved && this.#inView(panZoom, box, true))) return
    panZoom.reveal({ x: box.x + this.origin.x, y: box.y + this.origin.y, width: box.width, height: box.height })
  }

  /** @internal Adopts `data` when the app set it, rather than the map's own change. */
  protected sync(): void {
    if (this.data === this.#own) return
    this.#own = this.data
    const [before, topics] = [this.doc, new Map([...this.entries].map(([id, { node }]) => [id, node.label]))]
    this.doc = normalize(typeof this.data === 'string' ? safeJson(this.data) : this.data)
    this.#index()
    // New data can remove the selected topic or fold one of its ancestors: the nearest drawn ancestor takes over.
    this.selectedId = this.#nearestVisible(this.selectedId)
    this.#layoutDirty = true
    // The same map again, as a store or a server sends it back after an edit: whoever moved it stays where they are.
    const same = before?.id === this.doc?.id && this.#sharesTopics(topics)
    if (this.#hasLayout && same) this.#updated = true
    else if (this.#hasLayout) this.#refit = true
    this.dataReplaced()
  }

  /** `id` when it is drawn, else its nearest drawn ancestor in the current map, else the central topic. */
  #nearestVisible(id: string): string {
    const path = this.doc && id ? pathTo(this.doc, id) : null
    for (const node of (path ?? []).reverse()) if (this.entries.get(node.id)?.visible) return node.id
    return this.doc?.id ?? ''
  }

  #index() {
    const entries = (this.entries = new Map())
    const visible: TopicEntry[] = []
    const doc = this.doc
    if (doc) {
      // Topic counts below every node, in one post-order pass.
      const counts = new Map<MindMapNode, number>()
      const count = (node: MindMapNode): number => {
        let total = 0
        for (const child of childrenOf(node)) total += 1 + count(child)
        counts.set(node, total)
        return total
      }
      count(doc)
      const firsts = childrenOf(doc)
      const sides = resolveSides(
        firsts.map((child) => ({ side: child.side, weight: 1 + (counts.get(child) ?? 0) })),
        this.layout,
      )
      const walk = (
        node: MindMapNode,
        parent: MindMapNode | null,
        level: number,
        index: number,
        posInSet: number,
        setSize: number,
        side: TopicEntry['side'],
        branch: number,
        color: string | null,
        shown: boolean,
      ) => {
        const entry: TopicEntry = { node, parent, level, index, posInSet, setSize, side, branch, color, visible: shown, descendants: counts.get(node) ?? 0 }
        entries.set(node.id, entry)
        if (shown) visible.push(entry)
        const children = childrenOf(node)
        const open = shown && (level === 0 || !node.collapsed)
        if (level === 0) {
          // Right side first, then left, each top to bottom: the order the arrows and the outline read.
          let position = 0
          for (const want of ['right', 'left'] as const) {
            children.forEach((child, i) => {
              if (sides[i] !== want) return
              const own = safeColour(child.color)
              walk(child, node, 1, i, ++position, children.length, want, i, own, open)
            })
          }
        } else children.forEach((child, i) => walk(child, node, level + 1, i, i + 1, children.length, side, branch, color, open))
      }
      walk(doc, null, 0, 0, 1, 1, 'center', -1, null, true)
    }
    this.drawn = visible
  }

  /** @internal Runs when the app set another `data`, once the map has adopted it. */
  protected dataReplaced(): void {}

  /** @internal Runs for each change that `before-change` let through, while `doc` and `selectedId` are still the old ones. */
  protected beforeCommit(_action: MindMapAction): void {}

  /**
   * Applies a change of the map: `before-change` (cancelable), the new document, `change` and the announcement.
   * `select` is the topic selected afterwards (the action's node by default), or its nearest drawn ancestor.
   *
   * @internal
   */
  protected commit(doc: MindMapNode, action: MindMapAction, announcement: string, select: string = action.node.id): boolean {
    const before = new CustomEvent<MindMapBeforeChangeEventDetail>('before-change', { detail: { action }, cancelable: true, bubbles: true, composed: true })
    if (!this.dispatchEvent(before)) return false
    this.beforeCommit(action)
    this.#changed = true
    this.doc = doc
    this.#own = doc
    this.data = doc
    this.#index()
    this.#layoutDirty = true
    const focused = !!this.shadowRoot?.activeElement
    this.selectTopic(this.#nearestVisible(select), true)
    if (focused) this.#focusId = this.selectedId
    this.#revealId = this.selectedId
    this.requestUpdate()
    this.dispatchEvent(new CustomEvent<MindMapChangeEventDetail>('change', { detail: { data: doc, action }, bubbles: true, composed: true }))
    this.announce(announcement)
    return true
  }

  /** @internal */
  protected selectTopic(id: string, quiet: boolean): void {
    if (this.selectedId === id) return
    this.selectedId = id
    this.requestUpdate()
    const node = this.entries.get(id)?.node
    if (!quiet && node) this.dispatchEvent(new CustomEvent<MindMapNodeEventDetail>('selection-change', { detail: { node }, bubbles: false }))
  }

  /**
   * Unfolds the folded ancestors of `id`, so it is drawn. Folding is part of the document, so this is one `expand`
   * change about the outermost folded ancestor; the selection moves to `id`, not to that ancestor.
   *
   * @internal
   */
  protected unfoldTo(id: string): void {
    const path = this.doc ? pathTo(this.doc, id) : null
    if (!path || !this.doc) return
    const folded = path.slice(1, -1).filter((ancestor) => ancestor.collapsed)
    if (!folded.length) return
    let doc = this.doc
    for (const ancestor of folded) doc = updateNode(doc, ancestor.id, (node) => ({ ...node, collapsed: false }))
    const outer = this.entries.get(folded[0].id)!
    const node = pathTo(doc, outer.node.id)!.pop()!
    const parent = outer.parent ? pathTo(doc, outer.parent.id)!.pop()! : null
    this.commit(doc, { type: 'expand', node, parent, index: outer.index }, this.msg.t('unfolded', outer.descendants), id)
  }

  /** @internal */
  protected announce(text: string): void {
    // The same words twice in a row are still read: a trailing no-break space makes them a change.
    this.#announcement = this.#announcement === text ? `${text}\u00a0` : text
    this.requestUpdate()
  }

  /** @internal Focuses a topic once the next render is done; with `reveal`, brings it into view too. */
  protected focusTopic(id: string, reveal = false): void {
    this.#focusId = id
    if (reveal) this.#revealId = id
    this.requestUpdate()
  }

  /** @internal The drawn siblings of a topic on its side of the map, top to bottom. */
  protected siblingsOnSide(entry: TopicEntry): TopicEntry[] {
    if (!entry.parent) return [entry]
    return this.drawn.filter((other) => other.parent === entry.parent && other.side === entry.side)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Lifecycle and layout

  protected override willUpdate(changed: PropertyValues<this>): void {
    this.sync()
    if (changed.has('layout') && changed.get('layout') !== undefined) {
      this.#index()
      this.#layoutDirty = true
    }
  }

  protected override updated(): void {
    const empty = !this.doc
    this.internals.role = empty ? null : 'tree'
    this.internals.ariaLabel = empty ? null : this.label || this.msg.t('label')
    this.internals.ariaRoleDescription = empty ? null : this.msg.t('roleDescription')
    ;(this.internals as ElementInternals & { ariaDescription?: string | null }).ariaDescription = empty ? null : this.keyHelp

    if (!this.#laidOut) {
      // The first render drew the outline the server sends, so hydration matches; the map is measured and laid out
      // from the second render on.
      this.#laidOut = true
      this.requestUpdate()
    } else if (this.#renderedLaidOut && this.doc && !this.#motionFrame) {
      // Not while topics glide: the frames move topics without resizing them, and the last frame measures.
      this.#measure()
    }

    const topic = this.#focusId ? this.topicEl(this.#focusId) : null
    if (topic) {
      this.#focusId = ''
      this.moveFocus(topic)
    }
  }

  /** @internal What the host's description says about the keys. */
  protected get keyHelp(): string {
    return this.msg.t('keyHelpReadOnly')
  }

  /** @internal Focuses a topic, once it is rendered. */
  protected moveFocus(topic: HTMLElement): void {
    topic.focus({ preventScroll: true })
  }

  /** Measures the drawn topics and lays the map out again when a size or the structure changed. */
  #measure() {
    let changed = this.#layoutDirty
    // Forget the sizes of topics that are gone, so the cache does not grow with every deleted topic.
    for (const id of this.#sizes.keys()) if (!this.entries.has(id)) this.#sizes.delete(id)
    this.#resizeObserver ??= typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => this.requestUpdate())
    for (const entry of this.drawn) {
      const element = this.topicEl(entry.node.id)
      if (!element) continue
      if (this.#resizeObserver && !this.#observed.has(element)) {
        this.#observed.add(element)
        this.#resizeObserver.observe(element)
      }
      const size = { width: element.offsetWidth, height: element.offsetHeight }
      const old = this.#sizes.get(entry.node.id)
      if (!old || old.width !== size.width || old.height !== size.height) {
        this.#sizes.set(entry.node.id, size)
        changed = true
      }
    }
    if (changed) this.#relayout()
    else if (this.#hasLayout && !this.#revealFrame) this.#reveal()
  }

  #relayout() {
    const doc = this.doc
    if (!doc) return
    this.#layoutDirty = false
    const probe = this.renderRoot.querySelector<HTMLElement>('.probe')
    const style = probe ? getComputedStyle(probe) : null
    const number = (value: string | undefined, fallback: number) => (value && Number.isFinite(parseFloat(value)) ? parseFloat(value) : fallback)
    const levelGap = number(style?.width, 56)
    const siblingGap = number(style?.height, 12)
    const tree = (node: MindMapNode, level: number): LayoutTopic => {
      const entry = this.entries.get(node.id)!
      const open = level === 0 || !node.collapsed
      return {
        id: node.id,
        side: level === 1 ? (entry.side as MindMapSide) : undefined,
        weight: 1 + entry.descendants,
        children: open ? childrenOf(node).map((child) => tree(child, level + 1)) : [],
      }
    }
    const root = tree(doc, 0)
    // Sides are already resolved by the index; hand them over so the layout and the arrows agree.
    const boxes = layoutMindMap(root, (id) => this.#sizes.get(id) ?? { width: 0, height: 0 }, { layout: this.layout, levelGap, siblingGap })
    const bounds = boundsOf(boxes.values())
    const origin = { x: BOARD_PADDING - bounds.x, y: BOARD_PADDING - bounds.y }
    const panZoom = this.panZoom
    const hidden = !panZoom?.clientWidth
    // After a change of its own the view stays where it was; else one that nobody moved, or saw, is fitted again.
    const [updated, own] = [this.#updated, this.#changed]
    this.#updated = updated && hidden
    this.#changed = false
    const [dx, dy] = [origin.x - this.origin.x, origin.y - this.origin.y]
    if (this.#hasLayout && panZoom && !this.#refit && (panZoom.moved ? dx || dy : own && !hidden)) {
      // The board grew on the left or the top: move the view by as much, so the map stays where it was on screen.
      panZoom.panBy(dx * panZoom.zoom, dy * panZoom.zoom, { animate: false })
    }
    this.origin = origin
    this.#boardSize = { width: Math.ceil(bounds.width + BOARD_PADDING * 2), height: Math.ceil(bounds.height + BOARD_PADDING * 2) }
    const centre = boxes.get(doc.id)
    this.#anchor = centre ? { x: centre.x + origin.x + centre.width / 2, y: centre.y + origin.y + centre.height / 2 } : null
    const from = this.#gliding
    const animate = this.#hasLayout && !this.#refit
    this.boxes = boxes
    this.#hasLayout = true
    this.#startMotion(animate ? from : new Map())
    const fitAll = this.#fitAll
    this.#fitAll = false
    if (this.#refit || fitAll) {
      this.#refit = false
      if (fitAll) panZoom?.fit(undefined, { animate: false })
      else panZoom?.reset({ animate: false })
      this.#reveal()
    } else if (this.#revealId) {
      this.#reveal()
    } else if (updated && !hidden && panZoom?.moved && ![...boxes.values()].some((box) => this.#inView(panZoom, box))) {
      // Another map under the same central topic, with nothing where the last one was being read.
      panZoom.reset({ animate: false })
    }
    this.requestUpdate()
  }

  #startMotion(from: Map<string, TopicBox>) {
    cancelAnimationFrame(this.#motionFrame)
    this.#motionFrame = 0
    const target = this.boxes
    const probe = this.renderRoot.querySelector<HTMLElement>('.probe')
    const value = probe ? getComputedStyle(probe).transitionDuration.split(',')[0].trim() : '0s'
    const amount = parseFloat(value)
    const duration = Number.isFinite(amount) ? (value.endsWith('ms') ? amount : amount * 1000) : 0
    const moved = [...target].some(([id, box]) => {
      const old = from.get(id)
      return !old || old.x !== box.x || old.y !== box.y
    })
    if (!from.size || duration <= 0 || prefersReducedMotion() || !moved) {
      this.#gliding = new Map(target)
      return
    }
    const start = performance.now()
    const startOf = (id: string, box: TopicBox): TopicBox => {
      const old = from.get(id)
      if (old) return old
      // A new topic grows out of the nearest ancestor that was already drawn.
      let parent = box.parent
      while (parent && !from.has(parent)) parent = target.get(parent)?.parent ?? null
      const anchor = parent ? from.get(parent)! : box
      return { ...box, x: anchor.x + (box.side === 'left' ? anchor.width - box.width : 0), y: anchor.y + (anchor.height - box.height) / 2 }
    }
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / duration)
      const k = easeOutCubic(t)
      const drawn = new Map<string, TopicBox>()
      for (const [id, box] of target) {
        const old = startOf(id, box)
        drawn.set(id, { ...box, x: old.x + (box.x - old.x) * k, y: old.y + (box.y - old.y) * k })
      }
      this.#gliding = drawn
      this.requestUpdate()
      this.#motionFrame = t < 1 ? requestAnimationFrame(step) : 0
    }
    step()
  }

  /** @internal */
  protected topicEl(id: string): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.topic[data-id="${CSS.escape(id)}"]`)
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Rendering

  override render() {
    this.sync()
    const doc = this.doc
    const laidOut = this.#laidOut && !!doc && this.#hasLayout
    const measuring = this.#laidOut && !laidOut
    this.#renderedLaidOut = this.#laidOut
    const tabStop = this.tabStop
    const boardStyle = laidOut ? { width: `${this.#boardSize.width}px`, height: `${this.#boardSize.height}px` } : {}
    const layerStyle = laidOut ? { transform: `translate(${this.origin.x}px, ${this.origin.y}px)` } : {}
    return html`
      <c2-pan-zoom
        class="canvas"
        part="canvas"
        gestures=${this.gestures}
        .fitMinZoom=${this.fitMinZoom}
        .fitAnchor=${this.#anchor}
        bounds="none"
        no-keyboard
        no-double-click-zoom
        ?controls=${this.controls}
        ?minimap=${this.minimap}
      >
        <div
          class=${classMap({ board: true, outline: !this.#laidOut, measuring })}
          part="board"
          style=${styleMap(boardStyle)}
          @keydown=${this.handleKeydown}
          @click=${this.handleClick}
          @focusin=${this.#handleFocusIn}
        >
          <div class="layer" style=${styleMap(layerStyle)}>
            ${laidOut ? this.#renderConnectors() : nothing}
            ${repeat(
              this.drawn,
              (entry) => entry.node.id,
              (entry) => this.#renderTopic(entry, tabStop, laidOut),
            )}
            ${laidOut ? this.renderOverlay() : nothing}
          </div>
        </div>
        <svg
          slot="minimap"
          class="minimap"
          aria-hidden="true"
          viewBox=${`0 0 ${Math.max(1, this.#boardSize.width)} ${Math.max(1, this.#boardSize.height)}`}
          preserveAspectRatio="none"
        >
          ${this.minimap && laidOut ? this.#renderMinimap() : nothing}
        </svg>
      </c2-pan-zoom>
      <div class="visually-hidden live" role="status" aria-live="polite">${this.#announcement}</div>
      <span class="probe" aria-hidden="true"></span>
    `
  }

  /** @internal The topic Tab stops at; none for an empty string. */
  protected get tabStop(): string {
    return this.entries.get(this.selectedId)?.visible ? this.selectedId : (this.doc?.id ?? '')
  }

  /** @internal Extra classes for a topic and for the connector that leads to it. */
  protected stateClasses(_entry: TopicEntry): ClassInfo {
    return {}
  }

  /** @internal The text of a topic. */
  protected renderLabel(entry: TopicEntry): unknown {
    return html`<span class="text" part="label">${labelOf(entry.node)}</span>`
  }

  /** @internal Controls drawn beside a topic, once the map is laid out. */
  protected renderTools(_entry: TopicEntry): unknown {
    return nothing
  }

  /** @internal Drawn over the topics, in the coordinates of `boxes`. */
  protected renderOverlay(): unknown {
    return nothing
  }

  #branchClass(entry: TopicEntry): string {
    return entry.branch < 0 ? 'branch-root' : `branch-${(entry.branch % BRANCH_COLOURS) + 1}`
  }

  #renderTopic(entry: TopicEntry, tabStop: string, laidOut: boolean) {
    const { node, level } = entry
    const id = node.id
    const selected = id === this.selectedId
    const children = childrenOf(node)
    const branch = children.length > 0
    const collapsed = branch && level > 0 && !!node.collapsed
    const box = this.#gliding.get(id)
    const style: Record<string, string> = {}
    if (entry.color) style['--_color'] = entry.color
    if (laidOut) {
      const at = box ?? this.#gliding.get(entry.parent?.id ?? '') ?? { x: 0, y: 0 }
      style.transform = `translate(${at.x}px, ${at.y}px)`
    } else style['--_level'] = String(level)
    const kind = level === 0 ? 'root' : level === 1 ? 'main-topic' : 'subtopic'
    const classes = {
      topic: true,
      [kind]: true,
      [`side-${entry.side}`]: true,
      [this.#branchClass(entry)]: true,
      selected,
      collapsed,
      'has-children': branch,
      pending: laidOut && !box,
      ...this.stateClasses(entry),
    }
    return html`<div
      class=${classMap(classes)}
      part=${selected ? `topic ${kind} selected` : `topic ${kind}`}
      role="treeitem"
      data-id=${id}
      tabindex=${id === tabStop ? 0 : -1}
      aria-label=${labelOf(node)}
      aria-roledescription=${this.msg.t('topicRoleDescription')}
      aria-level=${level + 1}
      aria-setsize=${entry.setSize}
      aria-posinset=${entry.posInSet}
      aria-expanded=${branch ? String(!collapsed) : nothing}
      aria-selected=${String(selected)}
      style=${styleMap(style)}
    >
      <span class="body">
        ${node.icon ? html`<span class="icon" part="icon" aria-hidden="true">${String(node.icon)}</span>` : nothing}
        <span class="text-box">${this.renderLabel(entry)}</span>
      </span>
      ${
        branch && level > 0
          ? html`<span class="toggle" part="toggle" aria-hidden="true" title=${collapsed ? this.msg.t('unfold', entry.descendants) : this.msg.t('fold')}
              >${collapsed ? entry.descendants : nothing}</span
            >`
          : nothing
      }
      ${laidOut ? this.renderTools(entry) : nothing}
    </div>`
  }

  /** @internal The point where a topic's connectors to its subtopics start, on its outer side. */
  protected outerAnchor(box: TopicBox, side: MindMapSide): { x: number; y: number } {
    const x = side === 'left' ? box.x : box.x + box.width
    return { x, y: box.level >= 2 ? box.y + box.height : box.y + box.height / 2 }
  }

  #renderConnectors() {
    const paths = []
    for (const entry of this.drawn) {
      if (!entry.parent) continue
      const box = this.#gliding.get(entry.node.id)
      const parentBox = this.#gliding.get(entry.parent.id)
      if (!box || !parentBox) continue
      const side = entry.side as MindMapSide
      const start = this.outerAnchor(parentBox, side)
      const inner = side === 'left' ? box.x + box.width : box.x
      const outer = side === 'left' ? box.x : box.x + box.width
      const endY = entry.level >= 2 ? box.y + box.height : box.y + box.height / 2
      const middle = (start.x + inner) / 2
      let d = `M ${start.x} ${start.y} C ${middle} ${start.y}, ${middle} ${endY}, ${inner} ${endY}`
      // A deeper topic sits on a line in its branch colour.
      if (entry.level >= 2) d += ` H ${outer}`
      const style = entry.color ? `--_color: ${entry.color}; --_depth: ${entry.level - 1}` : `--_depth: ${entry.level - 1}`
      paths.push(
        svg`<path class=${classMap({ connector: true, [this.#branchClass(entry)]: true, ...this.stateClasses(entry) })} part="connector" d=${d} style=${style} />`,
      )
    }
    return html`<svg class="connectors" aria-hidden="true">${paths}</svg>`
  }

  #renderMinimap() {
    const rects = []
    for (const entry of this.drawn) {
      const box = this.boxes.get(entry.node.id)
      if (!box) continue
      const style = entry.color ? `--_color: ${entry.color}` : ''
      rects.push(
        svg`<rect class=${`mini ${this.#branchClass(entry)}`} style=${style} x=${box.x + this.origin.x} y=${box.y + this.origin.y} width=${box.width} height=${box.height} rx="4" />`,
      )
    }
    return rects
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Events

  /** @internal */
  protected entryOf(event: Event): TopicEntry | undefined {
    const topic = (event.composedPath()[0] as Element | undefined)?.closest?.<HTMLElement>('.topic')
    return topic?.dataset.id ? this.entries.get(topic.dataset.id) : undefined
  }

  #handleFocusIn = (event: FocusEvent) => {
    const target = event.composedPath()[0] as HTMLElement
    const entry = this.entryOf(event)
    if (!entry || !target.classList.contains('topic')) return
    this.selectTopic(entry.node.id, false)
  }

  /** @internal */
  protected handleClick(event: MouseEvent): void {
    const path = event.composedPath()[0] as Element
    const entry = this.entryOf(event)
    if (!entry) return
    if (path.closest('.toggle')) {
      this.fold(entry.node.id)
      return
    }
    this.selectTopic(entry.node.id, false)
    const topic = this.topicEl(entry.node.id)
    if (topic && this.shadowRoot?.activeElement !== topic) topic.focus({ preventScroll: true })
    this.dispatchEvent(new CustomEvent<MindMapNodeEventDetail>('node-click', { detail: { node: entry.node }, bubbles: true, composed: true }))
  }

  /** @internal */
  protected handleKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isComposingKey(event)) return
    const target = event.composedPath()[0] as HTMLElement
    const entry = this.entryOf(event)
    if (!entry || !target.classList.contains('topic') || event.altKey) return
    const key = event.key
    if (isApplePlatform() ? event.metaKey : event.ctrlKey) {
      if (key === '+' || key === '=') this.panZoom?.zoomIn()
      else if (key === '-' || key === '_') this.panZoom?.zoomOut()
      else if (key === '0') this.panZoom?.fit()
      else return
      event.preventDefault()
      return
    }
    if (event.ctrlKey || event.metaKey) return
    let next: TopicEntry | undefined
    switch (key) {
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown':
        next = this.#navigate(entry, key)
        break
      case 'Home':
        next = this.entries.get(this.doc?.id ?? '')
        break
      case ' ':
        this.fold(entry.node.id)
        break
      case 'Enter':
        this.dispatchEvent(new CustomEvent<MindMapNodeEventDetail>('node-click', { detail: { node: entry.node }, bubbles: true, composed: true }))
        break
      default:
        return
    }
    event.preventDefault()
    if (next) {
      this.selectTopic(next.node.id, false)
      this.focusTopic(next.node.id)
    }
  }

  /** The topic an arrow key leads to: the arrows follow the drawing. */
  #navigate(entry: TopicEntry, key: string): TopicEntry | undefined {
    const visibleChildren = (of: TopicEntry) => this.drawn.filter((other) => other.parent === of.node)
    if (entry.level === 0) {
      if (key !== 'ArrowLeft' && key !== 'ArrowRight') return undefined
      const side = key === 'ArrowLeft' ? 'left' : 'right'
      return visibleChildren(entry).find((child) => child.side === side)
    }
    const outward = entry.side === 'left' ? 'ArrowLeft' : 'ArrowRight'
    const inward = entry.side === 'left' ? 'ArrowRight' : 'ArrowLeft'
    if (key === outward) {
      if (!childrenOf(entry.node).length) return undefined
      if (entry.node.collapsed) {
        this.fold(entry.node.id, false)
        return undefined
      }
      return visibleChildren(entry)[0]
    }
    if (key === inward) return entry.parent ? this.entries.get(entry.parent.id) : undefined
    const step = key === 'ArrowUp' ? -1 : 1
    const siblings = this.siblingsOnSide(entry)
    const sibling = siblings[siblings.indexOf(entry) + step]
    if (sibling) return sibling
    // Past the last sibling: the nearest topic on the same level and side, above or below.
    const box = this.boxes.get(entry.node.id)
    if (!box) return undefined
    const centre = box.y + box.height / 2
    let best: TopicEntry | undefined
    let distance = Infinity
    for (const other of this.drawn) {
      if (other === entry || other.level !== entry.level || other.side !== entry.side) continue
      const otherBox = this.boxes.get(other.node.id)
      if (!otherBox) continue
      const delta = (otherBox.y + otherBox.height / 2 - centre) * step
      if (delta > 0 && delta < distance) {
        distance = delta
        best = other
      }
    }
    return best
  }

  /** @internal The focused topic, when focus is on one of this map's topics. */
  protected focusedEntry(): TopicEntry | undefined {
    const active = this.shadowRoot?.activeElement as HTMLElement | null
    if (!active?.classList.contains('topic')) return undefined
    return active.dataset.id ? this.entries.get(active.dataset.id) : undefined
  }

  #handleCopy = (event: ClipboardEvent) => {
    const entry = this.focusedEntry()
    if (!entry || !event.clipboardData) return
    event.clipboardData.setData('text/plain', toOutline(entry.node))
    event.preventDefault()
    this.announce(this.msg.t('copied', 1 + entry.descendants))
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-mind-map': MindMap
  }
}
