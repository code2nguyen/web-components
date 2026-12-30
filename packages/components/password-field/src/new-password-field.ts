import { html, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { arrayPropertyConverter, jsonPropertyConverter, property } from '@c2n/core/lit-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { PasswordField, type PasswordFieldEventMap } from './password-field.js'
import { newPasswordFieldMessages } from './new-password-messages.js'
import styles from './new-password-field.scss?inline'
import type { GeneratorPanel } from './generator-panel.js'

/** Strength of a password, from 0 (too weak, or empty) to 4 (strong). */
export type PasswordStrength = 0 | 1 | 2 | 3 | 4

/** Ids of the built-in requirements. */
export type PasswordRequirementId = 'length' | 'lowercase' | 'uppercase' | 'number' | 'symbol'

/**
 * One line of the requirements checklist. A built-in `id` with no `test` or `pattern` keeps the built-in check, so
 * `{ id: 'number', label: 'Eine Ziffer' }` only translates the label.
 */
export interface PasswordRequirement {
  /** A built-in id, or any id of your own. */
  id?: PasswordRequirementId | (string & {})
  /** Text of the checklist line. Required for a requirement of your own. */
  label?: string
  /** Met when the password matches. A string is compiled with the `u` flag. */
  pattern?: RegExp | string
  /** Met when it returns `true`. Wins over `pattern`. */
  test?: (value: string) => boolean
}

/** A requirement as checked against the current value. */
export interface PasswordRequirementState {
  id: string
  label: string
  met: boolean
}

/**
 * Options of the password generator (`generator`, `generate()`). Every field is optional; the field's `minlength`,
 * `maxlength` and built-in requirements bound and complete them (a `number` requirement keeps Numbers on).
 */
export interface PasswordGeneratorOptions {
  /** `password` (default): random characters. `passphrase`: random words joined by `separator`. */
  kind?: 'password' | 'passphrase'
  /** Characters of a password, 16 by default. */
  length?: number
  /** Character classes of a password, all on by default. */
  lowercase?: boolean
  uppercase?: boolean
  numbers?: boolean
  symbols?: boolean
  /** Words of a passphrase, 5 by default (3 to 20). */
  words?: number
  /** Between the words of a passphrase, `-` by default. */
  separator?: string
  /** Starts each word of a passphrase with a capital. */
  capitalize?: boolean
  /** Adds one digit to a random word of a passphrase. */
  includeNumber?: boolean
  /** Words a passphrase is drawn from, in place of the built-in list of 1,548 English words (about 10.6 bits each). */
  wordList?: readonly string[]
}

export interface NewPasswordFieldStrengthChangeDetail {
  /** The new strength, 0 to 4. */
  score: PasswordStrength
  /** The `strength-labels` entry for that score. */
  label: string
}

/** Events fired by {@link NewPasswordField}, keyed for `addEventListener`. */
export interface NewPasswordFieldEventMap extends PasswordFieldEventMap {
  'strength-change': CustomEvent<NewPasswordFieldStrengthChangeDetail>
}

export interface NewPasswordField {
  addEventListener: TypedAddEventListener<NewPasswordField, NewPasswordFieldEventMap>
  removeEventListener: TypedRemoveEventListener<NewPasswordField, NewPasswordFieldEventMap>
}

const DEFAULT_MIN_LENGTH = 8

/** The built-in requirements: the message naming each (translated with the field's other text) and its check. */
const BUILT_IN: Record<
  PasswordRequirementId,
  { message: 'minLength' | 'lowercaseLetter' | 'uppercaseLetter' | 'number' | 'symbol'; test: (value: string, minLength: number) => boolean }
> = {
  length: { message: 'minLength', test: (value, min) => [...value].length >= min },
  lowercase: { message: 'lowercaseLetter', test: (value) => /\p{Ll}/u.test(value) },
  uppercase: { message: 'uppercaseLetter', test: (value) => /\p{Lu}/u.test(value) },
  number: { message: 'number', test: (value) => /\p{N}/u.test(value) },
  symbol: { message: 'symbol', test: (value) => /[^\p{L}\p{N}\s]/u.test(value) },
}

const STRENGTH_MESSAGES = ['strength0', 'strength1', 'strength2', 'strength3', 'strength4'] as const

const COMMON = new Set([
  'password',
  'password1',
  'passw0rd',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'iloveyou',
  '11111111',
  'abc12345',
  'letmein1',
])

/**
 * The default strength estimate behind the meter: length and character variety (lowercase, uppercase, digits,
 * symbols), with common passwords and single repeated characters scored 0. It is a hint for the user, not a security
 * check; hand `scorer` a stronger estimator (zxcvbn, for instance) when the score matters.
 */
export function scorePassword(value: string): PasswordStrength {
  const length = [...value].length
  if (length === 0) return 0
  const lower = value.toLocaleLowerCase()
  if (COMMON.has(lower) || /^(.)\1*$/u.test(value)) return 0
  const variety = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}\s]/u].filter((pattern) => pattern.test(value)).length
  if ((length >= 12 && variety >= 4) || (length >= 16 && variety >= 3) || length >= 20) return 4
  if ((length >= 10 && variety >= 3) || (length >= 14 && variety >= 2)) return 3
  if (length >= 8 && variety >= 2) return 2
  if (length >= 8) return 1
  return 0
}

