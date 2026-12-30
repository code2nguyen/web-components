import { LitElement, html, unsafeCSS, type PropertyValues } from 'lit'
import { customElement } from '@c2n/core/element-helper.js'
import { property } from '@c2n/core/lit-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { masonryMessages } from './messages'
import styles from './masonry-item.scss?inline'

/**
 * A fixed-span content tile placed by its parent `c2-masonry`. Tall content scrolls within the tile.
 *
 * @tag c2-masonry-item
 * @parent c2-masonry | c2-editable-masonry
 * @slot default - Application-owned tile content.
 * @slot move-icon - Icon of the move handle in a `c2-editable-masonry`; an inline grip is provided by default.
 * @slot actions - Buttons for the tile, such as a menu, in its top-right corner, after the move handle in a
 * `c2-editable-masonry`. They show while the tile is hovered or has focus (see
 * `--c2-masonry-item__actions--opacity`). Put them on the item itself, beside its content, so a tile whose content is
 * one link can still carry a menu.
 * @event {Event} c2-masonry-item-pinned - Internal: `pinned` changed after the tile was placed, so the parent `c2-masonry` lays the tiles out again. Bubbles.
 * @csspart content - Keyboard-reachable scrolling region containing the application content.
 * @csspart controls - Resize controls, in a `c2-editable-masonry`.
 * @csspart actions - Top-right corner holding the move handle and the `actions` slot.
 * @csspart move-handle - Button that starts a move operation, in a `c2-editable-masonry`.
 * @csspart resize-handle - Keyboard-reachable bottom edge that starts a resize operation, in a `c2-editable-masonry`.
 * @csspart resize-edge - Pointer resize target on the right edge, in a `c2-editable-masonry`.
 * @csspart resize-corner - Pointer resize target on the bottom-right corner, in a `c2-editable-masonry`; drags change columns and rows together.
 * @cssproperty {color} [--c2-masonry-item--background=transparent] - Tile surface.
 * @cssproperty {border} [--c2-masonry-item--border=none] - Tile border.
 * @cssproperty {border-radius} [--c2-masonry-item--border-radius=0px] - Tile corner radius.
 * @cssproperty {box-shadow} [--c2-masonry-item--box-shadow=none] - Tile elevation.
 * @cssproperty {padding} [--c2-masonry-item__content--padding=0px] - Content inset.
 * @cssproperty {pixel} [--c2-masonry-item__controls--gap=4px] - In a `c2-editable-masonry`: move-handle inset from the top and right borders.
 * @cssproperty {color} [--c2-masonry-item__controls--background=transparent] - In a `c2-editable-masonry`: surface behind the move-handle corner.
 * @cssproperty {pixel} [--c2-masonry-item__handle--size=32px] - In a `c2-editable-masonry`: move-handle hit target size.
 * @cssproperty {pixel} [--c2-masonry-item__actions--gap=4px] - Space between the move handle and the slotted actions.
 * @cssproperty {opacity} [--c2-masonry-item__actions--opacity=0] - Opacity of the actions while the tile is neither hovered nor focused; 1 keeps them always visible.
 * @cssproperty {pixel} [--c2-masonry-item__resize-handle--size=8px] - In a `c2-editable-masonry`: invisible resize-edge hit-zone depth.
 * @cssproperty {color} [--c2-masonry-item__resize-edge__hover--color=rgb(37 99 235 / 35%)] - In a `c2-editable-masonry`: right and bottom border color while the tile is hovered or focused.
 * @cssproperty {pixel} [--c2-masonry-item__handle--icon-size=16px] - In a `c2-editable-masonry`: built-in move icon size.
 * @cssproperty {color} [--c2-masonry-item__handle--color=#18181b] - In a `c2-editable-masonry`: move-handle foreground.
 * @cssproperty {color} [--c2-masonry-item__handle--background=transparent] - In a `c2-editable-masonry`: move-handle surface.
 * @cssproperty {border-radius} [--c2-masonry-item__handle--border-radius=6px] - In a `c2-editable-masonry`: edit-control corners.
 * @cssproperty {color} [--c2-masonry-item__handle__hover--background=transparent] - In a `c2-editable-masonry`: hovered move-handle surface.
 * @cssproperty {outline} [--c2-masonry-item__handle__focus--outline=2px solid #2563eb] - In a `c2-editable-masonry`: keyboard focus indicator.
 * @cssproperty {opacity} [--c2-masonry-item__dragging--opacity=0.92] - In a `c2-editable-masonry`: active tile opacity.
 * @cssproperty {box-shadow} [--c2-masonry-item__dragging--box-shadow=0 12px 28px rgb(15 23 42 / 24%)] - In a `c2-editable-masonry`: active tile elevation.
 */
