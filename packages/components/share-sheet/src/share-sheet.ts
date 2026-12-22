import { redispatchEvent } from '@c2n/core/dom-helper.js'
import { LitElement, html, nothing, unsafeCSS } from 'lit'
import { state } from 'lit/decorators.js'
import { property, arrayPropertyConverter } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import '@c2n/sheet'
import '@c2n/copy-button'
import '@c2n/qr-code'
import { shareSheetMessages } from './messages'
import styles from './share-sheet.scss?inline'

export { shareSheetMessages } from './messages'

/** The share targets the sheet knows. */
export type ShareTarget = 'copy' | 'email' | 'sms' | 'x' | 'linkedin' | 'facebook' | 'whatsapp' | 'telegram' | 'reddit' | 'native'

/** Events fired by {@link ShareSheet}, keyed for `addEventListener`. */
export interface ShareSheetEventMap {
  toggle: ToggleEvent
  share: CustomEvent<{ target: ShareTarget; url: string }>
  open: Event
  close: Event
}

export interface ShareSheet {
  addEventListener: TypedAddEventListener<ShareSheet, ShareSheetEventMap>
  removeEventListener: TypedRemoveEventListener<ShareSheet, ShareSheetEventMap>
}

interface TargetSpec {
  /** The network's name, a proper noun; the built-in ones that are not networks name themselves through messages. */
  name?: string
  /** What the round tile shows: the network's initial, or a glyph. */
  mark: string
  /** The share address, from the encoded url, text and heading. */
  href: (url: string, text: string, heading: string) => string
  /** Opens in the same tab (mail and text messages hand over to an app). */
  sameTab?: boolean
}

const enc = encodeURIComponent
const join = (...parts: string[]) => parts.filter(Boolean).join(' ')

