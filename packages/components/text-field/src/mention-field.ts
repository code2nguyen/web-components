import { html, nothing, unsafeCSS, type CSSResult } from 'lit'
import { jsonPropertyConverter, property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import {
  TextTriggersController,
  type TextSuggestion,
  type TextSuggestionRenderer,
  type TextSuggestionSelectDetail,
  type TextSuggestionSource,
  type TextTriggerDetail,
} from '@c2n/core/controllers/text-triggers.js'
import { TextField, type TextFieldEventMap } from './text-field'
import styles from './mention-field.scss?inline'

export type {
  TextSuggestion,
  TextSuggestionContext,
  TextSuggestionRenderer,
  TextSuggestionRequest,
  TextSuggestionSelectDetail,
  TextSuggestionSource,
  TextTriggerDetail,
} from '@c2n/core/controllers/text-triggers.js'

/** Events fired by {@link MentionField}, keyed for `addEventListener`. */
export interface MentionFieldEventMap extends TextFieldEventMap {
  trigger: CustomEvent<TextTriggerDetail>
  'suggestion-select': CustomEvent<TextSuggestionSelectDetail>
}

export interface MentionField {
  addEventListener: TypedAddEventListener<MentionField, MentionFieldEventMap>
  removeEventListener: TypedRemoveEventListener<MentionField, MentionFieldEventMap>
}

/**
 * A `c2-text-field` that suggests people, tags or commands inside its one-line text. A list opens under the caret as a word is
 * typed after `@`, or after the characters of `triggers`, and Enter, Tab or a click writes the choice. Everything else is
 * `c2-text-field`: its attributes, slots, events and variables.
 *
 * To draw your own picker, leave out `suggestions`, listen for `trigger` and call `completeTrigger(text)`.
 * Email and number inputs do not tell where their caret is, so they take no triggers.
 *
 * ```html
 * <c2-mention-field aria-label="Comment" suggestions='[{ "value": "@maya", "label": "Maya Chen" }]'></c2-mention-field>
 * ```
 *
 * @tag c2-mention-field
 *
 * @csspart suggestions - The list shown under a trigger.
 *
 * @event {CustomEvent<TextTriggerDetail>} trigger - A trigger listed in `triggers` was typed at the start of a word, the word after it changed, or it ended (`active: false`). Does not bubble.
 * @event {CustomEvent<TextSuggestionSelectDetail>} suggestion-select - A suggestion was chosen, before it is written. `preventDefault()` keeps the text, to run a command instead. Does not bubble.
 *
 * @cssproperty {color} [--c2-text-field__suggestions--background=#ffffff] - The list under a trigger. Its rows are `c2-list-item`s, styled by that element's variables.
 * @cssproperty {color} [--c2-text-field__suggestions--color=#18181b]
 * @cssproperty {border} [--c2-text-field__suggestions--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-text-field__suggestions--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-text-field__suggestions--box-shadow=0 12px 32px rgba(24, 24, 27, 0.14)]
 * @cssproperty {pixel} [--c2-text-field__suggestions--width=260px]
 * @cssproperty {pixel} [--c2-text-field__suggestions--max-height=264px]
 * @cssproperty {color} [--c2-text-field__suggestion__active--background=#f4f4f5] - The row the arrow keys or the pointer are on.
 * @cssproperty {color} [--c2-text-field__suggestion__active--color=#18181b]
 *
 * @internalcomponent c2-overlay
 * @internalcomponent c2-list
 * @internalcomponent c2-list-item
 */
@customElement('c2-mention-field')
export class MentionField extends TextField {
  static override styles: CSSResult | CSSResult[] = [TextField.styles as CSSResult, unsafeCSS(styles)]

  /** Space-separated characters that start a `trigger` when typed at the start of a word, e.g. `"@ #"` or `"/"`. */
  @property() triggers = '@'
  /**
   * What the field offers under its triggers, matched to the word typed: `{ value, label, description, trigger,
   * disabled }`, where `value` is the text written (`@maya`). An array in the property, JSON in the attribute. At most
   * 20 matches are listed.
   */
  @property({ converter: jsonPropertyConverter }) suggestions: TextSuggestion[] = []
  /** Finds the suggestions instead, usually on a server: `({ char, query, signal }) => TextSuggestion[]` or a promise. Used instead of `suggestions`. */
  @property({ attribute: false }) suggestionSource?: TextSuggestionSource
  /** Draws a suggestion's row: `({ suggestion, char, query })` returns anything Lit can render. */
  @property({ attribute: false }) renderSuggestion?: TextSuggestionRenderer

  private mentions?: TextTriggersController

  override connectedCallback(): void {
    super.connectedCallback()
    // After the first render, which has to match the one of the server. The list loads when there is one to show.
    void this.updateComplete.then(() => {
      this.mentions ??= new TextTriggersController(this, {
        input: () => this.input,
        box: () => this.input?.parentElement,
        loadList: () => Promise.all([import('@c2n/overlay'), import('@c2n/list'), import('@c2n/list-item')]),
      })
    })
  }

  /**
   * Replaces the trigger being typed (`@mai`) with `text` and a space, or removes it when `text` is empty. Returns
   * `false` when none is. For a picker of your own, or a command chosen in the list.
   */
  completeTrigger(text: string): boolean {
    return this.mentions?.complete(text) ?? false
  }

  override render() {
    return html`<div class="triggers">${this.mentions?.render() ?? nothing}</div>
      ${super.render()}`
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-mention-field': MentionField
  }
}
