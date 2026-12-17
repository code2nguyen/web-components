import { LitElement, html, css, unsafeCSS, type PropertyValues } from 'lit'
import '@c2n/components/switch'
import '@c2n/components/save-bar'
import { changed, defaults, fields, restoreSwitchFocus, saveError, type Preferences, type SettingsOptions } from '../model'
import styles from '../settings.css?inline'

class NotificationSettingsElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    onSave: { attribute: false },
    saved: { state: true },
    draft: { state: true },
    saving: { state: true },
    message: { state: true },
  }

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `

  declare initial: Preferences
  declare onSave?: SettingsOptions['onSave']
  declare private saved: Preferences
  declare private draft: Preferences
  declare private saving: boolean
  declare private message: string
  private pending?: AbortController
  private lastEdited?: HTMLElement

  constructor() {
    super()
    this.initial = defaults
  }

  protected override willUpdate(changes: PropertyValues<this>) {
    if (changes.has('initial')) {
      this.pending?.abort()
      this.saved = { ...this.initial }
      this.draft = this.saved
      this.saving = false
      this.message = ''
    }
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.pending?.abort()
    this.saving = false
  }

  private get dirty() {
    return changed(this.draft, this.saved)
  }

  private edit(key: keyof Preferences, event: Event) {
    const control = event.currentTarget as HTMLElementTagNameMap['c2-switch']
    this.lastEdited = control
    this.draft = { ...this.draft, [key]: control.checked }
    if (this.message !== saveError || !this.dirty) this.message = ''
  }

  private async discard() {
    this.draft = this.saved
    this.message = 'Changes discarded.'
    await this.updateComplete
    restoreSwitchFocus(this.lastEdited)
  }

  private async save() {
    if (this.saving || !this.dirty) return
    const request = new AbortController()
    this.pending = request
    this.saving = true
    const persist = this.onSave
    try {
      await persist?.({ ...this.draft }, request.signal)
      if (request.signal.aborted) return
      this.saved = this.draft
      this.message = persist ? 'Preferences saved.' : 'Saved until you leave.'
    } catch {
      if (!request.signal.aborted) this.message = saveError
    } finally {
      if (this.pending === request) {
        this.pending = undefined
        this.saving = false
      }
    }
    await this.updateComplete
    if (!this.dirty && !request.signal.aborted) restoreSwitchFocus(this.lastEdited)
  }

  private clearConfirmation() {
    if (this.message !== saveError) this.message = ''
  }

  override render() {
    const feedbackClass = this.message && this.message !== saveError ? 'confirmation' : ''
    return html`
      <section class="notification-settings">
        <h2>Email notifications</h2>
        <p>Choose which updates reach your inbox.</p>
        ${fields.map(
          ({ key, label, description }) => html`
            <c2-switch name=${key} ?checked=${this.draft[key]} ?disabled=${this.saving} @change=${(event: Event) => this.edit(key, event)}>
              ${label}
              <span slot="description">${description}</span>
            </c2-switch>
          `,
        )}
        <div data-notification-message>
          <div role="status" class=${feedbackClass} @animationend=${this.clearConfirmation}>${this.message}</div>
        </div>
        <div data-notification-actions>
          <c2-save-bar .open=${this.dirty} .saving=${this.saving} @save=${this.save} @discard=${this.discard}></c2-save-bar>
        </div>
      </section>
    `
  }
}

const tag = 'app-notification-settings'
if (!customElements.get(tag)) customElements.define(tag, NotificationSettingsElement)
export const NotificationSettings = customElements.get(tag) as typeof NotificationSettingsElement
