import { LitElement, html, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { state } from 'lit/decorators.js'
import { classMap } from 'lit/directives/class-map.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { live } from 'lit/directives/live.js'
import { repeat } from 'lit/directives/repeat.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { disabledByAncestor, isComposingKey } from '@c2n/core/dom-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { SlotCopies } from '@c2n/core/controllers/slot-copies.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import { formatEnv, parseEnv, type KeyValueEntry } from './dotenv.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { keyValueEditorMessages } from './messages.js'
import styles from './key-value-editor.scss?inline'

export { formatEnv, parseEnv, type KeyValueEntry } from './dotenv.js'

/** `edit` shows fields to change the rows; `view` shows them as text. */
export type KeyValueEditorMode = 'edit' | 'view'

/** Why a row's key is refused: another row has it, or it does not match `key-pattern`. */
export type KeyValueKeyError = 'duplicate' | 'pattern'

/** Events fired by {@link KeyValueEditor}, keyed for `addEventListener`. */
export interface KeyValueEditorEventMap {
  input: Event
  change: Event
}

export interface KeyValueEditor {
  addEventListener: TypedAddEventListener<KeyValueEditor, KeyValueEditorEventMap>
  removeEventListener: TypedRemoveEventListener<KeyValueEditor, KeyValueEditorEventMap>
}

type Field = 'key' | 'value'

let nextRowId = 0

/**
 * Editable `KEY=value` rows, the environment-variable form of Vercel, Netlify and Supabase. Each row has a key field,
 * a value field and a remove button; **Add** appends a row. Pasting a `.env` file into any key field (or several
 * `KEY=value` lines into a value field) splits it into rows: a pasted key that already has a row updates its value,
 * and a blank row is filled rather than kept. **Enter** moves from a key to its value and from a value to the next
 * row, adding one after the last; **Backspace** in an empty row removes it.
 *
 * `masked` hides every value behind a password field with a show/hide toggle per row; an entry's own `masked` flag
 * overrides it for that row. Keys that appear twice, or that do not match `key-pattern`, are marked invalid with a
 * message under the row.
 *
 * `mode="view"` shows the rows as a list of text, without fields, add or remove buttons; masked values show as dots
 * with the same toggle. In edit mode, `lock-keys` fixes every key so only values can change and rows cannot be added
 * or removed (a pasted `.env` fills the rows whose keys match), and an entry's `lockKey` fixes one row that way.
 *
 * `entries` holds the rows, blank ones included, and is replaced (never mutated) on every edit. With no entries one
 * blank row is shown, which joins `entries` once typed into. The element is form-associated: `name` submits the rows
 * as `.env` text (rows without a key are left out), and the form is invalid while a key is refused, or with
 * `required` while no row has a key. `toEnv()` returns the same text, and `parseEnv` / `formatEnv` are exported.
 *
 * The host exposes `:state(empty)`, `:state(invalid)`, `:state(view)` and `:state(disabled)`.
 *
 * @tag c2-key-value-editor
 *
 * @slot actions - Extra controls next to the add button, e.g. an "Import .env" button.
 * @slot empty - Shown instead of the rows when there are none to show: in view mode, or with `lock-keys`. Defaults to the `empty` message ("No variables").
 * @slot hint - Help text under the rows, e.g. "Paste a .env file into a key field to add several variables at once."
 * @slot add-icon - Replaces the plus of the add button.
 * @slot remove-icon - Replaces the cross of each row's remove button. Drawn as a copy in each place (a page-level SVG symbol it uses comes along): style it with inline styles, attributes or inherited custom properties; page class rules, listeners and properties set on the slotted element do not reach the copies.
 * @slot show-icon - Replaces the eye of the reveal toggle while a value is hidden. Drawn as a copy in each place (a page-level SVG symbol it uses comes along): style it with inline styles, attributes or inherited custom properties; page class rules, listeners and properties set on the slotted element do not reach the copies.
 * @slot hide-icon - Replaces the crossed eye of the reveal toggle while a value is shown. Drawn as a copy in each place (a page-level SVG symbol it uses comes along): style it with inline styles, attributes or inherited custom properties; page class rules, listeners and properties set on the slotted element do not reach the copies.
 *
 * @event {Event} input - Fired on every edit: typing in a field, adding, removing or pasting rows.
 * @event {Event} change - Fired when an edit is committed: a field loses focus after a change, or rows are added, removed or pasted.
 *
 * @cssproperty {pixel} [--c2-key-value-editor--row-gap=8px] - Space between rows.
 * @cssproperty {pixel} [--c2-key-value-editor--column-gap=8px] - Space between the key, the value and the remove button.
 * @cssproperty {length} [--c2-key-value-editor--key-width=minmax(0, 2fr)] - Grid track of the key column.
 * @cssproperty {length} [--c2-key-value-editor--value-width=minmax(0, 3fr)] - Grid track of the value column.
 * @cssproperty {color} [--c2-key-value-editor--color=#18181b]
 * @cssproperty {font-size} [--c2-key-value-editor--font-size=14px]
 * @cssproperty {font-family} --c2-key-value-editor--font-family - Font of the labels and buttons. Inherited when unset.
 *
 * @cssproperty {display} [--c2-key-value-editor__header--display=grid] - Set `none` to hide the column headers.
 * @cssproperty {color} [--c2-key-value-editor__header--color=#6b6b74]
 * @cssproperty {font-size} [--c2-key-value-editor__header--font-size=12px]
 * @cssproperty {font-weight} [--c2-key-value-editor__header--font-weight=500]
 *
 * @cssproperty {pixel} [--c2-key-value-editor__field--height=32px]
 * @cssproperty {padding} [--c2-key-value-editor__field--padding-inline=8px]
 * @cssproperty {border} [--c2-key-value-editor__field--border=1px solid #bcbcc6]
 * @cssproperty {border} [--c2-key-value-editor__field__hover--border=1px solid #a1a1aa]
 * @cssproperty {border} [--c2-key-value-editor__field__focus--border=1px solid #476ef9]
 * @cssproperty {border} [--c2-key-value-editor__field__error--border=1px solid #dc2626] - Border of a refused key, and of every field while an enclosing `c2-form-field` shows an error.
 * @cssproperty {border} [--c2-key-value-editor__field__locked--border=1px solid transparent] - Border of a locked key (`lock-keys` or an entry's `lockKey`). Transparent by default, so a locked key reads as a label aligned with the fields.
 * @cssproperty {color} [--c2-key-value-editor__field__locked--background=transparent] - Background of a locked key.
 * @cssproperty {border-radius} [--c2-key-value-editor__field--border-radius=6px]
 * @cssproperty {color} [--c2-key-value-editor__field--background=#ffffff]
 * @cssproperty {color} [--c2-key-value-editor__field--color=#18181b]
 * @cssproperty {color} [--c2-key-value-editor__field__placeholder--color=#71717a]
 * @cssproperty {font-family} [--c2-key-value-editor__field--font-family=ui-monospace, SFMono-Regular, Menlo, Consolas, monospace] - Font of the key and value fields.
 * @cssproperty {font-size} [--c2-key-value-editor__field--font-size=13px]
 *
 * @cssproperty {color} [--c2-key-value-editor__error--color=#dc2626] - Text of the message under a refused key.
 * @cssproperty {font-size} [--c2-key-value-editor__error--font-size=12px]
 *
 * @cssproperty {pixel} [--c2-key-value-editor__button--size=32px] - Size of the remove button.
 * @cssproperty {pixel} [--c2-key-value-editor__button__icon--size=16px] - Width and height of the button icon.
 * @cssproperty {border-radius} [--c2-key-value-editor__button--border-radius=6px]
 * @cssproperty {color} [--c2-key-value-editor__button--color=#71717a]
 * @cssproperty {color} [--c2-key-value-editor__button__hover--color=#18181b]
 * @cssproperty {color} [--c2-key-value-editor__button__hover--background=#f4f4f5]
 * @cssproperty {outline} [--c2-key-value-editor__button__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Focus ring of the buttons.
 *
 * @cssproperty {color} [--c2-key-value-editor__add--color=rgb(2, 101, 220)] - Text of the add button.
 * @cssproperty {font-weight} [--c2-key-value-editor__add--font-weight=500]
 *
 * @cssproperty {pixel} [--c2-key-value-editor__item--padding-block=8px] - View mode: space above and below each row.
 * @cssproperty {border} [--c2-key-value-editor__item--border-bottom=1px solid #e4e4e7] - View mode: the divider under each row.
 * @cssproperty {font-weight} [--c2-key-value-editor__item-key--font-weight=500] - View mode: weight of the keys.
 * @cssproperty {color} [--c2-key-value-editor__item-value--color=#18181b] - View mode: colour of the values.
 *
 * @cssproperty {color} [--c2-key-value-editor__empty--color=#71717a] - Text of the `empty` slot.
 *
 * @cssproperty {color} [--c2-key-value-editor__hint--color=#71717a]
 * @cssproperty {font-size} [--c2-key-value-editor__hint--font-size=12px]
 *
 * @cssproperty {opacity} [--c2-key-value-editor__disabled--opacity=0.38]
 */
@customElement('c2-key-value-editor')
export class KeyValueEditor extends LitElement {
  static formAssociated = true

  static override styles: CSSResultGroup = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private customValidityMessage = ''
  /** Label and description handed down by an enclosing `c2-form-field`, which then draws the hint line. */
  protected readonly formField = new FieldContextConsumer(this, { kind: 'text' })
  private readonly msg = new LocalizeController(this, keyValueEditorMessages)

  // Data

  /** The rows, blank ones included. Set as JSON in the attribute or as an array; edits assign a new array. */
  @property({ converter: jsonPropertyConverter }) entries: KeyValueEntry[] = []

  /** Form field name. The rows are submitted under it as `.env` text. */
  @property({ type: String, reflect: true }) name = ''

  // Labels

  /** Accessible name of the whole editor, e.g. `Environment variables`. */
  @property({ type: String }) label = ''

  /**
   * Header of the key column, and the start of each key field's accessible name (`Key 1`). Empty, it is the `key`
   * message ("Key").
   */
  @property({ type: String, attribute: 'key-label' }) keyLabel = ''

  /**
   * Header of the value column, and the start of each value field's accessible name (`Value 1`). Empty, it is the
   * `value` message ("Value").
   */
  @property({ type: String, attribute: 'value-label' }) valueLabel = ''

  /** Placeholder of the key fields. Unset, it is the `keyPlaceholder` message ("KEY"); `''` shows none. */
  @property({ type: String, attribute: 'key-placeholder' }) keyPlaceholder?: string

  /** Placeholder of the value fields. Unset, it is the `valuePlaceholder` message ("value"); `''` shows none. */
  @property({ type: String, attribute: 'value-placeholder' }) valuePlaceholder?: string

  /** Text of the add button. Empty, it is the `add` message ("Add another"). */
  @property({ type: String, attribute: 'add-label' }) addLabel = ''

  /** Message under a key another row also has. Empty, it is the `duplicate` message ("This key is already used."). */
  @property({ type: String, attribute: 'duplicate-message' }) duplicateMessage = ''

  /** Message under a key that does not match `key-pattern`. Empty, it is the `pattern` message ("This key is not valid."). */
  @property({ type: String, attribute: 'pattern-message' }) patternMessage = ''

  // Behaviour

  /** Hides every value behind a password field with a show/hide toggle. An entry's own `masked` wins for its row. */
  @property({ type: Boolean }) masked = false

  /** A regular expression (without slashes) the whole key must match, e.g. `[A-Z_][A-Z0-9_]*`. Checked on non-empty keys. */
  @property({ type: String, attribute: 'key-pattern' }) keyPattern = ''

  /** Makes the form invalid while no row has a key. */
  @property({ type: Boolean }) required = false

  /** `edit` (default) shows fields; `view` shows the rows as text, without add or remove. Masked values can still be revealed. */
  @property({ type: String }) mode: KeyValueEditorMode = 'edit'

  /** Fixes every key in edit mode: only values can change, and rows cannot be added or removed. */
  @property({ type: Boolean, attribute: 'lock-keys' }) lockKeys = false

  /** Disables every field and button and dims the element. */
  @property({ type: Boolean }) disabled = false

  @state() private disabledByForm = false
  @state() private revealed = new Set<number>()
  @state() private hasActions = false
  @state() private hasHint = false

  /** Stable row identity across edits, so focus and reveal state follow a row when another is removed. */
  private readonly rowIds = new WeakMap<KeyValueEntry, number>()

  /** The row shown while `entries` is empty. */
  private readonly blankRow: KeyValueEntry = { key: '', value: '' }

  private defaultEntries: KeyValueEntry[] | null = null

  /** Whether a field changed since it took focus, so blur fires `change` only after an edit. */
  protected fieldDirty = false

  /** The entries as `.env` text, rows without a key left out. */
  toEnv(): string {
    return formatEnv(this.entries)
  }

  /** Appends a row (blank by default) and focuses its key field, or its value field when the key is given. */
  async addEntry(entry: KeyValueEntry = { key: '', value: '' }): Promise<void> {
    const rows = this.realRows
    this.commitRows([...rows, { ...entry }])
    await this.updateComplete
    this.focusField(rows.length, entry.key ? 'value' : 'key')
  }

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

  /** Blocks form submission until cleared with `setCustomValidity('')`. */
  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncValidity()
  }

  checkValidity(): boolean {
    return this.internals.checkValidity()
  }

  reportValidity(): boolean {
    return this.internals.reportValidity()
  }

  formResetCallback() {
    this.entries = (this.defaultEntries ?? []).map((entry) => ({ ...entry }))
    this.revealed = new Set()
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(state: string | File | FormData | null) {
    if (typeof state === 'string') this.entries = parseEnv(state) ?? []
  }

  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector<HTMLInputElement>('input')?.focus(options)
  }

  override connectedCallback(): void {
    super.connectedCallback()
    this.defaultEntries ??= this.entries.map((entry) => ({ ...entry }))
  }

  protected get isDisabled() {
    return this.disabled || this.disabledByForm
  }

  protected get viewing() {
    return this.mode === 'view'
  }

  protected get editable() {
    return !this.isDisabled && !this.viewing
  }

  protected isKeyLocked(entry: KeyValueEntry | undefined) {
    return this.lockKeys || entry?.lockKey === true
  }

  /** `entries`, ignoring anything that is not an object with a key, so a malformed attribute renders nothing broken. */
  protected get realRows(): KeyValueEntry[] {
    return Array.isArray(this.entries) ? this.entries.filter((entry) => entry && typeof entry === 'object') : []
  }

  /** The rows on screen: the entries, or one blank row to type into when there are none and rows can be added. */
  protected get rows(): KeyValueEntry[] {
    const rows = this.realRows
    return rows.length || this.lockKeys ? rows : [this.blankRow]
  }

  /**
   * The slotted row icons, drawn in every row: a slot shows its content in one place only, so a `<slot>` per row put
   * the author's icon in the first row and the built-in one in every other.
   */
  protected readonly removeIcon = new SlotCopies(this, 'remove-icon')
  protected readonly showIcon = new SlotCopies(this, 'show-icon')
  protected readonly hideIcon = new SlotCopies(this, 'hide-icon')

  /** The hidden slots that collect the row icons; rendered once in every mode. */
  protected renderIconSources() {
    return html`${this.removeIcon.source()}${this.showIcon.source()}${this.hideIcon.source()}`
  }

  protected idOf(entry: KeyValueEntry): number {
    let id = this.rowIds.get(entry)
    if (id === undefined) {
      id = nextRowId++
      this.rowIds.set(entry, id)
    }
    return id
  }

  private isMasked(entry: KeyValueEntry) {
    return entry.masked ?? this.masked
  }

  private get keyRegExp(): RegExp | null {
    if (!this.keyPattern) return null
    try {
      return new RegExp(`^(?:${this.keyPattern})$`)
    } catch {
      return null
    }
  }

  /** The refusal of every row whose key is refused, by index. A companion element returns its own refusals. */
  protected keyErrors(rows: readonly KeyValueEntry[]): Map<number, string> {
    const errors = new Map<number, KeyValueKeyError>()
    const pattern = this.keyRegExp
    const seen = new Map<string, number[]>()
    rows.forEach((entry, index) => {
      const key = String(entry.key ?? '').trim()
      if (!key) return
      if (pattern && !pattern.test(key)) errors.set(index, 'pattern')
      seen.set(key, [...(seen.get(key) ?? []), index])
    })
    for (const indexes of seen.values()) {
      if (indexes.length > 1) for (const index of indexes) errors.set(index, 'duplicate')
    }
    return errors
  }

  /** The message under a row whose key is refused, and the form's validation message while it is. */
  protected keyErrorMessage(error: string): string {
    return error === 'duplicate' ? this.duplicateMessage || this.msg.validity('duplicate') : this.patternMessage || this.msg.validity('pattern')
  }

  /** Whether a row counts as filled in: for the `empty` state, `required` and view mode. Here, whether it has a key. */
  protected isFilled(entry: KeyValueEntry): boolean {
    return String(entry.key ?? '').trim() !== ''
  }

  /** The value the form submits for the rows: here, their `.env` text. */
  protected formValue(rows: readonly KeyValueEntry[]): string {
    return formatEnv(rows)
  }

  /** The form's validation message while `required` and no row is filled in. */
  protected valueMissingMessage(): string {
    return this.msg.validity('valueMissing')
  }

  /** Text of the add button. */
  protected addButtonLabel(): string {
    return this.addLabel || this.msg.t('add')
  }

  /** Default content of the `empty` slot. */
  protected emptyLabel(): string {
    return this.msg.t('empty')
  }

  /** The key column's name: `key-label`, else the `key` message. */
  private keyColumnName(): string {
    return this.keyLabel || this.msg.t('key')
  }

  /** The value column's name: `value-label`, else the `value` message. */
  private valueColumnName(): string {
    return this.valueLabel || this.msg.t('value')
  }

  /** Replaces the rows and fires `input` then `change`, for edits that are complete as they happen. */
  protected commitRows(rows: KeyValueEntry[]) {
    this.entries = rows
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  /** A copy of the row at `index` with `patch` applied, keeping its identity. */
  protected patchRow(index: number, patch: Partial<KeyValueEntry>): KeyValueEntry[] {
    return this.rows.map((entry, at) => {
      if (at !== index) return entry
      const next = { ...entry, ...patch }
      this.rowIds.set(next, this.idOf(entry))
      return next
    })
  }

  /** Focuses a row's key field, or its value field when the key is locked. */
  protected focusField(index: number, field: Field) {
    const row = this.renderRoot.querySelectorAll('.row')[index]
    const input = row?.querySelector<HTMLInputElement>(`input.${field}`) ?? row?.querySelector<HTMLInputElement>('input.value')
    input?.focus()
    if (input && field === 'key') input.setSelectionRange(input.value.length, input.value.length)
  }

  protected handleInput(event: Event, index: number, field: Field) {
    // The native `input` is composed and would reach the host's listeners before `entries` updates; the host fires its own.
    event.stopPropagation()
    this.fieldDirty = true
    this.entries = this.patchRow(index, { [field]: (event.target as HTMLInputElement).value })
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  protected handleChange = (event: Event) => {
    event.stopPropagation()
    if (!this.fieldDirty) return
    this.fieldDirty = false
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  private handleFocusin = () => {
    this.fieldDirty = false
  }

  protected async handleKeydown(event: KeyboardEvent, index: number, field: Field) {
    if (event.defaultPrevented || isComposingKey(event) || !this.editable) return
    const input = event.target as HTMLInputElement
    if (event.key === 'Enter') {
      event.preventDefault()
      if (field === 'key') {
        this.focusField(index, 'value')
        return
      }
      if (index === this.rows.length - 1) {
        if (!this.lockKeys) await this.addEntry()
        return
      }
      this.focusField(index + 1, 'key')
      return
    }
    if (event.key === 'Backspace' && field === 'key' && input.value === '' && input.selectionStart === 0) {
      const rows = this.realRows
      const entry = rows[index]
      if (rows.length < 2 || !entry || entry.value !== '') return
      event.preventDefault()
      this.fieldDirty = false
      this.commitRows(rows.filter((_, at) => at !== index))
      await this.updateComplete
      this.focusField(Math.max(0, index - 1), 'value')
    }
  }

  protected async handlePaste(event: ClipboardEvent, index: number, field: Field) {
    if (!this.editable) return
    const text = event.clipboardData?.getData('text/plain') ?? ''
    if (!text.includes('=')) return
    const pasted = parseEnv(text)
    // A value may well contain `=`; only several `KEY=value` lines in a value field are read as a file.
    if (!pasted || pasted.length === 0 || (field === 'value' && pasted.length < 2)) return

    const rows = [...this.rows]
    const current = rows[index]
    // The key being typed into is not a match for the pasted keys; the row whose value field it is, is.
    const matchOf = (key: string) => rows.findIndex((row, at) => !(field === 'key' && at === index) && row.key.trim() === key)
    // With every key locked, only matching rows change: a paste matching none is left to the field as text.
    if (this.lockKeys && !pasted.some((entry) => matchOf(entry.key) !== -1)) return
    event.preventDefault()

    const added: KeyValueEntry[] = []
    let lastIndex = -1
    for (const entry of pasted) {
      const existing = matchOf(entry.key)
      if (existing !== -1) {
        const next = { ...rows[existing], value: entry.value }
        this.rowIds.set(next, this.idOf(rows[existing]))
        rows[existing] = next
        lastIndex = existing
      } else {
        added.push(entry)
      }
    }
    if (added.length && !this.lockKeys) {
      const blank = current !== undefined && current.key.trim() === '' && current.value === ''
      rows.splice(blank ? index : index + 1, blank ? 1 : 0, ...added)
      lastIndex = (blank ? index : index + 1) + added.length - 1
    }
    this.fieldDirty = false
    this.commitRows(rows.filter((row) => row !== this.blankRow))
    await this.updateComplete
    if (lastIndex !== -1) this.focusField(Math.min(lastIndex, this.rows.length - 1), 'value')
  }

  protected async handleRemove(index: number) {
    const rows = this.realRows
    const next = rows.filter((_, at) => at !== index)
    this.commitRows(next)
    await this.updateComplete
    if (next.length === 0) this.focusField(0, 'key')
    else this.focusField(Math.min(index, next.length - 1), 'key')
  }

  private handleAdd = () => {
    void this.addEntry()
  }

  private toggleReveal(id: number) {
    const revealed = new Set(this.revealed)
    if (revealed.has(id)) revealed.delete(id)
    else revealed.add(id)
    this.revealed = revealed
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed)
    // Row ids only grow: when the rows change, drop the icon copies of rows that are gone, as the tag input does.
    if (changed.has('entries') || changed.has('lockKeys') || changed.has('mode') || changed.has('masked')) {
      const ids = this.rows.map((entry) => String(this.idOf(entry)))
      for (const copies of [this.removeIcon, this.showIcon, this.hideIcon]) copies.retain(ids)
    }
  }

  private syncValidity(rows = this.realRows, keyed = rows.some((entry) => this.isFilled(entry)), errors = this.keyErrors(rows)): void {
    const firstError = errors.entries().next().value
    if (this.isDisabled || this.viewing) {
      // Nothing on screen can fix a refused key in view mode, so the form is not held up by one.
      this.internals.setValidity({})
    } else if (this.customValidityMessage) {
      this.internals.setValidity({ customError: true }, this.customValidityMessage)
    } else if (firstError) {
      const [index, error] = firstError
      const anchor = this.renderRoot?.querySelectorAll('.row')[index]?.querySelector<HTMLInputElement>('input') ?? undefined
      this.internals.setValidity({ customError: true }, this.keyErrorMessage(error), anchor)
    } else if (this.required && !keyed) {
      const anchor = this.renderRoot?.querySelector<HTMLElement>('input, .add') ?? undefined
      this.internals.setValidity({ valueMissing: true }, this.valueMissingMessage(), anchor)
    } else {
      this.internals.setValidity({})
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed)
    const rows = this.realRows
    const keyed = rows.some((entry) => this.isFilled(entry))
    const errors = this.keyErrors(rows)
    this.internals.setFormValue(this.isDisabled ? null : this.formValue(rows))

    this.syncValidity(rows, keyed, errors)

    const states: Record<string, boolean> = {
      empty: !keyed,
      invalid: errors.size > 0,
      view: this.viewing,
      disabled: this.isDisabled,
    }
    for (const [name, on] of Object.entries(states)) {
      if (on) this.internals.states.add(name)
      else this.internals.states.delete(name)
    }
  }

  private renderRevealIcon(id: number, hidden: boolean) {
    if (hidden && this.showIcon.assigned) return this.showIcon.copy(String(id))
    if (!hidden && this.hideIcon.assigned) return this.hideIcon.copy(String(id))
    return hidden
      ? html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
          <circle cx="12" cy="12" r="3"></circle>
        </svg>`
      : html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path
            d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"
          ></path>
          <line x1="1" y1="1" x2="23" y2="23"></line>
        </svg>`
  }

  /** The show/hide toggle of a masked value, named after the key when it is known. */
  private renderReveal(id: number, hidden: boolean, name: string) {
    return html`<button
      class="button reveal"
      type="button"
      aria-label=${hidden ? this.msg.t('show', name) : this.msg.t('hide', name)}
      aria-pressed=${hidden ? 'false' : 'true'}
      ?disabled=${this.isDisabled}
      @click=${() => this.toggleReveal(id)}
    >
      ${this.renderRevealIcon(id, hidden)}
    </button>`
  }

  private handleSlotchange = (event: Event) => {
    const slot = event.target as HTMLSlotElement
    const filled = slot.assignedNodes({ flatten: true }).some((node) => node.nodeType === Node.ELEMENT_NODE || node.textContent?.trim())
    if (slot.name === 'actions') this.hasActions = filled
    else if (slot.name === 'hint') this.hasHint = filled
  }

  /** The add button (edit mode, keys not locked) and the `actions` slot; left out of the layout while both are absent. */
  private renderFooter(withAdd: boolean) {
    const actions = html`<slot name="actions" @slotchange=${this.handleSlotchange}></slot>`
    if (!withAdd) return html`<div class="footer" ?hidden=${!this.hasActions}>${actions}</div>`
    return html`<div class="footer">
      <button class="button add" type="button" ?disabled=${this.isDisabled} @click=${this.handleAdd}>
        <slot name="add-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
        </slot>
        <span>${this.addButtonLabel()}</span>
      </button>
      ${actions}
    </div>`
  }

  private renderHint() {
    // Inside a `c2-form-field` the field draws the hint; the slot stays in the tree so `hasHint` stays current.
    return html`<div class="hint" ?hidden=${!this.hasHint || this.formField.managed}><slot name="hint" @slotchange=${this.handleSlotchange}></slot></div>`
  }

  protected renderEmpty() {
    return html`<div class="empty"><slot name="empty">${this.emptyLabel()}</slot></div>`
  }

  /** The column headers above the rows. */
  protected renderHeader() {
    return html`<div class="header" aria-hidden="true">
      <span>${this.keyColumnName()}</span>
      <span>${this.valueColumnName()}</span>
    </div>`
  }

  /** Content between the rows and the footer. Nothing here; a companion element draws its own. */
  protected renderBelowRows(): unknown {
    return nothing
  }

  protected renderRow(entry: KeyValueEntry, index: number, error: string | undefined) {
    const id = this.idOf(entry)
    const number = index + 1
    const masked = this.isMasked(entry)
    const hidden = masked && !this.revealed.has(id)
    const errorId = `error-${id}`
    const key = String(entry.key ?? '')
    const value = String(entry.value ?? '')
    const locked = this.isKeyLocked(entry)
    // A fixed key names its value field; an editable one may still be blank, so the field is numbered instead.
    const valueName = locked && key.trim() ? key.trim() : this.msg.t('field', this.valueColumnName(), number)
    // An enclosing field's error marks every field, as the browser marks an invalid native control.
    const fieldInvalid = this.formField.invalid && !this.isDisabled
    const keyCell = locked
      ? html`<span class="key locked" aria-invalid=${error ? 'true' : nothing} aria-describedby=${ifDefined(error ? errorId : undefined)} title=${key}
          >${key}</span
        >`
      : html`<input
          class="key"
          type="text"
          aria-label=${this.msg.t('field', this.keyColumnName(), number)}
          aria-invalid=${error || fieldInvalid ? 'true' : nothing}
          aria-describedby=${ifDefined(error ? errorId : undefined)}
          placeholder=${(this.keyPlaceholder ?? this.msg.t('keyPlaceholder')) || nothing}
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          ?disabled=${this.isDisabled}
          .value=${live(key)}
          @input=${(event: Event) => this.handleInput(event, index, 'key')}
          @change=${this.handleChange}
          @keydown=${(event: KeyboardEvent) => this.handleKeydown(event, index, 'key')}
          @paste=${(event: ClipboardEvent) => this.handlePaste(event, index, 'key')}
        />`
    return html`<div class="row ${classMap({ invalid: error !== undefined, masked })}">
      ${keyCell}
      <span class="value-box">
        <input
          class="value"
          type=${hidden ? 'password' : 'text'}
          aria-label=${valueName}
          aria-invalid=${fieldInvalid ? 'true' : nothing}
          placeholder=${(this.valuePlaceholder ?? this.msg.t('valuePlaceholder')) || nothing}
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          ?disabled=${this.isDisabled}
          .value=${live(value)}
          @input=${(event: Event) => this.handleInput(event, index, 'value')}
          @change=${this.handleChange}
          @keydown=${(event: KeyboardEvent) => this.handleKeydown(event, index, 'value')}
          @paste=${(event: ClipboardEvent) => this.handlePaste(event, index, 'value')}
        />
        ${masked ? this.renderReveal(id, hidden, locked && key.trim() ? key.trim() : this.msg.t('field', this.valueColumnName().toLowerCase(), number)) : nothing}
      </span>
      ${
        locked
          ? nothing
          : html`<button
              class="button remove"
              type="button"
              aria-label=${key.trim() ? this.msg.t('remove', key.trim()) : this.msg.t('removeRow', number)}
              ?disabled=${this.isDisabled}
              @click=${() => this.handleRemove(index)}
            >
              ${
                this.removeIcon.assigned
                  ? this.removeIcon.copy(String(id))
                  : html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18"></line>
                      <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>`
              }
            </button>`
      }
      ${error ? html`<span class="error" id=${errorId}>${this.keyErrorMessage(error)}</span>` : nothing}
    </div>`
  }

  /** View mode: the keyed rows as a description list, values as text or dots. */
  protected renderView() {
    const rows = this.realRows.filter((entry) => this.isFilled(entry))
    if (rows.length === 0) return this.renderEmpty()
    return html`<dl class="list">
      ${repeat(
        rows,
        (entry) => this.idOf(entry),
        (entry) => {
          const id = this.idOf(entry)
          const key = String(entry.key).trim()
          const masked = this.isMasked(entry)
          const hidden = masked && !this.revealed.has(id)
          return html`<div class="item">
            <dt class="item-key">${key}</dt>
            <dd class="item-value">
              ${
                hidden
                  ? html`<span class="dots" aria-hidden="true">••••••••</span><span class="visually-hidden">${this.msg.t('hiddenValue')}</span>`
                  : html`<span class="text">${String(entry.value ?? '')}</span>`
              }
              ${masked ? this.renderReveal(id, hidden, key) : nothing}
            </dd>
          </div>`
        },
      )}
    </dl>`
  }

  override render() {
    const rows = this.rows
    const errors = this.keyErrors(this.realRows)
    const header = this.renderHeader()
    if (this.viewing) {
      return html`<div
        class="editor viewing"
        role="group"
        aria-label=${ifDefined(this.label || this.formField.label || undefined)}
        aria-describedby=${this.formField.describedBy()}
      >
        ${this.realRows.some((entry) => this.isFilled(entry)) ? header : nothing} ${this.renderView()} ${this.renderBelowRows()} ${this.renderFooter(false)}
        ${this.renderHint()} ${this.formField.renderDescription()} ${this.renderIconSources()}
      </div>`
    }
    return html`<div
      class="editor ${classMap({ 'lock-keys': this.lockKeys })}"
      role="group"
      aria-label=${ifDefined(this.label || this.formField.label || undefined)}
      aria-describedby=${this.formField.describedBy()}
      @focusin=${this.handleFocusin}
    >
      ${rows.length ? header : nothing}
      ${
        rows.length
          ? html`<div class="rows">
              ${repeat(
                rows,
                (entry) => this.idOf(entry),
                (entry, index) => this.renderRow(entry, index, errors.get(index)),
              )}
            </div>`
          : this.renderEmpty()
      }
      ${this.renderBelowRows()} ${this.renderFooter(!this.lockKeys)} ${this.renderHint()} ${this.formField.renderDescription()} ${this.renderIconSources()}
    </div>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-key-value-editor': KeyValueEditor
  }
}
