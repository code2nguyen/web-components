import { LitElement, html, isServer, nothing, unsafeCSS, type PropertyValues } from 'lit'
import { arrayPropertyConverter, property } from '@c2n/core/lit-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import { state } from 'lit/decorators.js'
import { SlotPresenceController } from '@c2n/core/dom-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { styleMap } from 'lit/directives/style-map.js'
import './description-item.js'
import type { DescriptionHighlight } from './description-item.js'
import styles from './description-list.scss?inline'

export { DescriptionItem, DescriptionValue } from './description-item.js'
export type { DescriptionEditor, DescriptionItemEditEventDetail } from './description-item.js'
export type { DescriptionHighlight } from './description-item.js'

/** Detail of the `selection-change` event of {@link DescriptionList}. */
export interface DescriptionListSelectionChangeEventDetail {
  /** Index of the value column now selected — the new `selected-column` — or `null` when none is. */
  column: number | null
}

/** Events fired by {@link DescriptionList}, keyed for `addEventListener`. */
export interface DescriptionListEventMap {
  'selection-change': CustomEvent<DescriptionListSelectionChangeEventDetail>
}

export interface DescriptionList {
  addEventListener: TypedAddEventListener<DescriptionList, DescriptionListEventMap>
  removeEventListener: TypedRemoveEventListener<DescriptionList, DescriptionListEventMap>
}

