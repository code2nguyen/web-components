import { LitElement, html, nothing, unsafeCSS, isServer, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { live } from 'lit/directives/live.js'
import { customElement } from '@c2n/core/element-helper.js'
import { disabledByAncestor, SlotPresenceController } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { createEditor, type EditorAccessibility, type EditorHandle, type LanguageLoader } from './engine.js'
import { CODEMIRROR_PHRASES, codeEditorMessages } from './messages'
import styles from './code-editor.scss?inline'

export { BUILT_IN_LANGUAGES } from './engine.js'
export type { BuiltInLanguage, LanguageLoader } from './engine.js'

/** How far the engine got. `basic` is the textarea fallback: CodeMirror is not installed. */
export type CodeEditorEngineState = 'pending' | 'ready' | 'basic'

/** Events fired by {@link CodeEditor}, keyed for `addEventListener`. */
export interface CodeEditorEventMap {
  input: Event
  change: Event
  /** The engine settled. `detail.engine` is `codemirror` or `basic`. */
  ready: CustomEvent<{ engine: 'codemirror' | 'basic' }>
}

export interface CodeEditor {
  addEventListener: TypedAddEventListener<CodeEditor, CodeEditorEventMap>
  removeEventListener: TypedRemoveEventListener<CodeEditor, CodeEditorEventMap>
}

/**
 * Source-code field built on CodeMirror 6, which is an **optional peer dependency**: nothing is imported until an
 * editor mounts, and when the peer is absent the element degrades to a plain `<textarea>` carrying the same value,
 * the same events and the same form behaviour — only without highlighting. Install what you need alongside it:
 *
 * ```sh
 * npm install @codemirror/state @codemirror/view @codemirror/commands @codemirror/language \
 *   @codemirror/autocomplete @codemirror/search @lezer/highlight @codemirror/lang-javascript
 * ```
 *
 * It is form-associated: `name` and `value` take part in a `<form>`, it restores on reset, and it fires the plain
 * `input` and `change` a `v-model`, a `ControlValueAccessor` or any generic two-way binding listens for.
 *
 * Colours are **not** a CodeMirror theme. The editor renders real DOM inside the shadow root, so every surface,
 * gutter and token colour is an ordinary `--c2-code-editor__*` custom property — including the syntax palette, whose
 * `--c2-code-editor__theme--token-*` names match `c2-code-viewer`'s `css-variables` theme so one palette can drive
 * both. Dark mode is therefore just different variable values, with no JavaScript involved.
 *
 * Grammars for `javascript`, `typescript`, `jsx`, `tsx`, `html`, `css` and `json` are built in and loaded on demand.
 * Any other language comes from `languageLoader`, so adding Python or SQL costs this package no dependency.
 *
 * @tag c2-code-editor
 *
 * @slot label - Label shown above the editor. Falls back to the `label` attribute.
 * @slot supporting-text - Help text under the editor. Replaced by `error-text` while `error` is set.
 *
 * @event {Event} input - The document changed. Fires on every edit.
 * @event {Event} change - The value was committed: the editor lost focus after an edit, as a native control does.
 * @event {CustomEvent<{ engine: 'codemirror' | 'basic' }>} ready - The engine settled, so tests and hosts can wait for it. Does not bubble.
 *
 * @csspart container - The box around the label, editor and supporting text.
 * @csspart label - Component-owned text region containing the `label` slot above the editor.
 * @csspart editor - The element CodeMirror renders into, or the fallback textarea.
 * @csspart supporting-text - Help and error row containing the `supporting-text` slot or generated fallback.
 *
 * @cssproperty {color} [--c2-code-editor--background=#ffffff]
 * @cssproperty {color} [--c2-code-editor--color=#24292e] - Foreground of text no token class matched.
 * @cssproperty {border} [--c2-code-editor--border=1px solid #bcbcc6]
 * @cssproperty {border} [--c2-code-editor__focus--border=1px solid rgb(2, 101, 220)]
 * @cssproperty {outline} [--c2-code-editor__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {border-radius} [--c2-code-editor--border-radius=6px]
 * @cssproperty {box-shadow} --c2-code-editor--box-shadow
 * @cssproperty {opacity} [--c2-code-editor__disabled--opacity=0.38]
 *
 * @cssproperty {font-family} [--c2-code-editor--font-family=ui-monospace, SFMono-Regular, Menlo, Consolas, monospace]
 * @cssproperty {font-size} [--c2-code-editor--font-size=13px]
 * @cssproperty {line-height} [--c2-code-editor--line-height=1.6]
 * @cssproperty {pixel} [--c2-code-editor--min-height=120px]
 * @cssproperty {pixel} [--c2-code-editor--max-height=420px] - The editor scrolls past this height. A height set on
 * the element itself reaches the editor (the label and supporting text keep theirs); set this to `none` to fill it.
 * @cssproperty {padding} [--c2-code-editor--padding-block=10px]
 * @cssproperty {padding} [--c2-code-editor--padding-inline=12px]
 *
 * @cssproperty {color} [--c2-code-editor__gutter--background=transparent] - Painted over the editor's background, behind the line numbers
 * @cssproperty {color} [--c2-code-editor__gutter--color=#71717a]
 * @cssproperty {color} [--c2-code-editor__gutter__active--color=#18181b]
 * @cssproperty {border} [--c2-code-editor__gutter--border-right=1px solid #e4e4e7]
 * @cssproperty {pixel} [--c2-code-editor__gutter--min-width=32px]
 *
 * @cssproperty {color} [--c2-code-editor__active-line--background=rgba(2, 101, 220, 0.04)]
 * @cssproperty {color} [--c2-code-editor__selection--background=rgba(2, 101, 220, 0.18)]
 * @cssproperty {color} [--c2-code-editor__cursor--color=#18181b]
 * @cssproperty {color} [--c2-code-editor__matching-bracket--background=rgba(2, 101, 220, 0.16)]
 * @cssproperty {color} [--c2-code-editor__placeholder--color=#71717a]
 *
 * @cssproperty {color} [--c2-code-editor__floating--background=Canvas] - Under the editor's background in the list of suggestions and the find panel. Set it, solid, with a see-through `--c2-code-editor--background`
 * @cssproperty {border} [--c2-code-editor__tooltip--border=1px solid color-mix(in srgb, currentColor 20%, transparent)] - Frame of the list of suggestions
 * @cssproperty {border-radius} [--c2-code-editor__tooltip--border-radius=6px]
 * @cssproperty {box-shadow} [--c2-code-editor__tooltip--box-shadow=0 6px 20px rgb(0 0 0 / 16%)]
 * @cssproperty {border} [--c2-code-editor__panel--border=1px solid color-mix(in srgb, currentColor 20%, transparent)] - Between the text and the find panel
 * @cssproperty {border} [--c2-code-editor__panel__field--border=1px solid color-mix(in srgb, currentColor 35%, transparent)] - Fields and buttons of the find panel
 * @cssproperty {border-radius} [--c2-code-editor__panel__field--border-radius=4px]
 * @cssproperty {outline} [--c2-code-editor__panel__field__focus--outline=2px solid rgb(2, 101, 220)]
 *
 * @cssproperty {color} [--c2-code-editor__theme--token-keyword=#cf222e] - Text colour of keywords (`if`, `return`, `const`).
 * @cssproperty {color} [--c2-code-editor__theme--token-string=#032f62] - Text colour of string literals.
 * @cssproperty {color} [--c2-code-editor__theme--token-comment=#636c76] - Text colour of comments.
 * @cssproperty {color} [--c2-code-editor__theme--token-constant=#0550ae] - Text colour of numbers, booleans and other constants.
 * @cssproperty {color} [--c2-code-editor__theme--token-function=#6f42c1] - Text colour of function names.
 * @cssproperty {color} [--c2-code-editor__theme--token-type=#953800] - Text colour of type and class names.
 * @cssproperty {color} [--c2-code-editor__theme--token-property=#0550ae] - Text colour of property names and object keys.
 * @cssproperty {color} [--c2-code-editor__theme--token-variable=#24292e] - Text colour of variable names.
 * @cssproperty {color} [--c2-code-editor__theme--token-tag=#116329] - Text colour of HTML and XML tag names.
 * @cssproperty {color} [--c2-code-editor__theme--token-punctuation=#24292e] - Text colour of punctuation and operators.
 * @cssproperty {color} [--c2-code-editor__theme--token-link=#032f62] - Text colour of URLs and links.
 * @cssproperty {color} [--c2-code-editor__theme--token-invalid=#cf222e] - Text colour of invalid or unparsable code.
 *
 * @cssproperty {color} [--c2-code-editor__label--color=#18181b]
 * @cssproperty {font-size} [--c2-code-editor__label--font-size=12px]
 * @cssproperty {font-weight} [--c2-code-editor__label--font-weight=500]
 * @cssproperty {color} [--c2-code-editor__supporting-text--color=#71717a]
 * @cssproperty {font-size} [--c2-code-editor__supporting-text--font-size=12px]
 * @cssproperty {color} [--c2-code-editor__error--color=#dc2626]
 * @cssproperty {border} [--c2-code-editor__error--border=1px solid #dc2626]
 * @cssproperty {pixel} [--c2-code-editor--gap=6px] - Space between the label, the editor and the supporting text.
 */
@customElement('c2-code-editor')
export class CodeEditor extends LitElement {
  private readonly slotPresence = new SlotPresenceController(this, ['label'])
  static formAssociated = true

  static override styles = unsafeCSS(styles)

  private readonly internals = this.attachInternals()
  private readonly msg = new LocalizeController(this, codeEditorMessages)
  /** Label and description handed down by an enclosing `c2-form-field`, which then draws the supporting line. */
  private readonly field = new FieldContextConsumer(this, { kind: 'text' })
  /** What the editable element was last labelled with, so `updated()` only reconfigures CodeMirror on a change. */
  private appliedAccessibility = ''
  /** The language the editor's own text (name, CodeMirror's panels) was last set in. */
  private editorLocale = ''

  /** The source code. Assigning it replaces the document without losing scroll position or undo history. */
  @property() value = ''

  /** Language id: one of `BUILT_IN_LANGUAGES`, anything `languageLoader` resolves, or empty for no highlighting. */
  @property({ reflect: true }) language = ''

  /**
   * Resolves a language id this package has no grammar for, to a CodeMirror `Extension`. Property only — it takes a
   * function, so there is no attribute for it.
   */
  @property({ attribute: false }) languageLoader: LanguageLoader | undefined = undefined

  /** Form field name. */
  @property({ reflect: true }) name = ''

  /** Label above the editor, when the `label` slot is empty. */
  @property() label = ''

  /** Accessible name when nothing visible labels the editor. Without either, the editor is named "Code editor" in the page's language. */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null

  /** Text shown while the document is empty. */
  @property() placeholder = ''

  /** The document cannot be edited, but is still selectable and focusable. */
  @property({ type: Boolean, reflect: true, attribute: 'readonly' }) readOnly = false

  /** Blocks interaction entirely and dims the editor. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** The form is invalid while the value is empty. */
  @property({ type: Boolean, reflect: true }) required = false

  /** Show the line-number gutter. */
  @property({ type: Boolean, reflect: true, attribute: 'line-numbers' }) lineNumbers = false

  /** Wrap long lines instead of scrolling horizontally. */
  @property({ type: Boolean, reflect: true }) wrap = false

  /** Offer completions while typing (identifiers, and whatever the grammar contributes). */
  @property({ type: Boolean, reflect: true }) autocomplete = false

  /** Width of a tab stop, in characters. */
  @property({ type: Number, attribute: 'tab-size' }) tabSize = 2

  /** Renders the error styling; `error-text` replaces the supporting text. */
  @property({ type: Boolean, reflect: true }) error = false

  /** Message shown in place of the supporting text while `error` is set. */
  @property({ attribute: 'error-text' }) errorText = ''

  /** Help text under the editor, when the `supporting-text` slot is empty. */
  @property() help = ''

  /** How far the engine got: `pending`, `ready` (CodeMirror mounted) or `basic` (textarea fallback). */
  @state() private engineState: CodeEditorEngineState = 'pending'

  @state() private focused = false

  @query('.c2-code-editor__surface') private surface!: HTMLElement
  @query('textarea') private fallback?: HTMLTextAreaElement

  private editor: EditorHandle | undefined
  private mounting: Promise<void> | undefined
  private customValidityMessage = ''
  @state() private disabledByForm = false
  /** Set by an edit, cleared by the `change` that follows the blur — the native commit-on-blur contract. */
  private dirty = false

  /** Resolves once the engine has settled, so a host (or a test) can await the editor being live. */
  get ready(): Promise<CodeEditorEngineState> {
    return (this.mounting ?? Promise.resolve()).then(() => this.engineState)
  }

  /** The engine in use, or `undefined` while it is still loading. */
  get engine(): 'codemirror' | 'basic' | undefined {
    return this.engineState === 'pending' ? undefined : this.engineState === 'ready' ? 'codemirror' : 'basic'
  }

  get form() {
    return this.internals.form
  }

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

  private get effectiveDisabled() {
    return this.disabled || this.disabledByForm
  }

  /** What labels the editable element. CodeMirror's content node is the `textbox`, so the name has to land there. */
  private get accessibleName(): string {
    return this.label || this.ariaLabel || this.field.label || this.msg.t('codeEditor')
  }

  private get invalid(): boolean {
    return (this.error || this.field.invalid) && !this.effectiveDisabled
  }

  /** Name, description ids and invalid flag of the editable element: CodeMirror's content node or the fallback textarea. */
  private get accessibility(): EditorAccessibility {
    const describedBy = this.field.describedBy()
    return { label: this.accessibleName, describedBy: describedBy === nothing ? '' : describedBy, invalid: this.invalid }
  }

  /** CodeMirror's interface text in the editor's language, keyed by its English phrase. */
  private phrases(): Record<string, string> {
    return Object.fromEntries(CODEMIRROR_PHRASES.map((key) => [codeEditorMessages.en[key], this.msg.t(key)]))
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.editor?.destroy()
    this.editor = undefined
    // A reconnect must mount again; `engineState` alone would say "ready" with no view behind it.
    if (this.engineState === 'ready') this.engineState = 'pending'
  }

  /** The `value` *attribute* is the default, exactly as `defaultValue` is on a native control. */
  formResetCallback() {
    this.value = this.getAttribute('value') ?? ''
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(state: string | File | FormData | null) {
    if (typeof state === 'string') this.value = state
  }

  checkValidity(): boolean {
    return this.internals.checkValidity()
  }

  reportValidity(): boolean {
    return this.internals.reportValidity()
  }

  setCustomValidity(message: string): void {
    this.customValidityMessage = message
    this.syncValidity()
    this.requestUpdate()
  }

  override focus(options?: FocusOptions) {
    if (this.editor) this.editor.focus()
    else this.fallback?.focus(options)
  }

  protected override firstUpdated() {
    if (isServer) return
    this.mounting = this.mount()
  }

  private async mount() {
    const options = this.editorOptions()
    const editor = await createEditor({
      ...options,
      phrases: this.phrases(),
      parent: this.surface,
      root: this.renderRoot as ShadowRoot,
      onInput: (value) => this.handleEditorInput(value),
      onBlur: () => this.handleBlur(),
      onFocus: () => (this.focused = true),
    })
    // The element was torn down while the dynamic import was in flight.
    if (!this.isConnected) {
      editor?.destroy()
      return
    }
    // `updated()` skips every change while there is no editor, so anything assigned during the import (a value
    // loaded from async storage, a language picked from saved settings) would otherwise be lost.
    if (editor) this.applyChangesSince(options, editor)
    this.editor = editor
    this.engineState = editor ? 'ready' : 'basic'
    this.dispatchEvent(new CustomEvent('ready', { detail: { engine: this.engineState === 'ready' ? 'codemirror' : 'basic' } }))
  }

  /** The state the editor is created from, compared again once the async engine has loaded. */
  private editorOptions() {
    return {
      value: this.value,
      language: this.language,
      languageLoader: this.languageLoader,
      readOnly: this.readOnly,
      editable: !this.effectiveDisabled,
      lineNumbers: this.lineNumbers,
      lineWrapping: this.wrap,
      autocomplete: this.autocomplete,
      tabSize: this.tabSize,
      placeholder: this.placeholder,
      ...this.accessibility,
      locale: this.msg.locale,
    }
  }

  private applyChangesSince(mounted: ReturnType<CodeEditor['editorOptions']>, editor: EditorHandle) {
    const now = this.editorOptions()
    if (now.value !== mounted.value) editor.setValue(now.value)
    if (now.language !== mounted.language || now.languageLoader !== mounted.languageLoader) void editor.setLanguage(now.language, now.languageLoader)
    if (now.readOnly !== mounted.readOnly || now.editable !== mounted.editable) editor.setEditing(now.readOnly, now.editable)
    if (now.lineNumbers !== mounted.lineNumbers) editor.setLineNumbers(now.lineNumbers)
    if (now.lineWrapping !== mounted.lineWrapping) editor.setLineWrapping(now.lineWrapping)
    if (now.autocomplete !== mounted.autocomplete) editor.setAutocomplete(now.autocomplete)
    if (now.tabSize !== mounted.tabSize) editor.setTabSize(now.tabSize)
    if (now.placeholder !== mounted.placeholder) editor.setPlaceholder(now.placeholder)
    if (now.label !== mounted.label || now.describedBy !== mounted.describedBy || now.invalid !== mounted.invalid) editor.setAccessibility(now)
    this.appliedAccessibility = JSON.stringify([now.label, now.describedBy, now.invalid])
    if (now.locale !== mounted.locale) editor.setPhrases(this.phrases())
    this.editorLocale = now.locale
  }

  protected override updated(changed: PropertyValues) {
    const editor = this.editor
    if (editor) {
      if (changed.has('value')) editor.setValue(this.value)
      if (changed.has('language') || changed.has('languageLoader')) void editor.setLanguage(this.language, this.languageLoader)
      if (changed.has('readOnly') || changed.has('disabled') || changed.has('disabledByForm')) editor.setEditing(this.readOnly, !this.effectiveDisabled)
      if (changed.has('lineNumbers')) editor.setLineNumbers(this.lineNumbers)
      if (changed.has('wrap')) editor.setLineWrapping(this.wrap)
      if (changed.has('autocomplete')) editor.setAutocomplete(this.autocomplete)
      if (changed.has('tabSize')) editor.setTabSize(this.tabSize)
      if (changed.has('placeholder')) editor.setPlaceholder(this.placeholder)
      // The language changed: the default name and CodeMirror's panels follow it without a remount.
      const relocalized = this.msg.locale !== this.editorLocale
      if (relocalized) {
        this.editorLocale = this.msg.locale
        editor.setPhrases(this.phrases())
      }
      // Compared rather than keyed on changed properties: an enclosing field changes the name, the description and
      // the invalid flag without changing a property of this element.
      const accessibility = this.accessibility
      const key = JSON.stringify([accessibility.label, accessibility.describedBy, accessibility.invalid])
      if (key !== this.appliedAccessibility) {
        this.appliedAccessibility = key
        editor.setAccessibility(accessibility)
      }
    }
    this.internals.setFormValue(this.value, this.value)
    this.syncValidity()
  }

  private syncValidity() {
    const missing = this.required && !this.value
    const flags = this.customValidityMessage ? { customError: true } : missing ? { valueMissing: true } : {}
    const message = this.customValidityMessage || (missing ? this.msg.validity('valueMissing') : '')
    this.internals.setValidity(flags, message, this.surface ?? undefined)
  }

  /**
   * CodeMirror edits a `contenteditable`, whose native `input` / `beforeinput` are composed and would escape the
   * shadow root — a consumer would see one of those *and* the component's own `input` for the same keystroke, and
   * would see one even for an edit `readonly` rejected. The component owns its event surface, so they stop here.
   */
  private stopNativeEditing(event: Event) {
    event.stopPropagation()
  }

  private handleEditorInput(value: string) {
    // A read-only editor reverts a rejected DOM edit through this same listener, ending on the text it started
    // with: same text, no input.
    if (value === this.value) return
    this.value = value
    this.dirty = true
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  private handleBlur() {
    this.focused = false
    if (!this.dirty) return
    this.dirty = false
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  /**
   * Mirrors the fallback textarea's value and fires the editor's own events. The native `input` is composed, so it stays
   * inside: a listener would hear each key twice. The native `change` never leaves the shadow root.
   */
  private handleFallbackInput(event: Event) {
    event.stopPropagation()
    this.value = (event.target as HTMLTextAreaElement).value
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
  }

  private handleFallbackChange() {
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  private renderFallback() {
    return html`<textarea
      class="c2-code-editor__fallback"
      part="editor"
      name=${ifDefined(this.name || undefined)}
      aria-label=${this.accessibleName}
      aria-describedby=${this.field.describedBy()}
      aria-invalid=${this.invalid ? 'true' : nothing}
      placeholder=${ifDefined(this.placeholder || undefined)}
      spellcheck="false"
      autocapitalize="off"
      autocorrect="off"
      ?disabled=${this.effectiveDisabled}
      ?readonly=${this.readOnly}
      .value=${live(this.value)}
      @input=${this.handleFallbackInput}
      @change=${this.handleFallbackChange}
      @focus=${() => (this.focused = true)}
      @blur=${() => (this.focused = false)}
    ></textarea>`
  }

  override render() {
    const invalid = this.invalid
    // Inside a `c2-form-field` the field draws the help and error line; the slot stays in the tree, hidden.
    const managed = this.field.managed
    const showError = this.error && !this.effectiveDisabled && !!this.errorText && !managed
    const supporting = !managed && (!!this.help || showError)
    return html`
      <div
        class=${classMap({
          'c2-code-editor': true,
          'is-focused': this.focused,
          'is-invalid': invalid,
          'is-disabled': this.effectiveDisabled,
          [`is-${this.engineState}`]: true,
        })}
        part="container"
      >
        <label class="c2-code-editor__label" part="label" ?hidden=${!this.label && !this.slotPresence.has('label')}>
          <slot name="label" @slotchange=${this.slotPresence.handleSlotChange}>${this.label || nothing}</slot>
        </label>
        <!-- Always in the template, so switching engine state never recreates the node CodeMirror owns. -->
        <div
          class="c2-code-editor__surface"
          part=${this.engineState === 'ready' ? 'editor' : nothing}
          ?hidden=${this.engineState !== 'ready'}
          @beforeinput=${this.stopNativeEditing}
          @input=${this.stopNativeEditing}
        ></div>
        ${this.engineState === 'basic' ? this.renderFallback() : nothing}
        ${this.engineState === 'pending' ? html`<pre class="c2-code-editor__pending" aria-hidden="true">${this.value}</pre>` : nothing}
        <div class="c2-code-editor__supporting-text" part="supporting-text" ?hidden=${!supporting}>
          ${showError ? html`<span role="alert">${this.errorText || nothing}</span>` : html`<slot name="supporting-text">${this.help || nothing}</slot>`}
        </div>
      </div>
      ${this.field.renderDescription()}
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-code-editor': CodeEditor
  }
}
