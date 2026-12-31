import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { state } from 'lit/decorators.js'
import { live } from 'lit/directives/live.js'
import { repeat } from 'lit/directives/repeat.js'
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js'
import '@c2n/button'
import '@c2n/button-group'
import '@c2n/date-input'
import '@c2n/form-field'
import '@c2n/icon-button'
import '@c2n/list-item'
import '@c2n/menu'
import '@c2n/number-input'
import '@c2n/select'
import '@c2n/sheet'
import '@c2n/switch'
import '@c2n/text-field'
import type { MenuSelectEventDetail } from '@c2n/menu'
import type { JsonSchema, UiElement, UiOptions } from '@c2n/json-form'
import { isComposingKey, SlotPresenceController, containOverscroll } from '@c2n/core/dom-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { jsonPropertyConverter, property } from '@c2n/core/lit-helper.js'
import { announce, LiveAnnouncer } from '@c2n/core/live-region.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { dropIndex, trackDrag } from './drag'
import { formBuilderFieldTypes, TYPE_MESSAGES, typeOfItem, type FormBuilderFieldType } from './field-types'
import { gripIcon, hasIcon, icon, moreIcon, type IconName } from './icons'
import { formBuilderMessages } from './messages'
import {
  answersOf,
  brokenRule,
  candidates,
  createItem,
  duplicateItem,
  equalJson,
  insertItem,
  keyFromLabel,
  limitsOf,
  moveEntry,
  newOption,
  operatorsOf,
  problemsOf,
  readForm,
  rekey,
  removeItem,
  settleForm,
  renameOption,
  updateItem,
  writeForm,
  type BuilderForm,
  type BuilderItem,
  type BuilderOperator,
  type BuilderOption,
  type ItemProblem,
} from './model'
import styles from './form-builder.scss?inline'

export { formBuilderFieldTypes, type FormBuilderFieldType } from './field-types'

export type FormBuilderMode = 'edit' | 'preview'

/** The form as it stands: both parts go to `c2-json-form` unchanged. */
export interface FormBuilderChangeEventDetail {
  schema: JsonSchema
  uiSchema: UiElement
}

/** Something to fix before the form can be used. */
export interface FormBuilderProblem {
  /** The property of the field, or an empty string for a part without one, such as a heading. */
  key: string
  /** The field's position in the form, from 0. */
  index: number
  message: string
}

/** What a render function receives about the field being drawn. */
export interface FormBuilderFieldContext {
  key: string
  label: string
  /** The `type` of its field type, or `undefined` when none describes it. */
  type: string | undefined
  schema: JsonSchema | undefined
  uiSchema: UiElement
}

export interface FormBuilderSettingsContext extends FormBuilderFieldContext {
  /** Merges keywords into the property's schema, and `options` into its UI schema element. `undefined` removes one. */
  update: (change: { schema?: Partial<JsonSchema>; options?: Partial<UiOptions> }) => void
}

/** Draws a field's control on the page: anything Lit can render, or `undefined` for the built-in drawing. */
export type FormBuilderFieldControlRenderer = (field: FormBuilderFieldContext) => unknown

/** Draws settings of the app's own: anything Lit can render, or `undefined` for none. */
export type FormBuilderFieldSettingsRenderer = (field: FormBuilderSettingsContext) => unknown

export interface FormBuilderEventMap extends HTMLElementEventMap {
  change: CustomEvent<FormBuilderChangeEventDetail>
  'mode-change': CustomEvent<{ mode: FormBuilderMode }>
}

export interface FormBuilder {
  addEventListener: TypedAddEventListener<FormBuilder, FormBuilderEventMap>
  removeEventListener: TypedRemoveEventListener<FormBuilder, FormBuilderEventMap>
}

interface Snapshot {
  form: BuilderForm
  selected: string
}

type Drag = { kind: 'type'; type: FormBuilderFieldType } | { kind: 'item'; id: string } | { kind: 'option'; id: string; item: string }

/** Below this width the field types and the settings open as sheets. */
const NARROW = 760
const HISTORY = 100
/** More choices than this show as a select in the form. */
const MAX_RADIOS = 5
const ICON_TAG = /^[a-z][a-z0-9]*(-[a-z0-9]+)+$/
/** Placeholders put in a rule's message, so the question and the answer can be set in bold wherever a language puts them. */
const MARKS = ['\u0001', '\u0002'] as const
const RULE_MESSAGES = { is: 'ruleIs', 'is-not': 'ruleIsNot', includes: 'ruleIncludes', 'includes-not': 'ruleIncludesNot' } as const
const OPERATOR_MESSAGES = { is: 'is', 'is-not': 'isNot', includes: 'includes', 'includes-not': 'includesNot' } as const
const BROKEN_MESSAGES = { question: 'questionRemoved', answer: 'answerRemoved', order: 'questionBelow' } as const
const BROKEN_HELP = { question: 'questionRemovedHelp', answer: 'answerRemovedHelp', order: 'questionBelowHelp' } as const

const EMPTY: BuilderForm = readForm(undefined, undefined)
const stop = (event: Event) => event.stopPropagation()
const valueOf = (event: Event) => (event.currentTarget as HTMLElement & { value: string }).value
const firstOf = (event: Event) => (event.currentTarget as HTMLElement & { value: string[] }).value[0] ?? ''