/** A requirement counts when it has a label of its own or is a built-in one; a custom one without a label is skipped. */
const counts = (requirement: PasswordRequirement, builtIn: unknown) => !!(requirement.label ?? builtIn)

/**
 * A `c2-password-field` for choosing a password, on a sign-up, reset or change-password form. `meter` adds a
 * four-segment strength meter under the field and `requirements` a checklist that ticks each rule as it is met: the
 * built-in `length` (at least `minlength`, 8 by default), `lowercase`, `uppercase`, `number` and `symbol`, separated by
 * semicolons, or from script any {@link PasswordRequirement} of your own. Every requirement is part of the field's
 * validity once something is typed (`requirements-message`).
 *
 * The strength comes from {@link scorePassword} unless `scorer` replaces it; while a requirement is unmet, it is capped
 * at 1 (weak).
 *
 * `generator` adds a generate button beside the toggle. It opens a popover with a suggested password, drawn from
 * `crypto.getRandomValues`, its strength and entropy, a copy button, and its options: a length and four character
 * classes, or a passphrase of random words with a separator. Use password puts it in the field and fires `input` and
 * `change`. The popover, its word list and the components it is made of load the first time it opens.
 * `generator-options` sets where it starts (a {@link PasswordGeneratorOptions} object); `minlength`, `maxlength` and
 * the built-in requirements bound it: a suggestion that misses them is drawn again. `generate()` draws one from script.
 *
 * Everything else is `c2-password-field`: the show/hide toggle, the Caps Lock warning, the form association, the states
 * and the variables. The host also has `:state(requirements-met)` and, while a value is typed, `:state(strength-0)` to
 * `:state(strength-4)`. `autocomplete` is `new-password` by default.
 *
 * ```html
 * <c2-new-password-field name="password" minlength="12" meter requirements="length;uppercase;number"></c2-new-password-field>
 * ```
 *
 * @tag c2-new-password-field
 *
 * @slot generate-icon - Replaces the wand of the generate button (`generator`).
 * @slot generator-actions - Buttons of your own in the generator popover, before Use password: save to a vault, for example.
 *
 * @csspart requirement-icon - The check or circle before each line of the requirement checklist. Hide it with `::part(requirement-icon) { display: none }`.
 * @csspart generate - The generate button at the end of the field (`generator`), beside the show/hide toggle and with its size and colours (`--c2-password-field__toggle--*`). It wraps the `generate-icon` slot: the built-in wand shows as the slot's fallback, and an assigned icon replaces it in the same button.
 * @csspart generator - The generator popover's surface: the suggestion, its strength, the options and the actions.
 * @csspart generator-regenerate - The button of the generator popover that draws another suggestion (a `c2-icon-button`). Hide it with `::part(generator-regenerate) { display: none }`.
 * @csspart generator-copy - The button of the generator popover that copies the suggestion (a `c2-copy-button`). Hide it with `::part(generator-copy) { display: none }`.
 * @csspart generator-actions - The row at the bottom of the generator popover. It wraps the `generator-actions` slot, whose assigned buttons sit before the built-in Use password button in the same row.
 *
 * @event {CustomEvent<NewPasswordFieldStrengthChangeDetail>} strength-change - The strength score changed while typing. Does not bubble.
 *
 * @cssproperty {pixel} [--c2-password-field__meter--height=4px]
 * @cssproperty {pixel} [--c2-password-field__meter--gap=4px] - Space between the four segments.
 * @cssproperty {border-radius} [--c2-password-field__meter--border-radius=999px]
 * @cssproperty {color} [--c2-password-field__meter--background=#e4e4e7] - Colour of an unfilled segment.
 * @cssproperty {color} [--c2-password-field__meter__weak--color=#dc2626] - Filled segments at strength 1.
 * @cssproperty {color} [--c2-password-field__meter__fair--color=#f59e0b] - Filled segments at strength 2.
 * @cssproperty {color} [--c2-password-field__meter__good--color=#65a30d] - Filled segments at strength 3.
 * @cssproperty {color} [--c2-password-field__meter__strong--color=#16a34a] - Filled segments at strength 4.
 * @cssproperty {color} [--c2-password-field__meter-label--color=#71717a]
 * @cssproperty {font-weight} [--c2-password-field__meter-label--font-weight=500]
 *
 * @cssproperty {pixel} [--c2-password-field__requirement--gap=6px] - Space between a requirement's mark and its text.
 * @cssproperty {pixel} [--c2-password-field__requirement--row-gap=2px] - Space between two requirements.
 * @cssproperty {color} [--c2-password-field__requirement--color=#71717a]
 * @cssproperty {color} [--c2-password-field__requirement__met--color=#18181b] - Text of a met requirement.
 * @cssproperty {color} [--c2-password-field__requirement-icon__met--color=#16a34a] - Tick of a met requirement.
 * @cssproperty {pixel} [--c2-password-field__requirement-icon--size=14px] - Width and height of the requirement icon.
 *
 * @cssproperty {pixel} [--c2-password-field__generator--width=340px] - Width of the generator popover (`generator`).
 * @cssproperty {padding} [--c2-password-field__generator--padding=12px]
 * @cssproperty {pixel} [--c2-password-field__generator--gap=12px] - Space between the suggestion, the options and the actions.
 * @cssproperty {color} [--c2-password-field__generator--background=#ffffff]
 * @cssproperty {color} [--c2-password-field__generator--color=#18181b]
 * @cssproperty {border} [--c2-password-field__generator--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-password-field__generator--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-password-field__generator--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {font-size} [--c2-password-field__generator--font-size=14px] - Text of the generator's options and actions.
 * @cssproperty {pixel} [--c2-password-field__generator--line-height=20px]
 * @cssproperty {color} [--c2-password-field__generator-label--color=#71717a] - Labels of the generator's options, and its copy and regenerate icons.
 * @cssproperty {font-size} [--c2-password-field__generator-label--font-size=12px]
 * @cssproperty {padding} [--c2-password-field__generator-preview--padding=4px 4px 4px 10px] - The box that shows the suggestion.
 * @cssproperty {color} [--c2-password-field__generator-preview--color=#18181b]
 * @cssproperty {color} [--c2-password-field__generator-preview--background=#f4f4f5]
 * @cssproperty {border-radius} [--c2-password-field__generator-preview--border-radius=6px]
 * @cssproperty {font-family} [--c2-password-field__generator-preview--font-family=ui-monospace, SFMono-Regular, Menlo, Consolas, monospace]
 * @cssproperty {font-size} [--c2-password-field__generator-preview--font-size=14px]
 */
