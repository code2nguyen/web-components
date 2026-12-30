import { html, nothing, type LitElement, type ReactiveController } from 'lit'
import { isComposingKey } from '../dom-helper.js'
import { LiveAnnouncer } from '../live-region.js'
import { defineMessages, LocalizeController } from '../localize.js'
import { findTextTrigger, matchSuggestions, type TextSuggestion, type TextTriggerMatch } from '../text-triggers.js'

export type { TextSuggestion } from '../text-triggers.js'

const en = {
  suggestions: 'Suggestions',
  count: (count: number) => (count === 1 ? '1 suggestion' : `${count} suggestions`),
  loading: 'Loading suggestions…',
  loadError: 'Suggestions could not be loaded.',
}

/** What the suggestion list of a text field says, in English. An app translates it under `text-suggestions`. */
export const textSuggestionMessages = defineMessages('text-suggestions', en)

/** The `trigger` detail: a trigger typed at the start of a word, and the word typed after it so far. */
export interface TextTriggerDetail {
  /** `false` once the word ends (a space, Escape, the caret moving away): an app that draws its own picker closes it. */
  active: boolean
  /** The trigger, as listed in `triggers`. */
  char: string
  query: string
  /** Where the trigger is drawn, in viewport coordinates, to place a picker under it. `null` once it ended. */
  rect: DOMRect | null
}

/** The `suggestion-select` detail. Call `preventDefault()` on the event to keep the text and run a command instead. */
export interface TextSuggestionSelectDetail {
  suggestion: TextSuggestion
  char: string
  query: string
}

/** What `suggestionSource` is asked for. */
export interface TextSuggestionRequest {
  char: string
  query: string
  /** Aborted when a newer request replaces this one, or the trigger ends. */
  signal: AbortSignal
}

/** Finds the suggestions of a trigger, usually on a server. Its results are shown as they are, not matched again. */
export type TextSuggestionSource = (request: TextSuggestionRequest) => readonly TextSuggestion[] | Promise<readonly TextSuggestion[]>

/** What `renderSuggestion` is given for each row. */
export interface TextSuggestionContext {
  suggestion: TextSuggestion
  char: string
  query: string
}

/** Draws a row's content: anything Lit can render. `slot="prefix-icon"` and `slot="description"` place parts of it. */
export type TextSuggestionRenderer = (context: TextSuggestionContext) => unknown

/** The field a {@link TextTriggersController} serves: its public properties are read on each change. */
export interface TextTriggersHost extends LitElement {
  triggers: string
  suggestions: readonly TextSuggestion[]
  suggestionSource?: TextSuggestionSource
  renderSuggestion?: TextSuggestionRenderer
}

export interface TextTriggersOptions {
  /** The native control, once rendered. */
  input: () => HTMLTextAreaElement | HTMLInputElement | null | undefined
  /** The box a one-line control is drawn in, border included: the list opens under it rather than under the line of text. */
  box?: () => Element | null | undefined
  /** Registers `c2-overlay`, `c2-list` and `c2-list-item`: called the first time there is a list to show. */
  loadList: () => Promise<unknown>
}

/** Rows shown at once: past this, typing one more letter is quicker than scrolling. */
const MAX_ROWS = 20
/** Pause in typing before a source is asked again. */
const SOURCE_DELAY = 150
const LIST_ID = 'text-suggestions'

/** The computed styles that decide where a character is drawn. */
const MIRRORED = [
  'direction',
  'boxSizing',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontFamily',
  'fontKerning',
  'fontFeatureSettings',
  'lineHeight',
  'textAlign',
  'textTransform',
  'textIndent',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
] as const