const TARGETS: Record<Exclude<ShareTarget, 'copy' | 'native'>, TargetSpec> = {
  email: { mark: 'mail', sameTab: true, href: (url, text, heading) => `mailto:?subject=${enc(heading)}&body=${enc(join(text, url))}` },
  sms: { mark: 'chat', sameTab: true, href: (url, text) => `sms:?&body=${enc(join(text, url))}` },
  x: { name: 'X', mark: 'X', href: (url, text) => `https://x.com/intent/post?url=${enc(url)}${text ? `&text=${enc(text)}` : ''}` },
  linkedin: { name: 'LinkedIn', mark: 'in', href: (url) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
  facebook: { name: 'Facebook', mark: 'f', href: (url) => `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
  whatsapp: { name: 'WhatsApp', mark: 'W', href: (url, text) => `https://wa.me/?text=${enc(join(text, url))}` },
  telegram: { name: 'Telegram', mark: 'T', href: (url, text) => `https://t.me/share/url?url=${enc(url)}${text ? `&text=${enc(text)}` : ''}` },
  reddit: {
    name: 'Reddit',
    mark: 'r',
    href: (url, _text, heading) => `https://www.reddit.com/submit?url=${enc(url)}${heading ? `&title=${enc(heading)}` : ''}`,
  },
}

const DEFAULT_TARGETS = ['email', 'x', 'linkedin', 'facebook', 'whatsapp']

/** The url, made absolute, when it is an http(s) address; `''` for anything else, which no target is offered. */
function safeUrl(value: string): string {
  if (!value) return ''
  try {
    // On the server there is no document: an absolute link reads the same there and in the browser.
    const url = new URL(value, typeof document === 'undefined' ? undefined : document.baseURI)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

const glyphs = {
  mail: html`<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m4 7 8 6 8-6" />
  </svg>`,
  chat: html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12Z" /></svg>`,
  more: html`<svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="6" cy="12" r="1.5" />
    <circle cx="12" cy="12" r="1.5" />
    <circle cx="18" cy="12" r="1.5" />
  </svg>`,
}

/**
 * Share a link anywhere, like the share dialogs of Notion, Figma and YouTube: the link with a copy button, a row of
 * targets (email, X, LinkedIn, Facebook, WhatsApp, …), the device's own share sheet where there is one, and an
 * optional QR code. It opens as a `c2-sheet`, from the bottom by default (`side`).
 *
 * `url` is what is shared, `heading` names it ("Share “Trip to Lisbon”") and `text` goes with it where the target
 * takes text. `targets` picks the targets, `;`-separated, from `email`, `sms`, `x`, `linkedin`, `facebook`,
 * `whatsapp`, `telegram` and `reddit`; copying the link is always there. `qr` adds a QR code of the link. Only an
 * http(s) link is offered: anything else leaves the sheet empty, with nothing to share or copy.
 *
 * `share()` is what a Share button calls: it opens the device's share sheet (`navigator.share`) where there is one,
 * and this sheet otherwise. Every target fires a cancelable `share` with `{ target, url }` before it opens (in a new
 * tab, without a referrer); cancel it to handle that target yourself.
 *
 * The targets show the network's initial on a neutral tile: no trademarked logo is drawn. An app with licensed artwork
 * puts it in the target's slot (`<img slot="icon-linkedin" …>`).
 *
 * @tag c2-share-sheet
 *
 * @slot icon-email - Artwork for the Email target, in place of its tile.
 * @slot icon-sms - Artwork for the SMS target, in place of its tile.
 * @slot icon-x - Artwork for the X target, in place of its tile.
 * @slot icon-facebook - Artwork for the Facebook target, in place of its tile.
 * @slot icon-linkedin - Artwork for the LinkedIn target, in place of its tile.
 * @slot icon-whatsapp - Artwork for the WhatsApp target, in place of its tile.
 * @slot icon-telegram - Artwork for the Telegram target, in place of its tile.
 * @slot icon-reddit - Artwork for the Reddit target, in place of its tile.
 * @slot icon-native - Artwork for the "More" (the device share sheet) target, in place of its tile.
 *
 * @event {ToggleEvent} toggle - Fired after opening or closing. `newState` is `open` or `closed`.
 * @event {CustomEvent<{ target: 'copy' | 'email' | 'sms' | 'x' | 'linkedin' | 'facebook' | 'whatsapp' | 'telegram' | 'reddit' | 'native'; url: string }>} share - Cancelable. Fired before a target opens, and after the link is copied (target `copy`).
 * @event {Event} open - Fired after the sheet has opened.
 * @event {Event} close - Fired after the sheet has closed.
 *
 * @csspart close-button - The sheet's close button. Hide it with `::part(close-button) { display: none }`; Escape, the backdrop and a swipe still close the sheet.
 * @csspart handle - The grab handle of a top or bottom sheet. Hide it with `::part(handle) { display: none }`; the header still drags.
 * @csspart link-row - The row holding the link field and the copy button. Hide both with `::part(link-row) { display: none }`.
 * @csspart link - The read-only link field.
 * @csspart copy-button - The `c2-copy-button` beside the link field. Hide it with `::part(copy-button) { display: none }`; the link field takes its room.
 * @csspart targets - The row of targets.
 * @csspart target - The link (or button) of one share target.
 * @csspart tile - A target's round tile.
 * @csspart qr - The QR code.
 *
 * @cssproperty {pixel} [--c2-share-sheet--gap=20px] - Space between the link, the targets and the QR code.
 * @cssproperty {color} [--c2-share-sheet__link--background=#f4f4f5]
 * @cssproperty {color} [--c2-share-sheet__link--color=#3f3f46]
 * @cssproperty {border-radius} [--c2-share-sheet__link--border-radius=8px]
 * @cssproperty {pixel} [--c2-share-sheet__tile--size=48px] - Width and height of the tile.
 * @cssproperty {color} [--c2-share-sheet__tile--background=#f4f4f5]
 * @cssproperty {color} [--c2-share-sheet__tile--color=#18181b]
 * @cssproperty {color} [--c2-share-sheet__tile__hover--background=#e4e4e7]
 * @cssproperty {font-size} [--c2-share-sheet__label--font-size=12px]
 * @cssproperty {color} [--c2-share-sheet__label--color=#52525b]
 * @cssproperty {pixel} [--c2-share-sheet__qr--size=160px] - Width and height of the QR code.
 * @cssproperty {outline} [--c2-share-sheet__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 */
@customElement('c2-share-sheet')
export class ShareSheet extends LitElement {
  static override styles = unsafeCSS(styles)

  /** What is shared. Only an http(s) link is offered to the targets. */
  @property() url = ''

  /** The name of what is shared, for the heading and the targets that take a title. */
  @property() heading = ''

  /** Text that goes with the link, where the target takes text (a post, a message, an email body). */
  @property() text = ''

  /** The targets, `;`-separated: `email`, `sms`, `x`, `linkedin`, `facebook`, `whatsapp`, `telegram`, `reddit`. */
  @property({ converter: arrayPropertyConverter }) targets: string[] = DEFAULT_TARGETS

  /** Shows a QR code of the link. */
  @property({ type: Boolean }) qr = false

  /** Whether the sheet is open. */
  @property({ type: Boolean, reflect: true }) open = false

  /** The edge the sheet comes from, as `c2-sheet`'s `side`. */
  @property() side: 'top' | 'right' | 'bottom' | 'left' = 'bottom'

  /** "More" shows once the element runs in the browser: a server render cannot know about `navigator.share`, and the first render in the browser must match it. */
  @state() private canShareNatively = false

  private readonly msg = new LocalizeController(this, shareSheetMessages)
  /** Read each time: a polyfill may add `navigator.share` after this element upgraded. */
  private get nativeShare(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  }

  protected override firstUpdated(): void {
    this.canShareNatively = this.nativeShare
  }

  /** Opens the sheet. */
  show(): void {
    this.open = true
  }

  /** Closes the sheet. */
  close(): void {
    this.open = false
  }

  /** Toggles visibility, or forces the requested open state. */
  toggle(force?: boolean): void {
    if (force === this.open) return
    if (this.open) this.close()
    else this.show()
  }

  /** Opens the device's share sheet where there is one, and this sheet otherwise. What a Share button calls. */
  async share(): Promise<void> {
    const url = safeUrl(this.url)
    if (this.nativeShare && url) {
      if (!this.fire('native', url)) return
      try {
        await navigator.share({ title: this.heading || undefined, text: this.text || undefined, url })
        return
      } catch (error) {
        // The user dismissed the device's sheet: nothing more to do.
        if ((error as DOMException)?.name === 'AbortError') return
      }
    }
    this.show()
  }

  private fire(target: ShareTarget, url: string): boolean {
    return this.dispatchEvent(new CustomEvent('share', { detail: { target, url }, bubbles: true, composed: true, cancelable: true }))
  }

  private handleTarget(event: MouseEvent, target: ShareTarget, url: string): void {
    if (!this.fire(target, url)) event.preventDefault()
  }

  private async handleNative(url: string): Promise<void> {
    if (!this.fire('native', url)) return
    try {
      await navigator.share({ title: this.heading || undefined, text: this.text || undefined, url })
    } catch {
      // Dismissed or refused: the sheet stays open with the other targets.
    }
  }

  /** The inner sheet opened or closed (by `open`, Escape, the backdrop or its × button): its own event stays inside, this one goes out once it is done. */
  private handleSheetToggle(event: Event): void {
    event.stopPropagation()
    if (event.target !== event.currentTarget) return
    this.open = event.type === 'open'
    this.dispatchEvent(new Event(event.type, { bubbles: true, composed: true }))
  }

  private renderTile(target: string, content: unknown) {
    return html`<span class="tile" part="tile"><slot name="icon-${target}">${content}</slot></span>`
  }

  private renderTargets(url: string) {
    const names = Array.isArray(this.targets) ? this.targets : DEFAULT_TARGETS
    const known = names.filter((name, at) => name in TARGETS && names.indexOf(name) === at) as (keyof typeof TARGETS)[]
    return html`<ul class="targets" part="targets" aria-label=${this.msg.t('targets')}>
      ${known.map((name) => {
        const spec = TARGETS[name]
        const visible = spec.name ?? this.msg.t(name === 'email' ? 'email' : 'sms')
        const label = spec.name ? this.msg.t('shareOn', spec.name) : this.msg.t(name === 'email' ? 'shareByEmail' : 'shareBySms')
        const mark = spec.mark in glyphs ? glyphs[spec.mark as keyof typeof glyphs] : html`<span class="initial">${spec.mark}</span>`
        return html`<li>
          <a
            class="target"
            part="target"
            href=${spec.href(url, this.text, this.heading)}
            target=${spec.sameTab ? nothing : '_blank'}
            rel="noopener noreferrer"
            aria-label=${label}
            @click=${(event: MouseEvent) => this.handleTarget(event, name, url)}
          >
            ${this.renderTile(name, mark)}
            <span class="label" aria-hidden="true">${visible}</span>
          </a>
        </li>`
      })}
      ${
        this.canShareNatively && this.nativeShare
          ? html`<li>
              <button class="target" part="target" type="button" aria-label=${this.msg.t('moreOptions')} @click=${() => this.handleNative(url)}>
                ${this.renderTile('native', glyphs.more)}
                <span class="label" aria-hidden="true">${this.msg.t('more')}</span>
              </button>
            </li>`
          : nothing
      }
    </ul>`
  }

  override render() {
    const url = safeUrl(this.url)
    // A link that is not http(s) is not offered at all, not even to copy.
    const shown = url
    return html`<c2-sheet
      .open=${this.open}
      side=${this.side}
      swipe-close
      exportparts="close: close-button, handle"
      @close=${this.handleSheetToggle}
      @toggle=${(event: ToggleEvent) => redispatchEvent(this, event)}
      @open=${this.handleSheetToggle}
    >
      <span slot="title">${this.msg.t('heading', this.heading)}</span>
      <div class="body">
        <div class="link-row" part="link-row">
          <input
            class="link"
            part="link"
            type="text"
            readonly
            aria-label=${this.msg.t('link')}
            .value=${shown}
            @focus=${(event: FocusEvent) => (event.target as HTMLInputElement).select()}
          />
          <c2-copy-button
            part="copy-button"
            .value=${shown}
            reveal="always"
            label=${this.msg.t('copy')}
            copied-label=${this.msg.t('copied')}
            @copied=${(event: Event) => {
              event.stopPropagation()
              this.fire('copy', shown)
            }}
          ></c2-copy-button>
        </div>
        ${url ? this.renderTargets(url) : nothing}
        ${this.qr && url ? html`<c2-qr-code class="qr" part="qr" size="0" .value=${url} aria-label=${this.msg.t('qr', url)}></c2-qr-code>` : nothing}
      </div>
    </c2-sheet>`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-share-sheet': ShareSheet
  }
}