/**
 * A form builder: a person adds questions, orders them, writes their options and says when each shows, without code.
 * The form goes in and comes out as the `schema` (JSON Schema) and `uiSchema` of `c2-json-form`, which shows it to
 * the people who answer. Use it for surveys, registration and intake forms, checklists and any form your users design.
 *
 * Set `schema` and `uiSchema` to edit an existing form, and store both on `change`. Parts the builder has no settings
 * for (groups, nested objects, rules made of several conditions) stay in the form unchanged: they can be moved or
 * deleted. A new field's property name comes from its first label and then stays; renaming a field or an option that is
 * already in the form never changes what answers are stored under.
 *
 * A field shows always, or only if an earlier question has a given answer. When that question or answer is deleted, the
 * field is marked and always shows until the person repairs it. `problems` lists everything left to fix, and
 * `reportProblems()` takes the person to the first one: call it before you publish.
 *
 * Below 760 pixels of its own width, the field types and the settings open as sheets. Fields are added and moved with
 * the pointer or the keyboard: press a field type to add it, and the arrow keys on a field's grip to move it. Undo and
 * redo take Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac).
 *
 * @tag c2-form-builder
 *
 * @slot header - The form's own title and introduction, above the first field on the page and in the preview.
 * @slot actions - Commands of the application at the end of the bar, such as Discard and Publish.
 * @slot empty - Replaces the "Add your first field" message shown while the form has no field.
 *
 * @event {CustomEvent<FormBuilderChangeEventDetail>} change - Fired after each edit, undo and redo; text counts as edited when its field loses focus. `detail.schema` and `detail.uiSchema` are the form as it stands. The `change` of a control in the `header` or `actions` slot bubbles through the builder too: check `event.target`.
 * @event {CustomEvent<{ mode: FormBuilderMode }>} mode-change - Fired when the person switches between Edit and Preview, or `reportProblems()` goes back to Edit.
 *
 * @csspart bar - The bar with the Edit and Preview switch, Undo, Redo and the `actions` slot.
 * @csspart mode - The Edit and Preview switch.
 * @csspart undo - The Undo and the Redo button.
 * @csspart actions - The wrapper of the `actions` slot.
 * @csspart palette - The column (or the sheet's content) listing the field types.
 * @csspart field-type - One field type in the list.
 * @csspart canvas - The scrolling area behind the page.
 * @csspart page - The sheet the form is laid out on, also around the preview.
 * @csspart header - The wrapper of the `header` slot.
 * @csspart empty - The wrapper of the `empty` slot.
 * @csspart field - One field on the page.
 * @csspart field-label - A field's label.
 * @csspart field-note - The line above a field's label: its condition, or what to fix.
 * @csspart field-hint - A field's help text.
 * @csspart field-actions - The buttons of the selected field.
 * @csspart settings - The column (or the sheet's content) with the selected field's settings.
 * @csspart settings-title - The heading of the settings.
 * @csspart add - The row with the "Add a field" button of the narrow layout.
 * @csspart json-form - The `c2-json-form` of the preview.
 *
 * @cssproperty {pixel} [--c2-form-builder--height=640px] - Height of the builder; its columns scroll. `auto` grows with the form.
 * @cssproperty {border} [--c2-form-builder--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-form-builder--border-radius=12px]
 * @cssproperty {background} [--c2-form-builder--background=#ffffff]
 * @cssproperty {color} [--c2-form-builder--color=#18181b]
 * @cssproperty {font-family} [--c2-form-builder--font-family=inherit]
 * @cssproperty {font-size} [--c2-form-builder--font-size=14px]
 * @cssproperty {border} [--c2-form-builder__divider--border=1px solid #e4e4e7] - The lines between the bar and the columns.
 * @cssproperty {padding} [--c2-form-builder__bar--padding=10px 12px]
 * @cssproperty {pixel} [--c2-form-builder__bar--gap=8px]
 * @cssproperty {pixel} [--c2-form-builder__palette--width=200px]
 * @cssproperty {pixel} [--c2-form-builder__settings--width=280px]
 * @cssproperty {color} [--c2-form-builder__field-type--color=#18181b]
 * @cssproperty {color} [--c2-form-builder__field-type__hover--background-color=#f4f4f5]
 * @cssproperty {border-radius} [--c2-form-builder__field-type--border-radius=6px]
 * @cssproperty {background} [--c2-form-builder__canvas--background=#f4f4f5]
 * @cssproperty {padding} [--c2-form-builder__canvas--padding=24px]
 * @cssproperty {background} [--c2-form-builder__page--background=#ffffff]
 * @cssproperty {border} [--c2-form-builder__page--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-form-builder__page--border-radius=8px]
 * @cssproperty {pixel} [--c2-form-builder__page--max-width=560px]
 * @cssproperty {border} [--c2-form-builder__page__empty--border=1px dashed #a1a1aa] - The page while it has no field.
 * @cssproperty {border-radius} [--c2-form-builder__field--border-radius=8px]
 * @cssproperty {color} [--c2-form-builder__field__hover--background-color=#fafafa]
 * @cssproperty {outline} [--c2-form-builder__field__selected--outline=2px solid rgb(2, 101, 220)]
 * @cssproperty {font-weight} [--c2-form-builder__field-label--font-weight=500]
 * @cssproperty {font-size} [--c2-form-builder__heading--font-size=16px] - A Heading on the page.
 * @cssproperty {font-weight} [--c2-form-builder__heading--font-weight=600]
 * @cssproperty {color} [--c2-form-builder__muted--color=#71717a] - Help text, conditions and icons.
 * @cssproperty {color} [--c2-form-builder__error--color=#dc2626] - Problems, and the mark of a required field.
 * @cssproperty {border} [--c2-form-builder__control--border=1px solid #bcbcc6] - The controls drawn on the page.
 * @cssproperty {border-radius} [--c2-form-builder__control--border-radius=6px]
 * @cssproperty {color} [--c2-form-builder__drop-line--color=rgb(2, 101, 220)] - Where a dragged field lands.
 * @cssproperty {color} [--c2-form-builder__link--color=rgb(2, 101, 220)] - "Add an option", "Choose another" and "Always show".
 * @cssproperty {color} [--c2-form-builder__icon-button--color=#71717a]
 * @cssproperty {color} [--c2-form-builder__icon-button__hover--background-color=#f4f4f5]
 * @cssproperty {color} [--c2-form-builder__mode__selected--background-color=#e4e4e7] - The chosen side of the Edit and Preview switch.
 * @cssproperty {box-shadow} [--c2-form-builder__ghost--box-shadow=0 8px 24px rgba(24, 24, 27, 0.16)] - The label that follows the pointer.
 * @cssproperty {outline} [--c2-form-builder__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 */
