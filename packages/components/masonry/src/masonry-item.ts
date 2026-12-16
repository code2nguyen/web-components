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
 * @parent c2-masonry
 * @slot default - Application-owned tile content.
 * @slot move-icon - Optional move-handle icon; an inline grip is provided by default.
 * @slot actions - Buttons for the tile, such as a menu, in its top-right corner after the move handle. They show with
 * the move handle, while the tile is hovered or has focus (see `--c2-masonry-item__actions--opacity`), and work whether
 * or not the container is `editable`. Put them on the item itself, beside its content, so a tile whose content is one
 * link can still carry a menu.
 * @event {Event} c2-masonry-item-pinned - Internal: `pinned` changed after the tile was placed, so the parent `c2-masonry` lays the tiles out again. Bubbles.
 * @csspart content - Keyboard-reachable scrolling region containing the application content.
 * @csspart controls - Group of edit-only move and resize controls.
 * @csspart actions - Top-right corner holding the move handle and the `actions` slot.
 * @csspart move-handle - Button that starts a move operation.
 * @csspart resize-handle - Keyboard-reachable bottom edge that starts a resize operation.
 * @csspart resize-edge - Pointer resize target on the right edge.
 * @csspart resize-corner - Pointer resize target on the bottom-right corner; drags change columns and rows together.
 * @cssproperty {color} [--c2-masonry-item--background=transparent] - Tile surface.
 * @cssproperty {border} [--c2-masonry-item--border=none] - Tile border.
 * @cssproperty {border-radius} [--c2-masonry-item--border-radius=0px] - Tile corner radius.
 * @cssproperty {box-shadow} [--c2-masonry-item--box-shadow=none] - Tile elevation.
 * @cssproperty {padding} [--c2-masonry-item__content--padding=0px] - Content inset.
 * @cssproperty {pixel} [--c2-masonry-item__controls--gap=4px] - Move-handle inset from the top and right borders.
 * @cssproperty {color} [--c2-masonry-item__controls--background=transparent] - Surface behind the move-handle corner.
 * @cssproperty {pixel} [--c2-masonry-item__handle--size=32px] - Move-handle hit target size.
 * @cssproperty {pixel} [--c2-masonry-item__actions--gap=4px] - Space between the move handle and the slotted actions.
 * @cssproperty {opacity} [--c2-masonry-item__actions--opacity=0] - Opacity of the actions while the tile is neither hovered nor focused; 1 keeps them always visible.
 * @cssproperty {pixel} [--c2-masonry-item__resize-handle--size=8px] - Invisible resize-edge hit-zone depth.
 * @cssproperty {color} [--c2-masonry-item__resize-edge__hover--color=rgb(37 99 235 / 35%)] - Right and bottom border color while the tile is hovered or focused.
 * @cssproperty {pixel} [--c2-masonry-item__handle--icon-size=16px] - Built-in move icon size.
 * @cssproperty {color} [--c2-masonry-item__handle--color=#18181b] - Move-handle foreground.
 * @cssproperty {color} [--c2-masonry-item__handle--background=transparent] - Move-handle surface.
 * @cssproperty {border-radius} [--c2-masonry-item__handle--border-radius=6px] - Edit-control corners.
 * @cssproperty {color} [--c2-masonry-item__handle__hover--background=transparent] - Hovered move-handle surface.
 * @cssproperty {outline} [--c2-masonry-item__handle__focus--outline=2px solid #2563eb] - Keyboard focus indicator.
 * @cssproperty {opacity} [--c2-masonry-item__dragging--opacity=0.92] - Active tile opacity.
 * @cssproperty {box-shadow} [--c2-masonry-item__dragging--box-shadow=0 12px 28px rgb(15 23 42 / 24%)] - Active tile elevation.
 */
@customElement('c2-masonry-item')
export class MasonryItem extends LitElement {
  static override styles = unsafeCSS(styles)

  /** The edit controls' labels and instructions in the nearest `lang` (English, or a language the app adds). */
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
   * Smallest row span a user resize, by pointer or keyboard, can reach: a positive integer, otherwise 1. It only stops
   * the tile shrinking while it is resized. An authored `rows` or a restored layout below it is left as it is, and such
   * a tile cannot be resized smaller than it already is.
   */
  @property({ type: Number, attribute: 'min-rows' }) minRows = 1

  /**
   * Smallest column span a user resize, by pointer or keyboard, can reach in any size range: a positive integer,
   * otherwise 1. It is capped at the range's column count (xs 1, sm 6, md 9, lg 12), so on xs it is always 1. Like
   * `min-rows`, it never rewrites an authored or restored span below it.
   */
  @property({ type: Number, attribute: 'min-cols' }) minCols = 1

  /**
   * Id of an element inside the tile that moves it, in place of the built-in move handle, which is then not drawn: a
   * button in the tile's own header, for example. Pressing it, or Enter or Space on it, starts a move exactly as on
   * the built-in handle. The element is the application's: label it ("Move Groceries"), show it only while the
   * container is `editable` if it should not show otherwise, and give it `touch-action: none` so a touch drag moves the
   * tile instead of scrolling the page. The resize edges stay as they are.
   */
  @property({ type: String, attribute: 'move-handle' }) moveHandle?: string

  /**
   * Keeps the tile in the group at the start of the container: pinned tiles always come before the others, in their
   * own order. A move keeps a pinned tile among the pinned ones and any other tile after them, and a pinned tile
   * authored or restored after an unpinned one is placed before it. Pin a tile the application keeps in view, such as a
   * pinned note; nothing about the look changes, so show the pin in the tile itself.
   */
  @property({ type: Boolean }) pinned = false

  protected override updated(changed: PropertyValues<this>): void {
    // A tile pinned or unpinned after it was placed moves to its group: the container lays the tiles out again.
    if (changed.has('pinned') && changed.get('pinned') !== undefined) {
      this.dispatchEvent(new Event('c2-masonry-item-pinned', { bubbles: true }))
    }
  }

  /** @internal Edit-mode state supplied only by the parent masonry container. */
  @property({ attribute: false }) editing = false

  override render() {
    const label = this.label || this.getAttribute('aria-label') || this.itemId || this.msg.t('tile')
    return html`
      <div part="actions" class="actions">
        ${
          this.editing && !this.moveHandle
            ? html`<button
                type="button"
                part="move-handle"
                data-masonry-action="move"
                aria-label=${this.msg.t('move', label)}
                aria-describedby="edit-instructions"
              >
                <slot name="move-icon"
                  ><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3h1M10 3h1M5 8h1M10 8h1M5 13h1M10 13h1" /></svg
                ></slot>
              </button>`
            : null
        }
        <slot name="actions"></slot>
      </div>
      ${
        this.editing
          ? html`<div part="controls" class="controls">
              <div part="resize-edge" class="resize-edge resize-edge--right" data-masonry-action="resize" data-masonry-edge="right"></div>
              <button
                type="button"
                part="resize-handle"
                class="resize-edge resize-edge--bottom"
                data-masonry-action="resize"
                data-masonry-edge="bottom"
                aria-label=${this.msg.t('resize', label)}
                aria-describedby="edit-instructions"
              ></button>
              <div part="resize-corner" class="resize-edge resize-edge--corner" data-masonry-action="resize" data-masonry-edge="corner"></div>
              <span id="edit-instructions" class="sr-only">${this.msg.t('instructions')}</span>
            </div>`
          : null
      }
      <div part="content" class="content" tabindex="0" role="region" aria-label=${this.msg.t('content', label)}><slot></slot></div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-masonry-item': MasonryItem
  }
}