/**
 * Read-only key/value pairs for a detail page: the Descriptions of antd and the DescriptionList of Polaris. Each
 * `c2-description-item` child is one pair. The items flow into as many columns as fit, up to
 * `--c2-description-list__grid--columns`, each at least `--c2-description-list__grid--min-column-width` wide, so the
 * same markup is three columns on a wide page and one on a phone without a media query. An item spans the full row
 * with `--c2-description-item--grid-column: 1 / -1`.
 *
 * Whether a label sits above its value or beside it is CSS too: `--c2-description-item__label--width` set to a
 * length puts the label beside the value, and the value still wraps under it when the item is narrower than the
 * label plus `--c2-description-item__value--min-width`. Set the item variables on the list and every item inherits them.
 *
 * Items with several values (`c2-description-value` children) line up in columns; `value-labels` names those
 * columns in a header row and `label-heading` heads the label column. Style the row through `--c2-description-list__value-header--*`
 * (or the `value-header` part), or hide it with `--c2-description-list__value-header--display: none`. The header hides itself when the values stack,
 * and each value then shows its column name. A list with value columns lays its items out in a single column.
 *
 * Items with several values also compare them, for a comparison matrix or the two versions of a record:
 * `highlight="max"` or `"min"` marks the best value of each item (an item's own `highlight` overrides the list's, so
 * a price can be `min` in a list of `max`), `highlight="different"` marks every value that differs from the first
 * column, and `differences-only` hides the items whose values are all equal. Each item whose values differ carries
 * the custom state `different` (`c2-description-item:state(different)`), and each highlighted value the state
 * `highlighted`. `selected-column` marks one value column, and `column-selectable` turns the column names into
 * toggle buttons that select it and fire `selection-change`.
 *
 * `c2-description-group` children (imported from `@c2n/components/description-list/description-group`) are titled
 * sections of items, collapsible if wanted: a record's properties by topic, or the steps of a calculation closed by
 * `kind="subtotal"` items and a `kind="total"`. With an `editor` on its
 * items the list is a property inspector, each value editable in place (see `c2-description-item`); put an "Add
 * property" button in the `actions` slot.
 *
 * The list is exposed as a `list` and every item as a `listitem` holding a `term` and its `definition`.
 *
 * ```html
 * <c2-description-list aria-label="Customer">
 *   <c2-description-item label="Name">Ada Lovelace</c2-description-item>
 *   <c2-description-item label="Email">ada@example.com</c2-description-item>
 *   <c2-description-item label="Plan">Business</c2-description-item>
 * </c2-description-list>
 * ```
 *
 * @tag c2-description-list
 *
 * @slot - The `c2-description-item` pairs.
 * @slot heading - Title shown above the pairs, such as `<h3>Billing details</h3>`.
 * @slot actions - Controls shown at the end of the header row, such as an Edit button.
 *
 * @csspart header - The header row above the grid. It contains the heading slot and, at its end, the actions slot; hidden while both slots are empty.
 * @csspart grid - The grid the items are laid out in.
 * @event {CustomEvent<DescriptionListSelectionChangeEventDetail>} selection-change - A column name was pressed with `column-selectable` set. `detail.column` is the new `selected-column`, or `null` once it is pressed again. Does not bubble.
 *
 * @csspart value-header - The row of column names drawn from `value-labels`, aligned with the items' value columns. Hidden while the values stack.
 *
 * @cssproperty {number} [--c2-description-list__grid--columns=3] - Most columns the items flow into.
 * @cssproperty {pixel} [--c2-description-list__grid--min-column-width=200px] - Narrowest a column gets before the items wrap to fewer columns.
 * @cssproperty {pixel} [--c2-description-list__grid--column-gap=24px]
 * @cssproperty {pixel} [--c2-description-list__grid--row-gap=16px]
 *
 * @cssproperty {padding} [--c2-description-list__container--padding=0px]
 * @cssproperty {border} [--c2-description-list__container--border=none]
 * @cssproperty {border-radius} [--c2-description-list__container--border-radius=0px]
 * @cssproperty {color} [--c2-description-list__container--background-color=transparent]
 * @cssproperty {font-family} [--c2-description-list__container--font-family=inherit]
 *
 * @cssproperty {pixel} [--c2-description-list__header--gap=12px] - Space between the heading and the actions.
 * @cssproperty {pixel} [--c2-description-list__header--margin-bottom=16px] - Space between the header and the pairs.
 * @cssproperty {padding} [--c2-description-list__header--padding=0px]
 * @cssproperty {border} [--c2-description-list__header--border-bottom=none]
 * @cssproperty {color} [--c2-description-list__header--color=#18181b]
 * @cssproperty {pixel} [--c2-description-list__header--font-size=16px]
 * @cssproperty {font-weight} [--c2-description-list__header--font-weight=600]
 *
 * @cssproperty {display} [--c2-description-list__value-header--display=flex] - `none` removes the row of column names; stacked values still show theirs.
 * @cssproperty {color} [--c2-description-list__value-header--color=#18181b]
 * @cssproperty {pixel} [--c2-description-list__value-header--font-size=14px]
 * @cssproperty {font-weight} [--c2-description-list__value-header--font-weight=600]
 * @cssproperty {padding} [--c2-description-list__value-header--padding-bottom=8px]
 * @cssproperty {border} [--c2-description-list__value-header--border-bottom=1px solid #e4e4e7]
 * @cssproperty {pixel} [--c2-description-list__value-header--margin-bottom=0px]
 * @cssproperty {border-radius} [--c2-description-list__value-header__cell--border-radius=4px] - Corners of a column name that is a button, drawn around it by `--outset`.
 * @cssproperty {pixel} [--c2-description-list__value-header__cell--outset=4px] - How far the hover and selected background reaches around a column name, without moving it.
 * @cssproperty {color} [--c2-description-list__value-header__cell__hover--background-color=#f4f4f5]
 * @cssproperty {color} [--c2-description-list__value-header__cell__selected--background-color=#f4f4f5] - Matches the selected values' `--c2-description-value__selected--background-color`.
 * @cssproperty {color} [--c2-description-list__value-header__cell__selected--color=#0265dc]
 * @cssproperty [--c2-description-list__value-header__cell__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 *
 * @slotcomponent c2-description-item
 * @accepts default c2-description-item
 * @slotcomponent c2-description-group
 * @accepts default c2-description-group
 */
@customElement('c2-description-list')
export class DescriptionList extends LitElement {
  static override styles = unsafeCSS(styles)

  // Semantics live on ElementInternals, not host attributes: an attribute the element writes on itself is one the
  // server never rendered, and React reports it as a hydration mismatch. An author-set attribute still wins.
  private readonly internals = this.attachInternals()

  /** Names of the value columns, for items with `c2-description-value` children. Separate them with `;` in the attribute. */
  @property({ attribute: 'value-labels', converter: arrayPropertyConverter }) valueLabels: string[] = []

  /** Heading of the label column, shown before the `value-labels`. */
  @property({ attribute: 'label-heading' }) labelHeading = ''

  /**
   * Marks values of the items with several: `max` or `min` the best numeric value of each item, `different` every
   * value that differs from the first column. An item's own `highlight` overrides it. The number compared is the
   * first one in each value's `value` attribute, else in its text (`1,240.50` reads as 1240.5); set `value` when the
   * text holds several numbers, a unit to convert or a decimal comma. A highlighted value in the selected column shows
   * the highlight.
   */
  @property() highlight: DescriptionHighlight = ''

  /** Hides the items whose `c2-description-value`s are all equal. Items with a single value always show. */
  @property({ type: Boolean, attribute: 'differences-only' }) differencesOnly = false

