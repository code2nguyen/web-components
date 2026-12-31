import { LitElement, html, isServer, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { live } from 'lit/directives/live.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { disabledByAncestor, isComposingKey, redispatchEvent } from '@c2n/core/dom-helper.js'
import { FieldContextConsumer } from '@c2n/core/contexts/field.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { ariaKeyShortcuts, formatShortcut, isEditableTarget, registerShortcuts } from '@c2n/core/shortcut-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { searchFieldMessages } from './messages'
import styles from './search-field.scss?inline'

/** What started a `search` event. */
export type SearchFieldTrigger = 'input' | 'submit' | 'recent' | 'clear'

export interface SearchFieldSearchDetail {
  /** The query, as typed (not trimmed). */
  value: string
  /** `input` after the debounce, `submit` on Enter, `clear` when the field was emptied, `recent` when a recent search was picked in a `c2-recent-search-field`. */
  trigger: SearchFieldTrigger
}

/** Events fired by {@link SearchField}, keyed for `addEventListener`. */
export interface SearchFieldEventMap {
  input: Event
  change: Event
  search: CustomEvent<SearchFieldSearchDetail>
  clear: Event
}

/** What the input says about a popup it controls. */
export interface SearchFieldPopup {
  /** Id of the listbox. */
  id: string
  open: boolean
  /** Id of the highlighted option. */
  activeId?: string
}

export interface SearchField {
  addEventListener: TypedAddEventListener<SearchField, SearchFieldEventMap>
  removeEventListener: TypedRemoveEventListener<SearchField, SearchFieldEventMap>
}

/**
 * A search box: the query field of GitHub, Linear and Carbon. Typing fires a debounced `search` event (`debounce`
 * milliseconds after the last keystroke, 300 by default), **Enter** fires it at once, and the clear button or
 * **Escape** empties the field and fires it with an empty query (`escape="none"` leaves Escape to the container, as a find
 * bar that closes on it wants). `input` and `change` are re-dispatched from the
 * inner input like any text field, so `v-model` and form bindings work, and the element is form-associated (`name`).
 *
 * `shortcut` focuses the field from anywhere on the page and shows the key as a hint while the field is empty and
 * unfocused: `mod+k` (⌘K / Ctrl+K), `/`, or several alternatives (`/, mod+k`). A single printable key such as `/` only
 * fires while focus is not in another editable field.
 *
 * To offer the recent searches under the field, use `c2-recent-search-field`.
 *
 * `loading` swaps the search icon for a spinner while results are fetched. The host exposes its state as custom
 * states: `:state(focus-within)`, `:state(loading)`, `:state(disabled)` and, while an enclosing `c2-form-field`
 * shows an error, `:state(error)`.
 *
 * @tag c2-search-field
 *
 * @slot search-icon - Replaces the magnifier at the start of the field.
 * @slot clear-icon - Replaces the cross of the clear button.
 * @slot suffix-icon - Icon or control at the end of the field, after the clear button and the shortcut hint (a filter toggle, for instance).
 *
 * @csspart search-icon - The wrapper of the `search-icon` slot at the start of the field. Hide it with `::part(search-icon) { display: none }`.
 * @csspart spinner - The spinner that takes the search icon's place while `loading`. Hide it with `::part(spinner) { display: none }`.
 * @csspart clear-button - The clear button, shown while the field has a value. Hide it with `::part(clear-button) { display: none }`; Escape still clears.
 *
 * @event {Event} input - Re-dispatched from the inner input on every keystroke; also fired when the clear button empties the field.
 * @event {Event} change - Re-dispatched from the inner input when the value is committed; also fired when the clear button empties the field.
 * @event {CustomEvent<SearchFieldSearchDetail>} search - The query to run: after the debounce while typing, at once on Enter, and with an empty value when cleared. Does not bubble; listen on the element.
 * @event {Event} clear - Fired when the clear button or Escape emptied the field, before `input`, `change` and `search`.
 *
 * @cssproperty {length} --c2-search-field--width - Width of the field. Unset, it keeps its natural width; `100%` fills its container (a toolbar, a form column).
 * @cssproperty {length} --c2-search-field--min-width
 * @cssproperty {length} --c2-search-field--max-width
 * @cssproperty {pixel} [--c2-search-field--min-height=36px]
 * @cssproperty {padding} [--c2-search-field--padding=6px 10px]
 * @cssproperty {pixel} [--c2-search-field--gap=8px] - Space between the icons, the text and the hint.
 * @cssproperty {color} [--c2-search-field--color=#18181b]
 * @cssproperty {color} [--c2-search-field--background=#ffffff]
 * @cssproperty {border} [--c2-search-field--border=1px solid #bcbcc6]
 * @cssproperty {border-radius} [--c2-search-field--border-radius=6px]
 * @cssproperty {font-size} [--c2-search-field--font-size=14px]
 * @cssproperty {font-family} --c2-search-field--font-family
 * @cssproperty {color} [--c2-search-field__placeholder--color=#71717a]
 * @cssproperty {border} [--c2-search-field__hover--border=1px solid #a1a1aa]
 * @cssproperty {border} [--c2-search-field__focus--border=1px solid rgb(2, 101, 220)]
 * @cssproperty {color} --c2-search-field__focus--background
 * @cssproperty {outline} [--c2-search-field__focus--outline=none]
 * @cssproperty {border} [--c2-search-field__error--border=1px solid #dc2626] - Shown while an enclosing `c2-form-field` shows an error.
 * @cssproperty {opacity} [--c2-search-field__disabled--opacity=0.38]
 *
 * @cssproperty {pixel} [--c2-search-field__icon--size=16px] - Width and height of the icon, also given to a slotted c2 icon.
 * @cssproperty {color} [--c2-search-field__icon--color=#71717a]
 * @cssproperty {color} [--c2-search-field__clear-icon--color=#a1a1aa]
 * @cssproperty {color} [--c2-search-field__clear-icon__hover--color=#18181b]
 * @cssproperty {color} [--c2-search-field__spinner--color=rgb(2, 101, 220)]
 *
 * @cssproperty {pixel} [--c2-search-field__shortcut--height=20px]
 * @cssproperty {padding} [--c2-search-field__shortcut--padding=0 6px]
 * @cssproperty {color} [--c2-search-field__shortcut--color=#71717a]
 * @cssproperty {color} [--c2-search-field__shortcut--background=#fafafa]
 * @cssproperty {border} [--c2-search-field__shortcut--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-search-field__shortcut--border-radius=4px]
 * @cssproperty {font-size} [--c2-search-field__shortcut--font-size=12px]
 */
@customElement('c2-search-field')
export class SearchField extends LitElement {
  static formAssociated = true

  static override styles: CSSResultGroup = unsafeCSS(styles)

  /** @internal */
  protected readonly internals = this.attachInternals()
  /** The built-in labels in the nearest `lang` (English, or a language the app adds). */
  private readonly msg = new LocalizeController(this, searchFieldMessages)
  /** Label and description handed down by an enclosing `c2-form-field`. */
  private readonly fieldContext = new FieldContextConsumer(this, { kind: 'text' })
  /** The query. Setting the attribute after the user has typed no longer updates it, like a native input. */
  @property({ type: String }) value = ''

  /** Text shown while the field is empty. */
  @property({ type: String }) placeholder = ''

  /** Accessible name of the field. Defaults to the placeholder, then to "Search". */
  @property({ attribute: 'aria-label' }) override ariaLabel: string | null = null

  /** Form field name: the query is submitted with the form under this name. */
  @property({ type: String, reflect: true }) name = ''

  /** Disables the field and its shortcut. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Shows a spinner in place of the search icon while results are being fetched. */
  @property({ type: Boolean }) loading = false

  /** Milliseconds of typing pause before `search` fires. `0` fires on every keystroke. */
  @property({ type: Number }) debounce = 300

  /**
   * Keyboard shortcut that focuses the field from anywhere on the page, e.g. `mod+k` or `/` (alternatives separated
   * by commas). Shown as a hint while the field is empty and unfocused.
   */
  @property({ type: String }) shortcut = ''

  /**
   * What Escape does: `clear` empties the field, `none` keeps the query and
   * lets the key bubble on to a container that closes on Escape, such as a find bar. The browser's own clearing of a
   * search input is cancelled either way, so the container sees `defaultPrevented`.
   */
  @property({ type: String }) escape: 'clear' | 'none' = 'clear'

  /** Whether focus is in the element. @internal */
  @state() protected focused = false
  @state() private disabledByForm = false
  private dirty = false
  private timer: ReturnType<typeof setTimeout> | undefined
  private lastSearch: string | undefined
  /** Set while the field itself changes `value` (typing, clear), so `willUpdate` can tell an app's assignment apart. */
  private valueFromField = false
  private unregisterShortcuts: (() => void) | undefined

  /** @internal */
  @query('.input') protected readonly input?: HTMLInputElement | null

  /** The containing form, when this control is associated with one. */
  get form() {
    return this.internals.form
  }

  /** Labels associated with this form control. */
  get labels() {
    return this.internals.labels
  }

  override connectedCallback() {
    super.connectedCallback()
    if (isServer) return
    this.unregisterShortcuts = registerShortcuts(
      this,
      () => {
        const keys = this.shortcutParts.composed
        return keys && !this.effectiveDisabled ? [{ keys, allowInInputs: true }] : []
      },
      () => this.focusFromShortcut(),
    )
    document.addEventListener('keydown', this.handleDocumentKeydown)
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.unregisterShortcuts?.()
    this.unregisterShortcuts = undefined
    document.removeEventListener('keydown', this.handleDocumentKeydown)
    clearTimeout(this.timer)
  }

  override attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
    // After user input, the value attribute no longer drives the value (until reset), like a native <input>.
    if (name === 'value' && this.dirty) return
    super.attributeChangedCallback(name, oldValue, newValue)
  }

  override focus(options?: FocusOptions) {
    this.input?.focus(options)
  }

  override blur() {
    this.input?.blur()
  }

  /** Selects the whole query. */
  select(): void {
    this.input?.select()
  }

  /** Empties the field as the clear button does: fires `clear`, `input`, `change` and `search`. */
  clear(): void {
    if (!this.value) return
    this.cancelPending()
    this.setQuery('')
    this.dispatchEvent(new Event('clear', { bubbles: true, composed: true }))
    this.emitEdit()
    this.emitSearch('clear')
  }

  formResetCallback() {
    this.cancelPending()
    this.dirty = false
    this.value = this.getAttribute('value') ?? ''
    this.lastSearch = this.value
  }

  formDisabledCallback(disabled: boolean) {
    this.disabledByForm = disabledByAncestor(this, disabled)
  }

  formStateRestoreCallback(restored: string | File | FormData | null) {
    if (typeof restored === 'string') this.value = restored
  }

  /** Takes a value the user chose, which an app's own assignment is told apart from. @internal */
  protected setQuery(value: string): void {
    this.valueFromField = value !== this.value
    this.value = value
    this.dirty = true
  }

  /** Fires `input` and `change`, for a value that was not typed. @internal */
  protected emitEdit(): void {
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }

  /** The popup the input controls, for its `combobox` semantics; none here. @internal */
  protected get popup(): SearchFieldPopup | undefined {
    return undefined
  }

  /** @internal */
  protected get effectiveDisabled() {
    return this.disabled || this.disabledByForm
  }

  /** `shortcut` split into what the shared shortcut listener accepts and single printable keys handled here. */
  private get shortcutParts() {
    const alternatives = this.shortcut
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
    const bare = alternatives.filter((part) => part.length === 1)
    const composed = alternatives.filter((part) => part.length > 1).join(', ')
    return { alternatives, bare, composed }
  }

  private get shortcutHint() {
    const [first] = this.shortcutParts.alternatives
    if (!first) return ''
    if (first.length === 1) return first
    return formatShortcut(first)[0] ?? ''
  }

  private cancelPending() {
    clearTimeout(this.timer)
    this.timer = undefined
  }

  /** @internal */
  protected emitSearch(trigger: SearchFieldTrigger, force = false) {
    this.cancelPending()
    if (!force && this.value === this.lastSearch) return
    this.lastSearch = this.value
    this.dispatchEvent(new CustomEvent<SearchFieldSearchDetail>('search', { detail: { value: this.value, trigger } }))
  }

  private scheduleSearch() {
    this.cancelPending()
    if (this.debounce <= 0) {
      this.emitSearch('input')
      return
    }
    this.timer = setTimeout(() => this.emitSearch('input'), this.debounce)
  }

  private focusFromShortcut() {
    if (this.effectiveDisabled) return
    this.input?.focus()
    this.input?.select()
  }

  private handleDocumentKeydown = (event: KeyboardEvent) => {
    const { bare } = this.shortcutParts
    if (!bare.length || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || this.effectiveDisabled) return
    if (!bare.includes(event.key) || isEditableTarget(event)) return
    event.preventDefault()
    this.focusFromShortcut()
  }

  /** @internal */
  protected handleInput(event: Event) {
    this.setQuery((event.target as HTMLInputElement).value)
    redispatchEvent(this, event)
    this.scheduleSearch()
  }

  /** @internal */
  protected handleKeydown(event: KeyboardEvent) {
    if (isComposingKey(event)) return
    if (event.key === 'Enter') {
      event.preventDefault()
      this.emitSearch('submit', true)
    } else if (event.key === 'Escape' && this.value) {
      // A native search input empties itself on Escape unless the default is prevented.
      event.preventDefault()
      if (this.escape !== 'none') this.clear()
    }
  }

  /** @internal */
  protected handleFocusin() {
    this.focused = true
  }

  /** @internal */
  protected handleFocusout(event: FocusEvent) {
    const next = event.relatedTarget as Node | null
    if (next && this.renderRoot.contains(next)) return
    this.focused = false
  }

  private handleFieldClick(event: Event) {
    if (event.target === this.input || this.effectiveDisabled) return
    this.input?.focus()
  }

  private handleClearClick(event: Event) {
    event.stopPropagation()
    this.clear()
    this.input?.focus()
  }

  protected override willUpdate(changed: PropertyValues) {
    if (this.lastSearch === undefined) this.lastSearch = this.value
    else if (changed.has('value') && !this.valueFromField) {
      // The app set `value` (clearing the search from a filter chip): that is the current search now, so typing the
      // previous query again is a change and fires `search`. A search still waiting on the debounce is dropped.
      this.cancelPending()
      this.lastSearch = this.value
    }
    this.valueFromField = false
  }

  protected override updated(_changed: PropertyValues) {
    // Read on every update: an enclosing field changes `invalid` without changing a property of this element.
    const states: Record<string, boolean> = {
      'focus-within': this.focused,
      loading: this.loading,
      disabled: this.effectiveDisabled,
      error: this.fieldContext.invalid && !this.effectiveDisabled,
    }
    for (const [name, on] of Object.entries(states)) {
      if (on) this.internals.states.add(name)
      else this.internals.states.delete(name)
    }
    this.internals.setFormValue(this.effectiveDisabled ? null : this.value, this.value)
  }

  private renderLeadingIcon() {
    if (this.loading) return html`<span class="spinner" part="spinner" aria-hidden="true"></span>`
    return html`<span class="icon" part="search-icon" aria-hidden="true">
      <slot name="search-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7"></circle>
          <path d="m20 20-3.5-3.5"></path>
        </svg>
      </slot>
    </span>`
  }

  private renderClearButton() {
    if (!this.value || this.effectiveDisabled) return nothing
    return html`<button class="clear" part="clear-button" type="button" aria-label=${this.msg.t('clearSearch')} tabindex="-1" @click=${this.handleClearClick}>
      <slot name="clear-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"></circle>
          <path d="m15 9-6 6M9 9l6 6"></path>
        </svg>
      </slot>
    </button>`
  }

  private renderShortcutHint() {
    const hint = this.shortcutHint
    if (!hint || this.value || this.effectiveDisabled) return nothing
    return html`<kbd class="shortcut" aria-hidden="true">${hint}</kbd>`
  }

  /** Drawn after the field; empty here. @internal */
  protected renderPopup(): unknown {
    return nothing
  }

  override render() {
    const popup = this.popup
    const name = this.ariaLabel || this.fieldContext.label || this.placeholder || this.msg.t('search')
    const shortcuts = this.shortcut && !isServer ? [ariaKeyShortcuts(this.shortcutParts.composed), ...this.shortcutParts.bare].filter(Boolean).join(' ') : ''
    return html`<div class="field" @click=${this.handleFieldClick}>
        ${this.renderLeadingIcon()}
        <input
          class="input"
          type="search"
          role=${popup ? 'combobox' : nothing}
          autocomplete="off"
          enterkeyhint="search"
          aria-label=${ifDefined(name)}
          aria-autocomplete=${popup ? 'list' : nothing}
          aria-controls=${popup ? popup.id : nothing}
          aria-expanded=${popup ? String(popup.open) : nothing}
          aria-activedescendant=${popup?.activeId ?? nothing}
          aria-keyshortcuts=${ifDefined(shortcuts || undefined)}
          aria-busy=${this.loading ? 'true' : nothing}
          aria-describedby=${this.fieldContext.describedBy()}
          aria-invalid=${this.fieldContext.invalid ? 'true' : nothing}
          name=${ifDefined(this.name || undefined)}
          placeholder=${this.placeholder || nothing}
          .value=${live(this.value)}
          ?disabled=${this.effectiveDisabled}
          @input=${this.handleInput}
          @change=${(event: Event) => redispatchEvent(this, event)}
          @keydown=${this.handleKeydown}
          @focusin=${this.handleFocusin}
          @focusout=${this.handleFocusout}
        />
        ${this.renderClearButton()} ${this.renderShortcutHint()}
        <slot name="suffix-icon"></slot>
      </div>
      ${this.renderPopup()}${this.fieldContext.renderDescription()}`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-search-field': SearchField
  }
}