@customElement('c2-new-password-field')
export class NewPasswordField extends PasswordField {
  static override styles = [PasswordField.styles, unsafeCSS(styles)]

  /** Autofill hint: `new-password` by default, so password managers offer to create and save one. */
  @property({ type: String }) override autocomplete = 'new-password'

  /** Shows the strength meter under the field. */
  @property({ type: Boolean }) meter = false

  /**
   * Checklist shown under the field and checked as the user types: built-in ids (`length`, `lowercase`,
   * `uppercase`, `number`, `symbol`), separated by semicolons as an attribute, or {@link PasswordRequirement} objects
   * from script.
   */
  @property({ converter: arrayPropertyConverter }) requirements: (string | PasswordRequirement)[] = []

  /**
   * Labels of the five strength scores, 0 to 4, separated by semicolons, or a JSON array. A missing or empty entry
   * falls back to its message (`strength0` to `strength4`: "Too weak", "Weak", "Fair", "Good", "Strong").
   */
  @property({ attribute: 'strength-labels', converter: arrayPropertyConverter }) strengthLabels: string[] = []

  /** Replaces {@link scorePassword} as the strength estimate. Returns 0 to 4. */
  @property({ attribute: false }) scorer?: (value: string) => number

  /** Adds the generate button, which opens the password generator (loaded on first use). */
  @property({ type: Boolean }) generator = false

