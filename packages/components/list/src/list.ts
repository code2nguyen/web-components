import { LitElement, html, nothing, unsafeCSS, type PropertyValueMap } from 'lit'
import { query, state } from 'lit/decorators.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import styles from './list.scss?inline'
import { LIST_ITEM_BLANK_CHANGE_EVENT, LIST_ITEM_FOCUS_REQUEST_EVENT, selectedItemValueContext } from '@c2n/list-item/list-item-context.js'
import { ListItem, isFromInteractiveContent } from '@c2n/list-item'
import { provide } from '@lit/context'
import { property, arrayPropertyConverter, SlotReplayController } from '@c2n/core/lit-helper.js'
import { containsOverscroll, findWrapped } from '@c2n/core/dom-helper.js'
import { SWIPE_CONTAINER_EVENT, SWIPE_REQUEST_EVENT, type SwipeContainerEventDetail, type SwipeRequestEventDetail } from '@c2n/core/contexts/swipe.js'

export interface SelectionChangeEventDetail {
  value: string[]
  data: unknown[]
}

/** Events fired by {@link List}, keyed for `addEventListener`. */
export interface ListEventMap {
  'selection-change': CustomEvent<SelectionChangeEventDetail>
}

export interface List {
  addEventListener: TypedAddEventListener<List, ListEventMap>
  removeEventListener: TypedRemoveEventListener<List, ListEventMap>
}

/** How deep a row's `c2-list-item` may sit inside its wrapper: an island around a `c2-swipe-action` around an island. */
const ROW_WRAPPER_DEPTH = 3

/**
 * The `c2-list-item` a slotted element stands for: itself, or the first one inside it within a few levels, which is
 * how a row is wrapped by a framework island or a `c2-swipe-action`. Text nodes between tags are skipped.
 */
function rowItem(element: Element): ListItem | undefined {
  // A list nested in a row owns its own items.
  return findWrapped(element, (candidate) => candidate instanceof ListItem, { depth: ROW_WRAPPER_DEPTH, skip: (candidate) => candidate instanceof List })
}

/**
 * A vertical list of `c2-list-item` rows with single or multiple selection. The list owns the selection: it reads the
 * `value` of the clicked row, updates its own `value` (a `;`-separated list in the attribute, an array in the property)
 * and pushes the selected state down to every row through context, so rows never need a `selected` attribute of
 * their own when they live inside a list.
 *
 * Keyboard: the list is a `listbox` with a roving `tabindex`. Arrow Up/Down move between enabled rows, Home/End jump to
 * the first/last, Enter and Space select the focused row, and typing letters jumps to the next row starting with them.
 * The roving `tabindex` is written on the rows only once the list is first used (focused, pressed, or a row's `focus()`
 * called): until then a focus entry in the list's own shadow root is its tab stop. A framework that server-renders the
 * rows (Next.js, React Router) therefore hydrates them with exactly the attributes it rendered.
 *
 * Besides rows, the default slot accepts `<hr>` dividers and `<h1>`–`<h6>` group headings; both are styled by the
 * `__divider` and `__heading` tokens and skipped by selection and keyboard.
 *
 * Swipe actions: wrap a row in a `c2-swipe-action` and set `swipeable` to let it slide sideways to reveal its actions.
 * Swiping is off by default: without `swipeable`, a wrapped row stays still and its actions are hidden and inert.
 *
 * The list never writes classes or attributes on its host or its rows. A list with no top (bottom) padding matches
 * `c2-list:state(padding-top-0)` (`:state(padding-bottom-0)`) and hands its corner radius to the first (last) row; a
 * selected row next to another selected row matches `c2-list-item:state(joined-before)` / `:state(joined-after)`.
 *
 * @tag c2-list
 *
 * @slot default - The rows: `c2-list-item` elements, or wrappers around one (a framework island, a `c2-swipe-action` for swipe actions), plus `<hr>` dividers and heading elements.
 *
 * @event {CustomEvent<SelectionChangeEventDetail>} selection-change - Fired when the user changes the row selection or a selection method updates it. `detail.value` is the array of selected values, `detail.data` the matching `data` of each row. Rows without a `value` share one, `''`, which each press on any of them turns on or off, and none of several is drawn as selected: give the rows a `value` to know which was pressed. Does not bubble: several components fire `selection-change`, so a listener belongs on the element itself rather than on an ancestor.
 *
 * @cssproperty {color} [--c2-list--background=#ffffff]
 * @cssproperty {pixel} --c2-list--gap
 *
 * @cssproperty {border-radius} --c2-list--border-top-left-radius
 * @cssproperty {border-radius} --c2-list--border-top-right-radius
 * @cssproperty {border-radius} --c2-list--border-bottom-left-radius
 * @cssproperty {border-radius} --c2-list--border-bottom-right-radius
 *
 * @cssproperty {border} --c2-list--border-top
 * @cssproperty {border} --c2-list--border-bottom
 * @cssproperty {border} --c2-list--border-right
 * @cssproperty {border} --c2-list--border-left
 *
 * @cssproperty {box-shadow} --c2-list--box-shadow
 *
 * @cssproperty {padding} [--c2-list--padding-top=4px]
 * @cssproperty {padding} [--c2-list--padding-bottom=4px]
 * @cssproperty {padding} [--c2-list--padding-right=4px]
 * @cssproperty {padding} [--c2-list--padding-left=4px]
 *
 * @cssproperty {pixel} --c2-list--max-height - Scrolls when the rows are taller than this.
 *
 * @cssproperty {color} [--c2-list__divider--color=#e4e4e7]
 * @cssproperty {margin} [--c2-list__divider--margin=4px 0]
 *
 * @cssproperty {color} [--c2-list__heading--color=#71717a]
 * @cssproperty {font-size} [--c2-list__heading--font-size=11px]
 * @cssproperty {font-weight} [--c2-list__heading--font-weight=600]
 * @cssproperty {letter-spacing} [--c2-list__heading--letter-spacing=0.06em]
 * @cssproperty {text-transform} [--c2-list__heading--text-transform=uppercase]
 * @cssproperty {padding} [--c2-list__heading--padding-top=10px]
 * @cssproperty {padding} [--c2-list__heading--padding-right=10px]
 * @cssproperty {padding} [--c2-list__heading--padding-bottom=4px]
 * @cssproperty {padding} [--c2-list__heading--padding-left=10px]
 *
 * @slotcomponent c2-list-item
 * @accepts default c2-list-item
 */
