import { html, nothing, unsafeCSS, type TemplateResult } from 'lit'
import { property } from '@c2n/core/lit-helper.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
// Registers `c2-select` and its `c2-list-item` options, the rows-per-page control.
import '@c2n/select'
import '@c2n/list-item'
import { Pagination, type PaginationEventMap } from './pagination.js'
import { formatTemplate } from './format-template.js'
import { tablePaginationMessages } from './table-pagination-messages.js'
import styles from './table-pagination.scss?inline'

export interface PageSizeChangeEventDetail {
  /** Items per page now. */
  pageSize: number
  /** Items per page before the change. */
  previousPageSize: number
  /** The page shown after the change; the pagination keeps the first item of the old page visible. */
  page: number
}

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100]

/** `page-size-options="10,25,50"` or a JSON array, also as a string assigned to the property. */
const numberListConverter = {
  toAttribute: (value: number[]) => (Array.isArray(value) && value.length > 0 ? value.join(',') : null),
  fromAttribute: (value: string | null) => parseNumberList(value),
  fromProperty: (value: unknown) => (typeof value === 'string' ? parseNumberList(value) : value),
}

/** Invalid and non-positive entries are dropped. The brackets of a JSON array of numbers are the only difference. */
function parseNumberList(value: string | null): number[] {
  return (value ?? '')
    .trim()
    .replace(/^\[(.*)\]$/s, '$1')
    .split(',')
    .map((entry) => Number(entry.trim()))
    .filter((entry) => Number.isFinite(entry) && entry > 0)
}

/** Events fired by {@link TablePagination}, keyed for `addEventListener`. */
export interface TablePaginationEventMap extends PaginationEventMap {
  'page-size-change': CustomEvent<PageSizeChangeEventDetail>
}

export interface TablePagination {
  addEventListener: TypedAddEventListener<TablePagination, TablePaginationEventMap>
  removeEventListener: TypedRemoveEventListener<TablePagination, TablePaginationEventMap>
}

/**
 * The pagination of a table footer: a rows-per-page select, the range of items on show ("21–30 of 100") and two
 * arrows. Slotted in the `footer` of a `c2-table` it needs no wiring: the table pages its own rows, or asks its
 * `dataSource` for one page at a time.
 *
 * It is a `c2-pagination` without page numbers: the same `page`, `page-size`, `total-items`, `show-first-last`,
 * `page-change` event and labels, and the same behaviour in a table. The `--c2-pagination__nav--*` and
 * `__icon--*` variables style its arrows, `__label--*` its text, and the colour, background, border, radius, height,
 * hover and focus of `__item--*` its select.
 *
 * What is about the numbers and the visible labels has no effect here: `variant`, `sibling-count`, `boundary-count`,
 * `hide-nav-labels`, `page-template`, `page-label-template`, `jump-label-template` and `items`, the parts `item` and
 * `ellipsis`, and the variables `__ellipsis--*`, `__nav--gap`, `__nav--padding-*`, `__item--min-width`,
 * `__item--padding-*`, `__item--font-*` and `__item__selected--*`.
 *
 * The three groups stay on one line while they fit, and drop onto a second one in a narrow container.
 *
 * ```html
 * <c2-table-pagination total-items="100" page-size="10" page="3"></c2-table-pagination>
 * ```
 *
 * @tag c2-table-pagination
 *
 * @event {CustomEvent<PageSizeChangeEventDetail>} page-size-change - Fired after the user picks another rows-per-page value.
 *
 * @csspart label - The item range, or the text before the rows-per-page select.
 * @csspart page-size - The `c2-select` used to change the number of items per page.
 *
 * @cssproperty {pixel} [--c2-pagination--section-gap=24px] - Space between the rows per page, the range and the arrows.
 * @cssproperty {pixel} [--c2-pagination__label--gap=8px] - Space between the rows-per-page label and its select.
 * @cssproperty {pixel} [--c2-pagination__page-size-list--min-width=56px] - Floor for the rows-per-page dropdown: room for a three-digit option, so a one-digit one does not open a sliver.
 *
 * @internalcomponent c2-select
 * @internalcomponent c2-list-item
 */