  /** Where the generator starts: a {@link PasswordGeneratorOptions} object, as JSON for the attribute. */
  @property({ attribute: 'generator-options', converter: jsonPropertyConverter }) generatorOptions?: PasswordGeneratorOptions

  /**
   * Message of the validity error while a requirement is unmet. Reads as the `requirementsUnmet` message until set;
   * empty leaves the field valid (the checklist then only guides), and removing the attribute goes back to the message.
   */
  @property({ attribute: 'requirements-message' })
  get requirementsMessage(): string {
    return this.ownRequirementsMessage ?? this.newMsg.t('requirementsUnmet')
  }
  set requirementsMessage(next: string | null | undefined) {
    this.ownRequirementsMessage = next ?? undefined
  }
  private ownRequirementsMessage?: string

  private readonly newMsg = new LocalizeController(this, newPasswordFieldMessages)
  // The generator popover, once loaded. Its module reads the private members `FieldInternals` names.
  private generatorPanel?: GeneratorPanel
  private lastScore: PasswordStrength | undefined

  /** The current strength, 0 to 4. */
  get strength(): PasswordStrength {
    return this.strengthOf(this.value)
  }

  /** Each requirement with whether the current value meets it. */
  get requirementStates(): PasswordRequirementState[] {
    return this.requirementsOf(this.value)
  }

  private strengthOf(value: string): PasswordStrength {
    if (!value) return 0
    const raw = this.scorer ? this.scorer(value) : scorePassword(value)
    const score = Math.max(0, Math.min(4, Math.round(Number(raw) || 0))) as PasswordStrength
    return this.meetsRequirements(value) ? score : (Math.min(score, 1) as PasswordStrength)
  }

  /** The requirements checked against `value`, each with its label (a built-in one in the page's language). */
  private requirementsOf(value: string): PasswordRequirementState[] {
    const minLength = this.requirementMinLength
    return this.requirementEntries().flatMap(({ requirement, builtIn, id }) => {
      if (!counts(requirement, builtIn)) return []
      // A translation left empty still shows the requirement, under its id: it is checked either way.
      const label = requirement.label || (builtIn && this.newMsg.t(builtIn.message, minLength)) || id
      return [{ id, label, met: this.requirementMet(requirement, builtIn, value, minLength) }]
    })
  }

  /**
   * Whether `value` meets every requirement, without building their labels: the strength and the validity read it on
   * every key, and the generator for every candidate. The same requirements count as in the checklist above.
   */
  private meetsRequirements(value: string): boolean {
    const minLength = this.requirementMinLength
    return this.requirementEntries().every(
      ({ requirement, builtIn }) => !counts(requirement, builtIn) || this.requirementMet(requirement, builtIn, value, minLength),
    )
  }

  private get requirementMinLength(): number {
    return this.minLength > 0 ? this.minLength : DEFAULT_MIN_LENGTH
  }

  /** `requirements` as objects, with the built-in check each one keeps. A requirement with no label is skipped later. */
  private requirementEntries(): { requirement: PasswordRequirement; builtIn?: (typeof BUILT_IN)[PasswordRequirementId]; id: string }[] {
    const list = Array.isArray(this.requirements) ? this.requirements : []
    return list.flatMap((entry, index) => {
      const requirement: PasswordRequirement = typeof entry === 'string' ? { id: entry.trim() } : entry
      if (!requirement) return []
      const builtIn = requirement.id && requirement.id in BUILT_IN ? BUILT_IN[requirement.id as PasswordRequirementId] : undefined
      return [{ requirement, builtIn, id: requirement.id ?? `requirement-${index}` }]
    })
  }

  private requirementMet(requirement: PasswordRequirement, builtIn: (typeof BUILT_IN)[PasswordRequirementId] | undefined, value: string, minLength: number) {
    if (requirement.test) return !!requirement.test(value)
    if (requirement.pattern !== undefined)
      return (typeof requirement.pattern === 'string' ? new RegExp(requirement.pattern, 'u') : requirement.pattern).test(value)
    return builtIn ? builtIn.test(value, minLength) : false
  }

  /** Draws a suggestion without opening the generator or changing the value; empty when none meets the field's rules. */
  async generate(options?: PasswordGeneratorOptions): Promise<string> {
    return (await import('./password-generator.js')).generateFor(this, options)
  }

