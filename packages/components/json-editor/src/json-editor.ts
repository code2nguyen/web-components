import { LitElement, html, nothing, unsafeCSS } from 'lit'
import { state } from 'lit/decorators.js'
import { property, jsonPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { disabledByAncestor, SlotPresenceController } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { observeSubmitAttempts, onReportedInvalid } from '@c2n/core/submit-attempt.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { hiddenByRules, validateSchema, type JsonForm, type JsonFormError, type JsonSchema, type UiElement } from '@c2n/json-form'
import '@c2n/code-editor'
import { jsonEditorMessages } from './messages'
import { formatSource, losesPrecision } from './source'
import styles from './json-editor.scss?inline'

export type JsonEditorMode = 'form' | 'code'
export interface JsonEditorEventMap {
  input: Event
  change: Event
  'mode-change': CustomEvent<{ mode: JsonEditorMode }>
}
export interface JsonEditor {
  addEventListener: TypedAddEventListener<JsonEditor, JsonEditorEventMap>
  removeEventListener: TypedRemoveEventListener<JsonEditor, JsonEditorEventMap>
}

// JSON.stringify turns overflow into null. Tag strings so an actual "Infinity" also stays distinct.
function snapshotOf(value: unknown) {
  return JSON.stringify(value, (_, item: unknown) => {
    if (typeof item === 'string') return ':' + item
    if (typeof item === 'number' && !Number.isFinite(item)) return String(item)
    return item
  })
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2)
const isObject = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value)

// The attribute contains serialized JSON. A string assigned through the property is itself a JSON string.
class Source {
  constructor(
    readonly text: string,
    readonly raw = false,
  ) {}
}

/**
 * Edit JSON as a compact schema-generated form or as source code. Supply an object schema to enable
 * Form mode. Without one the code editor handles arbitrary JSON, including arrays and primitive roots.
 * An invalid draft stays in Code mode and blocks form submission without replacing the last parsed value.
 *
 * @tag c2-json-editor
 * @event {Event} input - Every user edit, including incomplete source. Read text for the draft and value for parsed data.
 * @event {Event} change - A field was committed, source editing ended or Format changed the document.
 * @event {CustomEvent<{mode: JsonEditorMode}>} mode-change - The user switched between Form and Code.
 * @slot actions - Application commands beside the mode controls.
 * @csspart toolbar - The mode selector and action area.
 * @csspart actions - Wrapper of the actions slot.
 * @csspart form - The compact JSON Form.
 * @csspart source - The editable source surface inside Code mode.
 * @csspart code - The JSON source editor.
 * @csspart error - Validation feedback for the document.
 * @cssproperty {length} [--c2-json-editor--gap=12px] - Space between the toolbar and editor.
 * @cssproperty {length} [--c2-json-editor__toolbar--gap=8px] - Space between toolbar controls.
 * @cssproperty {border} [--c2-json-editor__button--border=1px solid #d4d4d8] - Button outline.
 * @cssproperty {pixel} [--c2-json-editor__button--border-radius=6px] - Button corner radius.
 * @cssproperty {color} [--c2-json-editor__button--background-color=#ffffff] - Resting button surface.
 * @cssproperty {color} [--c2-json-editor__button--color=#18181b] - Button text.
 * @cssproperty {color} [--c2-json-editor__button__selected--background-color=#edf1fe] - Selected mode.
 * @cssproperty {color} [--c2-json-editor__error--color=#dc2626] - Validation message.
 */