@customElement('c2-list')
export class List extends LitElement {
  static override styles = unsafeCSS(styles)

  // Semantics live on ElementInternals, not host attributes: an attribute the element writes on itself is one the
  // server never rendered, and React reports it as a hydration mismatch. An author-set attribute still wins.
  private readonly internals = this.attachInternals()

  /** Selected values. Written as `value="a;b"` in markup, read as `['a', 'b']` from the property. */
  @provide({ context: selectedItemValueContext })
  @property({
    converter: arrayPropertyConverter,
    reflect: true,
  })
  value: string[] = []

  /** The `data` of every selected row, in `value` order. Not an attribute. */
  data: unknown[] = []

  /** Dims the whole list and ignores clicks and keyboard. */
  @property({ type: Boolean, reflect: true }) disabled: boolean = false

  /** Allow several rows to be selected; clicking a selected row deselects it. */
  @property({ type: Boolean }) multiple: boolean = false

  /** Keep at least one row selected: clicking the only selected row does nothing. */
  @property({ type: Boolean }) required: boolean = false

  /**
   * Lets rows wrapped in a `c2-swipe-action` swipe to reveal their actions, and run them by their shortcut keys. Off by
   * default: a wrapped row then stays still, and its actions are hidden and out of the Tab order.
   */
  @property({ type: Boolean }) swipeable: boolean = false

  @query('slot')
  private listItemSlot!: HTMLSlotElement

  /** @internal A composing combobox keeps focus on its input and uses aria-activedescendant. */
  @state() externalFocus = false

  /** The row that currently holds the roving tabindex. */
  private focusedItem: ListItem | undefined = undefined

  /**
   * Whether the roving tabindex has been written on the rows. It waits for the first interaction: a `tabindex` written
   * while the page upgrades is an attribute the server never rendered, and React reports it as a hydration mismatch.
   */
  @state() private rovingActive = false

  private typeahead = ''
  private typeaheadTimer: ReturnType<typeof setTimeout> | undefined

  /** Slotted rows, in DOM order (dividers and headings excluded). */
  get items(): ListItem[] {
    return (this.listItemSlot?.assignedElements({ flatten: true }) ?? [])
      .map((slotItem) => rowItem(slotItem))
      .filter((item): item is ListItem => item instanceof ListItem)
  }

  private get enabledItems(): ListItem[] {
    return this.items.filter((item) => !item.disabled)
  }

