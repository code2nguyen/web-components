import { LitElement, nothing, unsafeCSS, isServer, type PropertyValues } from 'lit'
import { html, unsafeStatic } from 'lit/static-html.js'
import { query, state } from 'lit/decorators.js'
import { property, jsonPropertyConverter, SlotReplayController } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { isComposingKey, redispatchEvent } from '@c2n/core/dom-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import type { Overlay } from '@c2n/overlay'
import '@c2n/button'
import '@c2n/button-group'
import '@c2n/chip'
import '@c2n/icon-button'
import '@c2n/list-item'
import '@c2n/overlay'
import '@c2n/select'
import '@c2n/switch'
import { ViewField, VIEW_CHILD_CHANGE } from './view-field'
import { ViewToggle } from './view-toggle'
import { viewOptionsMessages } from './messages'
import type {
  ViewChangeEventDetail,
  ViewDefaultRequestEventDetail,
  ViewDeleteEventDetail,
  ViewFieldConfig,
  ViewOptionsValue,
  ViewRenameEventDetail,
  ViewSavedView,
  ViewSaveEventDetail,
  ViewSelectEventDetail,
  ViewSort,
  ViewToggleConfig,
} from './view-options-types'
import styles from './view-options.scss?inline'

/** The part of `c2-select`'s `selection-change` detail this component reads. */
type SelectionChangeEventDetail = { value: string[] }

export { ViewField } from './view-field'
export { ViewToggle } from './view-toggle'
export { viewOptionsMessages } from './messages'
export type * from './view-options-types'

/** Events fired by {@link ViewOptions}, keyed for `addEventListener`. */
export interface ViewOptionsEventMap {
  'view-change': CustomEvent<ViewChangeEventDetail>
  'default-request': CustomEvent<ViewDefaultRequestEventDetail>
  'view-select': CustomEvent<ViewSelectEventDetail>
  'view-save': CustomEvent<ViewSaveEventDetail>
  'view-rename': CustomEvent<ViewRenameEventDetail>
  'view-delete': CustomEvent<ViewDeleteEventDetail>
  toggle: ToggleEvent
}

export interface ViewOptions {
  addEventListener: TypedAddEventListener<ViewOptions, ViewOptionsEventMap>
  removeEventListener: TypedRemoveEventListener<ViewOptions, ViewOptionsEventMap>
}

type Placement =
  | 'top'
  | 'top-start'
  | 'top-end'
  | 'right'
  | 'right-start'
  | 'right-end'
  | 'bottom'
  | 'bottom-start'
  | 'bottom-end'
  | 'left'
  | 'left-start'
  | 'left-end'

/** Option value standing for "no grouping" in the grouping selects; a field id is never empty, but `''` is not a safe option value. */
const NONE = '\u0000none'
const ICON_TAG = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/
const BUILT_IN_LAYOUTS = ['list', 'board', 'table', 'gallery', 'calendar', 'timeline'] as const
type BuiltInLayout = (typeof BUILT_IN_LAYOUTS)[number]

const svg = (body: string, part: string) =>
  html`<svg
    slot="prefix-icon"
    class="glyph"
    part=${part}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${unsafeStatic(body)}
  </svg>`

const layoutIcons: Record<BuiltInLayout, ReturnType<typeof svg>> = {
  list: svg('<path d="M4 6h16M4 12h16M4 18h16"/>', 'layout-icon'),
  board: svg(
    '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',
    'layout-icon',
  ),
  table: svg('<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 10h18M3 15h18M9 4v16"/>', 'layout-icon'),
  gallery: svg(
    '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/>',
    'layout-icon',
  ),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18M8 3v4M16 3v4"/>', 'layout-icon'),
  timeline: svg('<path d="M4 6h9M8 12h12M4 18h7"/>', 'layout-icon'),
}
const displayIcon = svg(
  '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  'trigger-icon',
)
const ascendingIcon = html`<svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M12 19V5M6 11l6-6 6 6" />
</svg>`
const descendingIcon = html`<svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M12 5v14M6 13l6 6 6-6" />
</svg>`
const removeIcon = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
  <path d="M6 6l12 12M18 6L6 18" />
