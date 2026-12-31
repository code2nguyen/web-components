import { html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { DEFAULT_FLUSH_DURATION, DEFAULT_MAX_LAG, StreamRevealController, parseCssTime, type RevealMode } from '@c2n/core/stream-reveal.js'
import type { Token, Tokens } from 'marked'
import { PENDING_INFO, PENDING_MATH, heal } from './heal'
import { lexBlocks, type LexOptions, type LexResult } from './lex'
import { Markdown, type MarkdownEventMap } from './markdown'
import { renderPlainCode } from './render'
import styles from './streaming-markdown.scss?inline'

export type { RevealMode } from '@c2n/core/stream-reveal.js'

/** Events fired by {@link StreamingMarkdown}, keyed for `addEventListener`. */
export interface StreamingMarkdownEventMap extends MarkdownEventMap {
  'reveal-end': Event
}

export interface StreamingMarkdown {
  addEventListener: TypedAddEventListener<StreamingMarkdown, StreamingMarkdownEventMap>
  removeEventListener: TypedRemoveEventListener<StreamingMarkdown, StreamingMarkdownEventMap>
}

const caret = html`<span class="caret" part="caret" aria-hidden="true"></span>`

/**
 * A `c2-markdown` for text that arrives in pieces, such as the answer of a model. Set `streaming`, add each chunk with
 * `appendText(chunk)` or by setting `value`, and unset `streaming` at the end. Everything else is `c2-markdown`: the
 * same safe rendering, attributes, events and variables.
 *
 * The text is revealed at a steady pace by the same controller as `c2-streaming-text`, and only the block still growing
 * is rendered again: finished blocks keep their DOM, so a selection survives. The unfinished end is healed: `**bold`
 * renders bold, a half-typed link shows its label, an unfinished image or diagram is held back, and an open code
 * fence shows as plain code until it closes. `reveal-end` fires once the stream has ended and the display caught up.
 *
 * ```html
 * <c2-streaming-markdown streaming image-policy="click"></c2-streaming-markdown>
 * ```
 *
 * @tag c2-streaming-markdown
 *
 * @csspart caret - Caret at the end of the text while it streams. Draws `--c2-markdown__caret--content`.
 *
 * `:state(streaming)` matches while more text is coming, or while the display catches up with it.
 *
 * @event {Event} reveal-end - Fired once per stream, when `streaming` is false and the display has caught up with the received text.
 *
 * @cssproperty {content} [--c2-markdown__caret--content='▍'] - Caret glyph. `none` hides the caret.
 * @cssproperty {color} [--c2-markdown__caret--color=rgb(2, 101, 220)]
 * @cssproperty {pixel} [--c2-markdown__caret--margin-left=1px]
 * @cssproperty {time} [--c2-markdown__caret--blink-duration=1s] - `0s` keeps the caret solid.
 * @cssproperty {time} [--c2-markdown__block--enter-duration=150ms] - Fade-in of each new block while streaming. `0s` turns it off.
 * @cssproperty {time} [--c2-markdown__reveal--max-lag=600ms] - Longest the display may trail the received text while streaming.
 * @cssproperty {time} [--c2-markdown__reveal--flush-duration=300ms] - Time to release the rest once `streaming` turns false.
 */
@customElement('c2-streaming-markdown')
export class StreamingMarkdown extends Markdown {
  static override styles = [Markdown.styles, unsafeCSS(styles)]

  /** More text is coming: heals the unfinished tail, shows the caret and marks the element busy. False flushes and renders the final text. */
  @property({ type: Boolean }) streaming = false

  /** `smooth` paces streamed text; `instant` shows each chunk as it arrives. Reduced motion always behaves as `instant`. */
  @property() reveal: RevealMode = 'smooth'

  private readonly internals = this.attachInternals()
  private readonly controller = new StreamRevealController(this, {
    onRevealEnd: () => this.dispatchEvent(new Event('reveal-end', { bubbles: true, composed: true })),
  })
  private reducedMotion: MediaQueryList | null = null

  /** Adds a chunk to the stream. One with no text, such as the last part of a model's answer, adds nothing. */
  appendText(chunk: string | null | undefined): void {
    if (chunk) this.value += chunk
  }

  override connectedCallback(): void {
    super.connectedCallback()
    if (isServer) return
    this.reducedMotion ??= window.matchMedia('(prefers-reduced-motion: reduce)')
    this.reducedMotion.addEventListener('change', this.handleMotionChange)
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.reducedMotion?.removeEventListener('change', this.handleMotionChange)
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    this.controller.smooth = this.reveal !== 'instant' && !this.reducedMotion?.matches
    if (changed.has('streaming')) {
      if (this.streaming) {
        this.readTimings()
        this.controller.start()
      } else if (changed.get('streaming') !== undefined) this.controller.end()
    }
  }

  protected override firstUpdated(): void {
    super.firstUpdated()
    this.readTimings()
  }

  protected override updated(): void {
    super.updated()
    this.internals.ariaBusy = this.busy ? 'true' : null
    // New blocks fade in under this state; it is public.
    if (this.busy) this.internals.states.add('streaming')
    else this.internals.states.delete('streaming')
  }

  /** More text is coming, or the display still trails what came. */
  private get busy(): boolean {
    return this.streaming || this.controller.pending
  }

  protected override replaceSource(text: string): void {
    // A source that extends the current one goes on with the stream.
    this.controller.set(text)
    super.replaceSource(text)
  }

  protected override get visibleSource(): string {
    return this.controller.text.slice(0, this.controller.revealed)
  }

  protected override get ending(): unknown {
    return this.busy ? caret : nothing
  }

  /**
   * While text is coming the last block may be unfinished: it is read again from its healed source, with the
   * document's reference definitions, so that `**bold`, an open fence or a half-typed link render sensibly.
   */
  protected override lex(source: string, options: LexOptions): LexResult {
    const result = super.lex(source, options)
    const tail = result.blocks[result.blocks.length - 1]
    if (!this.busy || !tail) return result
    const healed = heal(tail.raw)
    if (healed === tail.raw.trimEnd()) return result
    return { blocks: [...result.blocks.slice(0, -1), ...lexBlocks(healed, options, result.links).blocks], links: result.links }
  }

  protected override drawBlock(token: Token, ending: unknown, className: string): unknown {
    // An open fence or formula is plain code: never highlighted, drawn or typeset before it closes.
    if (token.type !== 'code') return undefined
    const { lang, text } = token as Tokens.Code
    const words = (lang ?? '').split(/\s+/)
    if (words.includes(PENDING_INFO)) return renderPlainCode(text, ending, `code-block--pending ${className}`)
    return words[0] === PENDING_MATH ? renderPlainCode(text, ending, className) : undefined
  }

  private readonly handleMotionChange = () => this.requestUpdate()

  private readTimings(): void {
    const body = this.renderRoot?.querySelector<HTMLElement>('.body')
    if (!body) return
    const computed = getComputedStyle(body)
    this.controller.maxLag = parseCssTime(computed.getPropertyValue('--_max-lag'), DEFAULT_MAX_LAG)
    this.controller.flushDuration = parseCssTime(computed.getPropertyValue('--_flush-duration'), DEFAULT_FLUSH_DURATION)
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-streaming-markdown': StreamingMarkdown
  }
}