  /** Opens the generator popover. */
  async showGenerator(): Promise<void> {
    const { showGenerator } = await import('./generator-panel.js')
    showGenerator(this)
  }

  /** Closes the generator popover. */
  hideGenerator(): void {
    this.generatorPanel?.toggle(false)
  }

  /** @internal */
  protected override valueProblem(): string {
    return this.value && !this.meetsRequirements(this.value) ? this.requirementsMessage : ''
  }

  protected override updated(changed: PropertyValues) {
    super.updated(changed)
    const score = this.strength
    const requirements = this.requirementStates
    const states: Record<string, boolean> = {
      'requirements-met': requirements.length > 0 && requirements.every((requirement) => requirement.met),
    }
    for (let level = 0; level <= 4; level++) states[`strength-${level}`] = !!this.value && score === level
    this.setStates(states)
    if (changed.has('value') && this.lastScore !== undefined && score !== this.lastScore) {
      this.dispatchEvent(new CustomEvent<NewPasswordFieldStrengthChangeDetail>('strength-change', { detail: { score, label: this.strengthLabel(score) } }))
    }
    this.lastScore = score
  }

  private strengthLabel(score: PasswordStrength) {
    const labels = Array.isArray(this.strengthLabels) ? this.strengthLabels : []
    return labels[score] || this.newMsg.t(STRENGTH_MESSAGES[score])
  }

  /** @internal */
  protected override renderActions(): unknown {
    if (!this.generator) return nothing
    // Once the popover exists, `popovertarget` makes this button its invoker: the browser toggles it, and a press on
    // the button does not count as a press outside. Before that, the click loads it.
    // oxfmt-ignore
    return html`<button class="toggle generate" part="generate" type="button" popovertarget="generator" aria-label=${this.newMsg.t('generate')} aria-haspopup="dialog" aria-expanded=${!!this.generatorPanel?.open} ?disabled=${this.effectiveDisabled} @click=${() => this.generatorPanel || this.showGenerator()}><slot name="generate-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 4V2m0 14v-2M8 9h2m10 0h2m-4.2 2.8L19 13m-4-4h.01m2.79-2.8L19 5M3 21l9-9m.2-5.8L11 5"></path></svg></slot></button>`
  }

  private renderMeter() {
    if (!this.meter) return nothing
    const score = this.value ? this.strength : 0
    const label = this.value ? this.strengthLabel(score) : ''
    const level = ['', 'weak', 'fair', 'good', 'strong'][score]
    return html`<div class="meter-row" id="meter">
      <div
        class="meter ${level}"
        role="meter"
        aria-label=${this.newMsg.t('meter')}
        aria-valuemin="0"
        aria-valuemax="4"
        aria-valuenow=${score}
        aria-valuetext=${label || nothing}
      >
        ${[1, 2, 3, 4].map((segment) => html`<span class="segment ${segment <= score ? 'filled' : ''}"></span>`)}
      </div>
      <span class="meter-label" aria-live="polite">${label || nothing}</span>
    </div>`
  }

  /** @internal */
  protected override renderDetails(): unknown {
    return html`${this.renderMeter()}${this.renderRequirements(this.requirementStates)}`
  }

  /** @internal */
  protected override get detailIds(): string[] {
    const ids = this.meter ? ['meter'] : []
    // An empty checklist is not drawn.
    if (this.requirementStates.length) ids.push('requirements')
    return ids
  }

  private renderRequirements(requirements: PasswordRequirementState[]) {
    if (!requirements.length) return nothing
    return html`<ul class="requirements" id="requirements" aria-label=${this.newMsg.t('requirements')}>
      ${requirements.map(
        (requirement) =>
          html`<li class="requirement ${requirement.met ? 'met' : ''}" data-requirement=${requirement.id}>
            <span class="requirement-icon" part="requirement-icon" aria-hidden="true">
              ${
                requirement.met
                  ? html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20 6 9 17l-5-5"></path>
                    </svg>`
                  : html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                      <circle cx="12" cy="12" r="8"></circle>
                    </svg>`
              }
            </span>
            <span>${requirement.label}<span class="visually-hidden">${this.newMsg.t(requirement.met ? 'requirementMet' : 'requirementNotMet')}</span></span>
          </li>`,
      )}
    </ul>`
  }

  override render(): unknown {
    return html`${super.render()}${this.generatorPanel?.render() ?? nothing}`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-new-password-field': NewPasswordField
  }
}