  /**
   * Index of the selected value column, whose values carry the `selected` state; `null` when none is. While the
   * values stack the column names hide, so a narrow layout selects through this property rather than the buttons.
   */
  @property({ type: Number, attribute: 'selected-column' }) selectedColumn: number | null = null

  /** Turns the column names of `value-labels` into toggle buttons that set `selected-column`. */
  @property({ type: Boolean, attribute: 'column-selectable' }) columnSelectable = false

  @state() private valuesStacked = false

  private readonly slotPresence = new SlotPresenceController(this, ['heading', 'actions'])

  private headerObserver?: ResizeObserver
  private observedHeader: Element | null = null
  private headerFrame = 0

  override connectedCallback() {
    super.connectedCallback()
    this.internals.role = 'list'
    if (this.observedHeader) this.headerObserver?.observe(this.observedHeader)
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.headerObserver?.disconnect()
    cancelAnimationFrame(this.headerFrame)
  }

  protected override updated(changed: PropertyValues<this>) {
    // Items read their column names and comparison settings from the list when they lay out their values.
    if (changed.has('valueLabels') || changed.has('highlight') || changed.has('differencesOnly') || changed.has('selectedColumn')) {
      for (const item of this.querySelectorAll('c2-description-item, c2-description-group'))
        // A section's module may not have loaded yet (it is its own entry): it reads the settings once it upgrades.
        if (item.parentElement?.closest('c2-description-list') === this && typeof (item as LitElement).requestUpdate === 'function')
          (item as LitElement).requestUpdate()
    }
    this.observeHeader()
  }

  private observeHeader() {
    if (isServer) return
    const cells = this.renderRoot.querySelector('.value-header__values')
    if (cells === this.observedHeader) return
    this.headerObserver?.disconnect()
    this.observedHeader = cells
    if (!cells) return
    // The header collapses its height but keeps its width while hidden, so it keeps measuring the same wrap as the items.
    this.headerObserver ??= new ResizeObserver(() => {
      cancelAnimationFrame(this.headerFrame)
      this.headerFrame = requestAnimationFrame(() => {
        const tops = [...(this.observedHeader?.children ?? [])].map((cell) => Math.round(cell.getBoundingClientRect().top))
        this.valuesStacked = tops.some((top) => top !== tops[0])
      })
    })
    this.headerObserver.observe(cells)
  }

  private selectColumn(column: number) {
    this.selectedColumn = this.selectedColumn === column ? null : column
    this.dispatchEvent(new CustomEvent('selection-change', { detail: { column: this.selectedColumn } }))
  }

  private renderValueHeader() {
    const labels = this.valueLabels ?? []
    if (!labels.length) return nothing
    const selectable = this.columnSelectable
    // A plain header repeats what every value already announces as its caption, so only buttons are exposed.
    return html`
      <div class=${classMap({ 'value-header': true, 'is-stacked': this.valuesStacked })} part="value-header" aria-hidden=${selectable ? nothing : 'true'}>
        <div class="value-header__label" aria-hidden="true">${this.labelHeading || nothing}</div>
        <div class="value-header__values" style=${styleMap({ '--_count': String(labels.length) })}>
          ${labels.map((label, index) => {
            const selected = this.selectedColumn === index
            return html`<div class=${classMap({ 'value-header__cell': true, 'is-selected': selected })}>
              ${
                selectable
                  ? html`<button
                      type="button"
                      class="value-header__button"
                      aria-pressed=${selected ? 'true' : 'false'}
                      @click=${() => this.selectColumn(index)}
                    >
                      ${label}
                    </button>`
                  : label
              }
            </div>`
          })}
        </div>
      </div>
    `
  }

  override render() {
    const hasHeader = this.slotPresence.has('heading') || this.slotPresence.has('actions')
    const hasValueColumns = (this.valueLabels ?? []).length > 0
    return html`
      <div class=${classMap({ 'c2-description-list': true, 'has-value-columns': hasValueColumns })}>
        <div class=${classMap({ header: true, 'has-actions': this.slotPresence.has('actions') })} part="header" ?hidden=${!hasHeader}>
          <div class="heading"><slot name="heading" @slotchange=${this.slotPresence.handleSlotChange}></slot></div>
          <div class="actions"><slot name="actions" @slotchange=${this.slotPresence.handleSlotChange}></slot></div>
        </div>
        ${this.renderValueHeader()}
        <div class="grid" part="grid"><slot></slot></div>
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-description-list': DescriptionList
  }
}