@customElement('c2-masonry-item')
export class MasonryItem extends LitElement {
  static override styles = unsafeCSS(styles)

  /** The name of the tile and of its scroll region in the nearest `lang` (English, or a language the app adds). */
  private readonly msg = new LocalizeController(this, masonryMessages)

  /** Stable identity used for editing and application snapshots. */
  @property({ type: String, attribute: 'item-id', reflect: true }) itemId?: string

  /** Human-readable name used for the scroll region and edit controls. */
  @property({ type: String }) label?: string

  /** Positive integer row span shared across size ranges. */
  @property({ type: Number, reflect: true }) rows = 10

  /** Positive integer base column span. */
  @property({ type: Number, reflect: true }) cols = 3

  /** Optional positive column span for containers narrower than 600 px. */
  @property({ type: Number, attribute: 'cols-xs', reflect: true }) colsXs?: number

  /** Optional positive column span for 600–959.99 px containers. */
  @property({ type: Number, attribute: 'cols-sm', reflect: true }) colsSm?: number

  /** Optional positive column span for 960–1279.99 px containers. */
  @property({ type: Number, attribute: 'cols-md', reflect: true }) colsMd?: number

  /** Optional positive column span for containers at least 1280 px wide. */
  @property({ type: Number, attribute: 'cols-lg', reflect: true }) colsLg?: number

  /**
   * In a `c2-editable-masonry`, the smallest row span a user resize, by pointer or keyboard, can reach: a positive
   * integer, otherwise 1. It only stops the tile shrinking while it is resized. An authored `rows` or a restored layout
   * below it is left as it is, and such a tile cannot be resized smaller than it already is.
   */
  @property({ type: Number, attribute: 'min-rows' }) minRows = 1

  /**
   * In a `c2-editable-masonry`, the smallest column span a user resize, by pointer or keyboard, can reach in any size
   * range: a positive integer, otherwise 1. It is capped at the range's column count (xs 1, sm 6, md 9, lg 12), so on
   * xs it is always 1. Like `min-rows`, it never rewrites an authored or restored span below it.
   */
  @property({ type: Number, attribute: 'min-cols' }) minCols = 1

  /**
   * In a `c2-editable-masonry`, the id of an element inside the tile that moves it, in place of the built-in move
   * handle, which is then not drawn: a button in the tile's own header, for example. Pressing it, or Enter or Space on
   * it, starts a move exactly as on the built-in handle. The element is the application's: label it ("Move Groceries"),
   * show it only while the tiles can be edited if it should not show otherwise, and give it `touch-action: none` so a
   * touch drag moves the tile instead of scrolling the page. The resize edges stay as they are.
   */
  @property({ type: String, attribute: 'move-handle' }) moveHandle?: string

  /**
   * Keeps the tile in the group at the start of the container: pinned tiles always come before the others, in their
   * own order. A move keeps a pinned tile among the pinned ones and any other tile after them, and a pinned tile
   * authored or restored after an unpinned one is placed before it. Pin a tile the application keeps in view, such as a
   * pinned note; nothing about the look changes, so show the pin in the tile itself.
   */
  @property({ type: Boolean }) pinned = false

  /** Drawn on the tile by a container that extends `c2-masonry`: at the start of the actions, and over the tile. @internal */
  @property({ attribute: false }) controls?: (label: string, locale: string, moveHandle?: string) => { start?: unknown; over?: unknown }

  protected override updated(changed: PropertyValues<this>): void {
    // A tile pinned or unpinned after it was placed moves to its group: the container lays the tiles out again.
    if (changed.has('pinned') && changed.get('pinned') !== undefined) {
      this.dispatchEvent(new Event('c2-masonry-item-pinned', { bubbles: true }))
    }
  }

  override render() {
    const label = this.label || this.getAttribute('aria-label') || this.itemId || this.msg.t('tile')
    const controls = this.controls?.(label, this.msg.locale, this.moveHandle)
    return html`
      <div part="actions" class="actions">${controls?.start}<slot name="actions"></slot></div>
      ${controls?.over}
      <div part="content" class="content" tabindex="0" role="region" aria-label=${this.msg.t('content', label)}><slot></slot></div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-masonry-item': MasonryItem
  }
}