/** Where a character of a native text control is drawn, in viewport coordinates: a copy of the text is measured. */
export function textPositionRect(input: HTMLTextAreaElement | HTMLInputElement, from: number, length = 1): DOMRect {
  const box = input.getBoundingClientRect()
  const style = getComputedStyle(input)
  const mirror = input.ownerDocument.createElement('div')
  for (const property of MIRRORED) mirror.style[property] = style[property]
  const multiline = input.localName === 'textarea'
  Object.assign(mirror.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    visibility: 'hidden',
    borderStyle: 'solid',
    // `clientWidth` leaves out the control's scrollbar, which takes room from its text.
    width: `${multiline ? input.clientWidth + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth) : input.offsetWidth}px`,
    whiteSpace: multiline && (input as HTMLTextAreaElement).wrap !== 'off' ? 'pre-wrap' : 'pre',
    overflowWrap: 'break-word',
  })
  const mark = input.ownerDocument.createElement('span')
  mark.textContent = input.value.slice(from, from + length) || '\u200b'
  mirror.append(input.value.slice(0, from), mark, input.value.slice(from + length))
  // Beside the control, so it inherits what the list above does not name.
  input.after(mirror)
  const outer = mirror.getBoundingClientRect()
  const inner = mark.getBoundingClientRect()
  mirror.remove()
  // A page zoomed with a transform draws the control larger than its layout size, and the copy with it.
  const height = multiline ? inner.height : Math.min(inner.height, box.height)
  const top = multiline ? inner.top - outer.top - input.scrollTop : (box.height - height) / 2
  return new DOMRect(box.left + inner.left - outer.left - input.scrollLeft, box.top + top, Math.max(1, inner.width), height)
}

/**
 * `triggers` for a field that wraps a native `<textarea>` or `<input>`: fires `trigger` on the host as a word that
 * starts with one is typed, replaces it with `complete()`, and draws the list of `suggestions` under it.
 *
 * The field creates it once it has rendered, and draws `render()` in its template. The ARIA state of the native control is
 * set here.
 */
export class TextTriggersController implements ReactiveController {
  private readonly msg: LocalizeController<typeof en>
  private readonly announcer: LiveAnnouncer
  /** A box of no height above the control, and in it the mark the list is placed against. */
  private readonly place = document.createElement('div')
  private readonly mark = document.createElement('span')
  private readonly liveRoot = document.createElement('div')

  private current: TextTriggerMatch | null = null
  private dismissed = -1
  /** The text the current trigger was found in: a value set by the app since then ends or moves it. */
  private seenValue = ''

  private rows: readonly TextSuggestion[] = []
  private active = -1
  private status: 'ready' | 'loading' | 'error' = 'ready'
  /** The rows answer an earlier query: the ones for what is typed now are on their way. */
  private stale = false
  private listReady = false
  private listLoading: Promise<void> | undefined
  private seenSuggestions: readonly TextSuggestion[] | undefined
  private hadSource = false
  private request: AbortController | undefined
  private requestTimer: ReturnType<typeof setTimeout> | undefined
  private listening: AbortController | undefined
  private announced = ''

  constructor(
    private readonly host: TextTriggersHost,
    private readonly options: TextTriggersOptions,
  ) {
    this.msg = new LocalizeController(host, textSuggestionMessages)
    this.announcer = new LiveAnnouncer({ root: this.liveRoot })
    this.place.append(this.mark)
    // Through the CSSOM, which a strict Content-Security-Policy allows.
    this.place.style.cssText = 'position:relative;block-size:0;inline-size:0;align-self:flex-start'
    this.mark.style.cssText = 'position:absolute;pointer-events:none'
    host.addController(this)
    if (host.isConnected) this.listen()
    host.requestUpdate()
  }

  /** Whether a trigger is being typed. */
  get isActive(): boolean {
    return this.current !== null
  }

  /** Whether the list is on screen. */
  get open(): boolean {
    return this.listReady && this.current !== null && this.hasList && (this.rows.length > 0 || this.status !== 'ready')
  }

  /** Tells the native control about the list. The field's own template leaves these attributes alone. */
  private describeControl(): void {
    const listed = this.open && this.rows.length > 0
    const state = {
      'aria-autocomplete': this.host.triggers && this.hasList && 'list',
      'aria-controls': listed && LIST_ID,
      'aria-activedescendant': listed && this.active >= 0 && `${LIST_ID}-${this.active}`,
    }
    const input = this.options.input()
    for (const [name, value] of Object.entries(state)) {
      if (value) input?.setAttribute(name, value)
      else input?.removeAttribute(name)
    }
  }