@customElement('c2-json-editor')
export class JsonEditor extends LitElement {
  static override styles = unsafeCSS(styles)
  static formAssociated = true
  private readonly internals = this.attachInternals()
  @state() private customValidityMessage = ''
  private readonly msg = new LocalizeController(this, jsonEditorMessages)
  private readonly slots = new SlotPresenceController(this, ['actions'])
  private pendingCommit = false
  private data: unknown = {}
  private baseline: unknown = this.data
  /** `data` as it was last parsed or assigned, to tell a binding's echo from a new document. */
  private snapshot: string | undefined = '{}'
  /** Runs while an edit is being announced, and until bindings that answer after the event have done so. */
  private publishing?: ReturnType<typeof setTimeout>
  /** The draft has numbers that parsing rounds. */
  @state() private lossy = false
  /** A failed submit or report asked for the message an empty draft otherwise keeps quiet. */
  @state() private reported = false
  @state() private draft = '{}'
  @state() private syntax = ''
  @state() private parentDisabled = false
  @state() private preferred: JsonEditorMode = 'form'

  /** Accessible name of the editor. */
  @property() label = ''
  /** Hint shown in the empty source editor. */
  @property() placeholder = ''
  /** Omit the line-number gutter in compact composers. */
  @property({ attribute: 'hide-line-numbers', type: Boolean }) hideLineNumbers = false
  /** JSON Schema used to validate both modes and generate the form. */
  @property({ converter: jsonPropertyConverter }) schema?: JsonSchema
  /** Optional JSON Form layout, including responsive grids and editable tables. */
  @property({ attribute: 'ui-schema', converter: jsonPropertyConverter }) uiSchema?: UiElement
  /** Field name for submitting the document as JSON. */
  @property({ reflect: true }) name = ''
  /** Prevent edits while allowing inspection in either mode. */
  @property({ type: Boolean }) readOnly = false
  /** Disable editing, mode changes and form submission for this field. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /**
   * Last parsed JSON value. Set a JavaScript value or use serialized JSON in the attribute. Assigning it back while
   * handling `input` or `change`, as a two-way binding does, keeps the draft and the value a form reset restores. Assigning
   * the same document later, after saving it, keeps the draft and makes it the one a reset restores.
   */
  @property({ converter: { fromAttribute: (text: string | null) => new Source(text ?? '{}') } })
  get value(): unknown {
    return this.data
  }
  set value(next: unknown) {
    // Over a broken draft only a binding's answer to that edit is an echo: later, the application is reloading the document.
    if (!(next instanceof Source) && this.isCurrent(next) && (!this.syntax || this.publishing !== undefined)) {
      // The parsed value of a document it cannot hold is rounded: a reset restores the source.
      if (this.publishing === undefined) this.baseline = this.lossy ? new Source(this.draft, true) : next
      return
    }
    this.baseline = next
    this.replace(next)
  }

  private isCurrent(next: unknown) {
    return next === undefined ? this.data === undefined : snapshotOf(next) === this.snapshot && snapshotOf(this.data) === this.snapshot
  }

  private assign(next: unknown) {
    this.data = next
    this.snapshot = snapshotOf(next)
  }

  private replace(next: unknown) {
    this.pendingCommit = false
    this.reported = false
    const old = this.data
    if (next instanceof Source) {
      this.assign(undefined)
      this.parse(next.text)
      if (!this.syntax && !next.raw) this.draft = formatSource(next.text)
    } else {
      this.assign(next === undefined ? {} : next)
      this.lossy = false
      this.draft = pretty(this.data)
      this.syntax = ''
    }
    this.requestUpdate('value', old)
  }

  /** Bind a raw source draft, including incomplete JSON. Echoing the current draft keeps the selection and undo history. */
  @property({ attribute: false })
  get text(): string {
    return this.draft
  }

  set text(source: string) {
    if (source === this.draft) return
    this.baseline = new Source(source, true)
    this.pendingCommit = false
    this.parse(source)
  }

  override focus(options?: FocusOptions) {
    this.renderRoot?.querySelector<HTMLElement>(this.mode === 'code' ? 'c2-code-editor' : 'button[aria-pressed=true]')?.focus(options)
  }

  private get supportsForm() {
    return !!(this.schema?.properties || (this.uiSchema && this.schema))
  }
  private get canShowForm() {
    return this.supportsForm && !this.syntax && !this.lossy && isObject(this.data)
  }