@customElement('c2-table-pagination')
export class TablePagination extends Pagination {
  static override styles = [Pagination.styles, unsafeCSS(styles)]

  /** Rows-per-page choices, in the attribute as `10,25,50` or a JSON array. Empty hides the select. */
  @property({ attribute: 'page-size-options', converter: numberListConverter })
  pageSizeOptions: number[] = DEFAULT_PAGE_SIZE_OPTIONS

  /** Hide the rows-per-page select. */
  @property({ type: Boolean, attribute: 'hide-page-size' }) hidePageSize = false

  /** Hide the range status ("21–30 of 100"). */
  @property({ type: Boolean, attribute: 'hide-range' }) hideRange = false

  /**
   * Text before the rows-per-page select. A trailing colon is dropped from the select's accessible name. Unset, it is
   * the `pageSize` message ("Rows per page:"); an empty string shows no text, and the select keeps the message as its
   * accessible name. Reading it while unset gives `undefined`.
   */
  @property({ type: String, attribute: 'page-size-label' }) pageSizeLabel?: string

  /** Range status. Placeholders: `{start}`, `{end}`, `{total}`. Empty, it is the `range` message ("1–10 of 100"). */
  @property({ type: String, attribute: 'range-template' }) rangeTemplate = ''

  private readonly tableMsg = new LocalizeController(this, tablePaginationMessages)

  /** Picking another page size keeps the first item of the current page on screen, the way a table footer does. */
  private handlePageSizeChange(event: Event) {
    const detail = (event as CustomEvent<{ value: string[] }>).detail
    const next = Number(detail.value[0])
    const previousPageSize = this.pageSize
    if (!Number.isFinite(next) || next <= 0 || next === previousPageSize) return
    const firstItem = this.startIndex
    const previousPage = this.currentPage
    this.pageSize = next
    this.page = Math.floor(firstItem / next) + 1
    this.pagerHost?.pageSizeChanged(next)
    const page = this.currentPage
    this.dispatchEvent(
      new CustomEvent<PageSizeChangeEventDetail>('page-size-change', {
        bubbles: true,
        composed: true,
        detail: { pageSize: next, previousPageSize, page },
      }),
    )
    if (page !== previousPage) this.emitPageChange(previousPage)
  }

  private renderPageSize() {
    if (this.hidePageSize || this.pageSizeOptions.length === 0) return nothing
    const pageSizeLabel = this.pageSizeLabel ?? this.tableMsg.t('pageSize')
    const options = this.pageSizeOptions.includes(this.pageSize) ? this.pageSizeOptions : [...this.pageSizeOptions, this.pageSize].sort((a, b) => a - b)
    return html`<div class="c2-pagination-page-size">
      ${pageSizeLabel ? html`<span class="c2-pagination-label" part="label">${pageSizeLabel}</span>` : nothing}
      <c2-select
        class="c2-pagination-page-size-select"
        part="page-size"
        aria-label=${(pageSizeLabel || this.tableMsg.t('pageSize')).replace(/\s*:\s*$/, '')}
        ?disabled=${this.disabled}
        .value=${[String(this.pageSize)]}
        @selection-change=${this.handlePageSizeChange}
      >
        ${options.map((option) => html`<c2-list-item value=${String(option)}>${option}</c2-list-item>`)}
      </c2-select>
    </div>`
  }

  /** @internal */
  protected override renderControls(page: number, count: number): TemplateResult {
    const total = this.totalItems
    const start = total > 0 ? this.startIndex + 1 : 0
    return html`
      ${this.renderPageSize()}
      ${
        this.hideRange
          ? nothing
          : html`<span class="c2-pagination-label" part="label" aria-live="polite"
              >${this.rangeTemplate ? formatTemplate(this.rangeTemplate, { start, end: this.endIndex, total }) : this.tableMsg.t('range', start, this.endIndex, total)}</span
            >`
      }
      <div class="c2-pagination-arrows">
        ${this.showFirstLast ? this.renderFirst(page) : nothing} ${this.renderPrevious(page, false)} ${this.renderNext(page, count, false)}
        ${this.showFirstLast ? this.renderLast(page, count) : nothing}
      </div>
    `
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-table-pagination': TablePagination
  }
}
