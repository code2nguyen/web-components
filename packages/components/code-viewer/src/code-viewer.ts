import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues, type ReactiveController, type ReactiveControllerHost } from 'lit'
import { state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { SlotPresenceController } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { classMap } from 'lit/directives/class-map.js'
import { unsafeHTML } from 'lit/directives/unsafe-html.js'
import { Task } from '@lit/task'
import styles from './code-viewer.scss?inline'
import { highlight, isKnownTheme, normalizeLang, type HighlightResult, type ThemeName } from './shiki'
import { codeViewerMessages } from './messages'

export { codeViewerMessages } from './messages'
export type { ThemeName } from './shiki'

const LEGACY_LANG_ATTRIBUTE = 'langage'

/** Events fired by {@link CodeViewer}, keyed for `addEventListener`. */
export interface CodeViewerEventMap {
  'code-copy': CustomEvent<{ code: string }>
}

/** Custom state set while nothing on the page sets `color-scheme`, so `auto` falls back to the OS preference. */
const SCHEME_FROM_OS = 'scheme-from-os'

const schemeWatchers = new Set<PageSchemeController>()
let schemeFrame = 0
let schemeObserver: MutationObserver | undefined

function onSchemeSourceLoad(event: Event) {
  if (event.target instanceof HTMLLinkElement) scheduleSchemeCheck()
}

/** One check per frame for every connected viewer: the first `getComputedStyle` flushes style, the rest read it. */
function scheduleSchemeCheck() {
  if (schemeFrame) return
  schemeFrame = requestAnimationFrame(() => {
    schemeFrame = 0
    for (const watcher of schemeWatchers) watcher.check()
  })
}

/**
 * Tells the stylesheet whether the page sets `color-scheme` at all. CSS cannot: an unset (`normal`) scheme and `light`
 * resolve `light-dark()` the same way, but only the first should fall back to `prefers-color-scheme`. The switch between
 * two set schemes (a theme toggle) needs no script, `light-dark()` follows it; what is watched here is the rare move from
 * unset to set, through what a page uses to change it: attributes on `<html>` and `<body>`, and stylesheets added or loaded.
 */
class PageSchemeController implements ReactiveController {
  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly internals: ElementInternals,
    /** Whether the fallback can change anything: only a viewer with two palettes has one to pick. */
    private readonly active: () => boolean,
  ) {
    host.addController(this)
  }

  hostConnected() {
    if (isServer) return
    schemeWatchers.add(this)
    if (!schemeObserver) {
      schemeObserver = new MutationObserver(scheduleSchemeCheck)
      const attributes = { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-color-scheme', 'data-mode'] }
      schemeObserver.observe(document.documentElement, attributes)
      if (document.body) schemeObserver.observe(document.body, attributes)
      if (document.head) schemeObserver.observe(document.head, { childList: true })
      document.addEventListener('load', onSchemeSourceLoad, true)
    }
    scheduleSchemeCheck()
  }

  hostDisconnected() {
    schemeWatchers.delete(this)
    if (schemeWatchers.size || !schemeObserver) return
    schemeObserver.disconnect()
    schemeObserver = undefined
    document.removeEventListener('load', onSchemeSourceLoad, true)
    cancelAnimationFrame(schemeFrame)
    schemeFrame = 0
  }

  check() {
    // The host never sets color-scheme itself, so its computed value is the one it inherits.
    const unset = this.active() && getComputedStyle(this.host).colorScheme === 'normal'
    try {
      if (unset) this.internals.states.add(SCHEME_FROM_OS)
      else this.internals.states.delete(SCHEME_FROM_OS)
    } catch {
      // Browsers that only accept `--`-prefixed states (before 2024) keep following the inherited scheme.
    }
  }
}

export interface CodeViewer {
  addEventListener: TypedAddEventListener<CodeViewer, CodeViewerEventMap>
  removeEventListener: TypedRemoveEventListener<CodeViewer, CodeViewerEventMap>
}

/**
 * Syntax-highlighted source code powered by shiki. Grammars and themes are loaded on demand into one shared
 * highlighter, so many viewers on a page cost one engine. The raw code renders immediately as plain text (also on the
 * server) and is upgraded in place once highlighted.
 *
 * Source: the `code` property, or the default slot. Wrap slotted text in a `<pre>` (formatters such as Prettier collapse
 * whitespace inside custom elements but leave `<pre>` alone) and markup samples in a `<template>` so the browser does
 * not parse them. Common indentation is stripped.
 *
 * Code that scrolls, past `--c2-code-viewer--max-height` or sideways, is in the Tab order, named by the `title` slot, so
 * the arrow keys can scroll it. Without a title its name is "Code", a message to translate.
 *
 * @tag c2-code-viewer
 *
 * @slot - Source code, in a `<pre>` (text) or a `<template>` (markup). Ignored when the `code` property is set.
 * @slot title - Header label, typically a file name. Shown above the code when present.
 * @slot copy-icon - Replaces the default copy icon.
 * @slot copied-icon - Replaces the default check icon shown after copying.
 * @csspart header - Header region containing the title, terminal controls, and copy action.
 * @csspart title - Title boundary exposing the `title` slot.
 * @csspart body - Code body region containing the default slot or rendered-source fallback and inline copy action.
 * @csspart terminal-dots - The three window-control dots at the start of the header of the `terminal` variant. Hide them with `::part(terminal-dots) { display: none }`.
 * @csspart copy-button - Copy action containing the `copy-icon` or `copied-icon` fallback.
 *
 * @event {CustomEvent<{ code: string }>} code-copy - Fired after the copy button put the code on the clipboard.
 *
 * @cssproperty {background} --c2-code-viewer--background - Overrides the theme background.
 * @cssproperty {color} --c2-code-viewer--color - Overrides the theme foreground.
 * @cssproperty {font-family} [--c2-code-viewer--font-family=ui-monospace, SFMono-Regular, Menlo, Consolas, monospace]
 * @cssproperty {font-size} [--c2-code-viewer--font-size=13px]
 * @cssproperty {line-height} [--c2-code-viewer--line-height=1.6]
 * @cssproperty {tab-size} [--c2-code-viewer--tab-size=2]
 * @cssproperty {pixel} --c2-code-viewer--max-height - The code scrolls vertically past this height.
 *
 * @cssproperty {padding} [--c2-code-viewer--padding-top=12px]
 * @cssproperty {padding} [--c2-code-viewer--padding-right=16px]
 * @cssproperty {padding} [--c2-code-viewer--padding-bottom=12px]
 * @cssproperty {padding} [--c2-code-viewer--padding-left=16px]
 *
 * @cssproperty {border} [--c2-code-viewer--border-top=1px solid rgb(213, 213, 213)]
 * @cssproperty {border} [--c2-code-viewer--border-right=1px solid rgb(213, 213, 213)]
 * @cssproperty {border} [--c2-code-viewer--border-bottom=1px solid rgb(213, 213, 213)]
 * @cssproperty {border} [--c2-code-viewer--border-left=1px solid rgb(213, 213, 213)]
 * @cssproperty {box-shadow} --c2-code-viewer--box-shadow
 *
 * @cssproperty {border-radius} [--c2-code-viewer--border-top-left-radius=8px]
 * @cssproperty {border-radius} [--c2-code-viewer--border-top-right-radius=8px]
 * @cssproperty {border-radius} [--c2-code-viewer--border-bottom-left-radius=8px]
 * @cssproperty {border-radius} [--c2-code-viewer--border-bottom-right-radius=8px]
 *
 * @cssproperty {outline} [--c2-code-viewer__body__focus--outline=2px solid rgba(2, 101, 220, 0.4)] - Focus ring of code that scrolls, drawn inside the frame.
 *
 * @cssproperty {background} [--c2-code-viewer__header--background=rgba(127, 127, 127, 0.08)]
 * @cssproperty {color} --c2-code-viewer__header--color
 * @cssproperty {font-family} --c2-code-viewer__header--font-family - Defaults to the code font.
 * @cssproperty {font-size} [--c2-code-viewer__header--font-size=12px]
 * @cssproperty {padding} [--c2-code-viewer__header--padding-top=6px]
 * @cssproperty {padding} [--c2-code-viewer__header--padding-right=8px]
 * @cssproperty {padding} [--c2-code-viewer__header--padding-bottom=6px]
 * @cssproperty {padding} [--c2-code-viewer__header--padding-left=16px]
 * @cssproperty {border} [--c2-code-viewer__header--border-bottom=1px solid rgba(127, 127, 127, 0.2)]
 *
 * @cssproperty {pixel} [--c2-code-viewer__copy--size=28px] - Width and height of the copy button.
 * @cssproperty {pixel} [--c2-code-viewer__copy--icon-size=14px] - Width and height of the icon in the copy button.
 * @cssproperty {border-radius} [--c2-code-viewer__copy--border-radius=6px]
 * @cssproperty {color} --c2-code-viewer__copy--color - Defaults to the code foreground at 70% opacity.
 * @cssproperty {background} --c2-code-viewer__copy--background
 * @cssproperty {background} [--c2-code-viewer__copy__hover--background=rgba(127, 127, 127, 0.15)]
 * @cssproperty {color} [--c2-code-viewer__copy__copied--color=rgb(34, 197, 94)]
 * @cssproperty {color} [--c2-code-viewer__terminal__dot__close--color=#ff5f57]
 * @cssproperty {color} [--c2-code-viewer__terminal__dot__minimize--color=#febc2e]
 * @cssproperty {color} [--c2-code-viewer__terminal__dot__maximize--color=#28c840]
 *
 * @cssproperty {pixel} [--c2-code-viewer__line-numbers--min-width=2ch]
 * @cssproperty {pixel} [--c2-code-viewer__line-numbers--gap=16px]
 * @cssproperty {color} --c2-code-viewer__line-numbers--color - Defaults to the foreground at 45% opacity.
 *
 * @cssproperty {background} [--c2-code-viewer__line__highlighted--background=rgba(99, 102, 241, 0.01)]
 * @cssproperty {border} [--c2-code-viewer__line__highlighted--border-left=3px solid rgb(99, 102, 241)]
 *
 * @cssproperty {color} [--c2-code-viewer__theme--foreground=#24292e] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--background=#ffffff] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-constant=#005cc5] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-string=#032f62] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-comment=#6a737d] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-keyword=#d73a49] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-parameter=#24292e] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-function=#6f42c1] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-string-expression=#22863a] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-punctuation=#24292e] - `css-variables` theme only.
 * @cssproperty {color} [--c2-code-viewer__theme--token-link=#032f62] - `css-variables` theme only.
 */
@customElement('c2-code-viewer')
export class CodeViewer extends LitElement {
  static override styles = unsafeCSS(styles)

  /** Source code. When unset, the default slot's text is used. A literal `\n` counts as a newline when the text has none, unless `raw` is set. */
  @property() code: string | undefined = undefined

  /** Show `code` exactly as given: a typed `\n`, as in `text.split('\n')`, stays two characters instead of breaking one-line code. */
  @property({ type: Boolean, reflect: true }) raw = false

  /**
   * Language id or alias (`ts`, `html`, `bash`, `diff`, …). Unknown values render as plain text. (Not `lang`: that is the
   * global attribute for the natural language of the element's text and is read by assistive technology.)
   */
  @property({ reflect: true }) language = 'plaintext'

  /** shiki theme name, or `css-variables`. */
  @property() theme: ThemeName = 'github-light'

  /** Second theme for dark mode. When set both palettes are rendered and `color-scheme` picks one. */
  @property({ attribute: 'dark-theme' }) darkTheme: ThemeName | undefined = undefined

  /**
   * Which palette to show when `dark-theme` is set, or force one. `auto` follows the `color-scheme` the element inherits
   * (the page's theme switch, `@c2n/theme`'s dark mode), and the OS preference where nothing on the page sets one.
   */
  @property({ reflect: true, attribute: 'color-scheme' }) colorScheme: 'auto' | 'light' | 'dark' = 'auto'

  /** Soft-wrap long lines instead of scrolling horizontally. */
  @property({ type: Boolean, reflect: true }) wrap = false

  /** Render as an inline `<code>` fragment (no frame, no header). */
  @property({ type: Boolean, reflect: true }) inline = false

  /** Show a line-number gutter. */
  @property({ type: Boolean, reflect: true, attribute: 'line-numbers' }) lineNumbers = false

  /** First line number when `line-numbers` is on. */
  @property({ type: Number, attribute: 'start-line' }) startLine = 1

  /** Lines to emphasise, 1-based, e.g. `"2-4,7"`. */
  @property({ attribute: 'highlight-lines' }) highlightLines = ''

  /** Show a copy-to-clipboard button. */
  @property({ type: Boolean, reflect: true }) copyable = false

  /** `terminal` adds window controls, a language label and an always-visible copy action. */
  @property({ reflect: true }) variant: 'code' | 'terminal' = 'code'

  @state() private slotCode = ''
  @state() private highlighted: HighlightResult | undefined = undefined
  private readonly msg = new LocalizeController(this, codeViewerMessages)
  @state() private copied = false
  /** The code is larger than its body, which then takes the keyboard focus: not every browser gives it to a scroller. */
  @state() private scrollable = false
  private readonly slotPresence = new SlotPresenceController(this, ['title'])
  private readonly internals = this.attachInternals()

  private copiedTimer: ReturnType<typeof setTimeout> | undefined
  private bodyObserver?: ResizeObserver
  private measureFrame = 0

  constructor() {
    super()
    new PageSchemeController(this, this.internals, () => !!this.darkTheme)
  }

  /** Accepts the pre-1.0 `langage` attribute. */
  static override get observedAttributes() {
    return [...super.observedAttributes, LEGACY_LANG_ATTRIBUTE]
  }

  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (name === LEGACY_LANG_ATTRIBUTE) {
      if (value !== null) this.language = value
      return
    }
    super.attributeChangedCallback(name, old, value)
  }

  override connectedCallback() {
    super.connectedCallback()
    this.updateCode(this.defaultLightDomNodes())
    if (this.hasUpdated) this.watchBody()
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.bodyObserver?.disconnect()
    cancelAnimationFrame(this.measureFrame)
  }

  /** The code being displayed: `code` or the dedented slot text. */
  get source(): string {
    if (this.code === undefined) return this.slotCode
    // Attributes (and framework props) cannot carry newlines comfortably: accept `\n` escapes when there are no real ones.
    return this.raw || this.code.includes('\n') ? this.code : this.code.replace(/\\n/g, '\n')
  }

  private get highlightedLines(): Set<number> {
    const lines = new Set<number>()
    for (const part of this.highlightLines.split(',')) {
      const [from, to] = part
        .trim()
        .split('-')
        .map((n) => Number.parseInt(n, 10))
      if (Number.isNaN(from)) continue
      const last = to === undefined || Number.isNaN(to) ? from : to
      for (let i = from; i <= last; i++) lines.add(i)
    }
    return lines
  }

  protected highlightTask = new Task(this, {
    // `raw` too: `willUpdate()` drops the colours when it changes, even when the source it gives is the same.
    args: () => [this.source, this.language, this.theme, this.darkTheme, this.inline, this.lineNumbers, this.startLine, this.highlightLines, this.raw] as const,
    task: async ([code, lang, theme, darkTheme, inline, lineNumbers, startLine]) => {
      if (!code) return { html: '', style: '' }
      const safeTheme = isKnownTheme(theme) ? theme : 'github-light'
      const safeDark = isKnownTheme(darkTheme) ? darkTheme : undefined
      return highlight({ code, lang, theme: safeTheme, darkTheme: safeDark, inline, lineNumbers, startLine, highlightedLines: this.highlightedLines })
    },
    onComplete: (value) => {
      this.highlighted = value
    },
  })

  override willUpdate(changed: PropertyValues) {
    if (!isServer && changed.has('darkTheme') && this.isConnected) scheduleSchemeCheck()
    // New text or language: show the plain version until the new highlight lands, rather than stale colours over new code.
    if (changed.has('code') || changed.has('raw') || changed.has('slotCode') || changed.has('language') || changed.has('inline')) this.highlighted = undefined
  }

  override updated() {
    this.watchBody()
  }

  /** Measures the code against its body now, and each time either is resized: a late font widens the code alone. */
  private watchBody() {
    // The highlighter can finish, and render, after the viewer was removed.
    if (!this.isConnected) return
    this.bodyObserver ??= new ResizeObserver(this.scheduleMeasure)
    // Highlighting replaces the `pre`, so the last one is let go.
    this.bodyObserver.disconnect()
    for (const element of this.renderRoot.querySelectorAll('.c2-code-viewer-body, .c2-code-viewer-body > pre')) this.bodyObserver.observe(element)
    this.scheduleMeasure()
  }

  private scheduleMeasure = () => {
    cancelAnimationFrame(this.measureFrame)
    this.measureFrame = requestAnimationFrame(() => {
      const body = this.renderRoot.querySelector('.c2-code-viewer-body')
      // The code, not the body's own scroll size: a copy button taller than one compact line would count too.
      const code = body?.querySelector<HTMLElement>('pre')
      if (!body || !code) return
      // A reader keeps the focus when the code changes to one that fits: the stop goes once they leave it (`blur`).
      const reading = this.scrollable && body.matches(':focus')
      this.scrollable = reading || code.offsetHeight > body.clientHeight + 1 || code.offsetWidth > body.clientWidth + 1
    })
  }

  private handleSlotChange(event: Event) {
    // The slot that listens: one forwarded into it fires on itself, under a name of its own.
    const slot = event.currentTarget as HTMLSlotElement
    if (slot.name === 'title') this.slotPresence.handleSlotChange(event)
    else this.updateCode(slot.assignedNodes({ flatten: true }))
  }

  private defaultLightDomNodes(): Node[] {
    return [...this.childNodes].filter((node) => node.nodeType !== Node.ELEMENT_NODE || ((node as Element).getAttribute('slot') ?? '') === '')
  }

  private updateCode(nodes: Node[]) {
    // With <pre> / <template> children, the whitespace text nodes around them are formatting, not code.
    const elements = nodes.filter((node): node is Element => node.nodeType === Node.ELEMENT_NODE)
    const parts = (elements.length ? elements : nodes).map((node) => (node instanceof HTMLTemplateElement ? node.innerHTML : (node.textContent ?? '')))
    this.slotCode = dedent(parts.join(''))
  }

  /** Copies the displayed code to the clipboard. */
  async copy(): Promise<void> {
    const code = this.source
    await navigator.clipboard.writeText(code)
    this.copied = true
    clearTimeout(this.copiedTimer)
    this.copiedTimer = setTimeout(() => (this.copied = false), 2000)
    this.dispatchEvent(new CustomEvent('code-copy', { detail: { code }, bubbles: true, composed: true }))
  }

  /**
   * Scrolls the code, not the page, until `line` is in the middle of a viewer capped by `--c2-code-viewer--max-height`,
   * or the lines from `line` to `lastLine`; when they are taller than the viewer, the first is at the top. Lines are
   * counted as in `highlight-lines`: from 1, whatever `start-line` says. Resolves once new code or an attribute set
   * just before is drawn and the scroll has started; it is smooth when `scroll-behavior` on `::part(body)` is.
   */
  async scrollToLine(line: number, lastLine: number = line): Promise<void> {
    await this.updateComplete
    const body = this.renderRoot.querySelector<HTMLElement>('.c2-code-viewer-body')
    const lines = body?.querySelectorAll('.line')
    if (!body || !lines?.length) return
    const at = (number: number) => lines[Math.min(Math.max(Math.trunc(number) || 1, 1), lines.length) - 1].getBoundingClientRect()
    const first = at(line)
    const last = at(Math.max(line, lastLine))
    const space = Math.max(0, body.clientHeight - (last.bottom - first.top)) / 2
    body.scrollTo({ top: body.scrollTop + first.top - body.getBoundingClientRect().top - space, left: 0 })
  }

  private renderCopyButton() {
    return html`
      <button
        part="copy-button"
        class=${classMap({ 'c2-code-viewer-copy': true, 'is-copied': this.copied })}
        type="button"
        aria-label=${this.msg.t(this.copied ? 'copied' : 'copy')}
        @click=${this.copy}
      >
        ${
          this.copied
            ? html`<slot name="copied-icon"
                ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12"></polyline></svg
              ></slot>`
            : html`<slot name="copy-icon"
                ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg
              ></slot>`
        }
      </button>
    `
  }

  private renderCode() {
    if (this.highlighted !== undefined) return unsafeHTML(this.highlighted.html)
    // Plain fallback: same structure as shiki's output so nothing moves when the highlight arrives.
    return this.inline
      ? html`${this.source}`
      : html`<pre
          class="shiki plain ${this.lineNumbers ? 'has-line-numbers' : ''}"
        ><code style=${this.lineNumbers ? `counter-reset: line ${this.startLine - 1}` : nothing}>${this.source.split('\n').map((line, i, all) => html`<span class="line">${line}</span>${i < all.length - 1 ? '\n' : ''}`)}</code></pre>`
  }

  override render() {
    const source = html`<slot hidden @slotchange=${this.handleSlotChange}></slot>`
    if (this.inline) {
      return html`${source}<code
          class="c2-code-viewer-inline ${this.darkTheme ? 'dual' : ''}"
          style=${this.highlighted?.style || nothing}
          data-language=${normalizeLang(this.language)}
          >${this.renderCode()}</code
        >`
    }
    const terminal = this.variant === 'terminal'
    const showCopy = this.copyable || terminal
    const hasTitle = this.slotPresence.has('title')
    return html`
      ${source}
      <div
        class=${classMap({ 'c2-code-viewer': true, 'has-title': hasTitle || terminal, 'is-terminal': terminal })}
        style=${this.highlighted?.style || nothing}
      >
        <div part="header" class="c2-code-viewer-header" ?hidden=${!hasTitle && !terminal}>
          ${
            terminal
              ? html`<span class="terminal-dots" part="terminal-dots" aria-hidden="true"
                  ><i class="close"></i><i class="minimize"></i><i class="maximize"></i
                ></span>`
              : nothing
          }
          <slot id="title" part="title" name="title" @slotchange=${this.handleSlotChange}></slot>
          ${terminal && !hasTitle ? html`<span class="terminal-language">${normalizeLang(this.language)}</span>` : nothing}
          ${showCopy ? this.renderCopyButton() : nothing}
        </div>
        <div
          part="body"
          class="c2-code-viewer-body"
          tabindex=${this.scrollable ? 0 : nothing}
          role=${this.scrollable ? 'group' : nothing}
          aria-label=${this.scrollable && !hasTitle ? this.msg.t('code') : nothing}
          aria-labelledby=${this.scrollable && hasTitle ? 'title' : nothing}
          @blur=${this.scheduleMeasure}
        >
          ${this.renderCode()} ${showCopy && !hasTitle && !terminal ? this.renderCopyButton() : nothing}
        </div>
      </div>
    `
  }
}

/** Removes leading/trailing blank lines and the indentation shared by every non-empty line. */
export function dedent(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  while (lines.length && lines[0].trim() === '') lines.shift()
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop()
  const indent = Math.min(...lines.filter((l) => l.trim() !== '').map((l) => l.match(/^[ \t]*/)![0].length))
  return lines.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join('\n')
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-code-viewer': CodeViewer
  }
}
