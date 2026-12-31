import { html, nothing } from 'lit'
import { LocalizeController } from '@c2n/core/localize.js'
import '@c2n/overlay'
import '@c2n/button'
import '@c2n/button-group'
import '@c2n/checkbox'
import '@c2n/copy-button'
import '@c2n/icon-button'
import '@c2n/slider'
import type { NewPasswordField, PasswordStrength } from './new-password-field.js'
import { newPasswordFieldMessages } from './new-password-messages.js'
import {
  acceptsFor,
  CHARACTER_CLASSES,
  fit,
  internals,
  prepare,
  resolveSettings,
  suggest,
  type CharacterClass,
  type Generator,
  type GeneratorSettings,
} from './password-generator.js'
import styles from './generator-panel.scss?inline'

/** One sheet for every field: a constructed sheet is made to be shared between shadow roots. */
let sheet: CSSStyleSheet | undefined

/** At the generator's own ceiling the field sets no `maxlength`, and the length slider stops at 64. */
const MAX_SLIDER = 256

const SEPARATORS = ['-', '.', '_']

const MESSAGE_OF: Record<CharacterClass, 'lowercase' | 'uppercase' | 'numbers' | 'symbols'> = {
  lowercase: 'lowercase',
  uppercase: 'uppercase',
  numbers: 'numbers',
  symbols: 'symbols',
}

const refreshIcon = html`<svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"></path>
  <path d="M21 3v5h-5"></path>
</svg>`

/**
 * The generator popover of `generator`: a suggestion with its strength, password or passphrase options, and Use
 * password. This module, the word list and the components it composes load the first time the generator opens.
 */