  /** Whether any row can take focus: the focus entry is a tab stop only then, as a row would be. */
  @state() private hasEnabledRows = false

  private handleSlotChange() {
    this.hasEnabledRows = this.enabledItems.length > 0
    for (const listItem of this.items) {
      if (!listItem.applyContext) {
        listItem.applyContext = true
      }
    }
    this.syncRows()
    this.pushSwipeable()
  }

  constructor() {
    super()
    // `containOverscroll` for the host, on which nothing is written.
    const measure = () => {
      for (const [axis, contained] of Object.entries(containsOverscroll(this))) {
        if (contained) this.internals.states.add(`contained-${axis}`)
        else this.internals.states.delete(`contained-${axis}`)
      }
    }
    this.addEventListener('pointerenter', measure)
    this.addEventListener('focusin', measure)
    this.addEventListener('wheel', measure, { passive: true })
    // A server-rendered list (as inside a hydrating `c2-select`) had its rows assigned before the `slotchange` listener
    // existed, and no slotchange follows: the rows would never join the list's selection. A client render gets one.
    // Replayed once the first update completes: the sync updates the list again, and the hydrating render itself had to
    // match the server's, so it cannot sync first.
    new SlotReplayController(this, () => {
      if (this.items.length) this.handleSlotChange()
    })
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.addEventListener(SWIPE_REQUEST_EVENT, this.handleSwipeRequest)
    this.addEventListener(SWIPE_CONTAINER_EVENT, this.stopOwnSwipeEvent)
    // Capture, so the rows are focusable before the press's default action decides where focus goes.
    this.addEventListener('pointerdown', this.activateRoving, { capture: true })
    this.addEventListener('focusin', this.handleFocusIn)
    this.addEventListener(LIST_ITEM_FOCUS_REQUEST_EVENT, this.activateRoving)
    this.addEventListener(LIST_ITEM_BLANK_CHANGE_EVENT, this.handleBlankChange)
  }

  override disconnectedCallback(): void {
    this.removeEventListener(SWIPE_REQUEST_EVENT, this.handleSwipeRequest)
    this.removeEventListener(SWIPE_CONTAINER_EVENT, this.stopOwnSwipeEvent)
    this.removeEventListener('pointerdown', this.activateRoving, { capture: true })
    this.removeEventListener('focusin', this.handleFocusIn)
    this.removeEventListener(LIST_ITEM_FOCUS_REQUEST_EVENT, this.activateRoving)
    this.removeEventListener(LIST_ITEM_BLANK_CHANGE_EVENT, this.handleBlankChange)
    super.disconnectedCallback()
  }

  /**
   * A swipe row inside the list connected after the list and asks whether it may swipe. Only a row wrapper is the
   * list's to answer: a swipe row inside a row's own content (its description, say) is left alone.
   */
  private handleSwipeRequest = (event: Event): void => {
    for (let node = (event.target as Element).parentElement; node && node !== this; node = node.parentElement) {
      if (node instanceof ListItem) return
    }
    event.stopPropagation()
    ;(event as CustomEvent<SwipeRequestEventDetail>).detail.respond(this.swipeable)
  }

  /** A row that is not wrapped lets the setting bubble back up to the list: it ends here. */
  private stopOwnSwipeEvent = (event: Event): void => event.stopPropagation()

  /** Tells the swipe row around each `c2-list-item` whether it may swipe; the event bubbles from the item to its row. */
  private pushSwipeable(): void {
    for (const item of this.items) {
      item.dispatchEvent(new CustomEvent<SwipeContainerEventDetail>(SWIPE_CONTAINER_EVENT, { bubbles: true, detail: { swipeable: this.swipeable } }))
    }
  }