  /** Active view. Code is used while the document cannot be represented as a form. */
  @property()
  get mode(): JsonEditorMode {
    return this.canShowForm ? this.preferred : 'code'
  }
  set mode(next: JsonEditorMode) {
    this.preferred = next === 'code' ? 'code' : 'form'
  }

  /** JSON pointer errors for the current document. Syntax errors use the root pointer. */
  get errors(): JsonFormError[] {
    if (this.syntax) return [{ path: '', keyword: 'syntax', message: this.syntax }]
    if (!this.schema) return []
    const errors = validateSchema(this.schema, this.data)
    if (!errors.length || !this.uiSchema) return errors
    // As in the form: a field a rule hides cannot be filled in, so its errors do not count.
    const hidden = hiddenByRules(this.uiSchema, this.schema, this.data)
    return errors.filter((error) => !hidden(error.path))
  }

  get validity(): ValidityState {
    return this.internals.validity
  }

  get willValidate(): boolean {
    return this.internals.willValidate
  }

  /** First issue preventing submission, or an empty string. */
  get validationMessage(): string {
    return this.customValidityMessage || this.documentError
  }

  private get documentError(): string {
    const first = this.errors[0]
    if (!first) return ''
    return first.message ?? this.msg.validity('invalid', first.path || '#', first.keyword)
  }