  private get hasList(): boolean {
    return !!this.host.suggestionSource || !!this.host.suggestions?.length
  }

  hostConnected(): void {
    this.listen()
  }

  hostDisconnected(): void {
    this.listening?.abort()
    this.listening = undefined
    this.end()
    this.announcer.destroy()
  }

  hostUpdated(): void {
    this.describeControl()
    if (!this.current) return
    const { suggestions, suggestionSource, triggers } = this.host
    // A source that is only another function answers the next query: a framework may write a new one on every render.
    const changed = !!suggestionSource !== this.hadSource || (!suggestionSource && suggestions !== this.seenSuggestions)
    if (triggers && !changed && this.options.input()?.value === this.seenValue) return
    // After this update, which it may ask to repeat.
    queueMicrotask(() => {
      this.sync()
      if (changed && this.current) this.find(this.current, true, this.rows[this.active]?.value)
    })
  }

  /**
   * Replaces the trigger and the word after it with `text` and a space, or removes them when `text` is empty. The
   * edit can be undone, and fires `input` like typing. Returns `false` when no trigger is active.
   */
  complete(text: string): boolean {
    const input = this.options.input()
    const match = this.current
    if (!input || !match || input.disabled || input.readOnly) return false
    const to = input.selectionStart ?? input.value.length
    // A line break is no space: the next word belongs on this line.
    const spaced = /^[^\S\r\n]/.test(input.value.slice(to))
    const insert = text && !spaced ? `${text} ` : text
    // The word it leaves behind starts with the trigger too: it is not one being typed.
    this.dismissed = match.from
    this.end()
    input.focus()
    input.setSelectionRange(match.from, to)
    // The editing command keeps the browser's undo history, which `setRangeText` clears. Where it is refused, the
    // text is still written, and the `input` event a person's edit fires is sent.
    const before = input.value
    const expected = before.slice(0, match.from) + insert + before.slice(to)
    if (expected !== before) {
      input.ownerDocument.execCommand(insert ? 'insertText' : 'delete', false, insert)
      if (input.value === before) {
        input.setRangeText(insert, match.from, to, 'end')
        input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText', data: insert }))
      }
    }
    // Before the space that was already there: the caret goes after it, ready for the next word.
    if (text && spaced && input.selectionStart === match.from + insert.length)
      input.setSelectionRange(match.from + insert.length + 1, match.from + insert.length + 1)
    return true
  }

  // ---- finding the trigger -------------------------------------------------------------------------------------------

  private listen(): void {
    if (this.listening) return
    this.listening = new AbortController()
    const { signal } = this.listening
    const sync = () => this.sync()
    // The host's own `input`, sent once its `value` is current: a `trigger` listener reads the text it is about.
    this.host.addEventListener('input', (event) => event.target === this.host && sync(), { signal })
    void this.host.updateComplete.then(() => {
      if (signal.aborted) return
      const root = this.host.renderRoot as ShadowRoot
      const onInput = (event: Event) => event.target === this.options.input()
      // While capturing: Enter must choose a suggestion before the field takes it to submit its form.
      root.addEventListener('keydown', (event) => onInput(event) && this.handleKeydown(event as KeyboardEvent), { signal, capture: true })
      // Capturing as well: a field stops the ones it sends again from its host.
      for (const type of ['keyup', 'click', 'select', 'focusin']) root.addEventListener(type, (event) => onInput(event) && sync(), { signal, capture: true })
      root.addEventListener('scroll', (event) => onInput(event) && this.placeMark(), { signal, capture: true, passive: true })
      root.addEventListener('focusout', (event) => onInput(event) && this.end(), { signal, capture: true })
      if (root.activeElement === this.options.input()) sync()
    })
  }