@customElement('c2-form-builder')
export class FormBuilder extends LitElement {
  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, formBuilderMessages)
  private readonly slots = new SlotPresenceController(this, ['header', 'actions'])

  private givenSchema: JsonSchema | undefined
  private givenUiSchema: UiElement | undefined
  /** The app set `schema` or `uiSchema` since the last update. */
  private given = false
  /** What the last edit wrote: an app that stores it and hands it back changes nothing. */
  private written: FormBuilderChangeEventDetail | undefined
  /** The form as the app may still know it while a text is being written: the one it set, and the one the last `change` carried. */
  private known: { schema?: JsonSchema; uiSchema?: UiElement }[] = []

  /** The answers' JSON Schema, as `c2-json-form` takes it. It holds the current form after every edit. */
  @property({ converter: jsonPropertyConverter })
  get schema(): JsonSchema {
    return this.givenSchema ?? {}
  }

  set schema(next: JsonSchema | undefined) {
    const old = this.givenSchema
    this.givenSchema = next
    this.given = true
    this.requestUpdate('schema', old)
  }

  /** The form's layout and rules, as `c2-json-form` takes them. Left out, the form shows every property of `schema`. */
  @property({ attribute: 'ui-schema', converter: jsonPropertyConverter })
  get uiSchema(): UiElement | undefined {
    return this.givenUiSchema
  }

  set uiSchema(next: UiElement | undefined) {
    const old = this.givenUiSchema
    this.givenUiSchema = next
    this.given = true
    this.requestUpdate('uiSchema', old)
  }

  /** `edit`, or `preview` to fill in the form as the people who answer see it. */
  @property() mode: FormBuilderMode = 'edit'

  /** Accessible name of the builder. */
  @property() label = ''

  /** The field types a person can add, in order. Start from `formBuilderFieldTypes` to add yours or leave some out. */
  @property({ attribute: false }) fieldTypes: readonly FormBuilderFieldType[] = formBuilderFieldTypes

  /** Draws the control of a field on the page, below its label. Return `undefined` to keep the built-in drawing. */
  @property({ attribute: false }) renderFieldControl: FormBuilderFieldControlRenderer | undefined = undefined

  /** Adds settings of your own below the built-in ones. */
  @property({ attribute: false }) renderFieldSettings: FormBuilderFieldSettingsRenderer | undefined = undefined

  @state() private form: BuilderForm = EMPTY
  @state() private selected = ''
  @state() private narrow = false
  @state() private sheet: 'types' | 'settings' | '' = ''
  /** The sheet's content stays while the sheet slides out. */
  private sheetContent: 'types' | 'settings' = 'types'
  @state() private drag: Drag | undefined
  @state() private dropAt = -1
  /** The text being written: its keystrokes undo as one, and it is not marked as wrong until it is left. */
  @state() private openEdit = ''
  @state() private jsonForm: 'loading' | 'ready' | 'failed' = 'loading'

  private past: Snapshot[] = []
  private future: Snapshot[] = []
  private cancelDrag: (() => void) | undefined
  /** The click that ends a drag is not a press. A key's click is one (`detail` 0). */
  private dragged = false
  private pendingFocus: (() => void) | undefined
  private widthObserver: ResizeObserver | undefined
  private speaker: { root: Element; region: LiveAnnouncer } | undefined

  // Public API --------------------------------------------------------------------------------------------------------

  get canUndo(): boolean {
    return this.past.length > 0
  }

  get canRedo(): boolean {
    return this.future.length > 0
  }

  /** Everything left to fix, in the order of the form. */
  get problems(): FormBuilderProblem[] {
    const form = this.current()
    return form.items.flatMap((item, index) => problemsOf(form, item).map((problem) => ({ key: item.key, index, message: this.problemText(item, problem) })))
  }

  undo(): void {
    this.step('past', 'future')
  }

  redo(): void {
    this.step('future', 'past')
  }

  /** Adds a field of a type listed in `fieldTypes`, at `index` or after the selected field, and selects it. Returns its property. */
  addField(type: string, index?: number): string | undefined {
    const found = this.fieldTypes.find((entry) => entry.type === type)
    return found && this.insertType(found, index).key
  }

  /** Selects a field by its property and shows its settings. An unknown one clears the selection. */
  selectField(key: string): void {
    const item = key ? this.current().items.find((entry) => entry.key === key) : undefined
    this.select(item?.id ?? '')
    if (item && this.narrow) this.openSheet('settings')
  }

  /** Takes the person to the first of the `problems`. Returns `true` when there is none. */
  reportProblems(): boolean {
    const [first] = this.problems
    if (!first) return true
    this.closeEdit()
    this.setMode('edit')
    this.select(this.form.items[first.index].id)
    if (this.narrow) this.openSheet('settings')
    this.focusLater(['.settings [data-invalid]', '.settings .broken button', '.settings .add-option', '.settings c2-text-field'])
    return false
  }

  // Lifecycle ---------------------------------------------------------------------------------------------------------

  override connectedCallback(): void {
    super.connectedCallback()
    this.addEventListener('keydown', this.handleKeydown)
    if (this.hasUpdated) this.observeWidth()
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.removeEventListener('keydown', this.handleKeydown)
    this.widthObserver?.disconnect()
    this.cancelDrag?.()
    this.closeEdit()
    this.speaker?.region.destroy()
    this.speaker = undefined
  }

  protected override firstUpdated(): void {
    this.observeWidth()
  }

  /** Only once drawn: the first drawing after a server's must be the server's. */
  private observeWidth() {
    if (!this.isConnected) return
    this.widthObserver ??= new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      if (width) this.narrow = width < NARROW
    })
    this.widthObserver.observe(this)
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    this.current()
    // The field being written is drawn again elsewhere.
    if ((changed as Map<PropertyKey, unknown>).has('narrow')) this.closeEdit()
    if (!this.narrow) this.sheet = ''
    if (this.sheet) this.sheetContent = this.sheet
    if (changed.has('mode') && this.mode === 'preview') {
      this.closeEdit()
      this.sheet = ''
      if (!isServer) void this.loadJsonForm()
    }
  }

  protected override updated(): void {
    this.internals.role = 'group'
    this.internals.ariaLabel = this.label || this.msg.t('label')
    const focus = this.pendingFocus
    this.pendingFocus = undefined
    focus?.()
  }

  /** The form, after reading what the app set. */
  private current(): BuilderForm {
    if (!this.given) return this.form
    this.given = false
    const { written } = this
    const isGiven = (form: { schema?: JsonSchema; uiSchema?: UiElement }) =>
      equalJson(this.givenSchema, form.schema) && equalJson(this.givenUiSchema, form.uiSchema)
    const given = { schema: this.givenSchema, uiSchema: this.givenUiSchema }
    if (written && isGiven(written)) {
      this.known = [given]
      return this.form
    }
    const stale = written && this.openEdit ? this.known.findIndex(isGiven) : -1
    if (written && stale >= 0) {
      // The app drew itself again with the form from before this text: what is being written stays.
      this.known = this.known.slice(stale)
      this.givenSchema = written.schema
      this.givenUiSchema = written.uiSchema
      return this.form
    }
    this.known = [given]
    const key = this.form.items.find((item) => item.id === this.selected)?.key
    this.form = readForm(this.givenSchema, this.givenUiSchema)
    this.selected = (key && this.form.items.find((item) => item.key === key)?.id) || ''
    this.written = undefined
    this.past = []
    this.future = []
    this.openEdit = ''
    return this.form
  }

  private async loadJsonForm() {
    if (this.jsonForm === 'ready') return
    this.jsonForm = 'loading'
    try {
      await import('@c2n/json-form')
      this.jsonForm = 'ready'
    } catch {
      this.jsonForm = 'failed'
    }
  }

  // Editing -----------------------------------------------------------------------------------------------------------

  /** Makes an edit. Edits with one `text` name are keystrokes of the same field: one undo step, one `change`. */
  private apply(edit: (form: BuilderForm) => BuilderForm, text = '') {
    if (!text || text !== this.openEdit) {
      this.closeEdit()
      this.past = [...this.past.slice(1 - HISTORY), { form: this.form, selected: this.selected }]
      this.future = []
    }
    this.openEdit = text
    this.form = edit(this.form)
    this.write()
    if (!text) this.fireChange()
  }

  /** Ends a text edit: the edit is reported now. */
  private closeEdit() {
    if (!this.openEdit) return
    // The first label of a new field names its property.
    const named = this.form.items.find((item) => item.draftKey && this.openEdit === `${item.id}:label`)
    this.openEdit = ''
    if (named) {
      const key = keyFromLabel(named.label)
      this.form = key ? rekey(this.form, named.id, key) : updateItem(this.form, named.id, { draftKey: false })
      this.write()
    }
    this.fireChange()
  }

  private write() {
    this.written = writeForm(this.form)
    this.givenSchema = this.written.schema
    this.givenUiSchema = this.written.uiSchema
  }

  private fireChange() {
    const { schema, uiSchema } = this.written ?? writeForm(this.form)
    this.known = [...this.known.slice(0, 1), { schema, uiSchema }]
    this.dispatchEvent(new CustomEvent<FormBuilderChangeEventDetail>('change', { detail: { schema, uiSchema }, bubbles: true }))
  }

  private step(from: 'past' | 'future', to: 'past' | 'future') {
    this.current()
    this.closeEdit()
    const snapshot = this[from].pop()
    if (!snapshot) return
    this[to].push({ form: this.form, selected: this.selected })
    this.form = snapshot.form
    this.selected = snapshot.selected
    this.settle()
    this.write()
    this.requestUpdate()
    this.fireChange()
  }

  /** A field that is no longer selected keeps its property name, and what its options store, for good. */
  private settle() {
    this.form = settleForm(this.form, this.selected)
  }

  private select(id: string) {
    this.current()
    if (id === this.selected) return
    this.closeEdit()
    this.selected = id
    this.settle()
  }

  private item(id = this.selected): BuilderItem | undefined {
    return this.form.items.find((item) => item.id === id)
  }

  private patch(item: BuilderItem, change: Partial<BuilderItem>, text = '') {
    this.apply((form) => updateItem(form, item.id, change), text)
  }

  private patchSchema(item: BuilderItem, change: Partial<JsonSchema>, text = '') {
    const schema: JsonSchema = { ...item.schema, ...change }
    for (const key of Object.keys(change)) if (schema[key] === undefined) delete schema[key]
    this.patch(item, { schema }, text)
  }

  private insertType(type: FormBuilderFieldType, index?: number): BuilderItem {
    this.current()
    this.closeEdit()
    const { form } = this
    const item = createItem(form, this.typeLabel(type), type.schema, type.uiSchema)
    if (item.options && !item.options.length)
      for (const position of [1, 2]) item.options = [...item.options, newOption(form, this.msg.t('option', position), item)]
    if (item.schema?.type === 'boolean')
      item.options = item.options?.map((option) =>
        option.label === String(option.value) ? { ...option, label: this.msg.t(option.value === true ? 'yes' : 'no') } : option,
      )
    const after = form.items.findIndex((entry) => entry.id === this.selected)
    const at = Math.max(0, Math.min(index ?? (after < 0 ? form.items.length : after + 1), form.items.length))
    this.apply(() => insertItem(form, item, at))
    this.selected = item.id
    this.settle()
    this.say(this.msg.t('added', item.label, at + 1, this.form.items.length))
    return item
  }

  /** Adds a type the person chose, and takes them to its label. */
  private addType(type: FormBuilderFieldType, index?: number) {
    this.setMode('edit')
    const item = this.insertType(type, index)
    if (this.narrow) this.openSheet('settings')
    this.focusLater('.settings [data-setting="label"]', true)
    void this.updateComplete.then(() => this.rowOf(item.id)?.scrollIntoView({ block: 'nearest' }))
  }

  private moveItem(id: string, index: number, focusGrip = false) {
    const items = moveEntry(this.form.items, id, index)
    const at = items.findIndex((item) => item.id === id)
    if (at === this.form.items.findIndex((item) => item.id === id)) return
    this.apply((form) => ({ ...form, items: moveEntry(form.items, id, index) }))
    this.say(this.msg.t('moved', this.itemLabel(items[at]), at + 1, items.length))
    if (focusGrip) this.focusLater(`[data-id="${id}"] .grip`)
    void this.updateComplete.then(() => this.rowOf(id)?.scrollIntoView({ block: 'nearest' }))
  }

  private deleteItem(item: BuilderItem) {
    const at = this.form.items.findIndex((entry) => entry.id === item.id)
    this.sheet = ''
    this.apply((form) => removeItem(form, item.id))
    this.selected = ''
    this.say(this.msg.t('deleted', this.itemLabel(item)))
    const next = this.form.items[Math.min(at, this.form.items.length - 1)]
    this.focusLater(next ? `[data-id="${next.id}"] .pick` : this.narrow ? '.add c2-button' : '.palette button')
  }

  private duplicate(item: BuilderItem) {
    this.closeEdit()
    const result = duplicateItem(this.form, item.id)
    if (!result) return
    this.apply(() => result.form)
    this.selected = result.copy.id
    this.settle()
    this.say(this.msg.t('added', this.itemLabel(result.copy), result.form.items.indexOf(result.copy) + 1, result.form.items.length))
    this.focusLater(`[data-id="${result.copy.id}"] .pick`)
  }

  private setMode(mode: FormBuilderMode) {
    if (mode === this.mode) return
    this.closeEdit()
    this.mode = mode
    this.dispatchEvent(new CustomEvent('mode-change', { detail: { mode } }))
  }

  private openSheet(sheet: 'types' | 'settings') {
    this.sheet = sheet
  }

  // Focus and keyboard ------------------------------------------------------------------------------------------------

  /** Focuses a match of the first selector that has one, once the next update has drawn it, and selects its text on request. */
  private focusLater(selectors: string | readonly string[], selectText = false) {
    this.pendingFocus = () => {
      const target = [selectors]
        .flat()
        .map((selector) => this.renderRoot.querySelector<HTMLElement & { select?: () => void; updateComplete?: Promise<unknown> }>(selector))
        .find((match) => match)
      if (!target) return
      void Promise.resolve(target.updateComplete).then(() => {
        target.focus()
        if (selectText) target.select?.()
      })
    }
    this.requestUpdate()
  }

  /** Tells a screen reader, from a region that is read even while the sheet, or a dialog around the builder, is open. */
  private say(text: string) {
    const root = this.hasUpdated && this.isConnected ? this.renderRoot.querySelector(this.sheet && this.narrow ? '.sheet-live' : '.live') : null
    if (!root) return announce(text)
    if (this.speaker?.root !== root) {
      this.speaker?.region.destroy()
      this.speaker = { root, region: new LiveAnnouncer({ root }) }
    }
    this.speaker.region.announce(text)
  }

  private rowOf(id: string) {
    return this.renderRoot.querySelector<HTMLElement>(`[data-id="${id}"]`)
  }

  private handleKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || this.mode !== 'edit') return
    // A text field undoes its own typing, and what the app put in a slot has its own keys.
    const [origin] = event.composedPath()
    if (origin instanceof HTMLInputElement || origin instanceof HTMLTextAreaElement || (event.target !== this && event.target instanceof Element)) return
    const key = event.key.toLowerCase()
    if (key === 'z' && !event.shiftKey) this.undo()
    else if (key === 'y' || key === 'z') this.redo()
    else return
    event.preventDefault()
  }

  // Dragging ----------------------------------------------------------------------------------------------------------

  private startDrag(event: PointerEvent, drag: Drag) {
    this.dragged = false
    if (event.button !== 0 || this.cancelDrag) return
    const rows = () => this.renderRoot.querySelectorAll(drag.kind === 'option' ? '.option' : '.field')
    this.cancelDrag = trackDrag(event, {
      start: () => {
        this.dragged = true
        this.closeEdit()
        this.drag = drag
      },
      move: (x, y) => {
        const ghost = this.renderRoot.querySelector<HTMLElement>('.ghost')
        if (ghost) {
          if (!ghost.matches(':popover-open')) ghost.showPopover()
          ghost.style.translate = `${x + 8}px ${y - 18}px`
        }
        const area = this.renderRoot.querySelector(drag.kind === 'option' ? '.options' : '.canvas')?.getBoundingClientRect()
        // Past the top or the bottom still means the first or the last place in view; leaving by the side means nowhere.
        const inside = !!area && (drag.kind === 'option' || (x >= area.left && x <= area.right))
        this.dropAt = inside ? dropIndex(rows(), Math.min(Math.max(y, area.top), area.bottom)) : -1
      },
      end: (dropped) => {
        const index = this.dropAt
        this.drag = undefined
        this.dropAt = -1
        this.cancelDrag = undefined
        if (!dropped || index < 0) return
        if (drag.kind === 'type') this.addType(drag.type, index)
        else if (drag.kind === 'item') this.moveItem(drag.id, index)
        else this.moveOption(drag.item, drag.id, index)
      },
      scroller: () => this.renderRoot.querySelector<HTMLElement>(drag.kind === 'option' ? '.settings' : '.canvas'),
    })
  }

  private endsDrag(click: MouseEvent) {
    return this.dragged && click.detail > 0
  }

  private handleGripKey(event: KeyboardEvent, move: (by: number) => void) {
    const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (!by || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    move(by)
  }

  /** The index to move an entry before, for one step up or down. */
  private stepIndex(at: number, by: number) {
    return by < 0 ? at - 1 : at + 2
  }

  // Options -----------------------------------------------------------------------------------------------------------

  private moveOption(itemId: string, id: string, index: number, focusGrip = false) {
    const item = this.item(itemId)
    if (!item?.options) return
    const options = moveEntry(item.options, id, index)
    const at = options.findIndex((option) => option.id === id)
    if (at === item.options.findIndex((option) => option.id === id)) return
    this.patch(item, { options })
    this.say(this.msg.t('moved', options[at].label, at + 1, options.length))
    if (focusGrip) this.focusLater(`[data-option="${id}"] .grip`)
  }

  private addOption(item: BuilderItem, after = item.options!.length) {
    const labels = new Set(item.options!.map((option) => option.label))
    let position = item.options!.length + 1
    while (labels.has(this.msg.t('option', position))) position++
    const option = newOption(this.form, this.msg.t('option', position), item)
    this.patch(item, { options: [...item.options!.slice(0, after), option, ...item.options!.slice(after)] })
    this.focusLater(`[data-option="${option.id}"] c2-text-field`, true)
  }

  private removeOption(item: BuilderItem, option: BuilderOption) {
    const at = item.options!.indexOf(option)
    const options = item.options!.filter((entry) => entry !== option)
    this.patch(item, { options })
    this.say(this.msg.t('deleted', option.label))
    const next = options[Math.min(at, options.length - 1)]
    this.focusLater(next ? `[data-option="${next.id}"] .remove` : '.add-option')
  }

  // Text --------------------------------------------------------------------------------------------------------------

  private typeLabel(type: FormBuilderFieldType): string {
    const message = TYPE_MESSAGES[type.type]
    return type.label ?? (message ? this.msg.t(message as 'heading') : type.type)
  }

  private itemType(item: BuilderItem) {
    return typeOfItem(item, this.fieldTypes) ?? typeOfItem(item, formBuilderFieldTypes)
  }

  private itemTypeLabel(item: BuilderItem): string {
    const type = this.itemType(item)
    return type ? this.typeLabel(type) : this.msg.t('codePart')
  }

  private itemLabel(item: BuilderItem): string {
    return item.label.trim() || (this.isCode(item) ? this.msg.t('codePart') : this.msg.t('noLabel'))
  }

  private isCode(item: BuilderItem) {
    return !item.key && item.element.type !== 'Label'
  }

  private limitsText(item: BuilderItem): string {
    const { minimum, maximum, minLength } = item.schema ?? {}
    const kind = limitsOf(item)
    if (kind === 'length') return this.msg.t('lengthReversed', minLength ?? 0)
    if (kind === 'date') return this.msg.t('datesReversed')
    // Otherwise it is a limit the settings do not show.
    return this.msg.t(minimum !== undefined && maximum !== undefined && minimum > maximum ? 'numbersReversed' : 'numbersImpossible')
  }

  private problemText(item: BuilderItem, problem: ItemProblem): string {
    switch (problem.kind) {
      case 'label':
        return this.msg.t('labelMissing')
      case 'no-options':
        return this.msg.t('optionsMissing')
      case 'empty-option':
        return this.msg.t('optionEmpty')
      case 'duplicate-option':
        return this.msg.t('optionRepeated')
      case 'limits':
        return this.limitsText(item)
      case 'rule':
        return this.msg.t(BROKEN_MESSAGES[problem.cause])
    }
  }

  /** The problems to show now: not those of the text being typed. */
  private shownProblems(item: BuilderItem): ItemProblem[] {
    return problemsOf(this.form, item).filter((problem) => {
      const source = 'option' in problem ? problem.option : problem.kind === 'label' ? `${item.id}:label` : ''
      return !source || source !== this.openEdit
    })
  }

  private answers(question: BuilderItem) {
    return answersOf(question, this.msg.t('yes'), this.msg.t('no')) ?? []
  }

  private fieldContext(item: BuilderItem): FormBuilderFieldContext {
    return { key: item.key, label: item.label, type: this.itemType(item)?.type, schema: this.schema.properties?.[item.key], uiSchema: item.element }
  }

  // Rendering: palette ------------------------------------------------------------------------------------------------

  private renderTypeIcon(type: FormBuilderFieldType | undefined) {
    if (type?.icon && ICON_TAG.test(type.icon)) {
      const tag = unsafeStatic(type.icon)
      return staticHtml`<${tag} class="icon" aria-hidden="true"></${tag}>`
    }
    const name: IconName = type && hasIcon(type.type) ? type.type : type ? 'short-text' : 'code'
    return icon(name)
  }

  private renderTypes() {
    const lifted = this.drag?.kind === 'type' ? this.drag.type : undefined
    return html`<ul class="types">
      ${this.fieldTypes.map(
        (type) =>
          html`<li>
            <button
              type="button"
              class="type ${lifted === type ? 'lifted' : ''}"
              part="field-type"
              data-type=${type.type}
              @pointerdown=${(event: PointerEvent) => {
                // A finger scrolls the list; it adds with a tap.
                if (event.pointerType === 'touch') this.dragged = false
                else this.startDrag(event, { kind: 'type', type })
              }}
              @click=${(event: MouseEvent) => {
                if (!this.endsDrag(event)) this.addType(type)
              }}
            >
              ${this.renderTypeIcon(type)}<span>${this.typeLabel(type)}</span>
            </button>
          </li>`,
      )}
    </ul>`
  }

  // Rendering: page ---------------------------------------------------------------------------------------------------

  private renderChoices(options: readonly { label: string }[], shape: 'radio' | 'check') {
    return html`<div class="choices">
      ${options.map((option) => html`<span class="choice"><i class=${shape}></i>${option.label || html`<em>${this.msg.t('noLabel')}</em>`}</span>`)}
    </div>`
  }

  private renderControl(item: BuilderItem): unknown {
    const custom = this.renderFieldControl?.(this.fieldContext(item))
    if (custom !== undefined) return html`<div inert>${custom}</div>`
    const { schema, options } = item
    if (!schema) return nothing
    if (options) {
      if (schema.type === 'array') return this.renderChoices(options, 'check')
      const widget = item.element.options?.widget
      if (widget === 'radio' || (options.length <= MAX_RADIOS && widget !== 'select')) return this.renderChoices(options, 'radio')
      return html`<div class="control">${this.msg.t('optionCount', options.length)}<span class="end">${icon('chevron')}</span></div>`
    }
    if (schema.type === 'boolean') return html`<div class="choice"><i class="check"></i>${this.renderLabel(item)}</div>`
    if (schema.format === 'date') return html`<div class="control"><span class="end">${icon('date')}</span></div>`
    const long = item.element.options?.widget === 'textarea' || item.element.options?.multi
    return html`<div class="control ${long ? 'long' : ''}">${item.element.options?.placeholder ?? nothing}</div>`
  }

  private renderLabel(item: BuilderItem) {
    const text = item.label.trim() || html`<em>${this.itemLabel(item)}</em>`
    return html`<span class="label" part="field-label">${text}${item.required ? html`<b class="required" aria-hidden="true"> *</b>` : nothing}</span>`
  }

  private renderNote(item: BuilderItem) {
    const problems = this.shownProblems(item)
    if (problems.length) {
      const text = problems.length === 1 ? this.problemText(item, problems[0]) : this.msg.t('problemCount', problems.length)
      return html`<div class="note bad" part="field-note" id=${`note-${item.id}`}>${icon('warning')}<span>${text}</span></div>`
    }
    const { condition } = item
    const question = condition && this.item(condition.question)
    const answer = question && this.answers(question).find((entry) => entry.id === condition.answer)
    if (!question || !answer) {
      return item.customRule
        ? html`<div class="note" part="field-note" id=${`note-${item.id}`}>${icon('eye')}<span>${this.msg.t('codeRule')}</span></div>`
        : nothing
    }
    const words: Record<string, string> = { [MARKS[0]]: this.itemLabel(question), [MARKS[1]]: answer.label }
    const parts = this.msg.t(RULE_MESSAGES[condition.operator], ...MARKS).split(/([\u0001\u0002])/) // eslint-disable-line no-control-regex
    return html`<div class="note" part="field-note" id=${`note-${item.id}`}>
      ${icon('eye')}<span>${parts.map((part) => (part in words ? html`<b>${words[part]}</b>` : part))}</span>
    </div>`
  }

  private renderActions(item: BuilderItem, index: number) {
    const last = this.form.items.length - 1
    const onSelect = (event: CustomEvent<MenuSelectEventDetail>) => {
      stop(event)
      const { value } = event.detail
      if (value === 'duplicate') this.duplicate(item)
      else if (value === 'delete') this.deleteItem(item)
      else this.moveItem(item.id, this.stepIndex(index, value === 'up' ? -1 : 1))
    }
    const button = (label: string, glyph: TemplateResult, press: () => void) => html`<c2-icon-button tooltip=${label} @click=${press}>${glyph}</c2-icon-button>`
    return html`<div class="field-actions" part="field-actions">
      ${
        this.narrow
          ? button(this.msg.t('settings'), icon('settings'), () => {
              this.openSheet('settings')
            })
          : html`${button(this.msg.t('duplicate'), icon('copy'), () => this.duplicate(item))}
            ${button(this.msg.t('delete'), icon('trash'), () => this.deleteItem(item))}`
      }
      <c2-menu placement="bottom-end" aria-label=${this.msg.t('moreActions')} @menu-select=${onSelect} @toggle=${stop}>
        <c2-icon-button slot="trigger" tooltip=${this.msg.t('moreActions')}>${moreIcon}</c2-icon-button>
        ${this.narrow ? html`<c2-menu-item value="duplicate">${icon('copy', 'prefix-icon')}${this.msg.t('duplicate')}</c2-menu-item>` : nothing}
        <c2-menu-item value="up" ?disabled=${index === 0}>${icon('up', 'prefix-icon')}${this.msg.t('moveUp')}</c2-menu-item>
        <c2-menu-item value="down" ?disabled=${index === last}>${icon('down', 'prefix-icon')}${this.msg.t('moveDown')}</c2-menu-item>
        ${
          this.narrow
            ? html`<hr />
                <c2-menu-item value="delete" destructive>${icon('trash', 'prefix-icon')}${this.msg.t('delete')}</c2-menu-item>`
            : nothing
        }
      </c2-menu>
    </div>`
  }

  private renderField(item: BuilderItem, index: number) {
    const selected = item.id === this.selected
    const label = this.itemLabel(item)
    const moving = this.drag?.kind === 'item' && this.drag.id === item.id
    const note = this.renderNote(item)
    const heading = item.element.type === 'Label' && !!item.element.options?.heading
    const ownLabel = item.schema?.type === 'boolean' && !item.options
    return html`<li class="field ${selected ? 'selected' : ''} ${moving ? 'moving' : ''} ${heading ? 'heading' : ''}" part="field" data-id=${item.id}>
      <button
        type="button"
        class="pick"
        aria-pressed=${String(selected)}
        aria-label=${this.msg.t('field', label, this.itemTypeLabel(item))}
        aria-describedby=${note === nothing ? nothing : `note-${item.id}`}
        @click=${(event: MouseEvent) => {
          const again = selected && event.detail === 0
          this.select(item.id)
          if (!again) return
          // Enter on the selected field goes on to its settings.
          if (this.narrow) this.openSheet('settings')
          this.focusLater('.settings c2-text-field, .settings button')
        }}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== 'Delete') return
          event.preventDefault()
          this.deleteItem(item)
        }}
      ></button>
      <button
        type="button"
        class="grip"
        aria-label=${this.msg.t('move', label)}
        @pointerdown=${(event: PointerEvent) => this.startDrag(event, { kind: 'item', id: item.id })}
        @click=${(event: MouseEvent) => {
          if (!this.endsDrag(event)) this.select(item.id)
        }}
        @keydown=${(event: KeyboardEvent) => this.handleGripKey(event, (by) => this.moveItem(item.id, this.stepIndex(index, by), true))}
      >
        ${gripIcon}
      </button>
      <div class="body" aria-hidden="true">
        ${note} ${ownLabel ? nothing : this.renderLabel(item)} ${this.renderControl(item)}
        ${item.hint ? html`<div class="hint" part="field-hint">${item.hint}</div>` : nothing}
        ${this.isCode(item) && item.label.trim() ? html`<div class="hint" part="field-hint">${this.msg.t('codePart')}</div>` : nothing}
      </div>
      ${selected && !this.drag ? this.renderActions(item, index) : nothing}
    </li>`
  }

  private renderPage() {
    const { items } = this.form
    const from = this.drag?.kind === 'item' ? items.findIndex((item) => item.id === (this.drag as { id: string }).id) : -1
    // No line where the field already is.
    const at = this.drag && this.drag.kind !== 'option' && (from < 0 || (this.dropAt !== from && this.dropAt !== from + 1)) ? this.dropAt : -1
    const line = html`<li class="drop-line" aria-hidden="true"></li>`
    return html`<div class="page ${items.length ? '' : 'none'} ${!items.length && at >= 0 ? 'target' : ''}" part="page">
      ${this.renderHeaderSlot()}
      ${
        items.length
          ? html`<ol class="fields" aria-label=${this.msg.t('fields')}>
              ${repeat(
                items,
                (item) => item.id,
                (item, index) => html`${at === index ? line : nothing}${this.renderField(item, index)}`,
              )}
              ${at === items.length ? line : nothing}
            </ol>`
          : html`<div class="empty" part="empty">
              <slot name="empty">
                ${icon('plus')}<strong>${this.msg.t('emptyTitle')}</strong>
                <span>${this.msg.t(this.narrow ? 'emptyTextNarrow' : 'emptyText')}</span>
              </slot>
            </div>`
      }
    </div>`
  }

  private renderHeaderSlot() {
    return html`<div class="header" part="header" ?hidden=${!this.slots.has('header')}>
      <slot name="header" @slotchange=${this.slots.handleSlotChange}></slot>
    </div>`
  }

  private renderPreview() {
    return html`<div class="canvas" part="canvas" @pointerenter=${containOverscroll} @focusin=${containOverscroll}>
      <div class="page preview" part="page">
        ${this.renderHeaderSlot()}
        ${
          !this.form.items.length
            ? html`<div class="empty">${this.msg.t('previewEmpty')}</div>`
            : this.jsonForm === 'failed'
              ? html`<div class="failed" role="alert">
                  <span>${this.msg.t('previewFailed')}</span>
                  <button type="button" class="link" @click=${() => void this.loadJsonForm()}>${this.msg.t('retry')}</button>
                </div>`
              : this.jsonForm === 'ready'
                ? html`<c2-json-form part="json-form" .schema=${this.schema} .uiSchema=${this.uiSchema} @input=${stop} @change=${stop}></c2-json-form>`
                : nothing
        }
      </div>
    </div>`
  }

  // Rendering: settings -----------------------------------------------------------------------------------------------

  private renderText(item: BuilderItem, name: 'label' | 'hint') {
    const id = `${item.id}:${name}`
    const missing = name === 'label' && this.shownProblems(item).some((problem) => problem.kind === 'label')
    return html`<c2-form-field label=${this.msg.t(name === 'label' ? 'labelSetting' : 'helpSetting')} error-text=${missing ? this.msg.t('labelMissing') : ''}>
      <c2-text-field
        data-setting=${name}
        ?data-invalid=${missing}
        .value=${live(item[name])}
        @input=${(event: Event) => {
          this.patch(item, { [name]: valueOf(event) }, id)
        }}
        @change=${() => this.closeEdit()}
        @blur=${() => this.closeEdit()}
      ></c2-text-field>
    </c2-form-field>`
  }

  private renderOptionList(item: BuilderItem) {
    if (!item.options || item.schema?.type === 'boolean') return nothing
    const problems = this.shownProblems(item)
    const from = this.drag?.kind === 'option' ? item.options.findIndex((option) => option.id === (this.drag as { id: string }).id) : -1
    const at = from >= 0 && this.dropAt !== from && this.dropAt !== from + 1 ? this.dropAt : -1
    const line = html`<li class="drop-line" aria-hidden="true"></li>`
    return html`<div class="group" role="group" aria-labelledby="options-label">
      <div class="group-label" id="options-label">${this.msg.t('options')}</div>
      <ul class="options">
        ${repeat(
          item.options,
          (option) => option.id,
          (option, index) => {
            const problem = problems.find((entry) => 'option' in entry && entry.option === option.id)
            const name = option.label.trim() || this.msg.t('option', index + 1)
            return html`${at === index ? line : nothing}
              <li class="option ${from === index ? 'moving' : ''}" data-option=${option.id}>
                <button
                  type="button"
                  class="grip"
                  aria-label=${this.msg.t('move', name)}
                  @pointerdown=${(event: PointerEvent) => this.startDrag(event, { kind: 'option', id: option.id, item: item.id })}
                  @keydown=${(event: KeyboardEvent) => this.handleGripKey(event, (by) => this.moveOption(item.id, option.id, this.stepIndex(index, by), true))}
                >
                  ${gripIcon}
                </button>
                <c2-text-field
                  aria-label=${this.msg.t('option', index + 1)}
                  ?error=${!!problem}
                  ?data-invalid=${!!problem}
                  error-text=${problem ? this.problemText(item, problem) : ''}
                  .value=${live(option.label)}
                  @input=${(event: Event) => {
                    this.patch(item, renameOption(item, option.id, valueOf(event)), option.id)
                  }}
                  @change=${() => this.closeEdit()}
                  @blur=${() => this.closeEdit()}
                  @keydown=${(event: KeyboardEvent) => {
                    if (event.key !== 'Enter' || isComposingKey(event)) return
                    event.preventDefault()
                    this.closeEdit()
                    const latest = this.item(item.id)
                    if (latest) this.addOption(latest, index + 1)
                  }}
                ></c2-text-field>
                <c2-icon-button class="remove" aria-label=${this.msg.t('removeOption', name)} @click=${() => this.removeOption(item, option)}
                  >${icon('remove')}</c2-icon-button
                >
              </li>`
          },
        )}
        ${at === item.options.length ? line : nothing}
      </ul>
      ${problems.some((problem) => problem.kind === 'no-options') ? html`<div class="error">${this.msg.t('optionsMissing')}</div>` : nothing}
      <button type="button" class="link add-option" @click=${() => this.addOption(item)}>${icon('plus')}${this.msg.t('addOption')}</button>
    </div>`
  }

  private renderLimits(item: BuilderItem) {
    const kind = limitsOf(item)
    if (!kind) return nothing
    const reversed = this.shownProblems(item).some((problem) => problem.kind === 'limits')
    const number = (label: string, keyword: 'minimum' | 'maximum' | 'maxLength') =>
      html`<c2-form-field label=${label}>
        <c2-number-input
          hide-steppers
          min=${keyword === 'maxLength' ? 1 : nothing}
          step=${keyword === 'maxLength' || item.schema?.type === 'integer' ? 1 : 'any'}
          ?error=${reversed}
          ?data-invalid=${reversed}
          .value=${live(item.schema?.[keyword] === undefined ? '' : String(item.schema[keyword]))}
          @change=${(event: Event) => {
            const text = valueOf(event).trim()
            const value = Number(text)
            const valid = text !== '' && Number.isFinite(value) && (keyword !== 'maxLength' || value >= 1)
            this.patchSchema(item, { [keyword]: valid ? (keyword === 'maxLength' ? Math.floor(value) : value) : undefined })
          }}
        ></c2-number-input>
      </c2-form-field>`
    const error = reversed ? html`<div class="error" role="alert">${this.limitsText(item)}</div>` : nothing
    if (kind === 'length') return html`<div class="group">${number(this.msg.t('characterLimit'), 'maxLength')}${error}</div>`
    const date = (label: string, keyword: 'formatMinimum' | 'formatMaximum') =>
      html`<c2-form-field label=${label}>
        <c2-date-input
          picker="calendar"
          ?error=${reversed}
          ?data-invalid=${reversed}
          .value=${live(item.schema?.[keyword] ?? '')}
          @change=${(event: Event) => this.patchSchema(item, { [keyword]: valueOf(event) || undefined })}
        ></c2-date-input>
      </c2-form-field>`
    return html`<div class="group">
      <div class=${kind === 'date' ? 'stack' : 'pair'}>
        ${
          kind === 'date'
            ? html`${date(this.msg.t('earliest'), 'formatMinimum')}${date(this.msg.t('latest'), 'formatMaximum')}`
            : html`${number(this.msg.t('smallest'), 'minimum')}${number(this.msg.t('largest'), 'maximum')}`
        }
      </div>
      ${error}
    </div>`
  }

  private setCondition(item: BuilderItem, question: BuilderItem | undefined, focus = false) {
    const answer = question && this.answers(question)[0]
    this.patch(item, {
      customRule: undefined,
      condition: question && answer ? { question: question.id, operator: operatorsOf(question)[0], answer: answer.id } : undefined,
    })
    if (focus) this.focusLater('.rule c2-select')
  }

  private renderCondition(item: BuilderItem) {
    const { condition } = item
    const questions = candidates(this.form, item)
    const broken = brokenRule(this.form, item)
    const question = condition && this.item(condition.question)
    const conditional = !!condition || !!item.customRule
    const text = broken ? this.msg.t(BROKEN_HELP[broken]) : item.customRule ? this.msg.t('codeRule') : ''
    // A removed answer is replaced within its question; otherwise the nearest question above is the best guess.
    const suggestion = broken === 'answer' && question && this.answers(question).length ? question : questions[0]
    return html`<div class="group">
      <div class="group-label" id="show-label">${this.msg.t('showField')}</div>
      <c2-select
        aria-label=${this.msg.t('showField')}
        .value=${live([conditional ? 'when' : 'always'])}
        @change=${(event: Event) => {
          const when = firstOf(event) === 'when'
          if (when !== conditional) this.setCondition(item, when ? questions[0] : undefined)
        }}
      >
        <c2-list-item value="always">${this.msg.t('always')}</c2-list-item>
        <c2-list-item value="when" ?disabled=${!conditional && !questions.length}
          >${this.msg.t('onlyIf')}${
            !conditional && !questions.length ? html`<span slot="description">${this.msg.t('onlyIfUnavailable')}</span>` : nothing
          }</c2-list-item
        >
      </c2-select>
      ${
        text
          ? html`<div class="broken ${broken ? 'bad' : ''}">
              <div class="reason">${icon(broken ? 'warning' : 'code')}<span>${text}</span></div>
              <div class="pair">
                ${
                  suggestion
                    ? html`<button type="button" class="link" @click=${() => this.setCondition(item, suggestion, true)}>${this.msg.t('chooseAnother')}</button>`
                    : nothing
                }
                <button type="button" class="link" @click=${() => this.setCondition(item, undefined)}>${this.msg.t('alwaysShow')}</button>
              </div>
            </div>`
          : condition && question
            ? this.renderRule(item, question, questions)
            : nothing
      }
    </div>`
  }

  private renderRule(item: BuilderItem, question: BuilderItem, questions: BuilderItem[]) {
    const condition = item.condition!
    const operators = operatorsOf(question)
    const patch = (change: Partial<typeof condition>) => this.patch(item, { condition: { ...condition, ...change } })
    return html`<div class="rule">
      <c2-select
        aria-label=${this.msg.t('question')}
        .value=${live([question.id])}
        @change=${(event: Event) => {
          const next = questions.find((entry) => entry.id === firstOf(event))
          if (next && next !== question) this.setCondition(item, next)
        }}
      >
        ${questions.map((entry) => html`<c2-list-item value=${entry.id}>${this.itemLabel(entry)}</c2-list-item>`)}
      </c2-select>
      ${
        operators.length > 1
          ? html`<c2-select
              aria-label=${this.msg.t('comparison')}
              .value=${live([condition.operator])}
              @change=${(event: Event) => patch({ operator: firstOf(event) as BuilderOperator })}
            >
              ${operators.map((entry) => html`<c2-list-item value=${entry}>${this.msg.t(OPERATOR_MESSAGES[entry])}</c2-list-item>`)}
            </c2-select>`
          : nothing
      }
      <c2-select aria-label=${this.msg.t('answer')} .value=${live([condition.answer])} @change=${(event: Event) => patch({ answer: firstOf(event) })}>
        ${this.answers(question).map((entry) => html`<c2-list-item value=${entry.id}>${entry.label || this.msg.t('noLabel')}</c2-list-item>`)}
      </c2-select>
    </div>`
  }

  private renderCustomSettings(item: BuilderItem) {
    if (!this.renderFieldSettings || this.isCode(item)) return nothing
    return this.renderFieldSettings({
      ...this.fieldContext(item),
      update: ({ schema, options }) => {
        this.closeEdit()
        const latest = this.item(item.id)
        if (!latest) return
        const nextSchema: JsonSchema = { ...latest.schema, ...schema }
        for (const key of Object.keys(schema ?? {})) if (nextSchema[key] === undefined) delete nextSchema[key]
        const nextOptions: UiOptions = { ...latest.element.options, ...options }
        for (const key of Object.keys(options ?? {})) if (nextOptions[key] === undefined) delete nextOptions[key]
        const element = { ...latest.element, options: nextOptions } as UiElement
        if (!Object.keys(nextOptions).length) delete element.options
        this.patch(latest, { schema: latest.schema && nextSchema, element })
      },
    })
  }

  private renderSettings(item: BuilderItem) {
    if (this.isCode(item))
      return html`<p class="hint">${this.msg.t('codePartHelp')}</p>
        ${this.renderCondition(item)}`
    return html`
      ${this.renderText(item, 'label')} ${item.key ? this.renderText(item, 'hint') : nothing} ${this.renderOptionList(item)} ${this.renderLimits(item)}
      ${
        item.key
          ? html`<c2-switch
              .checked=${live(item.required)}
              @change=${(event: Event) => this.patch(item, { required: (event.currentTarget as HTMLElement & { checked: boolean }).checked })}
              >${this.msg.t('required')}</c2-switch
            >`
          : nothing
      }
      ${this.renderCustomSettings(item)} ${this.renderCondition(item)}
    `
  }

  // Rendering: frame --------------------------------------------------------------------------------------------------

  private renderBar() {
    const editing = this.mode !== 'preview'
    return html`<div class="bar" part="bar">
      <c2-button-group
        class="mode"
        part="mode"
        selection="single"
        .value=${live(this.mode)}
        aria-label=${this.msg.t('view')}
        @input=${stop}
        @change=${(event: Event) => {
          stop(event)
          this.setMode(valueOf(event) === 'preview' ? 'preview' : 'edit')
        }}
      >
        <c2-button value="edit">${this.msg.t('edit')}</c2-button>
        <c2-button value="preview">${this.msg.t('preview')}</c2-button>
      </c2-button-group>
      <span class="space"></span>
      ${
        editing
          ? html`<c2-icon-button part="undo" tooltip=${this.msg.t('undo')} ?disabled=${!this.canUndo} @click=${() => this.undo()}
                >${icon('undo')}</c2-icon-button
              >
              <c2-icon-button part="undo" tooltip=${this.msg.t('redo')} ?disabled=${!this.canRedo} @click=${() => this.redo()}>${icon('redo')}</c2-icon-button>`
          : nothing
      }
      <div class="actions" part="actions" ?hidden=${!this.slots.has('actions')}>
        <slot name="actions" @slotchange=${this.slots.handleSlotChange}></slot>
      </div>
    </div>`
  }

  private renderSheet(item: BuilderItem | undefined) {
    const types = this.sheetContent === 'types'
    return html`<c2-sheet
      side="bottom"
      swipe-close
      ?open=${live(!!this.sheet)}
      @input=${stop}
      @change=${stop}
      @selected-change=${stop}
      @open=${stop}
      @toggle=${stop}
      @close=${(event: Event) => {
        stop(event)
        if (event.target !== event.currentTarget) return
        this.closeEdit()
        this.sheet = ''
      }}
    >
      <span slot="title" part="settings-title">${types ? this.msg.t('addField') : item ? this.itemTypeLabel(item) : ''}</span>
      ${
        types
          ? html`<div class="palette" part="palette">${this.renderTypes()}</div>`
          : html`<div class="settings" part="settings">${item ? this.renderSettings(item) : nothing}</div>`
      }
      <div class="sheet-live"></div>
    </c2-sheet>`
  }

  private renderGhost() {
    const { drag } = this
    if (!drag) return nothing
    const item = drag.kind === 'item' ? this.item(drag.id) : drag.kind === 'option' ? this.item(drag.item) : undefined
    const label =
      drag.kind === 'type'
        ? this.typeLabel(drag.type)
        : drag.kind === 'option'
          ? (item?.options?.find((option) => option.id === drag.id)?.label ?? '')
          : item
            ? this.itemLabel(item)
            : ''
    const glyph = drag.kind === 'option' ? nothing : this.renderTypeIcon(drag.kind === 'type' ? drag.type : item && this.itemType(item))
    return html`<div class="ghost" popover="manual" aria-hidden="true">${glyph}<span>${label}</span></div>`
  }

  override render() {
    const item = this.item()
    if (this.mode === 'preview') return html`<div class="builder ${this.narrow ? 'narrow' : ''}">${this.renderBar()}${this.renderPreview()}</div>`
    return html`<div class="builder ${this.narrow ? 'narrow' : ''} ${this.drag ? 'dragging' : ''}" @pointerdown=${() => (this.dragged = false)}>
      ${this.renderBar()}
      <div class="columns">
        ${
          this.narrow
            ? nothing
            : html`<section
                class="palette column"
                part="palette"
                @pointerenter=${containOverscroll}
                @focusin=${containOverscroll}
                aria-labelledby="palette-title"
              >
                <div class="title" role="heading" aria-level="3" id="palette-title">${this.msg.t('addField')}</div>
                ${this.renderTypes()}
              </section>`
        }
        <div
          class="canvas"
          @pointerenter=${containOverscroll}
          @focusin=${containOverscroll}
          part="canvas"
          @click=${(event: MouseEvent) => {
            // A press beside the fields clears the selection.
            const target = event.target as Element
            if (!this.endsDrag(event) && (target.classList.contains('canvas') || target.classList.contains('page'))) this.select('')
          }}
        >
          ${this.renderPage()}
        </div>
        ${
          this.narrow
            ? nothing
            : html`<section
                class="settings column"
                @pointerenter=${containOverscroll}
                @focusin=${containOverscroll}
                part="settings"
                aria-label=${this.msg.t('settings')}
                @input=${stop}
                @change=${stop}
                @selected-change=${stop}
                @keydown=${(event: KeyboardEvent) => {
                  // An open list or calendar closes first.
                  const popup = (target: EventTarget) =>
                    target instanceof Element && (target.getAttribute('aria-expanded') === 'true' || target.matches(':popover-open'))
                  if (event.key !== 'Escape' || event.defaultPrevented || !item || event.composedPath().some(popup)) return
                  event.preventDefault()
                  this.focusLater(`[data-id="${item.id}"] .pick`)
                }}
              >
                ${
                  item
                    ? html`<div class="title" part="settings-title" role="heading" aria-level="3">${this.itemTypeLabel(item)}</div>
                        ${this.renderSettings(item)}`
                    : nothing
                }
              </section>`
        }
      </div>
      <div class="add" part="add">
        <c2-button @click=${() => this.openSheet('types')}>${icon('plus', 'prefix-icon')}${this.msg.t('addField')}</c2-button>
      </div>
      ${this.narrow ? this.renderSheet(item) : nothing} ${this.renderGhost()}
      <div class="live"></div>
    </div>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-form-builder': FormBuilder
  }
}