  /**
   * Mirrors the selection onto the rows: `data`, the roving tabindex, and `joinedBefore` / `joinedAfter` on adjacent
   * selected rows so `c2-list-item` can square the corners between them and a run of selected rows reads as one block.
   */
  private syncRows() {
    const items = this.items
    // Bulk selection must not scan the whole list once per selected key.
    const selectedKeys = new Set(this.value)
    const data = new Map<string, unknown>()
    for (const item of items) {
      if (selectedKeys.has(item.value) && !data.has(item.value)) data.set(item.value, item.data)
    }
    this.data = this.value.map((value) => data.get(value))

    if (!items.length) return

    // Rows without a `value` all have the same empty one: a press on one of several would mark them all (a navigation of
    // links, rows that show data). One that can be picked is told from the disabled ones: "All" beside "Loading…".
    const blank = items.filter((item) => item.value === '')
    const choices = blank.filter((item) => !item.disabled)
    for (const item of items) item.alike = item.value === '' && choices.length > 0 && (choices.length > 1 || item !== choices[0])
    const marked = (item: ListItem) => selectedKeys.has(item.value) && !item.alike

    items.forEach((item, index) => {
      const selected = marked(item)
      // Properties, not attributes: this runs on the first render, and an attribute written on a row before a framework
      // hydrates is one the server never rendered. The row exposes them as `:state(joined-before)` / `:state(joined-after)`.
      item.joinedBefore = selected && index > 0 && marked(items[index - 1])
      item.joinedAfter = selected && index < items.length - 1 && marked(items[index + 1])
    })

    const enabled = this.enabledItems
    if (!this.focusedItem || !enabled.includes(this.focusedItem)) {
      this.focusedItem = enabled.find(marked) ?? enabled[0]
    }
    if (this.rovingActive) this.writeRovingTabindex(items)
  }

  private writeRovingTabindex(items = this.items) {
    for (const item of items) item.tabIndex = item === this.focusedItem && !this.disabled ? 0 : -1
  }

  private blankChanged = false

  /** Once for all the rows that change together. */
  private handleBlankChange = (event: Event): void => {
    event.stopPropagation()
    if (this.blankChanged) return
    this.blankChanged = true
    queueMicrotask(() => {
      this.blankChanged = false
      this.syncRows()
    })
  }

  /** Writes the roving tabindex on the rows, once: the list is being used, so the page has hydrated. */
  private activateRoving = (): void => {
    if (this.externalFocus || this.rovingActive) return
    this.rovingActive = true
    this.writeRovingTabindex()
  }

  /**
   * Focus reached a row, by whatever means (the keyboard, a press, or `focus()` from a component built on the list, such
   * as `c2-select`): that row becomes the current one, so the roving tabindex, a later arrow key and a selection all
   * continue from it.
   */
  private handleFocusIn = (event: FocusEvent): void => {
    const row = this.items.find((item) => item.contains(event.target as Node))
    if (this.externalFocus) return
    if (row && !row.disabled) this.focusedItem = row
    if (this.rovingActive) this.writeRovingTabindex()
    else this.activateRoving()
  }

  /** Tab reached the focus entry: the list hands focus to its current row and the entry goes away. */
  private handleEntryFocus() {
    // The rows may have changed (one disabled) since the list last chose its current row.
    this.syncRows()
    if (!this.focusedItem || this.focusedItem.disabled) return
    this.activateRoving()
    this.focusedItem.focus()
  }

  private setFocusedItem(item: ListItem, focus = true) {
    this.focusedItem = item
    this.rovingActive = true
    for (const other of this.items) other.tabIndex = other === item ? 0 : -1
    if (focus) item.focus()
  }

  private handleListItemClick(event: Event) {
    if (this.disabled) return
    const target = event.target
    if (target instanceof ListItem && !target.disabled) {
      if (!this.externalFocus) this.setFocusedItem(target, false)
      this.select(target.value)
    }
  }

  /** Whether the given key is in the current selection. */
  isSelected(value: string): boolean {
    return this.value.includes(value)
  }

  /** Selects all enabled rows in multiple mode, in list order. */
  selectAll(): void {
    if (this.disabled || !this.multiple) return
    this.commitSelection([...new Set(this.enabledItems.map((item) => item.value))])
  }

  /** Clears the selection unless the list is disabled or required. */
  clearSelection(): void {
    if (!this.disabled) this.commitSelection([])
  }

  /** Applies a user selection of `value` (toggle in `multiple` mode) and fires `selection-change`. */
  private select(value: string) {
    const wasSelected = this.value.includes(value)
    const updatedValues = wasSelected ? this.value.filter((v) => v !== value) : this.multiple ? [...this.value, value] : [value]

    if (this.required && updatedValues.length === 0) {
      this.dispatchSelectionChangeEvent()
      return
    }
    this.commitSelection(updatedValues)
  }

  private commitSelection(updatedValues: string[]) {
    if (this.required && !updatedValues.length) return
    if (updatedValues.length === this.value.length && updatedValues.every((value, i) => value === this.value[i])) return
    this.value = updatedValues
    this.syncRows()
    this.dispatchSelectionChangeEvent()
  }

