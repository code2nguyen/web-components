import { html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit'
import { query, state } from 'lit/decorators.js'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { SlotPresenceController } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { Avatar, type AvatarEventMap } from './avatar'
import { editableAvatarMessages } from './editable-avatar-messages'
import styles from './editable-avatar.scss?inline'

export interface AvatarChangeDetail {
  file: File
  previewUrl: string
}

export interface AvatarRemoveDetail {
  file?: File
  previousSrc?: string
}

export interface AvatarFileRejection {
  file: File
  reason: 'type' | 'size'
  message: string
}

const camera = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3l-1.5-2z"></path>
  <circle cx="12" cy="13" r="3"></circle>
</svg>`

/** Events fired by {@link EditableAvatar}, keyed for `addEventListener`. */
export interface EditableAvatarEventMap extends AvatarEventMap {
  'avatar-change': CustomEvent<AvatarChangeDetail>
  'avatar-remove': CustomEvent<AvatarRemoveDetail>
  'file-reject': CustomEvent<AvatarFileRejection>
}

export interface EditableAvatar {
  addEventListener: TypedAddEventListener<EditableAvatar, EditableAvatarEventMap>
  removeEventListener: TypedRemoveEventListener<EditableAvatar, EditableAvatarEventMap>
}

/**
 * A `c2-avatar` whose photo people choose, replace or remove themselves. A click on it opens the file picker and shows
 * the chosen image at once; an image gets a remove button at its corner, which brings the initials back. The app uploads
 * the file: listen for `avatar-change` and `avatar-remove`.
 *
 * Everything else is `c2-avatar`: the photo, the initials, the status and the `--c2-avatar__*` variables.
 *
 * ```html
 * <c2-editable-avatar name="Ada Lovelace" src="/ada.jpg" accept="image/png, image/jpeg" max-size="2000000"></c2-editable-avatar>
 * ```
 *
 * @tag c2-editable-avatar
 *
 * @slot edit-icon - Icon shown over the avatar on hover and focus. Defaults to a camera.
 * @slot edit-badge - Icon of the small badge at the lower corner. Defaults to a camera.
 * @slot remove-icon - Icon shown in the remove action. Defaults to a close mark.
 * @csspart edit-overlay - The scrim with the edit icon shown over the avatar on hover and focus. Hide it with `::part(edit-overlay) { display: none }`.
 * @csspart edit-badge - The small badge at the lower corner that says the photo can be changed: a component-owned region wrapping the `edit-badge` slot or its fallback camera; styles placement, not assigned content. Hide it with `::part(edit-badge) { display: none }`.
 * @csspart remove-button - The built-in remove button at the corner of an avatar that has an image. Hide it with `::part(remove-button) { display: none }`: it is the only built-in way to clear the image.
 *
 * @event {CustomEvent<AvatarChangeDetail>} avatar-change - Fired after a chosen image is accepted. Upload `detail.file` and use `detail.previewUrl` for the immediate preview.
 * @event {CustomEvent<AvatarRemoveDetail>} avatar-remove - Fired after the current local preview or `src` image is removed.
 * @event {CustomEvent<AvatarFileRejection>} file-reject - Fired when a chosen file has the wrong type or is too large.
 *
 * @cssproperty {pixel} [--c2-avatar--size=64px] - Width and height of the avatar.
 * @cssproperty {color} [--c2-avatar__editor--background=rgba(0, 0, 0, 0.5)]
 * @cssproperty {color} [--c2-avatar__editor--color=#ffffff]
 * @cssproperty {outline} [--c2-avatar__editor__focus--outline=2px solid rgba(2, 101, 220, 0.45)]
 * @cssproperty {pixel} [--c2-avatar__editor__focus--outline-offset=2px]
 * @cssproperty {pixel} [--c2-avatar__editor-icon--size=18px] - Width and height of the editor icon.
 * @cssproperty {pixel} [--c2-avatar__edit-badge--size=min(22px, 44%)] - Width and height of the camera at the lower corner; a percentage is one of the avatar.
 * @cssproperty {color} [--c2-avatar__edit-badge--background=#ffffff]
 * @cssproperty {color} [--c2-avatar__edit-badge--color=#52525b]
 * @cssproperty {border} [--c2-avatar__edit-badge--border=1px solid #e4e4e7]
 * @cssproperty {box-shadow} [--c2-avatar__edit-badge--box-shadow=0 1px 3px rgba(0, 0, 0, 0.18)]
 * @cssproperty {pixel} [--c2-avatar__remove--size=22px] - Width and height of the remove button.
 * @cssproperty {color} [--c2-avatar__remove--background=#ffffff]
 * @cssproperty {color} [--c2-avatar__remove--color=#52525b]
 * @cssproperty {border} [--c2-avatar__remove--border=1px solid #e4e4e7]
 * @cssproperty {box-shadow} [--c2-avatar__remove--box-shadow=0 1px 3px rgba(0, 0, 0, 0.18)]
 */
@customElement('c2-editable-avatar')
export class EditableAvatar extends Avatar {
  static override styles = [Avatar.styles, unsafeCSS(styles)]

  /** Disables choosing and removing the photo. */
  @property({ type: Boolean, reflect: true }) disabled = false

  /** Accepted image MIME types or file extensions, using native file-input syntax. */
  @property() accept = 'image/*'

  /** Maximum accepted image size in bytes. Zero means unlimited. */
  @property({ type: Number, attribute: 'max-size' }) maxSize = 0

  private readonly editMsg = new LocalizeController(this, editableAvatarMessages)

  @state() private previewUrl: string | undefined = undefined
  private selectedFile: File | undefined
  @query('input') private input?: HTMLInputElement | null
  /** The camera leaves its corner to a badge of the application. */
  private readonly slotPresence = new SlotPresenceController(this, ['badge'])

  protected override firstUpdated(): void {
    super.firstUpdated()
    // On the slot itself, which the avatar renders: a badge forwarded from a slot around this one is heard there too.
    this.renderRoot.querySelector('slot[name="badge"]')?.addEventListener('slotchange', this.slotPresence.handleAssignedSlotChange)
  }

  override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed)
    if (changed.has('src') && this.previewUrl) {
      this.revokePreview()
      this.selectedFile = undefined
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.revokePreview()
  }

  override connectedCallback(): void {
    super.connectedCallback()
    if (this.selectedFile && !this.previewUrl) this.previewUrl = URL.createObjectURL(this.selectedFile)
  }

  /** Locally selected image file, if the avatar was changed through its picker. */
  get file(): File | undefined {
    return this.selectedFile
  }

  /** Opens the avatar image picker. */
  browse(): void {
    if (!this.disabled) this.input?.click()
  }

  /** Clears the selected preview and the current `src` image. */
  removeImage(): void {
    if (this.disabled || (!this.previewUrl && !this.src)) return
    const detail: AvatarRemoveDetail = { file: this.selectedFile, previousSrc: this.previewUrl ?? this.src }
    this.revokePreview()
    this.selectedFile = undefined
    // modern-web-ignore: host-attribute-write removes the author's own `src` only on an explicit user removal (never on upgrade or render), so the attribute does not contradict the cleared, unreflected property
    this.removeAttribute('src')
    this.src = undefined
    this.imageFailed = false
    if (this.input) this.input.value = ''
    this.dispatchEvent(new CustomEvent('avatar-remove', { detail, bubbles: true, composed: true }))
  }

  /** The chosen image shows before the app has uploaded it. */
  protected override get source(): string | undefined {
    return this.previewUrl ?? this.src
  }

  private handleFileChange(event: Event): void {
    event.stopPropagation()
    const input = event.currentTarget as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    const rejection = this.validateFile(file)
    if (rejection) {
      this.dispatchEvent(new CustomEvent('file-reject', { detail: rejection, bubbles: true, composed: true }))
      return
    }
    this.revokePreview()
    this.selectedFile = file
    this.previewUrl = URL.createObjectURL(file)
    this.imageFailed = false
    this.dispatchEvent(new CustomEvent('avatar-change', { detail: { file, previewUrl: this.previewUrl }, bubbles: true, composed: true }))
  }

  private stopNativeInput(event: Event): void {
    event.stopPropagation()
  }

  private validateFile(file: File): AvatarFileRejection | undefined {
    const rules = this.accept
      .split(',')
      .map((rule) => rule.trim().toLowerCase())
      .filter(Boolean)
    const name = file.name.toLowerCase()
    const type = file.type.toLowerCase()
    const accepted =
      rules.length === 0 ||
      rules.some((rule) => (rule.startsWith('.') ? name.endsWith(rule) : rule.endsWith('/*') ? type.startsWith(rule.slice(0, -1)) : type === rule))
    if (!accepted) return { file, reason: 'type', message: `${file.name} is not an accepted image type.` }
    if (this.maxSize > 0 && file.size > this.maxSize) return { file, reason: 'size', message: `${file.name} exceeds the avatar size limit.` }
    return undefined
  }

  private revokePreview(): void {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl)
    this.previewUrl = undefined
  }

  protected override renderPicture(): TemplateResult {
    const subject = this.name ? this.editMsg.t('subject', this.name) : this.editMsg.t('subjectUnnamed')
    // The file input is hidden from assistive technology: the button opens it, and an exposed one is a second
    // "No file chosen" button.
    return html`
      <input
        type="file"
        tabindex="-1"
        .accept=${this.accept}
        ?disabled=${this.disabled}
        aria-hidden="true"
        @input=${this.stopNativeInput}
        @change=${this.handleFileChange}
      />
      <button
        type="button"
        class="avatar-trigger"
        ?disabled=${this.disabled}
        aria-label=${this.showsImage ? this.editMsg.t('change', subject) : this.editMsg.t('upload', subject)}
        @click=${this.browse}
      >
        ${super.renderPicture(true)}
        <span class="edit-overlay" part="edit-overlay" aria-hidden="true">
          <slot name="edit-icon"> ${camera} </slot>
        </span>
        <span class="edit-badge ${this.slotPresence.state('badge') === 'present' ? 'edit-badge--aside' : ''}" part="edit-badge" aria-hidden="true"
          ><slot name="edit-badge">${camera}</slot></span
        >
      </button>
      ${
        this.showsImage
          ? html`<button
              type="button"
              class="remove-action"
              part="remove-button"
              ?disabled=${this.disabled}
              aria-label=${this.editMsg.t('remove', subject)}
              @click=${this.removeImage}
            >
              <slot name="remove-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"></path></svg>
              </slot>
            </button>`
          : nothing
      }
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-editable-avatar': EditableAvatar
  }
}
