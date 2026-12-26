import { LitElement, html, css, nothing, unsafeCSS, type PropertyValues } from 'lit'
import '@c2n/components/link-button'
import '@c2n/components/switch'
import { createSaver, fields, startSettings, type Preferences, type SettingsOptions, type SettingsState } from '../model'
import styles from '../settings.css?inline'

class NotificationSettingsElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    onSave: { attribute: false },
    state: { state: true },
  }

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `

  declare initial?: Preferences
  declare onSave?: SettingsOptions['onSave']
  declare private state: SettingsState
  private saver = createSaver(undefined, (state) => (this.state = state))

  constructor() {
    super()
    this.state = startSettings()
  }

  protected override willUpdate(changes: PropertyValues<this>) {
    if (changes.has('initial')) this.saver.load(this.initial)
  }

  private change(key: keyof Preferences, event: Event) {
    this.saver.change(key, (event.currentTarget as HTMLElementTagNameMap['c2-switch']).checked, this.onSave)
  }

  override render() {
    const { values, notes, message } = this.state
    return html`
      <section class="notification-settings">
        <h2>Email notifications</h2>
        <p>Choose what reaches your inbox.</p>
        ${fields.map(({ key, label, description }) => {
          const note = notes[key]
          return html`
            <div class="setting">
              <c2-switch name=${key} ?checked=${values[key]} @change=${(event: Event) => this.change(key, event)}>
                ${label}
                <span slot="description">${description}</span>
              </c2-switch>
              ${
                note === 'failed'
                  ? html`<span class="problem"
                      >Not saved<c2-link-button aria-label=${`Try again: ${label}`} @click=${(event: Event) => this.saver.retry(key, event, this.onSave)}
                        >Try again</c2-link-button
                      ></span
                    >`
                  : note
                    ? html`<span class="note" data-note=${note}>${note === 'saved' ? 'Saved' : 'Saving…'}</span>`
                    : nothing
              }
            </div>
          `
        })}
        <div role="status">${message}</div>
      </section>
    `
  }
}

const tag = 'app-notification-settings'
if (!customElements.get(tag)) customElements.define(tag, NotificationSettingsElement)
export const NotificationSettings = customElements.get(tag) as typeof NotificationSettingsElement