  private sync(): void {
    const input = this.options.input()
    // From the first focus on, so the list is there by the time a trigger is typed.
    if (this.host.triggers && this.hasList && !this.listReady) void this.prepareList()
    const caret = input?.selectionStart
    let found: TextTriggerMatch | null = null
    if (input && caret != null && caret === input.selectionEnd && !input.disabled && !input.readOnly && this.host.isConnected) {
      found = findTextTrigger(input.value, caret, this.host.triggers ?? '')
    }
    if (found && found.from === this.dismissed) found = null
    else if (!found) this.dismissed = -1
    if (!input || !found) {
      this.end()
      return
    }
    this.seenValue = input.value
    const last = this.current
    if (last && last.from === found.from && last.char === found.char && last.query === found.query) return
    this.current = found
    this.placeMark()
    const rect = textPositionRect(input, found.from, found.char.length)
    this.find(found, last?.char !== found.char || last.from !== found.from)
    this.host.requestUpdate()
    this.emit({ active: true, char: found.char, query: found.query, rect })
  }

  private end(): void {
    const last = this.current
    if (!last) return
    this.current = null
    this.stopRequest()
    this.announced = ''
    this.announcer.clear()
    this.host.requestUpdate()
    this.emit({ active: false, char: last.char, query: last.query, rect: null })
  }

  private emit(detail: TextTriggerDetail): void {
    this.host.dispatchEvent(new CustomEvent<TextTriggerDetail>('trigger', { detail }))
  }

  // ---- the list ------------------------------------------------------------------------------------------------------

  private prepareList(): Promise<void> {
    return (this.listLoading ??= this.options.loadList().then(
      () => {
        this.listReady = true
        this.announceRows()
        this.host.requestUpdate()
      },
      () => {
        // Offline, or a deploy removed the file: the field stays a plain field, and the next change tries again.
        this.listLoading = undefined
      },
    ))
  }

  /** `keep` is the value of the row that stays the active one, when the list changes under it. */
  private find(match: TextTriggerMatch, fresh: boolean, keep?: string): void {
    this.seenSuggestions = this.host.suggestions
    this.hadSource = !!this.host.suggestionSource
    this.stopRequest()
    if (!this.host.suggestionSource) {
      this.show(matchSuggestions(this.host.suggestions ?? [], match.char, match.query, MAX_ROWS), keep)
      return
    }
    if (fresh) {
      this.rows = []
      this.active = -1
      this.status = 'loading'
    }
    this.stale = true
    if (fresh) void this.ask(match)
    else this.requestTimer = setTimeout(() => void this.ask(match), SOURCE_DELAY)
  }

  private async ask(match: TextTriggerMatch): Promise<void> {
    const request = (this.request = new AbortController())
    try {
      const rows = await this.host.suggestionSource!({ char: match.char, query: match.query, signal: request.signal })
      if (!request.signal.aborted) this.show(rows.slice(0, MAX_ROWS))
    } catch {
      if (request.signal.aborted) return
      this.rows = []
      this.active = -1
      this.status = 'error'
      this.announceRows()
      this.host.requestUpdate()
    }
  }

  private stopRequest(): void {
    clearTimeout(this.requestTimer)
    this.request?.abort()
    this.request = undefined
  }

  private show(rows: readonly TextSuggestion[], keep?: string): void {
    this.rows = rows
    this.stale = false
    this.status = 'ready'
    this.active = keep === undefined ? -1 : rows.findIndex((row) => row.value === keep && !row.disabled)
    if (this.active < 0) this.active = rows.findIndex((row) => !row.disabled)
    this.announceRows()
    this.host.requestUpdate()
  }

  private announceRows(): void {
    if (!this.open) return
    const text = this.status === 'error' ? this.msg.t('loadError') : this.status === 'loading' ? this.msg.t('loading') : this.msg.t('count', this.rows.length)
    if (text === this.announced) return
    this.announced = text
    this.announcer.announce(text)
  }

  private placeMark(): void {
    const input = this.options.input()
    if (!input || !this.current || !this.place.isConnected) return
    const rect = textPositionRect(input, this.current.from, this.current.char.length)
    const field = input.getBoundingClientRect()
    const box = this.options.box?.()?.getBoundingClientRect()
    const origin = this.place.getBoundingClientRect()
    // A line scrolled out of the control keeps the list at its edge.
    const top = Math.min(Math.max(rect.top, field.top), Math.max(field.top, field.bottom - rect.height))
    const left = Math.min(Math.max(rect.left, field.left), field.right)
    Object.assign(this.mark.style, {
      left: `${left - origin.left}px`,
      top: `${(box?.top ?? top) - origin.top}px`,
      width: `${rect.width}px`,
      height: `${box?.height ?? rect.height}px`,
    })
  }