export function createGeneratorPanel(field: NewPasswordField) {
  const internal = internals(field)
  const accepts = acceptsFor(field)
  const msg = new LocalizeController(field, newPasswordFieldMessages)
  const root = field.renderRoot as ShadowRoot
  if (!sheet) {
    sheet = new CSSStyleSheet()
    sheet.replaceSync(styles)
  }
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]

  let settings: GeneratorSettings | undefined
  /** The separators offered: the built-in ones, and the one `generator-options` starts from. */
  let separators = SEPARATORS
  let generator: Generator | undefined
  let suggestion = ''
  /** The suggestion's strength, scored once per draw: the app's `scorer` may be expensive. */
  let score: PasswordStrength = 0
  /** Counts the draws, so a slow word-list load never overwrites a newer suggestion. */
  let draw = 0
  let open = false
  let wasOpen = false
  /** Use password closed the popover: focus goes to the field rather than back to the generate button. */
  let focusAfterUse = false

  const toggle = (next: boolean) => {
    const overlay = root.querySelector('c2-overlay')
    // Taken out of the page while open, the popover closed without a toggle event: show it again.
    if (open === next && next && overlay && !overlay.matches(':popover-open')) overlay.showPopover()
    if (open === next) return
    open = next
    field.requestUpdate()
  }

  const regenerate = async (changes?: Partial<GeneratorSettings>) => {
    if (!settings) {
      settings = resolveSettings(field.generatorOptions, field)
      separators = SEPARATORS.includes(settings.separator) ? SEPARATORS : [...SEPARATORS, settings.separator]
    }
    const current = (settings = fit({ ...settings, ...changes }))
    const ticket = ++draw
    field.requestUpdate()
    try {
      const next = await prepare(current)
      if (ticket !== draw) return
      generator = next
      suggestion = suggest(next, accepts)
      score = suggestion ? internal.strengthOf(suggestion) : 0
    } catch (error) {
      // The word list could not be loaded (offline, a stale deploy): the next change tries again.
      if (ticket === draw) console.warn('[c2-new-password-field] the passphrase word list could not be loaded', error)
    }
    field.requestUpdate()
  }

  /** Whether focus was in the popover as it started to close: the browser may have moved it by the time it closed. */
  let hadFocus = false
  const handleBeforeToggle = (event: ToggleEvent) => {
    if (event.newState === 'closed') hadFocus = !!root.activeElement && !!root.querySelector('.generator')?.contains(root.activeElement)
  }
  /** Focus is still in the closed popover, or nowhere: not on something the user pressed outside it. */
  const focusLost = () => {
    const outer = (field.getRootNode() as Document | ShadowRoot).activeElement
    const inner = root.activeElement
    return !outer || outer === document.body || (outer === field && (!inner || !!root.querySelector('.generator')?.contains(inner)))
  }
  const handleToggle = (event: ToggleEvent) => {
    const opened = event.newState === 'open'
    if (opened) void field.updateComplete.then(() => root.querySelector<HTMLElement>('.generator-use')?.focus())
    else if (focusAfterUse) internal.input?.focus()
    // Escape, or a close by code: focus goes back to the generate button, unless the user pressed something outside.
    else if (hadFocus && focusLost()) root.querySelector<HTMLElement>('.generate')?.focus()
    focusAfterUse = hadFocus = false
    toggle(opened)
  }

  /** Puts the suggestion in the field as typing it would: `input`, then `change`, as the value is committed. */
  const use = () => {
    if (!suggestion) return
    internal.dirty = true
    field.value = suggestion
    focusAfterUse = true
    toggle(false)
    field.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }

  /**
   * The popover's own controls fire `input` and `change` (and the copy button `copied`, with the password) that must
   * not reach the page as the field's: the field's value has not changed. Buttons the app slots in keep theirs.
   */
  const keepInside = (event: Event) => {
    if (!field.contains(event.target as Node)) event.stopPropagation()
  }

  const renderStrength = () => {
    const label = suggestion ? internal.strengthLabel(score) : ''
    const level = ['', 'weak', 'fair', 'good', 'strong'][score]
    return html`<div class="meter-row generator-strength">
      <div
        class="meter ${level}"
        role="meter"
        aria-label=${msg.t('strength')}
        aria-valuemin="0"
        aria-valuemax="4"
        aria-valuenow=${score}
        aria-valuetext=${label || nothing}
      >
        ${[1, 2, 3, 4].map((segment) => html`<span class="segment ${segment <= score ? 'filled' : ''}"></span>`)}
      </div>
      <span class="meter-label">${label}${generator ? html` · ${msg.t('entropy', generator.bits)}` : nothing}</span>
    </div>`
  }

  const renderPasswordOptions = (current: GeneratorSettings) => {
    const enabled = CHARACTER_CLASSES.filter((name) => current[name])
    return html`<div class="generator-option">
        <span class="generator-label">${msg.t('length')}</span>
        <c2-slider
          aria-label=${msg.t('length')}
          min=${current.minLength}
          max=${current.maxLength >= MAX_SLIDER ? Math.max(64, current.length) : current.maxLength}
          .value=${current.length}
          @input=${(event: Event) => regenerate({ length: Number((event.target as HTMLElement & { value: number }).value) })}
        ></c2-slider>
        <span class="generator-value" aria-hidden="true">${current.length}</span>
      </div>
      <div class="generator-classes">
        ${CHARACTER_CLASSES.map(
          (name) =>
            html`<c2-checkbox
              data-class=${name}
              ?checked=${current[name]}
              ?disabled=${current.locked.includes(name) || (current[name] && enabled.length === 1)}
              @change=${(event: Event) => regenerate({ [name]: (event.target as HTMLInputElement).checked })}
              >${msg.t(MESSAGE_OF[name])}</c2-checkbox
            >`,
        )}
      </div>`
  }

  const renderPassphraseOptions = (current: GeneratorSettings) => {
    return html`<div class="generator-option">
        <span class="generator-label">${msg.t('words')}</span>
        <c2-slider
          aria-label=${msg.t('words')}
          min=${current.minWords}
          max=${Math.min(current.maxWords, Math.max(10, current.words))}
          .value=${current.words}
          @input=${(event: Event) => regenerate({ words: Number((event.target as HTMLElement & { value: number }).value) })}
        ></c2-slider>
        <span class="generator-value" aria-hidden="true">${current.words}</span>
      </div>
      <div class="generator-option">
        <span class="generator-label">${msg.t('separator')}</span>
        <c2-button-group
          class="generator-separators"
          appearance="segmented"
          selection="single"
          aria-label=${msg.t('separator')}
          .value=${String(separators.indexOf(current.separator))}
          @change=${(event: CustomEvent<{ value: string }>) => {
            const picked = separators[Number(event.detail.value)]
            if (picked !== undefined) void regenerate({ separator: picked })
          }}
        >
          ${separators.map((value, index) => html`<c2-button value=${index}>${value === ' ' ? '␣' : value}</c2-button>`)}
        </c2-button-group>
      </div>
      <div class="generator-classes">
        <c2-checkbox
          data-option="capitalize"
          ?checked=${current.capitalize}
          ?disabled=${current.locked.includes('capitalize')}
          @change=${(event: Event) => regenerate({ capitalize: (event.target as HTMLInputElement).checked })}
          >${msg.t('capitalize')}</c2-checkbox
        >
        <c2-checkbox
          data-option="include-number"
          ?checked=${current.includeNumber}
          ?disabled=${current.locked.includes('includeNumber')}
          @change=${(event: Event) => regenerate({ includeNumber: (event.target as HTMLInputElement).checked })}
          >${msg.t('includeNumber')}</c2-checkbox
        >
      </div>`
  }

  return {
    /** Whether the popover is open. Turning `generator` off or disabling the field closes it. */
    get open() {
      return open && field.generator && !internal.effectiveDisabled
    },
    toggle,
    render() {
      // Turning `generator` off or disabling the field closes the popover.
      if (open && (!field.generator || internal.effectiveDisabled)) open = false
      if (open && !wasOpen) {
        // Each opening starts from the field's options and draws a fresh suggestion.
        settings = undefined
        suggestion = ''
        generator = undefined
        void regenerate()
      }
      wasOpen = open
      const current = settings
      return html`<c2-overlay
        id="generator"
        placement="bottom-end"
        free-width
        .anchor=${root.querySelector<HTMLElement>('.field') ?? undefined}
        ?open=${open}
        @beforetoggle=${handleBeforeToggle}
        @toggle=${handleToggle}
      >
        <div
          class="generator"
          part="generator"
          role="dialog"
          aria-label=${msg.t('generate')}
          @input=${keepInside}
          @change=${keepInside}
          @copied=${keepInside}
          @copy-error=${keepInside}
        >
          <div class="generator-suggestion">
            <span class="generator-label">${msg.t('suggestion')}</span>
            <div class="generator-preview">
              <span class="generator-text">${suggestion || (generator ? msg.t('noSuggestion') : nothing)}</span>
              <c2-icon-button class="generator-regenerate" part="generator-regenerate" aria-label=${msg.t('regenerate')} @click=${() => regenerate()}
                >${refreshIcon}</c2-icon-button
              >
              <c2-copy-button class="generator-copy" part="generator-copy" reveal="always" .value=${suggestion} label=${msg.t('copy')}></c2-copy-button>
            </div>
            ${renderStrength()}
          </div>
          ${
            current
              ? html`<c2-button-group
                    class="generator-kind"
                    appearance="segmented"
                    selection="single"
                    stretched
                    aria-label=${msg.t('kind')}
                    .value=${current.kind}
                    @change=${(event: CustomEvent<{ value: string }>) => {
                      void regenerate({ kind: event.detail.value === 'passphrase' ? 'passphrase' : 'password' })
                    }}
                  >
                    <c2-button value="password">${msg.t('password')}</c2-button>
                    <c2-button value="passphrase">${msg.t('passphrase')}</c2-button>
                  </c2-button-group>
                  ${current.kind === 'password' ? renderPasswordOptions(current) : renderPassphraseOptions(current)}`
              : nothing
          }
          <div class="generator-actions" part="generator-actions">
            <slot name="generator-actions"></slot>
            <c2-button class="generator-use" @click=${use}>${msg.t('use')}</c2-button>
          </div>
        </div>
      </c2-overlay>`
    },
  }
}

export type GeneratorPanel = ReturnType<typeof createGeneratorPanel>

/** `showGenerator()` of `c2-new-password-field`: creates the field's popover the first time, then opens it. */
export function showGenerator(field: NewPasswordField) {
  const internal = internals(field)
  if (!field.generator || internal.effectiveDisabled) return
  internal.generatorPanel ??= createGeneratorPanel(field)
  internal.generatorPanel.toggle(true)
}