  private handleKeydown(event: KeyboardEvent) {
    if (this.externalFocus || this.disabled) return
    // Keys typed into a control inside a row (Enter on a delete button, letters in a text field) belong to it.
    const row = this.items.find((item) => item.contains(event.target as Node))
    // A key pressed outside every row (on a swipe action beside its row, say) belongs to whatever has focus.
    if (!row) return
    if (isFromInteractiveContent(event, row)) return
    const enabled = this.enabledItems
    if (enabled.length === 0) return
    const current = event.target instanceof ListItem ? event.target : this.focusedItem
    const index = current ? enabled.indexOf(current) : -1

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        this.setFocusedItem(enabled[Math.min(index + 1, enabled.length - 1)])
        return
      case 'ArrowUp':
        event.preventDefault()
        this.setFocusedItem(enabled[Math.max(index - 1, 0)])
        return
      case 'Home':
        event.preventDefault()
        this.setFocusedItem(enabled[0])
        return
      case 'End':
        event.preventDefault()
        this.setFocusedItem(enabled[enabled.length - 1])
        return
      case 'Enter':
      case ' ':
        if (current) {
          event.preventDefault()
          if (current.href) current.renderRoot.querySelector('a')?.click()
          else this.select(current.value)
        }
        return
    }

    // Typeahead: letters jump to the next row whose text starts with what was typed.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      clearTimeout(this.typeaheadTimer)
      this.typeahead += event.key.toLowerCase()
      this.typeaheadTimer = setTimeout(() => (this.typeahead = ''), 600)
      const start = this.typeahead.length === 1 ? index + 1 : index
      const ordered = [...enabled.slice(Math.max(start, 0)), ...enabled.slice(0, Math.max(start, 0))]
      const match = ordered.find((item) => item.displayText.trim().toLowerCase().startsWith(this.typeahead))
      if (match) this.setFocusedItem(match)
    }
  }

  private dispatchSelectionChangeEvent() {
    this.dispatchEvent(
      new CustomEvent<SelectionChangeEventDetail>('selection-change', {
        bubbles: false,
        cancelable: true,
        detail: {
          value: this.value,
          data: this.data,
        },
      }),
    )
  }

  /**
   * Flush lists (no vertical padding) let the first and last rows take the list's corner radius. Exposed as the
   * custom states `padding-top-0` / `padding-bottom-0`, never as classes: this runs on the first render, and a class
   * written on the host then differs from the server markup and is wiped by any framework that owns `class`.
   */
  private syncPaddingStates() {
    const style = getComputedStyle(this)
    this.toggleState('padding-top-0', style.paddingTop === '0px')
    this.toggleState('padding-bottom-0', style.paddingBottom === '0px')
  }

  private toggleState(name: string, on: boolean) {
    if (on) this.internals.states.add(name)
    else this.internals.states.delete(name)
  }

  protected override willUpdate(changedProperties: PropertyValueMap<this>): void {
    // Frameworks (and Astro islands) may set `value` as a `;`-separated string property instead of an attribute.
    if (changedProperties.has('value') && typeof this.value === 'string') {
      this.value = arrayPropertyConverter.fromAttribute(this.value)
    }
    // A composing combobox took over focus after the list was used: the rows give up their tab stop, or Tab would leave
    // the combobox's input for a row. Removing the attribute, not writing -1: the rows were never meant to be focusable.
    if (changedProperties.has('externalFocus') && this.externalFocus && this.rovingActive) {
      this.rovingActive = false
      for (const item of this.items) item.removeAttribute('tabindex')
    }
  }

  protected override updated(changedProperties: PropertyValueMap<this>): void {
    if (changedProperties.has('value') || changedProperties.has('disabled')) {
      this.syncRows()
    }
    if (changedProperties.has('swipeable')) this.pushSwipeable()
    this.internals.role = 'listbox'
    this.internals.ariaMultiSelectable = String(this.multiple)
    this.internals.ariaDisabled = this.disabled ? 'true' : null
    this.syncPaddingStates()
  }

  /**
   * private function used for demo project in some edge case need to refresh component
   */
  _initComponent() {
    this.syncPaddingStates()
  }

  override render() {
    // The focus entry stands in for the roving tab stop until the list is first used (see `rovingActive`).
    const entry =
      this.externalFocus || this.rovingActive || this.disabled || !this.hasEnabledRows
        ? nothing
        : html`<div class="focus-entry" tabindex="0" @focus=${this.handleEntryFocus}></div>`
    return html`${entry}<slot @slotchange=${this.handleSlotChange} @click=${this.handleListItemClick} @keydown=${this.handleKeydown}></slot>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-list': List
  }
}