  private handleKeydown(event: KeyboardEvent): void {
    if (!this.current || isComposingKey(event) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape') {
      // Only what it closes: an enclosing dialog stays open for the next Escape.
      if (this.open) {
        event.preventDefault()
        event.stopPropagation()
      }
      this.dismissed = this.current.from
      this.end()
      return
    }
    if (!this.open || !this.rows.length || event.shiftKey) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      this.move(event.key === 'ArrowDown' ? 1 : -1)
    } else if ((event.key === 'Enter' || event.key === 'Tab') && this.active >= 0) {
      event.preventDefault()
      event.stopPropagation()
      const row = this.rows[this.active]
      // Typed faster than the source answers: a row of the query before is not what is meant now.
      if (!this.stale || matchSuggestions([row], this.current.char, this.current.query, 1).length) this.choose(row)
    }
  }

  private move(step: 1 | -1): void {
    const { rows } = this
    if (!rows.some((row) => !row.disabled)) return
    let index = this.active
    do index = (index + step + rows.length) % rows.length
    while (rows[index].disabled)
    this.active = index
    this.host.requestUpdate()
    void this.host.updateComplete.then(() => (this.host.renderRoot as ShadowRoot).getElementById(`${LIST_ID}-${index}`)?.scrollIntoView({ block: 'nearest' }))
  }

  private choose(suggestion: TextSuggestion): void {
    const match = this.current
    if (!match || suggestion.disabled) return
    const detail: TextSuggestionSelectDetail = { suggestion, char: match.char, query: match.query }
    // Before the text changes, so an app can run a command in its place; it then calls `completeTrigger('')`.
    if (this.host.dispatchEvent(new CustomEvent<TextSuggestionSelectDetail>('suggestion-select', { detail, cancelable: true }))) {
      this.complete(suggestion.value)
    } else if (this.current === match) {
      this.dismissed = match.from
      this.end()
    }
  }

  private renderRow(suggestion: TextSuggestion, index: number, match: TextTriggerMatch | null) {
    const label = suggestion.label || suggestion.value
    const content = match && this.host.renderSuggestion?.({ suggestion, char: match.char, query: match.query })
    return html`<c2-list-item
      role="option"
      id=${`${LIST_ID}-${index}`}
      .value=${String(index)}
      .label=${label}
      .disabled=${!!suggestion.disabled}
      @pointermove=${() => {
        if (suggestion.disabled || this.active === index) return
        this.active = index
        this.host.requestUpdate()
      }}
      @click=${() => this.choose(suggestion)}
      >${content ?? html`${label}${suggestion.description ? html`<span slot="description">${suggestion.description}</span>` : nothing}`}</c2-list-item
    >`
  }

  /** The list and its anchor, for the host's template, just before the control. */
  render() {
    if (!this.host.triggers) return nothing
    const status = this.status === 'ready' ? '' : this.msg.t(this.status === 'error' ? 'loadError' : 'loading')
    return html`${this.place}${this.liveRoot}${
      this.listReady
        ? html`<c2-overlay
            popover="manual"
            free-width
            disabled-cross-axis
            placement="bottom-start"
            .offset=${4}
            .anchor=${this.mark}
            .open=${this.open}
            @pointerdown=${(event: Event) => event.preventDefault()}
          >
            <div class="suggestions" part="suggestions">
              ${status && !this.rows.length ? html`<div class="suggestions-status">${status}</div>` : nothing}
              <c2-list
                role="listbox"
                id=${LIST_ID}
                aria-label=${this.msg.t('suggestions')}
                required
                ?hidden=${!this.rows.length}
                .externalFocus=${true}
                .value=${this.active >= 0 ? [String(this.active)] : []}
                >${this.rows.map((row, index) => this.renderRow(row, index, this.current))}</c2-list
              >
            </div>
          </c2-overlay>`
        : nothing
    }`
  }
}