</svg>`
const addIcon = svg('<path d="M12 5v14M5 12h14"/>', 'add-sort-icon')

/** `layouts="list board"` in markup, an array (or the same string) from script. */
const layoutsConverter = {
  fromAttribute: (value: string | null) => (value ? value.trim().split(/\s+/) : []),
  toAttribute: (value: string[]) => (Array.isArray(value) ? value.join(' ') : null),
  fromProperty: (value: unknown) => (typeof value === 'string' ? (value.trim() ? value.trim().split(/\s+/) : []) : value),
}

const isBuiltIn = (layout: string): layout is BuiltInLayout => (BUILT_IN_LAYOUTS as readonly string[]).includes(layout)

function sameView(a: ViewOptionsValue, b: ViewOptionsValue): boolean {
  const canonical = (view: ViewOptionsValue) =>
    JSON.stringify([
      view.layout,
      view.groupBy,
      view.subGroupBy,
      view.orderBy.map((sort) => [sort.field, sort.direction]),
      Object.keys(view.show)
        .sort()
        .map((key) => [key, view.show[key]]),
      [...view.properties].sort(),
    ])
  return canonical(a) === canonical(b)
}

/**
 * The "Display" popover of a collection: which layout it uses, what it is grouped and sub-grouped by, how it is
 * ordered (several levels), which kinds of items it includes and which properties each item shows. The component
 * holds no data and renders no items; it edits one `ViewOptionsValue` and fires `view-change`, and the app applies the
 * value to whatever draws the collection. `orderBy` has the shape of `c2-table`'s `sortModel`, `groupBy` feeds
 * `c2-group-table`'s `group-by` and `properties` its columns' `hidden`.
 *
 * Fields come from `c2-view-field` children or from the `fields` array, which wins when both are present and shares
 * `id`, `label` and `icon` with `c2-filter-builder`'s fields. The Show switches come from `c2-view-toggle` children or
 * the `toggles` array the same way. A section with nothing to offer is left out.
 *
 * The component stores nothing: keep `value` wherever the app keeps settings. With `default-value` set, Reset returns
 * to it and the host matches `:state(changed)` while the value differs (the default trigger shows a dot). On a `board`
 * layout, Grouping and Sub-grouping read Columns and Rows.
 *
 * **Saved views.** `views` lists named views (`{ id, name, value, shared?, locked? }`) and `view-id` names the current one.
 * The panel then opens with a Views section: a select of the user's views and the shared ones, "Modified" while the
 * value differs from the current view (`:state(modified)`), and Save, Save as…, Rename and Delete. Picking a view sets
 * `value` and fires `view-select` and `view-change`, and Revert (beside "Modified") goes back to the current view; the others fire `view-save` (`id` `null` for Save as),
 * `view-rename` and `view-delete`. The component stores nothing: the app persists each change and hands back `views`.
 * The default trigger then reads the current view's name.
 *
 * The trigger is slotted into `trigger`; without one a "Display" button is drawn. The panel is a non-modal dialog on
 * the top layer, positioned by `c2-overlay`: Escape and a click outside close it and focus returns to the trigger.
 *
 * @tag c2-view-options
 *
 * @slot - `c2-view-field` and `c2-view-toggle` elements. They render nothing themselves.
 * @slot trigger - The element that opens the panel. Without one, a "Display" button is drawn. A `c2-*` trigger gets `aria-haspopup` and `aria-expanded` on its inner button; a plain element is the author's markup, so write `aria-haspopup="dialog"` on it yourself (`aria-expanded` is kept up to date once the panel has opened).
 * @slot extra - App-specific rows (density, timeline zoom) shown below the Show switches.
 *
 * @event {CustomEvent<ViewChangeEventDetail>} view-change - Fired after the user edits the value. `detail.value` is the whole new value (already in `value`), `detail.changed` the key that changed, or `null` when the whole value was replaced: after Reset or after a saved view was picked. Does not bubble.
 * @event {CustomEvent<ViewDefaultRequestEventDetail>} default-request - Fired by "Set as default" with the current value. The app decides who may save it, then sets `default-value`. Does not bubble.
 * @event {ToggleEvent} toggle - Fired after the panel opens or closes; `newState` is `open` or `closed`.
 * @event {CustomEvent<ViewSelectEventDetail>} view-select - Fired after the user picks a saved view: `detail.id`, the `view`, and the `value` it gave (already in `value`; `view-change` follows). Does not bubble.
 * @event {CustomEvent<ViewSaveEventDetail>} view-save - Fired by Save (`detail.id` the current view) and by Save as (`detail.id` `null`, with the typed `name`), with the value to store. The app saves it, then updates `views` and `view-id`. Does not bubble.
 * @event {CustomEvent<ViewRenameEventDetail>} view-rename - Fired by Rename with the view's `id` and its new `name`. Does not bubble.
 * @event {CustomEvent<ViewDeleteEventDetail>} view-delete - Fired by Delete with the view's `id`. The app confirms if it wants to, then removes it from `views`. Does not bubble.
 *
 * @csspart trigger - The default "Display" button, drawn when the `trigger` slot is empty. Hide it with `::part(trigger) { display: none }` when another control opens the panel through `open`.
 * @csspart trigger-icon - The sliders icon before the text of the default trigger. Hide it with `::part(trigger-icon) { display: none }`.
 * @csspart changed - The dot on the default trigger while the value differs from `default-value` or from the current view. Hide it with `::part(changed) { display: none }`.
 * @csspart panel - The panel the trigger opens.
 * @csspart section - Each block of the panel: views, layout, grouping and ordering, Show switches, display properties.
 * @csspart views - The Views section (it also has the `section` part).
 * @csspart heading - The heading of a section: Views, Show, Display properties.
 * @csspart label - The label of a row: View, Grouping, Sub-grouping, Ordering.
 * @csspart layout-icon - The icon before the name of each built-in layout in the layout switch. Hide it with `::part(layout-icon) { display: none }`.
 * @csspart direction-button - The ascending/descending button of each sort level. Hide it with `::part(direction-button) { display: none }`.
 * @csspart remove-sort-button - The "×" button of each sort level, shown when there are several. Hide it with `::part(remove-sort-button) { display: none }`.
 * @csspart add-sort-button - The "Add sort" button under the sort levels. Hide it with `::part(add-sort-button) { display: none }`.
 * @csspart add-sort-icon - The plus icon before the text of the "Add sort" button. Hide it with `::part(add-sort-icon) { display: none }`.
 * @csspart modified - The "Modified" mark shown beside Revert while the current view has unsaved edits.
 * @csspart view-actions - The row of view actions: Save, Save as, Rename, Delete, or the name field with its confirm and cancel buttons.
 * @csspart footer - The footer holding Reset and "Set as default".
 *
 * @cssproperty {pixel} [--c2-view-options__panel--width=320px] - Width of the panel.
 * @cssproperty {color} [--c2-view-options__panel--background=#ffffff]
 * @cssproperty {border} [--c2-view-options__panel--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-view-options__panel--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-view-options__panel--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {pixel} [--c2-view-options__panel--max-height=640px] - Tallest the panel grows before it scrolls; it also never exceeds the room beside the trigger.
 * @cssproperty {padding} [--c2-view-options__section--padding=12px] - Inner padding of each section.
 * @cssproperty {pixel} [--c2-view-options__section--gap=10px] - Space between the rows of a section.
 * @cssproperty {border} [--c2-view-options__section--border-top=1px solid #e4e4e7] - Line between sections.
 * @cssproperty {color} [--c2-view-options__label--color=#71717a] - Row labels: Grouping, Ordering.
 * @cssproperty {font-size} [--c2-view-options__label--font-size=14px]
 * @cssproperty {pixel} [--c2-view-options__label--width=104px] - Width of the row label column.
 * @cssproperty {color} [--c2-view-options__heading--color=#71717a] - Section headings: Show, Display properties.
 * @cssproperty {font-size} [--c2-view-options__heading--font-size=12px]
 * @cssproperty {font-weight} [--c2-view-options__heading--font-weight=600]
 * @cssproperty {letter-spacing} [--c2-view-options__heading--letter-spacing=0.06em]
 * @cssproperty {text-transform} [--c2-view-options__heading--text-transform=uppercase]
 * @cssproperty {color} [--c2-view-options__footer--background=transparent]
 * @cssproperty {color} [--c2-view-options__modified--color=rgb(2, 101, 220)] - The "Modified" mark beside the current view.
 * @cssproperty {font-size} [--c2-view-options__modified--font-size=12px]
 * @cssproperty {color} [--c2-view-options__changed--color=rgb(2, 101, 220)] - Dot on the default trigger while the value differs from `default-value`.
 * @cssproperty {color} [--c2-view-options__button--background-color=#ffffff] - Background of the outlined buttons: the default trigger, Add sort and Reset.
 * @cssproperty {color} [--c2-view-options__button--color=#18181b] - Text of the outlined buttons.
 * @cssproperty {border} [--c2-view-options__button--border=1px solid #bcbcc6] - Border of the outlined buttons.
 * @cssproperty {color} [--c2-view-options__button__hover--background-color=#f4f4f5] - Background of an outlined button on hover and press.
 *
 * @internalcomponent c2-overlay
 * @internalcomponent c2-button-group
 * @internalcomponent c2-select
 * @internalcomponent c2-switch
 * @internalcomponent c2-chip
 * @internalcomponent c2-text-field
 *
 * @slotcomponent c2-view-field
 * @slotcomponent c2-view-toggle
 * @accepts default c2-view-field | c2-view-toggle closed
 */
@customElement('c2-view-options')
export class ViewOptions extends LitElement {
  static override styles = unsafeCSS(styles)

  /** The view being edited. JSON as an attribute. Missing keys fall back to the first layout, no grouping, no ordering, each toggle's `checked` and every property field. */
  @property({ converter: jsonPropertyConverter }) value: Partial<ViewOptionsValue> | undefined = undefined

  /** What Reset returns to, and what the value is compared with for `:state(changed)`. JSON as an attribute. Without it there is no Reset. */
  @property({ attribute: 'default-value', converter: jsonPropertyConverter }) defaultValue: Partial<ViewOptionsValue> | undefined = undefined

  /** Fields to offer. JSON as an attribute. Replaces the `c2-view-field` children when set. */
  @property({ converter: jsonPropertyConverter }) fields: ViewFieldConfig[] | undefined = undefined

  /** Switches of the Show section. JSON as an attribute. Replaces the `c2-view-toggle` children when set. */
  @property({ converter: jsonPropertyConverter }) toggles: ViewToggleConfig[] | undefined = undefined

  /** Layout ids, space-separated: `list board table gallery calendar timeline` have an icon and a label; any other id is shown as written. One id (or none) hides the Layout switch. */
  @property({ converter: layoutsConverter }) layouts: string[] = []

  /** How many ordering levels "Add sort" allows. `1` gives a single sort. */
  @property({ type: Number, attribute: 'max-sorts' }) maxSorts = 3

  /** Show "Set as default", which fires `default-request`. */
  @property({ type: Boolean, attribute: 'can-set-default' }) canSetDefault = false

  /** Saved views to offer, the user's own and shared ones. JSON as an attribute. Without it there is no Views section. */
  @property({ converter: jsonPropertyConverter }) views: ViewSavedView[] | undefined = undefined

  /** Id of the current saved view, one of `views`. The component compares `value` with it for "Modified". */
  @property({ type: String, attribute: 'view-id' }) viewId: string | undefined = undefined

  /** Whether the panel is showing. Set it to open or close the panel from code. */
  @property({ type: Boolean, reflect: true }) open = false

  /** Preferred placement of the panel next to the trigger (floating-ui names). */
  @property() placement: Placement = 'bottom-end'

  @query('#overlay') private overlay?: Overlay
  @query('.panel') private panel?: HTMLElement
  @query('slot[name="trigger"]') private triggerSlot?: HTMLSlotElement
  @query('#default-trigger') private defaultTrigger?: HTMLElement

  @state() private childFields: ViewFieldConfig[] = []
  @state() private childToggles: ViewToggleConfig[] = []
  @state() private hasExtra = false

  /** The name being typed for Save as (`new`) or Rename (`rename`), while its field is showing. */
  @state() private naming: { mode: 'new' | 'rename'; name: string; id?: string } | undefined = undefined

  /**
   * Whether the app slotted its own trigger. The Display button is then left out of the shadow root rather than kept as
   * the slot's fallback, which WebKit still exposes to assistive technology next to the slotted trigger.
   */
  @state() private hasSlottedTrigger = false

  private readonly internals = this.attachInternals()

  /**
   * A declarative shadow root at construction: the first client render must match the server's, which saw no children.
   * The slot was assigned before the component upgraded, so it may never report a change: read them once hydrated.
   */
  private readonly hydration = new SlotReplayController(this, () => this.readChildren(), { immediate: true })
  private readonly msg = new LocalizeController(this, viewOptionsMessages)

  /** Open state at the pointerdown that started a press on the trigger; the popover light-dismisses before the click. */
  private openBeforePress: boolean | undefined = undefined

  /** The fields in use: `fields` when set, otherwise the `c2-view-field` children. */
  get resolvedFields(): ViewFieldConfig[] {
    return (this.fields ?? this.childFields).filter((field) => field && field.id)
  }

  /** The switches in use: `toggles` when set, otherwise the `c2-view-toggle` children. */
  get resolvedToggles(): ViewToggleConfig[] {
    return (this.toggles ?? this.childToggles).filter((toggle) => toggle && toggle.key)
  }

  /** The current value with every missing key filled in: what the panel shows and what `view-change` carries. */
  get view(): ViewOptionsValue {
    return this.normalizeView(this.value)
  }

  /** The current saved view: the one of `views` named by `view-id`. */
  get currentView(): ViewSavedView | undefined {
    return this.viewId === undefined ? undefined : this.views?.find((view) => view && view.id === this.viewId)
  }

  /** Whether the value differs from the current saved view. Always false without one. */
  get modified(): boolean {
    const current = this.currentView
    return current !== undefined && !sameView(this.view, this.normalizeView(current.value))
  }

  /** Whether the value differs from `default-value`. Always false without one. */
  get changed(): boolean {
    return this.defaultValue !== undefined && !sameView(this.view, this.normalizeView(this.defaultValue))
  }

  /** Opens the options panel. */
  show(): void {
    this.open = true
  }

  /** Closes the options panel. */
  close(): void {
    this.open = false
  }

  /** Toggles visibility, or forces the requested open state. */
  toggle(force?: boolean): void {
    if (force === this.open) return
    if (this.open) this.close()
    else this.show()
  }

  private normalizeView(input: Partial<ViewOptionsValue> | undefined): ViewOptionsValue {
    const source = input ?? {}
    const layouts = this.layouts
    const layout = typeof source.layout === 'string' && source.layout ? source.layout : (layouts[0] ?? 'list')
    const groupBy = typeof source.groupBy === 'string' && source.groupBy ? source.groupBy : null
    const subGroupBy = groupBy && typeof source.subGroupBy === 'string' && source.subGroupBy && source.subGroupBy !== groupBy ? source.subGroupBy : null
    const seen = new Set<string>()
    const orderBy = (Array.isArray(source.orderBy) ? source.orderBy : [])
      .filter((sort): sort is ViewSort => !!sort && typeof sort.field === 'string' && !!sort.field && !seen.has(sort.field) && !!seen.add(sort.field))
      .map((sort) => ({ field: sort.field, direction: sort.direction === 'desc' ? 'desc' : 'asc' }) as ViewSort)
    const show: Record<string, boolean> = { ...(source.show && typeof source.show === 'object' ? source.show : {}) }
    for (const toggle of this.resolvedToggles) if (typeof show[toggle.key] !== 'boolean') show[toggle.key] = !!toggle.checked
    const properties = Array.isArray(source.properties)
      ? source.properties.filter((id): id is string => typeof id === 'string')
      : this.resolvedFields.filter((field) => field.property).map((field) => field.id)
    return { layout, groupBy, subGroupBy, orderBy, show, properties }
  }

  /** Applies one edit, keeps the value consistent and announces it. */
  private commit(changed: keyof ViewOptionsValue | null, next: ViewOptionsValue) {
    if (next.subGroupBy && (!next.groupBy || next.subGroupBy === next.groupBy)) next.subGroupBy = null
    this.value = next
    this.dispatchEvent(new CustomEvent<ViewChangeEventDetail>('view-change', { detail: { value: structuredClone(next), changed } }))
  }

  private edit(changed: keyof ViewOptionsValue, mutate: (view: ViewOptionsValue) => void) {
    const next = structuredClone(this.view)
    mutate(next)
    this.commit(changed, next)
  }

  // ---- children ---------------------------------------------------------------------------------------------------

  /**
   * The direct children, unwrapped: in the docs app every element of an example is an Astro island, so a
   * `c2-view-field` arrives as the first element of its wrapper.
   */
  private definitions(): Element[] {
    return [...this.children].map((child) => (child instanceof ViewField || child instanceof ViewToggle ? child : (child.firstElementChild ?? child)))
  }

  private readScheduled = false

  /** Children report each of their updates; read them once per task however many reported. */
  private scheduleReadChildren = () => {
    if (this.readScheduled) return
    this.readScheduled = true
    queueMicrotask(() => {
      this.readScheduled = false
      this.readChildren()
    })
  }

  private readChildren = () => {
    // A server renders without the children's state; the client reads them once it has hydrated.
    if (isServer) return
    const definitions = this.definitions()
    const fields = definitions.filter((child): child is ViewField => child instanceof ViewField).map((child) => child.toConfig())
    const toggles = definitions.filter((child): child is ViewToggle => child instanceof ViewToggle).map((child) => child.toConfig())
    // Assigning equal arrays would still schedule an update: the children report on every update of their own.
    if (JSON.stringify(fields) !== JSON.stringify(this.childFields)) this.childFields = fields
    if (JSON.stringify(toggles) !== JSON.stringify(this.childToggles)) this.childToggles = toggles
  }

  private handleExtraSlotChange = (event: Event) => {
    this.hasExtra = (event.target as HTMLSlotElement).assignedNodes({ flatten: true }).length > 0
  }

  // ---- trigger ----------------------------------------------------------------------------------------------------

  private get triggerElement(): HTMLElement | null {
    const assigned = this.triggerSlot?.assignedElements({ flatten: true }) ?? []
    return (assigned.find((element): element is HTMLElement => element instanceof HTMLElement) ?? this.defaultTrigger ?? null) as HTMLElement | null
  }

  private syncAnchor = () => {
    this.hasSlottedTrigger = (this.triggerSlot?.assignedElements({ flatten: true }).length ?? 0) > 0
    // Re-render so the overlay is anchored to the new trigger (the anchor is read at render, not kept as state), then
    // describe that trigger: the Display button may only exist after this render.
    if (this.hasUpdated) this.requestUpdate()
    void this.updateComplete.then(() => this.syncTriggerAria())
  }

  /** `aria-haspopup` / `aria-expanded` go on the element with the button role: inside a `c2-*` trigger's shadow root. */
  /**
   * A plain light-DOM trigger is the author's markup, which a server rendered: it is only written once the user has
   * opened the panel, long after any framework hydrated it. `userOpened` says that has happened.
   */
  private async syncTriggerAria(userOpened = false) {
    const trigger = this.triggerElement as (HTMLElement & { updateComplete?: Promise<unknown> }) | null
    if (!trigger) return
    if (trigger.updateComplete) await trigger.updateComplete
    const inner = trigger.localName.includes('-') ? trigger.shadowRoot?.querySelector<HTMLElement>('button, a, [role="button"]') : null
    if (!inner && !userOpened && !trigger.hasAttribute('aria-expanded')) return
    const target = inner ?? trigger
    // modern-web-ignore: aria-attribute-on-other-element the disclosure state belongs on the external trigger's button (another component's shadow element, or an author button written only after the user opened the panel, past hydration)
    target.setAttribute('aria-haspopup', 'dialog')
    // modern-web-ignore: aria-attribute-on-other-element same trigger as above
    target.setAttribute('aria-expanded', String(this.open))
  }

  private handleTriggerPointerDown = () => {
    this.openBeforePress = this.open
  }

  private handleTriggerClick = (event: Event) => {
    const pressed = this.openBeforePress
    this.openBeforePress = undefined
    if (event.defaultPrevented) return
    // Only a pointer click follows the pointerdown that recorded `pressed`; Enter and Space click with `detail` 0, and
    // a press dragged off the trigger never clicks at all.
    const fromPointer = event instanceof MouseEvent && event.detail > 0
    this.open = !(fromPointer && pressed !== undefined ? pressed : this.open)
  }

  // ---- overlay ----------------------------------------------------------------------------------------------------

  private handleOverlayToggle = (event: Event) => {
    if (event.target !== this.overlay) return
    const isOpen = (event as ToggleEvent).newState === 'open'
    this.open = isOpen
    if (isOpen) this.panel?.focus()
    else if (this.focusWasInside()) this.triggerElement?.focus()
    void this.syncTriggerAria(true)
    redispatchEvent(this, event)
  }

  private focusWasInside(): boolean {
    let active: Element | null = document.activeElement
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement
    if (!active || active === document.body || active === document.documentElement) return true
    return active === this || !!this.overlay?.contains(active) || !!this.shadowRoot?.contains(active)
  }

  /** The inner controls fire composed `change`/`input`; they are this component's plumbing, not its events. */
  private stopInnerEvent = (event: Event) => {
    // Only this shadow tree's own controls: a control the app slots into `extra` keeps its events.
    let root = (event.composedPath()[0] as Node | undefined)?.getRootNode()
    while (root instanceof ShadowRoot && root !== this.shadowRoot) root = root.host.getRootNode()
    if (root === this.shadowRoot) event.stopPropagation()
  }

  // ---- handlers -----------------------------------------------------------------------------------------------------

  private handleLayoutChange = (event: CustomEvent<{ value: string }>) => {
    const layout = event.detail.value
    if (layout) this.edit('layout', (view) => (view.layout = layout))
  }

  private picked(event: CustomEvent<SelectionChangeEventDetail>): string | null {
    const value = event.detail.value[0]
    return !value || value === NONE ? null : value
  }

  private handleGroupChange = (event: CustomEvent<SelectionChangeEventDetail>) => {
    const groupBy = this.picked(event)
    this.edit('groupBy', (view) => {
      view.groupBy = groupBy
      if (!groupBy || view.subGroupBy === groupBy) view.subGroupBy = null
    })
  }

  private handleSubGroupChange = (event: CustomEvent<SelectionChangeEventDetail>) => {
    const subGroupBy = this.picked(event)
    this.edit('subGroupBy', (view) => (view.subGroupBy = subGroupBy))
  }

  private handleSortFieldChange(level: number, event: CustomEvent<SelectionChangeEventDetail>) {
    const field = this.picked(event)
    if (field) this.edit('orderBy', (view) => (view.orderBy[level] = { ...view.orderBy[level], field }))
  }

  private toggleDirection(level: number) {
    this.edit('orderBy', (view) => {
      const sort = view.orderBy[level]
      if (sort) sort.direction = sort.direction === 'asc' ? 'desc' : 'asc'
    })
  }

  private async removeSort(level: number) {
    this.edit('orderBy', (view) => view.orderBy.splice(level, 1))
    await this.updateComplete
    this.focusInPanel(`.sort[data-level="${Math.max(0, level - 1)}"] c2-select`, '.add-sort')
  }

  private async addSort() {
    const used = new Set(this.view.orderBy.map((sort) => sort.field))
    const free = this.resolvedFields.find((field) => field.orderable && !used.has(field.id))
    if (!free) return
    this.edit('orderBy', (view) => view.orderBy.push({ field: free.id, direction: 'asc' }))
    await this.updateComplete
    this.focusInPanel(`.sort[data-level="${this.view.orderBy.length - 1}"] c2-select`)
  }

  private focusInPanel(...selectors: string[]) {
    for (const selector of selectors) {
      const element = this.panel?.querySelector<HTMLElement>(selector)
      if (element) {
        element.focus()
        return
      }
    }
    this.panel?.focus()
  }

  private handleToggleChange(key: string, event: Event) {
    const checked = (event.target as HTMLInputElement).checked
    this.edit('show', (view) => (view.show[key] = checked))
  }

  private handlePropertyChange(id: string, event: Event) {
    const selected = (event.target as HTMLElement & { selected: boolean }).selected
    const order = this.resolvedFields.map((field) => field.id)
    this.edit('properties', (view) => {
      const set = new Set(view.properties)
      if (selected) set.add(id)
      else set.delete(id)
      // Field order, with ids the panel does not list (set by the app) kept at the end.
      view.properties = [...order.filter((field) => set.has(field)), ...[...set].filter((field) => !order.includes(field))]
    })
  }

  private reset = () => {
    if (this.defaultValue === undefined) return
    this.commit(null, this.normalizeView(this.defaultValue))
  }

  private requestDefault = () => {
    this.dispatchEvent(new CustomEvent<ViewDefaultRequestEventDetail>('default-request', { detail: { value: structuredClone(this.view) } }))
  }

  // ---- lifecycle --------------------------------------------------------------------------------------------------

  override connectedCallback() {
    super.connectedCallback()
    this.addEventListener(VIEW_CHILD_CHANGE, this.scheduleReadChildren)
    if (!isServer && this.renderRoot.hasChildNodes()) void this.updateComplete.then(() => this.syncTriggerAria())
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.removeEventListener(VIEW_CHILD_CHANGE, this.scheduleReadChildren)
  }

  protected override willUpdate() {
    // Read the children before the first render, so it does not need a second one when the slot reports them.
    if (!this.hasUpdated && !this.hydration.serverRendered) {
      this.readChildren()
      // A server render has no light DOM to query; the slot reports a slotted trigger once the client hydrates.
      if (!isServer) this.hasSlottedTrigger = !!this.querySelector(':scope > [slot="trigger"]')
    }
  }

  protected override firstUpdated() {
    // The first render ran before the default trigger existed; anchor the overlay now rather than render again.
    if (this.overlay) this.overlay.anchor = this.triggerElement ?? undefined
    void this.syncTriggerAria()
  }

  protected override updated(_changed: PropertyValues<this>) {
    // Every input of the comparison can change it, the children's state included, and the check is cheap.
    if (this.changed) this.internals.states.add('changed')
    else this.internals.states.delete('changed')
    if (this.modified) this.internals.states.add('modified')
    else this.internals.states.delete('modified')
  }

  // ---- rendering ----------------------------------------------------------------------------------------------------

  private renderIcon(tag: string | undefined, slot: string) {
    if (!tag || !ICON_TAG.test(tag)) return nothing
    const name = unsafeStatic(tag)
    return html`<${name} class="icon" slot=${slot} aria-hidden="true"></${name}>`
  }

  private layoutLabel(layout: string): string {
    return isBuiltIn(layout) ? this.msg.t(layout) : layout
  }

  private renderLayouts(view: ViewOptionsValue) {
    if (this.layouts.length < 2) return nothing
    return html`<div class="section" part="section">
      <c2-button-group
        class="layouts"
        appearance="segmented"
        selection="single"
        stretched
        aria-label=${this.msg.t('layout')}
        .value=${view.layout}
        @change=${this.handleLayoutChange}
      >
        ${this.layouts.map(
          (layout) =>
            html`<c2-button class="layout" value=${layout}>${isBuiltIn(layout) ? layoutIcons[layout] : nothing}${this.layoutLabel(layout)}</c2-button>`,
        )}
      </c2-button-group>
    </div>`
  }

  private renderFieldOptions(fields: ViewFieldConfig[], selected: string | null, none?: string) {
    return html`${none === undefined ? nothing : html`<c2-list-item value=${NONE} ?selected=${!selected}>${none}</c2-list-item>`}${fields.map(
      (field) =>
        html`<c2-list-item value=${field.id} label=${field.label} ?selected=${field.id === selected}
          >${this.renderIcon(field.icon, 'prefix-icon')}${field.label}</c2-list-item
        >`,
    )}`
  }

  private renderGrouping(view: ViewOptionsValue) {
    const groupable = this.resolvedFields.filter((field) => field.groupable)
    const orderable = this.resolvedFields.filter((field) => field.orderable)
    if (!groupable.length && !orderable.length) return nothing
    const board = view.layout === 'board'
    const groupLabel = this.msg.t(board ? 'columns' : 'grouping')
    const subLabel = this.msg.t(board ? 'rows' : 'subGrouping')
    const subFields = groupable.filter((field) => field.id !== view.groupBy)
    return html`<div class="section" part="section">
      ${
        groupable.length
          ? html`<div class="row">
                <span class="label" part="label">${groupLabel}</span>
                <c2-select class="group-by" aria-label=${groupLabel} .value=${[view.groupBy ?? NONE]} @selection-change=${this.handleGroupChange}>
                  ${this.renderFieldOptions(groupable, view.groupBy, this.msg.t('noGrouping'))}
                </c2-select>
              </div>
              ${
                view.groupBy && subFields.length
                  ? html`<div class="row">
                      <span class="label" part="label">${subLabel}</span>
                      <c2-select class="sub-group-by" aria-label=${subLabel} .value=${[view.subGroupBy ?? NONE]} @selection-change=${this.handleSubGroupChange}>
                        ${this.renderFieldOptions(subFields, view.subGroupBy, this.msg.t(board ? 'noRows' : 'noSubGrouping'))}
                      </c2-select>
                    </div>`
                  : nothing
              }`
          : nothing
      }
      ${orderable.length ? this.renderOrdering(view, orderable) : nothing}
    </div>`
  }

  private renderOrdering(view: ViewOptionsValue, orderable: ViewFieldConfig[]) {
    const used = view.orderBy.map((sort) => sort.field)
    const canAdd = view.orderBy.length < Math.max(1, this.maxSorts) && orderable.some((field) => !used.includes(field.id))
    const ascending = this.msg.t('ascending')
    const descending = this.msg.t('descending')
    return html`<div class="row top">
      <span class="label" part="label">${this.msg.t('ordering')}</span>
      <div class="sorts" role="group" aria-label=${this.msg.t('ordering')}>
        ${view.orderBy.map(
          // Keyed by position, not field: picking another field for a level must keep its row, and the focus in it.
          (sort, level) => {
            const choices = orderable.filter((field) => field.id === sort.field || !used.includes(field.id))
            return html`<div class="sort" data-level=${level}>
              <c2-select
                class="sort-field"
                aria-label=${this.msg.t('sortField', level + 1)}
                .value=${[sort.field]}
                @selection-change=${(event: CustomEvent<SelectionChangeEventDetail>) => this.handleSortFieldChange(level, event)}
              >
                ${this.renderFieldOptions(choices, sort.field)}
              </c2-select>
              <c2-icon-button
                class="direction"
                part="direction-button"
                aria-label=${sort.direction === 'asc' ? ascending : descending}
                tooltip=${sort.direction === 'asc' ? ascending : descending}
                @click=${() => this.toggleDirection(level)}
                >${sort.direction === 'asc' ? ascendingIcon : descendingIcon}</c2-icon-button
              >
              ${
                view.orderBy.length > 1
                  ? html`<c2-icon-button
                      class="remove-sort"
                      part="remove-sort-button"
                      aria-label=${this.msg.t('removeSort', level + 1)}
                      @click=${() => this.removeSort(level)}
                      >${removeIcon}</c2-icon-button
                    >`
                  : nothing
              }
            </div>`
          },
        )}
        ${canAdd ? html`<c2-button class="add-sort" part="add-sort-button" @click=${this.addSort}>${addIcon}${this.msg.t('addSort')}</c2-button>` : nothing}
      </div>
    </div>`
  }

  private renderToggles(view: ViewOptionsValue) {
    const toggles = this.resolvedToggles
    if (!toggles.length && !this.hasExtra) return html`<slot name="extra" hidden @slotchange=${this.handleExtraSlotChange}></slot>`
    return html`<div class="section" part="section">
      ${
        toggles.length
          ? html`<div class="heading" part="heading">${this.msg.t('show')}</div>
              <div class="toggles">
                ${toggles.map(
                  (toggle) =>
                    html`<c2-switch
                      class="toggle"
                      data-key=${toggle.key}
                      .checked=${!!view.show[toggle.key]}
                      @change=${(event: Event) => this.handleToggleChange(toggle.key, event)}
                      >${toggle.label}</c2-switch
                    >`,
                )}
              </div>`
          : nothing
      }
      <slot name="extra" @slotchange=${this.handleExtraSlotChange}></slot>
    </div>`
  }

  private renderProperties(view: ViewOptionsValue) {
    const fields = this.resolvedFields.filter((field) => field.property)
    if (!fields.length) return nothing
    const heading = this.msg.t('properties')
    return html`<div class="section" part="section">
      <div class="heading" part="heading" id="properties-heading">${heading}</div>
      <div class="chips" role="group" aria-labelledby="properties-heading">
        ${fields.map(
          (field) =>
            html`<c2-chip
              class="property"
              selectable
              value=${field.id}
              .selected=${view.properties.includes(field.id)}
              @change=${(event: Event) => this.handlePropertyChange(field.id, event)}
              >${this.renderIcon(field.icon, 'prefix')}${field.label}</c2-chip
            >`,
        )}
      </div>
    </div>`
  }

  /** The Views section: the current view, "Modified", and what can be done with it. */
  private renderViews(current: ViewSavedView | undefined, modified: boolean) {
    const views = this.views
    if (!Array.isArray(views)) return nothing
    const listed = views.filter((view) => view && view.id)
    const option = (view: ViewSavedView) =>
      html`<c2-list-item value=${view.id} label=${view.name} ?selected=${view.id === current?.id}
        >${view.name}${view.shared ? html`<span slot="description">${this.msg.t('shared')}</span>` : nothing}</c2-list-item
      >`
    const naming = this.naming
    return html`<div class="section views" part="section views">
      <div class="heading" part="heading">${this.msg.t('views')}</div>
      <div class="row">
        <span class="label" part="label">${this.msg.t('view')}</span>
        <c2-select
          class="view-select"
          aria-label=${this.msg.t('view')}
          placeholder=${this.msg.t('chooseView')}
          .value=${current ? [current.id] : []}
          @selection-change=${this.handleViewSelect}
        >
          ${listed.filter((view) => !view.shared).map(option)} ${listed.filter((view) => view.shared).map(option)}
        </c2-select>
      </div>
      ${
        modified
          ? html`<div class="modified-row">
              <span class="modified" part="modified">${this.msg.t('modified')}</span>
              <c2-button class="view-revert" @click=${this.revertView}>${this.msg.t('revert')}</c2-button>
            </div>`
          : nothing
      }
      ${
        naming
          ? html`<div class="view-actions" part="view-actions">
              <c2-text-field
                class="view-name"
                aria-label=${this.msg.t('viewName')}
                placeholder=${this.msg.t('viewName')}
                .value=${naming.name}
                @input=${(event: Event) => (this.naming = { ...naming, name: (event.target as HTMLInputElement).value })}
                @keydown=${this.handleNameKey}
              ></c2-text-field>
              <c2-button class="view-confirm" ?disabled=${!naming.name.trim()} @click=${this.confirmName}
                >${this.msg.t(naming.mode === 'new' ? 'save' : 'rename')}</c2-button
              >
              <c2-button class="view-cancel" @click=${this.cancelNaming}>${this.msg.t('cancel')}</c2-button>
            </div>`
          : html`<div class="view-actions" part="view-actions">
              <c2-button class="view-save" ?disabled=${!current || current.locked || !modified} @click=${this.saveView}>${this.msg.t('save')}</c2-button>
              <c2-button class="view-save-as" @click=${() => this.startNaming('new')}>${this.msg.t('saveAs')}</c2-button>
              <c2-button class="view-rename" ?disabled=${!current || current.locked} @click=${() => this.startNaming('rename')}
                >${this.msg.t('rename')}</c2-button
              >
              <c2-button class="view-delete" ?disabled=${!current || current.locked} @click=${this.deleteView}>${this.msg.t('remove')}</c2-button>
            </div>`
      }
    </div>`
  }

  private handleViewSelect = (event: CustomEvent<SelectionChangeEventDetail>) => {
    event.stopPropagation()
    const view = this.views?.find((entry) => entry && entry.id === event.detail.value[0])
    if (!view || view.id === this.viewId) return
    this.viewId = view.id
    this.naming = undefined
    const value = this.normalizeView(view.value)
    this.dispatchEvent(new CustomEvent<ViewSelectEventDetail>('view-select', { detail: { id: view.id, view, value: structuredClone(value) } }))
    this.commit(null, value)
  }

  /** Shows the name field, loading `c2-text-field` the first time: most users never save a view. */
  private startNaming(mode: 'new' | 'rename') {
    void import('@c2n/text-field')
    const current = this.currentView
    // Rename keeps the view it started on, whatever `view-id` becomes before the name is confirmed.
    this.naming = { mode, name: mode === 'rename' ? (current?.name ?? '') : '', id: mode === 'rename' ? current?.id : undefined }
    void this.updateComplete.then(async () => {
      const field = this.renderRoot.querySelector<HTMLElement & { updateComplete?: Promise<unknown> }>('.view-name')
      await customElements.whenDefined('c2-text-field')
      await field?.updateComplete
      field?.focus()
    })
  }

  private handleNameKey = (event: KeyboardEvent) => {
    if (isComposingKey(event)) return
    if (event.key === 'Enter') {
      event.preventDefault()
      this.confirmName()
    } else if (event.key === 'Escape') {
      // Escape leaves the name, not the panel.
      event.stopPropagation()
      event.preventDefault()
      this.cancelNaming()
    }
  }

  /** Ends the name field and gives the focus back to the action that opened it, which the field replaced. */
  private endNaming(mode: 'new' | 'rename') {
    this.naming = undefined
    void this.updateComplete.then(() => this.focusInPanel(mode === 'new' ? '.view-save-as' : '.view-rename', '.view-save-as'))
  }

  private cancelNaming = () => {
    if (this.naming) this.endNaming(this.naming.mode)
  }

  private confirmName = () => {
    const naming = this.naming
    const name = naming?.name.trim()
    if (!naming || !name) return
    this.endNaming(naming.mode)
    if (naming.mode === 'new') {
      this.dispatchEvent(new CustomEvent<ViewSaveEventDetail>('view-save', { detail: { id: null, name, value: structuredClone(this.view) } }))
      return
    }
    const view = this.views?.find((entry) => entry && entry.id === naming.id)
    if (view && !view.locked) this.dispatchEvent(new CustomEvent<ViewRenameEventDetail>('view-rename', { detail: { id: view.id, name } }))
  }

  /** Discards the edits made since the current view was picked: its value again. */
  private revertView = () => {
    const current = this.currentView
    if (!current) return
    this.commit(null, this.normalizeView(current.value))
    void this.updateComplete.then(() => this.focusInPanel('.view-select'))
  }

  private saveView = () => {
    const current = this.currentView
    if (!current || current.locked) return
    this.dispatchEvent(new CustomEvent<ViewSaveEventDetail>('view-save', { detail: { id: current.id, name: current.name, value: structuredClone(this.view) } }))
  }

  private deleteView = () => {
    const current = this.currentView
    if (!current || current.locked) return
    this.dispatchEvent(new CustomEvent<ViewDeleteEventDetail>('view-delete', { detail: { id: current.id } }))
  }

  private renderFooter(changed: boolean) {
    const hasReset = this.defaultValue !== undefined
    if (!hasReset && !this.canSetDefault) return nothing
    return html`<div class="footer" part="footer">
      ${hasReset ? html`<c2-button class="reset" ?disabled=${!changed} @click=${this.reset}>${this.msg.t('reset')}</c2-button>` : nothing}
      ${this.canSetDefault ? html`<c2-button class="set-default" ?disabled=${hasReset && !changed} @click=${this.requestDefault}>${this.msg.t('setDefault')}</c2-button>` : nothing}
    </div>`
  }

  override render() {
    const view = this.view
    const changed = this.changed
    const current = this.currentView
    const modified = current !== undefined && !sameView(view, this.normalizeView(current.value))
    // The Display button sits beside the slot, not inside it as fallback content: browsers disagree on whether
    // fallback content stays exposed, and comes back, while something is assigned to the slot.
    return html`<slot name="trigger" @slotchange=${this.syncAnchor} @pointerdown=${this.handleTriggerPointerDown} @click=${this.handleTriggerClick}></slot>
      ${
        this.hasSlottedTrigger
          ? nothing
          : html`<c2-button id="default-trigger" class="trigger" part="trigger" @pointerdown=${this.handleTriggerPointerDown} @click=${this.handleTriggerClick}
              >${displayIcon}${current?.name || this.msg.t('display')}${
                changed || modified ? html`<span slot="suffix-icon" class="changed" part="changed"></span>` : nothing
              }</c2-button
            >`
      }
      <c2-overlay
        id="overlay"
        .anchor=${this.triggerElement ?? undefined}
        .placement=${this.placement}
        .open=${this.open}
        free-width
        @toggle=${this.handleOverlayToggle}
      >
        <div
          class="panel"
          part="panel"
          role="dialog"
          aria-label=${this.msg.t('panel')}
          tabindex="-1"
          @change=${this.stopInnerEvent}
          @input=${this.stopInnerEvent}
        >
          ${this.renderViews(current, modified)} ${this.renderLayouts(view)} ${this.renderGrouping(view)} ${this.renderToggles(view)}
          ${this.renderProperties(view)} ${this.renderFooter(changed)}
        </div>
      </c2-overlay>
      <slot class="fields" hidden @slotchange=${this.readChildren}></slot>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-view-options': ViewOptions
  }
}