  /** Blocks form submission until cleared with `setCustomValidity('')`. */
  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncForm()
  }

  /** Whether the draft parses and satisfies the supplied schema. */
  checkValidity(): boolean {
    return !this.willValidate || !this.validationMessage
  }

  /** Show field errors and focus the first invalid input. */
  reportValidity(): boolean {
    if (this.checkValidity()) return true
    this.reported = true
    this.renderRoot.querySelector<JsonForm>('c2-json-form')?.reportValidity()
    this.renderRoot.querySelector<HTMLElement>('c2-code-editor')?.focus()
    return false
  }

  /** Restore the last document supplied by the application. */
  reset(): void {
    this.replace(this.baseline)
    this.syncForm()
  }

  formResetCallback() {
    this.reset()
  }
  formDisabledCallback(disabled: boolean) {
    this.parentDisabled = disabledByAncestor(this, disabled)
  }

  override connectedCallback() {
    super.connectedCallback()
    observeSubmitAttempts(this)
    this.addEventListener('invalid', this.handleInvalid)
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.removeEventListener('invalid', this.handleInvalid)
  }

  private handleInvalid = (event: Event) => {
    onReportedInvalid(event, () => {
      this.reported = true
      // The host cannot take focus itself, so the browser skips it: focus what needs fixing when it is the first one.
      if (this.internals.form?.querySelector(':invalid:not(fieldset)') === this) this.reportValidity()
    })
  }

  private parse(text: string) {
    this.draft = text
    this.lossy = false
    try {
      this.assign(JSON.parse(text))
      this.lossy = losesPrecision(text)
      this.syntax = ''
    } catch (error) {
      const match = /line (\d+) column (\d+)/i.exec(String(error))
      this.syntax = match ? this.msg.validity('syntaxAt', Number(match[1]), Number(match[2])) : this.msg.validity('syntax')
    }
  }

  private select(mode: JsonEditorMode) {
    if (mode === this.mode) return
    // CodeMirror can report blur after the view has already been removed.
    if (this.pendingCommit) this.commit()
    this.mode = mode
    this.dispatchEvent(new CustomEvent('mode-change', { detail: { mode }, bubbles: true, composed: true }))
  }

  private edit(event: Event) {
    event.stopPropagation()
    const control = event.currentTarget as JsonForm | HTMLElementTagNameMap['c2-code-editor']
    if (control.localName === 'c2-code-editor') {
      // An incomplete draft must not switch views as soon as the closing brace is typed.
      this.preferred = 'code'
      this.reported = false
      this.parse(control.value as string)
    } else {
      // JSON Form also emits input on commit. Avoid publishing the same field edit again on blur.
      const draft = pretty(control.value)
      if (draft === this.draft) return
      this.assign(control.value)
      this.draft = draft
    }
    this.publishInput()
  }

  private publishInput() {
    // Input listeners may submit or read FormData before Lit renders this edit.
    this.syncForm()
    this.pendingCommit = true
    this.announce(new Event('input', { bubbles: true, composed: true }))
  }

  private announce(event: Event) {
    clearTimeout(this.publishing)
    this.publishing = setTimeout(() => (this.publishing = undefined))
    this.dispatchEvent(event)
  }

  private commit(event?: Event) {
    event?.stopPropagation()
    if (!this.pendingCommit) return
    this.pendingCommit = false
    this.announce(new Event('change', { bubbles: true, composed: true }))
  }

  private format() {
    const next = formatSource(this.draft)
    if (this.draft === next) return
    this.draft = next
    this.publishInput()
    this.commit()
  }

  protected override updated() {
    this.internals.role = 'group'
    this.internals.ariaLabel = this.label || this.msg.t('label')
    this.syncForm()
  }

  private syncForm() {
    const documentError = this.documentError
    const message = this.customValidityMessage || documentError
    // The control the browser focuses when a submit fails; without it, it has nothing to focus and stops silently.
    const anchor = this.renderRoot?.querySelector<HTMLElement>('c2-code-editor, c2-json-form') ?? undefined
    this.internals.setValidity(message ? { customError: true } : {}, message, anchor)
    // Parsing rounds a 64-bit id, so such a document is submitted as it was written.
    this.internals.setFormValue(documentError ? null : this.lossy ? this.draft : JSON.stringify(this.data))
  }

  override render() {
    const disabled = this.disabled || this.parentDisabled
    const code = this.mode === 'code'
    const message =
      this.customValidityMessage ||
      (this.draft.trim() || this.reported ? this.syntax || (this.supportsForm && !isObject(this.data) ? this.msg.t('object') : this.documentError) : '')
    // Nothing to correct: it only says why Form is unavailable.
    const notice = !message && this.lossy && this.supportsForm ? this.msg.t('precision') : ''
    return html`
      <div class="toolbar" part="toolbar">
        ${
          this.supportsForm
            ? html`<div class="modes">
                <button type="button" aria-pressed=${String(!code)} ?disabled=${disabled || !this.canShowForm} @click=${() => this.select('form')}>
                  ${this.msg.t('form')}
                </button>
                <button type="button" aria-pressed=${String(code)} ?disabled=${disabled} @click=${() => this.select('code')}>${this.msg.t('code')}</button>
              </div>`
            : nothing
        }
        ${code && !this.readOnly ? html`<button type="button" ?disabled=${disabled || !!this.syntax} @click=${this.format}>${this.msg.t('format')}</button>` : nothing}
        <div class="actions" part="actions" ?hidden=${!this.slots.has('actions')}><slot name="actions" @slotchange=${this.slots.handleSlotChange}></slot></div>
      </div>
      ${
        code
          ? html`<c2-code-editor
              part="code"
              language="json"
              ?line-numbers=${!this.hideLineNumbers}
              placeholder=${this.placeholder}
              exportparts="editor:source"
              wrap
              aria-label=${this.label || this.msg.t('source')}
              .value=${this.draft}
              ?readonly=${this.readOnly}
              ?disabled=${disabled}
              .error=${!!message}
              @input=${this.edit}
              @change=${this.commit}
            ></c2-code-editor>`
          : html`<c2-json-form
              part="form"
              class="c2-json-form-compact"
              no-defaults
              .schema=${this.schema}
              .uiSchema=${this.uiSchema}
              .value=${this.data}
              ?readonly=${this.readOnly}
              ?disabled=${disabled}
              @input=${this.edit}
              @change=${this.commit}
            ></c2-json-form>`
      }
      <div class="error" part="error" role="status" ?hidden=${!message}>${message || nothing}</div>
      <div class="notice" role="status" ?hidden=${!notice}>${notice || nothing}</div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-json-editor': JsonEditor
  }
}
