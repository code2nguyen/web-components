import { LitElement, html, isServer, nothing, unsafeCSS, type CSSResultGroup, type PropertyValues } from 'lit'
import { query, state } from 'lit/decorators.js'
import { customElement } from '@c2n/core/element-helper.js'
import type { TypedAddEventListener, TypedRemoveEventListener } from '@c2n/core/event-helper.js'
import { classMap } from 'lit/directives/class-map.js'
import { ifDefined } from 'lit/directives/if-defined.js'
import { guard } from 'lit/directives/guard.js'
import { live } from 'lit/directives/live.js'
import { repeat } from 'lit/directives/repeat.js'
import { styleMap } from 'lit/directives/style-map.js'
import styles from './table.scss?inline'
import { property, jsonPropertyConverter, arrayPropertyConverter } from '@c2n/core/lit-helper.js'
import { VirtualScrollController, type VirtualScrollRange } from '@c2n/core/controllers/virtual-scroll.js'
import { SlotPresenceController, unwrapContents } from '@c2n/core/dom-helper.js'
import { LocalizeController } from '@c2n/core/localize.js'
import { filterOperatorMessages, tableMessages } from './messages.js'
import { observeDataState, type DataStateChangeDetail, defaultCompare } from '@c2n/core/data-helper.js'
import { compileFilterGroup, filterConditionComplete, type FilterGroup } from '@c2n/core/filter-model.js'
import { provideContextMenuData } from '@c2n/core/context-menu-helper.js'
import { provide } from '@lit/context'
import { PAGER_CONNECT_EVENT, pagerContext, type PagerConnectEventDetail, type PagerContext } from '@c2n/core/contexts/pager.js'
import { COLUMN_CHANGE_EVENT, TableColumn } from './table-column.js'
import {
  getFieldValue,
  sortModelConverter,
  type SortDirection,
  type SortModel,
  type TableCellChangeEventDetail,
  type TableCellContext,
  type TableCellError,
  type TableCellEventDetail,
  type TableCellOption,
  type TableChanges,
  type TableCellFlag,
  type TableCellPartResolver,
  type TableColumnConfig,
  type TableColumnFilter,
  type TableColumnState,
  type TableColumnStateChangeEventDetail,
  type TableHeaderGroup,
  type ColumnPin,
  type TableColumnResizeEventDetail,
  type TableFilterChangeEventDetail,
  type TableFilters,
  type TableDataSource,
  type TableDetailRenderer,
  type TableDetailToggleEventDetail,
  type TableRangeChangeEventDetail,
  type TableRenderedRow,
  type TableRow,
  type TableRowTransaction,
  type TableRowEventDetail,
  type TableRowPartResolver,
  type TableRowRule,
  type TableRowsChangeEventDetail,
  type TableRowsRequest,
  type TableViewState,
  type TableViewExpansionState,
  type TableStateChangeEventDetail,
  type TableExportOptions,
  type TableExportData,
  type TableExportRequest,
  type TableFilterValue,
  type TableRowStyler,
  type TableRowSelectable,
  type TableSortStep,
  type TableSelectionChangeEventDetail,
  type TableSelectionScope,
  type TableSortChangeEventDetail,
} from './table-types.js'

import {
  aggregate,
  CHEVRON,
  columnKey,
  copyColumn,
  headerGroupPath,
  filterText,
  rowKeyListConverter,
  rowKeysConverter,
  SELECTION_FIELD,
  toNumber,
  type PinPlacement,
  type TableRowLevel,
} from './table-shared.js'
import { numberValue } from './number-value.js'
import { activeFilter, compileColumnCondition, compileColumnFilter, filterTypeOf } from './table-query.js'
import { columnSort, restoreViewState, sortMatches } from './table-state.js'
import '@c2n/checkbox'
import '@c2n/spinner'
import type { Checkbox } from '@c2n/checkbox'
import type { EditTrigger, TableEditing } from './table-editing.js'
import type { RowsAnimation } from './table-animation.js'
import type { TableFilter } from './table-filter.js'
import type { TableBulk } from './table-bulk.js'
import { VariableRowWindow, detailCountBefore, sameRange } from './table-variable-window.js'

// Framework-free: `useRenderedRows` in `@c2n/components/react` and `@c2n/components/vue` is built on it, and any other framework
// (Svelte, Solid, Angular, plain DOM) subscribes with it directly. It imports nothing at runtime.
export { subscribeRenderedRows, type RenderedRowsListener } from './rendered-rows.js'

export type TableSelectionMode = 'none' | 'single' | 'multiple'
export type TableVirtualMode = 'auto' | 'always' | 'never' | 'variable'

type RowTransactionView = { before: TableRow[]; after: TableRow[]; replaced: Set<TableRow>; inserted: TableRow[]; positions: Map<string, number> }

/** Floor of a flexible track and of a column being resized, unless the column sets `minWidth`. */
const DEFAULT_MIN_WIDTH = 64
/** A plain flexible track such as `1fr` or `2.5fr`. */
const FLEX_TRACK = /^\s*\d*\.?\d+fr\s*$/
/** Fixed tracks whose sizes do not depend on the mounted cell contents. */
const FIXED_COLUMN_TRACK = /^(?:\d*\.?\d+px|minmax\(\s*\d*\.?\d+px\s*,\s*\d*\.?\d+(?:fr|px)\s*\))$/
/** A track with a flexible part anywhere in it, such as `2fr` or `minmax(200px, 2fr)`. */
const HAS_FLEX = /\d\s*fr\b/

const HEADER_ROW = -1

/** Tracks independent of the content of currently mounted rows or cells. */
function stableTracks(columns: TableColumnConfig[]): boolean {
  return columns.every(
    (column) => column.field === SELECTION_FIELD || FLEX_TRACK.test(column.width || '1fr') || FIXED_COLUMN_TRACK.test(column.width?.trim() ?? ''),
  )
}
function isFilterSlot(slot: string | null | undefined): boolean {
  return Boolean(slot?.startsWith('filter:') || slot?.startsWith('inline-filter:'))
}
/** Row index of the summary row in `focusedCell`; body rows are numbered from 0 and the header is `HEADER_ROW`. */
const SUMMARY_ROW = -2
/** No detail panel is open: the one value `#detailLines` returns for it, so the windowing takes its short path. */
const NO_LINES: number[] = []
/** No rows: one array, so a cache keyed on the rows keeps hitting while there are none. */
const NO_ROWS: TableRow[] = []
/** Whether the browser can keep a closed panel findable (`hidden="until-found"`), which it tells by firing `beforematch`. */
const FINDABLE = typeof HTMLElement !== 'undefined' && 'onbeforematch' in HTMLElement.prototype

export type TableSummaryScope = 'all' | 'page'

const FUNNEL = html`<svg
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" />
</svg>`

/**
 * The attributes of the variants, with the property that marks an element owning them and the variant that does. An
 * element given one it does not own (`children-field` on `c2-group-table`) says where it went, once per attribute.
 */
const VARIANT_ATTRIBUTES: [attribute: string, property: string, variant: string][] = [
  ['group-by', 'groupBy', 'group-table'],
  ['group-display', 'groupDisplay', 'group-table'],
  ['subtotal-label', 'subtotalLabel', 'group-table'],
  ['hide-grand-total', 'hideGrandTotal', 'group-table'],
  ['expanded-groups', 'expandedGroups', 'group-table'],
  ['children-field', 'childrenField', 'tree-table'],
  ['expanded-rows', 'expandedRows', 'tree-table'],
  ['tree-expanded', 'treeExpanded', 'tree-table'],
]
const warnedVariants = new Set<string>()

interface SummaryCell {
  column: TableColumnConfig
  index: number
  span: number
}

/**
 * The legend entry of `value` in a column's `options`. Compared as text, as `count-value` does: JSON in an attribute
 * makes `"4"` and `4` easy to mix between the rows and the legend.
 */
function optionOf(column: TableColumnConfig, value: unknown): TableCellOption | undefined {
  const text = String(value)
  return column.options?.find((entry) => String(typeof entry === 'object' ? entry.value : entry) === text)
}

export interface TablePageChangeEventDetail {
  /** The page now shown, 1-based. */
  page: number
  /** The page shown before. */
  previousPage: number
  /** Rows per page. */
  pageSize: number
  /** Total number of pages. */
  pageCount: number
  /** Index of the first row of the page, and how many were asked for — the `getRows` request that follows. */
  start: number
  count: number
  /** Total rows the data source reports. */
  totalRows: number
}

function numberFormatOptions(base: Intl.NumberFormatOptions, extra: Record<string, unknown> | undefined): Intl.NumberFormatOptions {
  return Object.assign({}, base, extra ?? {})
}

/**
 * The column's default style for `format`, and the same written as parts. `Intl` refuses `dateStyle` or `timeStyle`
 * next to any part, so `format-options` naming one get the parts instead: a date part (`year`, `month`, `day`)
 * replaces the date's, a time part the time's, and `weekday`, `era` or `timeZoneName` add to them.
 */
const DATE_PARTS = { year: 'numeric', month: 'short', day: 'numeric' } as const
const TIME_PARTS = { hour: 'numeric', minute: '2-digit' } as const

function dateFormatOptions(base: Intl.DateTimeFormatOptions, extra: Record<string, unknown> | undefined): Intl.DateTimeFormatOptions {
  const keys = Object.keys(extra ?? {})
  const has = (parts: string[]) => keys.some((key) => parts.includes(key))
  if (!has(['weekday', 'era', 'year', 'month', 'day', 'dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits', 'timeZoneName']))
    return Object.assign({}, base, extra ?? {})
  return Object.assign(
    {},
    base.dateStyle && !has(['year', 'month', 'day']) ? DATE_PARTS : {},
    base.timeStyle && !has(['hour', 'minute', 'second', 'dayPeriod', 'fractionalSecondDigits']) ? TIME_PARTS : {},
    extra,
  )
}

function humanize(field: string): string {
  const last = field.split('.').pop() ?? field
  const spaced = last.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/** Events fired by {@link Table}, keyed for `addEventListener`. */
export interface TableEventMap {
  'data-state-change': CustomEvent<DataStateChangeDetail>
  'selection-change': CustomEvent<TableSelectionChangeEventDetail>
  'sort-change': CustomEvent<TableSortChangeEventDetail>
  'row-click': CustomEvent<TableRowEventDetail>
  'row-activate': CustomEvent<TableRowEventDetail>
  'cell-click': CustomEvent<TableCellEventDetail>
  'column-resize': CustomEvent<TableColumnResizeEventDetail>
  'column-state-change': CustomEvent<TableColumnStateChangeEventDetail>
  'state-change': CustomEvent<TableStateChangeEventDetail>
  'page-change': CustomEvent<TablePageChangeEventDetail>
  'range-change': CustomEvent<TableRangeChangeEventDetail>
  'detail-toggle': CustomEvent<TableDetailToggleEventDetail>
  'cell-change': CustomEvent<TableCellChangeEventDetail>
  'filter-change': CustomEvent<TableFilterChangeEventDetail>
  'rows-change': CustomEvent<TableRowsChangeEventDetail>
}

export interface Table {
  addEventListener: TypedAddEventListener<Table, TableEventMap>
  removeEventListener: TypedRemoveEventListener<Table, TableEventMap>
}

/**
 * A data grid: a scrolling, virtualized table built from a `rows` array (or an async `dataSource`) and a set of
 * `c2-table-column` definitions given as light-DOM children. Sorting, row selection, column pinning, column resizing
 * and keyboard navigation are built in; every cell can be rendered by a function, so a cell body can be any markup —
 * including other c2 components.
 *
 * Rows and columns are readable from markup as JSON attributes as well as from script as properties, so a table can be
 * authored without a build step:
 *
 * ```html
 * <c2-table row-key="id" selection="multiple" checkbox-selection sortable stripe style="height: 320px">
 *   <c2-table-column field="name" header="Name" width="2fr" pinned="start"></c2-table-column>
 *   <c2-table-column field="score" header="Score" width="120px" align="end" format="number"></c2-table-column>
 * </c2-table>
 * ```
 *
 * **Layout.** The table is one CSS grid: the header row and every body row are grid items using `grid-template-columns:
 * subgrid`, so columns stay aligned without any scroll syncing, and pinned columns are `position: sticky` cells rather
 * than separate containers. Give the host a height (or `--c2-table--max-height`) — the body scrolls inside it.
 *
 * **Styling one column.** Every cell carries two parts named after its column — `cell-<field>` on the cell box and
 * `cell-content-<field>` on the text inside it — so a single column can be given its own colour, alignment or pill
 * shape from outside: `::part(cell-content-status) { border-radius: 999px; background: #f4f4f5 }`. Rows are
 * `::part(row)` and `::part(row-selected)`.
 *
 * **Styling renderer output.** What `renderCell` returns is placed in the table's own shadow root,
 * so a page stylesheet cannot select it — but a `part` it carries is exposed as-is: return
 * `` html`<span part="badge badge-${row.status}">…</span>` `` (or a node with that attribute) and style it with
 * `c2-table::part(badge)`. A part cannot be combined with an attribute or class selector, so encode the variant in the
 * part name itself. Content slotted through a `cell-slot` column stays in the light DOM and takes page styles directly.
 *
 * **Styling one row.** `::part(row)` cannot be conditioned on row data (`::part()` takes no attribute selector), so
 * `rowPart` adds part names of your own to a row from its data: `` table.rowPart = ({ row }) => row.failed ?
 * 'row-failed' : undefined `` makes `c2-table::part(row-failed) { background: #fef2f2 }` work. `rowStyle` sets inline
 * styles from the same context instead.
 *
 * **Virtualization** windows rows to the visible range plus overscan. The default uses a uniform measured row height;
 * `virtual="variable"` measures each mounted flat or tree row and its open detail. `row-height` estimates unmeasured
 * rows. It turns on automatically past `virtual-threshold` rows; `virtual="always"` and `virtual="never"` force it.
 * `range-change` reports the rows in the window and `renderedRange` holds the last one.
 *
 * **Wrapping cells.** Cells clip their text to one line by default, which is what a windowed grid of uniform rows needs.
 * `wrap` lets body cells grow instead: text wraps, rows take the height of their tallest cell (at least
 * `--c2-table__row--height`), cell content is top-aligned with `--c2-table__cell__wrap--padding` and no longer
 * clipped. `wrap` turns uniform virtualization off. Use `virtual="variable"` with content-independent column widths
 * to measure wrapped rows as they enter the window. Active grouping and animated transitions keep their existing layout.
 *
 * **Realtime updates.** Add `animate-updates` when replacing `rows` with successive snapshots. Matching rows are found
 * by `row-key` (or index), and their finite numeric fields are interpolated over `update-duration`. With a stable key,
 * added rows expand in and deleted rows collapse out. Nested numbers in arrays and objects animate too, so a custom
 * `renderCell` such as a sparkline receives the same transient row as the formatted cells around it. Add
 * `highlight-updates` to pulse row backgrounds, and optionally choose its numeric direction with
 * `update-highlight-field`. Only rendered rows are interpolated, and reduced-motion preferences are respected. The
 * code loads once `animate-updates` is set; a snapshot assigned before it arrives waits for it, so it animates too.
 *
 * **Row keys.** Selection, `value` and events name a row by its key: the `row-key` field of the row (or
 * `getRowKey(row)`) as a string, so `{ id: 7 }` is `"7"`. Without a `row-key` the key is the row's position, which
 * points at another row after a sort, so set one on any selectable table. `keyOf(row)`, `isSelected(row)`,
 * `selectRows(rows)` and `deselectRows(rows)` work from the rows themselves when the key rule is beside the point.
 * The header checkbox selects the rows on show (the page, while paginated); `bulk-select` adds a caret beside it with
 * a menu of this page, all N rows and none, loaded on first use. `selectPage()` and `selectAll()` do the same from
 * script, and `selectionScope` (with `detail.scope`) says which the user chose: with a `dataSource`, `all` means every
 * row the source holds, though `value` only has the loaded keys.
 *
 * **Summary row.** Give a column `summary="sum"` (or `avg`, `min`, `max`, `count`, or a function of the rows) and the
 * table adds a totals row below the body. It is a row of the same grid, so every value sits under its own column
 * whatever the order, width or pinning, is formatted with the column's `format`, and stays in view while the body
 * scrolls. Values are keyed by the column's `id`, which defaults to its `field`; `summary-label` puts text such as
 * `Total` in a column with no value and `summary-span` stretches it across the columns after it. Aggregates cover
 * every row (`summary-scope="page"` limits them to the page on show). A `dataSource` only holds the rows it has
 * fetched, so give it the server's totals through `summaryValues` instead, which also overrides any computed value:
 *
 * ```html
 * <c2-table summary-values='{"amount": 128450.5}'>
 *   <c2-table-column field="name" summary-label="Total"></c2-table-column>
 *   <c2-table-column field="amount" format="currency" align="end"></c2-table-column>
 *   <c2-table-column field="qty" align="end" summary="sum"></c2-table-column>
 * </c2-table>
 * ```
 *
 * **Row detail.** `detail-height="240"` gives every row a chevron in the first column that opens a panel of that
 * height under the row (master/detail). The panel is filled by `renderDetail` (`{ row, rowIndex, key }`), which runs
 * when the row opens, or, without it, from a child in the row's slot (`slot="detail:{key}"`), which find-in-page
 * reaches while the row is closed and opens. Keys pressed inside a panel belong to its content. Rows open with a click on the chevron,
 * Alt+↓ and Alt+↑ on the row, `expandDetail()` or `expanded-details` (the keys of the open rows), and `detail-toggle`
 * reports a click or a key. The height is declared so the table keeps windowing its rows: an open panel adds a known
 * offset. With `detail-auto-height` a panel grows to its content; `virtual="variable"` measures it and uses
 * `detail-height` as an estimate. Give the rows a `row-key`. `c2-group-table` ignores details while its rows are
 * grouped, `c2-tree-table` while they are a tree.
 *
 * **Editing.** `editable` lets the user change the cells of every column with an `editor` (`text`, `number`, `date`,
 * `url`, `select` with its `options`, or `checkbox`), or a `renderEditor` of its own. Enter, F2, a double click or
 * typing opens one editor over the cell (never one input per cell, so a long table scrolls as fast as before); Enter
 * commits and moves down, Tab across, Escape cancels, Delete clears. A wrong value keeps the focus on its cell, and a
 * note beside it says why; the note comes back whenever the cell has the focus or the pointer (`invalid-message`). A block copied from a spreadsheet pastes from the
 * focused cell, adding rows past the last. Each change fires the cancelable `cell-change`, goes through `rowRule`, and
 * replaces the row with a copy and `rows` with a new array (`rows-change`): the application's objects are never
 * mutated. Changed cells are marked (`cell-dirty`), invalid ones too (`required`, the editor's type, the column's
 * `validate`; `cell-invalid`), and `getChanges()`, `acceptChanges()`, `revertChanges()`, `validate()`, `addRow()`,
 * `duplicateRow()` and `deleteRows()` are what a toolbar's buttons call. `isCellEditable` locks cells by row. The
 * editing code loads on the first edit. Not applied to a `dataSource`.
 *
 * ```html
 * <c2-table row-key="id" editable>
 *   <c2-table-column field="item" editor="text" required></c2-table-column>
 *   <c2-table-column field="qty" editor="number" align="end" summary="sum"></c2-table-column>
 *   <c2-table-column field="status" editor="select" options='["Open","Done"]'></c2-table-column>
 * </c2-table>
 * ```
 *
 * **Filters and comparisons.** `filterable` (on the table or a column) puts a filter in a column's header: a click,
 * or Alt+↓ on the header, opens the column's values with their counts, a search, the sort buttons and Clear, loaded
 * on first use. The choice lands in `filters` (`{ "status": { "include": ["Paid"] } }`, settable from markup too) and
 * `filter-change`; a `dataSource` receives it in `getRows`. `baseline` takes the rows to compare with, such as the last
 * payroll run: a column with `compare="delta"` (or `percent`) shows each cell's change, the previous value as its
 * tooltip, and `variance-threshold="0.1"` marks a cell that moved by more than 10% (`cell-variance`).
 *
 * **Range flags.** `reference-range="low,high"` on a column flags a value outside its row's normal range with `L` or
 * `H`, and `critical-range` with `LL` or `HH`, as a lab report does: each limit is a number or the row field holding
 * it. `c2-flowsheet` (`@c2n/table/flowsheet.js`) builds on them: a measure per row and a column per reading time.
 *
 * **Statuses and ledgers.** `format="status"` draws each value as a mark and a label from the column's `options`
 * (`{ "value": "fail", "label": "Failed", "color": "#dc2626", "glyph": "✕" }`), so a grid of controls or skills
 * reads as a status matrix; `summary="tally"` counts each status under its column, and a column with `count-value`
 * counts the statuses of a row that hold that value. `running="credit,-debit"` makes a running total, such as an
 * account balance, from `opening` and the fields named, over the rows in their sorted order, and `summary="last"`
 * puts the closing balance in the summary row. Both are computed once when the rows change, not while scrolling.
 *
 * Wrapped in a `c2-context-menu`, a right-clicked or long-pressed body cell answers the menu's request with the same
 * detail as `cell-click` (`row`, `rowIndex`, `key`, `column`, `value`), which the menu passes on as `context.data`
 * with this table as `context.source`, so `renderContextMenu` can build the rows for that cell. The cell also takes
 * the keyboard focus.
 *
 * @tag c2-table
 *
 * @slot default - The column definitions: `c2-table-column` elements. They render nothing themselves.
 * @slot toolbar - Bar above the header for a title, `c2-search-field`, `c2-text-field`, `c2-filter-builder` or a column chooser made from `c2-menu` and `c2-menu-item`. Hidden when empty.
 * @slot footer - Bar below the rows, for a row count, or a `c2-table-pagination` (or a `c2-pagination`) that pages the rows. Hidden when empty.
 * @slot empty - Replaces the built-in "no rows" message.
 * @slot loading - Replaces the built-in spinner shown while the first rows load. A text written directly in the slotted element, and anything that fits, is centred in what is seen of the table; wider content, such as the shapes of the rows to come (`width: 100%`), keeps to the columns and scrolls with them.
 * @slot error - Replaces the built-in message shown when `error` is set.
 * @slot fallback - Meaningful server-rendered table content. It remains visible before custom-element upgrade and is
 * retained in the light DOM but hidden after the interactive grid mounts, avoiding duplicate client content.
 * @slot detail:{key} - Detail panel of one row (`detail-height`), e.g. `slot="detail:ORD-7"`, shown while that row is open and `renderDetail` is unset.
 * @slot cell:{line}:{field} - Body of one cell of a column marked `cell-slot`, e.g. `slot="cell:0:change"` for the first displayed row. `line` is the cell's display line, counted across the whole dataset after sort, filter and grouping with the page offset included — the numbering of `range-change`. Lets a framework render a cell with its own template language instead of a `renderCell` function; the column's `renderCell` or formatted value stays as the fallback. Children are needed only for the lines `range-change` reports (map `detail.rows`, or `renderedRange.rows`, each `{ line, key, row }`); a child whose line is outside the rendered window is left unassigned. After a sort, filter or page change the same line holds a different row, so re-render the children from the next `range-change`.
 * @slot filter:{id} - Custom contents of a column's filter popover. Use the table's column filter methods to apply its values.
 * @slot inline-filter:{id} - Custom inline filter control for a column, when `inline-filters` is enabled.
 *
 * @slotcomponent c2-table-column
 * @slotcomponent c2-table-pagination
 * @slotcomponent c2-pagination
 * @accepts default c2-table-column closed
 * @accepts footer c2-table-pagination | c2-pagination 0..1
 *
 * @event {CustomEvent<DataStateChangeDetail>} data-state-change - After a transition, read `detail.previous` and `detail.state`. Does not bubble or fire on first render.
 * @event {CustomEvent<TableSelectionChangeEventDetail>} selection-change - Fired when the user changes the row selection or a selection method updates it. `detail.value` is the array of selected row keys, `detail.rows` the matching rows, `detail.scope` how they were chosen (`rows`, `page`, `all`). Does not bubble: several components fire `selection-change`, so a listener belongs on the element itself rather than on an ancestor.
 * @event {CustomEvent<TableSortChangeEventDetail>} sort-change - Fired after the user clicks a sortable header. `detail.sort` is the new sort model, in priority order.
 * @event {CustomEvent<TableRowEventDetail>} row-click - Fired when a row is clicked, before the selection is applied.
 * @event {CustomEvent<TableRowEventDetail>} row-activate - Fired when the user opens a row: a pointer click on it, or Enter on one of its focused cells — so one listener serves a table used for navigation from the mouse and the keyboard alike. Not fired by a click or Enter that belongs to a control inside a cell (a button, link or input), and fired before the selection is applied. Does not bubble: a table nested in another table's cell would otherwise open the outer row too, so the listener belongs on the element itself.
 * @event {CustomEvent<TableCellEventDetail>} cell-click - Fired when a cell is clicked; adds `detail.column` and `detail.value`.
 * @event {CustomEvent<TableColumnResizeEventDetail>} column-resize - Fired when the user releases a column's resize handle.
 * @event {CustomEvent<TableColumnStateChangeEventDetail>} column-state-change - Fired by column management methods and user interactions, with the current column state.
 * @event {CustomEvent<TableStateChangeEventDetail>} state-change - The serializable view state changed, after the update has applied pagination and column changes. Initial rendering does not emit it.
 * @event {CustomEvent<TableRangeChangeEventDetail>} range-change - Fired after the rendered body rows change — the window scrolled, or the rows, sort, page or grouping changed. `detail.start`/`detail.end` are the display lines rendered (end exclusive), `detail.rows` one `{ line, key, row }` entry per rendered data row in display order (group rows and rows a `dataSource` has not delivered are left out) and `detail.keys` their keys. Those lines are the only ones whose `cell:{line}:{field}` slots exist. Fires again when the same keys move to other lines. Does not bubble.
 * @event {CustomEvent<TableDetailToggleEventDetail>} detail-toggle - Fired after the user opens or closes a row's detail panel (`detail-height`), with its `key`, the `row` and whether it is now open. Does not bubble.
 * @event {CustomEvent<TableCellChangeEventDetail>} cell-change - Fired when the user commits a new value to a cell of an `editable` table (typed, toggled, cleared or pasted), before the table stores it: `detail.row` is the row as it was, with `key`, `column`, `field`, `value` and `previousValue`. Cancelable: `preventDefault()` keeps the old value. Does not bubble.
 * @event {CustomEvent<TableFilterChangeEventDetail>} filter-change - Fired after the user changes a column's filter. `detail.filters` is every column's filter, as `filters` now holds them, and `detail.column` the id of the column that changed.
 * @event {CustomEvent<TableRowsChangeEventDetail>} rows-change - Fired after the table replaced `rows` itself: a cell edited or pasted, a row added, duplicated or deleted, changes reverted or a row transaction applied. `detail.rows` is the new array and `detail.reason` says why. Does not bubble.
 * @event {CustomEvent<TablePageChangeEventDetail>} page-change - Fired after the shown page changes, while `paginated`. `detail.start` and `detail.count` are the slice of the whole dataset now shown — with a `dataSource`, the `getRows` request that follows. A pager slotted in the footer does not fire its own: the table speaks for it.
 *
 * @csspart toolbar - Row above the grid containing the `toolbar` slot.
 * @csspart viewport - Scrollable container around the grid.
 * @csspart grid - The ARIA grid containing the header and body rows.
 * @csspart footer - Row below the grid containing the `footer` slot.
 * @csspart state - Shared cell containing the `empty`, `loading`, or `error` slot and its fallback state.
 * @csspart header-row - The grid header row.
 * @csspart header-cell - Every column header cell.
 * @csspart selection-header-cell - The header cell containing the select-all checkbox.
 * @csspart resizer - The pointer target used to resize a column.
 * @csspart sort-icon - The sort-direction indicator in a sortable header.
 * @csspart cell - Every body grid cell. Also carries the names `cellPart` returns for it, such as `cell-failing`.
 * @csspart selection-cell - A body cell containing a row-selection checkbox.
 * @csspart skeleton - Placeholder displayed while a remote row is loading.
 * @csspart cell-content - The content wrapper inside a body cell.
 * @csspart row - Every rendered body row. Also carries the names `rowPart` returns for it, such as `row-failed`.
 * @csspart row-selected - A body row while it is selected; exposed in addition to `row`.
 * @csspart summary-row - The totals row kept at the bottom of the grid.
 * @csspart summary-cell - Every cell of the summary row. Each also carries `summary-cell-<id>`, named after its column.
 * @csspart summary-cell-off-target - A summary cell whose value misses its column's `summary-target`; exposed in addition to `summary-cell`.
 * @csspart summary-content - The content wrapper inside a summary cell; also `summary-content-<id>`.
 * @csspart detail-toggle - The chevron button that opens a row's detail panel (`detail-height`).
 * @csspart detail - The detail panel under an open row. It wraps the row's `detail:{key}` slot: assigned content fills the panel, and a `renderDetail` function draws it in place of the slot.
 * @csspart bulk-select-button - The caret beside the header checkbox (`bulk-select`) that opens the selection menu.
 * @csspart bulk-menu - The `c2-menu` of select this page, select all and clear.
 * @csspart filter-button - The filter button of a `filterable` column's header. Also `filter-button-active` while the column is filtered.
 * @csspart filter - The popover of a column's filter: its values with their counts, the sort buttons and Clear.
 * @csspart filter-content - The wrapper of the column's `filter:{id}` slot, custom renderer or built-in filter editor.
 * @csspart inline-filter-row - Optional row of quick filters below the column headers.
 * @csspart inline-filter - A column's inline filter cell, wrapping its `inline-filter:{id}` slot or renderer.
 * @csspart header-group-row - One level of grouped column headers.
 * @csspart header-group - A group of adjacent column headers.
 * @csspart delta - A cell's change from the `baseline` (`compare`). Also `delta-up`, `delta-down` or `delta-flat`.
 * @csspart flag - The mark of a value outside its row's range. Also `flag-low`, `flag-high`, `flag-critical-low` or `flag-critical-high`.
 * @csspart cell-flag - A body cell with a flag; exposed in addition to `cell`, with `cell-flag-low`, `cell-flag-high`, `cell-flag-critical-low` or `cell-flag-critical-high`.
 * @csspart cell-variance - A body cell whose change from the `baseline` passes its column's `variance-threshold`; exposed in addition to `cell`.
 * @csspart status - A value of a `status` column: its mark and label. Also `status-<value>`, so one value can be styled.
 * @csspart status-mark - The dot, or the square holding the `glyph`, of a status.
 * @csspart status-label - The label of a status.
 * @csspart cell-dirty - A body cell whose value was edited since the rows were given or `acceptChanges()` ran; exposed in addition to `cell`.
 * @csspart cell-invalid - A body cell whose value failed its check (`required`, the editor's type, `validate`); exposed in addition to `cell`.
 * @csspart invalid-message - The note beside an invalid cell that says why its value is wrong, shown while the cell has the focus or the pointer.
 * @csspart row-new - A body row added by `addRow`, `duplicateRow` or a paste, until `acceptChanges()`; exposed in addition to `row`.
 * @csspart editor - The box holding the editor of the cell being edited.
 *
 * @cssproperty {color} [--c2-table--background=#ffffff]
 * @cssproperty {color} [--c2-table--color=#18181b]
 * @cssproperty {font-size} [--c2-table--font-size=14px]
 * @cssproperty {pixel} [--c2-table--max-height=none] - Caps the height when the host is not sized itself; the body scrolls.
 *
 * @cssproperty {border} [--c2-table--border-top=1px solid #e4e4e7]
 * @cssproperty {border} [--c2-table--border-right=1px solid #e4e4e7]
 * @cssproperty {border} [--c2-table--border-bottom=1px solid #e4e4e7]
 * @cssproperty {border} [--c2-table--border-left=1px solid #e4e4e7]
 *
 * @cssproperty {border-radius} [--c2-table--border-top-left-radius=8px]
 * @cssproperty {border-radius} [--c2-table--border-top-right-radius=8px]
 * @cssproperty {border-radius} [--c2-table--border-bottom-left-radius=8px]
 * @cssproperty {border-radius} [--c2-table--border-bottom-right-radius=8px]
 *
 * @cssproperty {box-shadow} [--c2-table--box-shadow=none]
 *
 * @cssproperty {color} [--c2-table__header--background=#fafafa]
 * @cssproperty {color} [--c2-table__header--color=#71717a]
 * @cssproperty {pixel} [--c2-table__header--height=36px]
 * @cssproperty {font-size} [--c2-table__header--font-size=12px]
 * @cssproperty {font-weight} [--c2-table__header--font-weight=600]
 * @cssproperty {letter-spacing} [--c2-table__header--letter-spacing=0.02em]
 * @cssproperty {border} [--c2-table__header--border-bottom=1px solid #e4e4e7]
 *
 * @cssproperty {padding} [--c2-table__header-cell--padding=0 12px]
 * @cssproperty {pixel} [--c2-table__header-cell--gap=6px]
 * @cssproperty {color} [--c2-table__header-cell__hover--background=#f4f4f5]
 * @cssproperty {color} [--c2-table__header-cell__sorted--color=#18181b]
 *
 * @cssproperty {pixel} [--c2-table__sort-icon--width=14px]
 * @cssproperty {pixel} [--c2-table__sort-icon--height=14px]
 * @cssproperty {color} [--c2-table__sort-icon--color=#a1a1aa]
 * @cssproperty {color} [--c2-table__sort-icon__active--color=rgb(2, 101, 220)]
 *
 * @cssproperty {pixel} [--c2-table__resizer--width=9px] - Width of the grab area, not of the visible line.
 * @cssproperty {pixel} [--c2-table__resizer--height=56%] - Height of the resting divider, as a share of the header.
 * @cssproperty {pixel} [--c2-table__resizer--line-width=1px] - Width of the line drawn at a column edge where it can be resized.
 * @cssproperty {color} [--c2-table__resizer--color=#e4e4e7] - The divider drawn at a resizable column's edge.
 * @cssproperty {pixel} [--c2-table__resizer__hover--height=100%]
 * @cssproperty {pixel} [--c2-table__resizer__hover--line-width=2px] - Width of the resize line while the pointer is over it or a column is being resized.
 * @cssproperty {color} [--c2-table__resizer__hover--color=rgb(2, 101, 220)]
 *
 * @cssproperty {pixel} [--c2-table__row--height=36px] - Row height; virtualization measures it, so keep it uniform.
 * @cssproperty {border} [--c2-table__row--border-bottom=1px solid #e4e4e7]
 * @cssproperty {color} [--c2-table__row__hover--background=#f4f4f5]
 * @cssproperty {color} [--c2-table__row__odd--background=#fafafa] - Applies with the `stripe` attribute.
 * @cssproperty {color} [--c2-table__row__selected--background=#edf1fe]
 * @cssproperty {color} [--c2-table__row__selected--color=#18181b]
 * @cssproperty {color} [--c2-table__row__selected__hover--background=#e2e9fd] - A selected row under the pointer.
 * @cssproperty {color} [--c2-table__row__added--background=rgba(22,163,74,0.16)] - Highlight used while a realtime row expands into the table.
 * @cssproperty {color} [--c2-table__row__removed--background=rgba(220,38,38,0.14)] - Highlight used while a realtime row collapses out of the table.
 * @cssproperty {color} [--c2-table__row__increased--background=rgba(22,163,74,0.14)] - Pulse used when the watched numeric value increases.
 * @cssproperty {color} [--c2-table__row__decreased--background=rgba(220,38,38,0.12)] - Pulse used when the watched numeric value decreases.
 * @cssproperty {color} [--c2-table__row__modified--background=rgba(2,101,220,0.1)] - Pulse used when a change has no numeric direction.
 *
 * @cssproperty {padding} [--c2-table__cell--padding=0 12px]
 * @cssproperty {pixel} [--c2-table__cell--gap=8px]
 * @cssproperty {font-size} [--c2-table__cell--font-size=14px]
 * @cssproperty {color} [--c2-table__cell--color=#18181b]
 * @cssproperty {border} [--c2-table__cell--border-right=none] - Vertical grid lines; applies to header cells too.
 * @cssproperty {padding} [--c2-table__cell__wrap--padding=8px 12px] - Body cell padding with `wrap`, where content is top-aligned.
 * @cssproperty {outline} [--c2-table__cell__focus--outline=2px solid rgba(2, 101, 220, 0.4)]
 * @cssproperty {pixel} [--c2-table__cell__focus--outline-offset=-2px]
 *
 * @cssproperty {color} [--c2-table__cell__dirty--color=rgb(2, 101, 220)] - The corner mark of an edited cell.
 * @cssproperty {pixel} [--c2-table__cell__dirty--size=6px] - Size of the corner triangle that marks an edited cell.
 * @cssproperty {color} [--c2-table__cell__invalid--background=rgba(220, 38, 38, 0.06)]
 * @cssproperty {box-shadow} [--c2-table__cell__invalid--box-shadow=inset 0 0 0 1px rgb(211, 21, 16)]
 * @cssproperty {outline} [--c2-table__cell__invalid__focus--outline=2px solid rgb(211, 21, 16)] - The ring of an invalid cell that has the focus.
 * @cssproperty {color} [--c2-table__invalid-message--background=rgb(211, 21, 16)] - The note beside an invalid cell that says why its value is wrong.
 * @cssproperty {color} [--c2-table__invalid-message--color=#ffffff]
 * @cssproperty {padding} [--c2-table__invalid-message--padding=4px 8px]
 * @cssproperty {border-radius} [--c2-table__invalid-message--border-radius=6px]
 * @cssproperty {font-size} [--c2-table__invalid-message--font-size=12px]
 * @cssproperty {box-shadow} [--c2-table__invalid-message--box-shadow=0 4px 12px rgba(0, 0, 0, 0.15)]
 * @cssproperty {pixel} [--c2-table__invalid-message--max-width=240px] - A longer message wraps.
 * @cssproperty {color} [--c2-table__editor--background=#ffffff]
 * @cssproperty {color} [--c2-table__editor--color=#18181b]
 * @cssproperty {font-size} [--c2-table__editor--font-size=14px]
 * @cssproperty {padding} [--c2-table__editor--padding=0 11px]
 * @cssproperty {box-shadow} [--c2-table__editor--box-shadow=inset 0 0 0 2px rgb(2, 101, 220)] - The ring of the cell being edited.
 *
 * @cssproperty {pixel} [--c2-table__filter-button--size=22px] - The filter button of a `filterable` column's header.
 * @cssproperty {color} [--c2-table__filter-button--color=#a1a1aa]
 * @cssproperty {border-radius} [--c2-table__filter-button--border-radius=4px]
 * @cssproperty {color} [--c2-table__filter-button__hover--background=#e4e4e7]
 * @cssproperty {color} [--c2-table__filter-button__active--color=rgb(2, 101, 220)] - The button of a column that is filtered.
 * @cssproperty {color} [--c2-table__filter-panel--background=#ffffff] - The popover a filter button opens.
 * @cssproperty {color} [--c2-table__filter-panel--color=#18181b]
 * @cssproperty {border} [--c2-table__filter-panel--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-table__filter-panel--border-radius=8px]
 * @cssproperty {box-shadow} [--c2-table__filter-panel--box-shadow=0 8px 24px rgba(24, 24, 27, 0.08)]
 * @cssproperty {padding} [--c2-table__filter-panel--padding=8px]
 * @cssproperty {length} [--c2-table__filter-input--height=30px] - Height of a filter control.
 * @cssproperty {border} [--c2-table__filter-input--border=1px solid #e4e4e7]
 * @cssproperty {border-radius} [--c2-table__filter-input--border-radius=6px]
 * @cssproperty {padding} [--c2-table__filter-input--padding=0 8px]
 * @cssproperty {length} [--c2-table__inline-filter--height=40px] - Height of the optional inline filter row.
 * @cssproperty {length} [--c2-table__header-group--height=30px] - Height of one grouped header level.
 * @cssproperty {font-size} [--c2-table__delta--font-size=12px] - A cell's change from the `baseline` (`compare`).
 * @cssproperty {color} [--c2-table__delta--color=#71717a] - A change of 0.
 * @cssproperty {color} [--c2-table__delta__up--color=#166534]
 * @cssproperty {color} [--c2-table__delta__down--color=#b91c1c]
 * @cssproperty {color} [--c2-table__cell__variance--background=rgba(217, 119, 6, 0.16)] - A cell past its column's `variance-threshold`.
 * @cssproperty {box-shadow} [--c2-table__cell__variance--box-shadow=inset 3px 0 0 0 #d97706]
 * @cssproperty {font-size} [--c2-table__flag--font-size=11px] - The `L`/`H` mark of a value outside its row's `reference-range`.
 * @cssproperty {font-weight} [--c2-table__flag--font-weight=600]
 * @cssproperty {color} [--c2-table__flag__low--color=rgb(2, 101, 220)]
 * @cssproperty {color} [--c2-table__flag__high--color=#b91c1c]
 * @cssproperty {color} [--c2-table__flag__critical--color=#ffffff] - The `LL`/`HH` mark of a value past the `critical-range`.
 * @cssproperty {color} [--c2-table__flag__critical--background=#b91c1c]
 * @cssproperty {color} [--c2-table__cell__flag--background=rgba(185, 28, 28, 0.08)] - A cell flagged low or high.
 * @cssproperty {color} [--c2-table__cell__critical--background=rgba(185, 28, 28, 0.16)] - A cell flagged critical.
 * @cssproperty {pixel} [--c2-table__status--gap=6px] - Space between a status's mark and its label (`format="status"`).
 * @cssproperty {color} [--c2-table__status-mark--background=#a1a1aa] - Mark of a status whose legend entry has no `color`.
 * @cssproperty {pixel} [--c2-table__status-mark--size=8px] - The dot of a status without a `glyph`.
 * @cssproperty {border-radius} [--c2-table__status-mark--border-radius=999px]
 * @cssproperty {pixel} [--c2-table__status-mark__glyph--size=18px] - The square of a status with a `glyph`.
 * @cssproperty {border-radius} [--c2-table__status-mark__glyph--border-radius=4px]
 * @cssproperty {color} [--c2-table__status-mark__glyph--color=#ffffff]
 * @cssproperty {font-size} [--c2-table__status-mark__glyph--font-size=11px]
 * @cssproperty {font-weight} [--c2-table__status-mark__glyph--font-weight=700]
 * @cssproperty {pixel} [--c2-table__status-label--max-width=none] - `0` leaves only the mark, as in a matrix; the label stays readable by assistive technology.
 * @cssproperty {pixel} [--c2-table__tally--gap=12px] - Space between the values of a `tally` summary.
 * @cssproperty {pixel} [--c2-table__tally-entry--gap=4px] - Space between a status's mark and its count in a `tally` summary.
 * @cssproperty {color} [--c2-table__tally-count--color=#71717a]
 * @cssproperty {pixel} [--c2-table__tally-label--max-width=0] - Width of each status's label in a `tally` summary: `0` shows the mark and the count only, `none` the whole label.
 *
 * @cssproperty {box-shadow} [--c2-table__pinned-start--box-shadow=1px 0 0 0 #e4e4e7] - Separator on the last column pinned to the start.
 * @cssproperty {box-shadow} [--c2-table__pinned-end--box-shadow=-1px 0 0 0 #e4e4e7] - Separator on the first column pinned to the end.
 *
 * @cssproperty {pixel} [--c2-table__summary--height=36px]
 * @cssproperty {color} [--c2-table__summary--background=#fafafa]
 * @cssproperty {color} [--c2-table__summary--color=#18181b]
 * @cssproperty {font-size} [--c2-table__summary--font-size=14px]
 * @cssproperty {font-weight} [--c2-table__summary--font-weight=600]
 * @cssproperty {color} [--c2-table__summary__off-target--color=rgb(211, 21, 16)] - Text of a summary that misses its `summary-target`.
 * @cssproperty {box-shadow} [--c2-table__summary--box-shadow=0 -1px 0 0 #e4e4e7] - Separator above the summary row; a shadow rather than a border so it lands on the last row's own border instead of doubling it.
 *
 * @cssproperty {pixel} [--c2-table__group-toggle--size=16px] - Width and height of the group toggle button.
 * @cssproperty {color} [--c2-table__group-toggle--color=#71717a]
 * @cssproperty {time} [--c2-table__group-toggle--transition-duration=150ms] - Chevron turn when a group opens or closes; respects reduced motion.
 *
 * @cssproperty {pixel} [--c2-table__selection-cell--width=44px] - Width of the `checkbox-selection` column.
 * @cssproperty {pixel} [--c2-table__bulk-selection-cell--width=64px] - The checkbox column with `bulk-select`, which holds the caret of the selection menu too.
 *
 * @cssproperty {color} [--c2-table__skeleton--background=#f4f4f5] - Placeholder shown in cells whose `dataSource` block is still loading.
 * @cssproperty {border-radius} [--c2-table__skeleton--border-radius=4px]
 *
 * @cssproperty {color} [--c2-table__detail--background=#fafafa] - Background of a row's detail panel.
 * @cssproperty {padding} [--c2-table__detail--padding=12px] - Padding of a row's detail panel.
 * @cssproperty {color} [--c2-table__state--color=#71717a] - Colour of the empty and loading messages.
 * @cssproperty {padding} [--c2-table__state--padding=32px 12px]
 * @cssproperty {font-size} [--c2-table__state--font-size=14px]
 * @cssproperty {color} [--c2-table__state__error--color=rgb(211, 21, 16)]
 *
 * @cssproperty {color} [--c2-table__toolbar--background=transparent]
 * @cssproperty {padding} [--c2-table__toolbar--padding=8px 12px]
 * @cssproperty {border} [--c2-table__toolbar--border-bottom=1px solid #e4e4e7]
 *
 * @cssproperty {color} [--c2-table__footer--background=transparent]
 * @cssproperty {padding} [--c2-table__footer--padding=8px 12px]
 * @cssproperty {border} [--c2-table__footer--border-top=1px solid #e4e4e7]
 */
@customElement('c2-table')
export class Table extends LitElement {
  constructor() {
    super()
    observeDataState(this)
  }

  /** Primary data status. Read after updateComplete. Errors take precedence over loading and empty results. */
  get dataState(): 'loading' | 'empty' | 'error' | 'ready' {
    if (this.error) return 'error'
    if (this.loading || this.#isBootstrapping || this.#awaitsPage || this.#recovering) return 'loading'
    return this.rowCount ? 'ready' : 'empty'
  }

  static override styles: CSSResultGroup = unsafeCSS(styles)

  @query('.viewport') protected viewport!: HTMLElement | null

  /**
   * The host's `aria-label`, observed so the grid inside the shadow root is named after it: the host is not the
   * grid, so a name set on it would otherwise name nothing.
   */
  @property({ attribute: 'aria-label' }) private hostAriaLabel: string | null = null

  /**
   * The host's `aria-labelledby`. ARIA cannot resolve a light-DOM id from inside the shadow root, so the referenced
   * elements' text is copied onto the grid instead, and `aria-labelledby` wins over `aria-label` as ARIA ranks them.
   */
  @property({ attribute: 'aria-labelledby' }) private hostAriaLabelledBy: string | null = null

  /** The rows to display. An array in the property, JSON in the attribute. */
  @property({ converter: jsonPropertyConverter }) rows: TableRow[] = []

  /** Column definitions, as an alternative to `c2-table-column` children. Children win when both are present. */
  @property({ converter: jsonPropertyConverter }) columns?: TableColumnConfig[]

  /**
   * Field holding the identity of a row — its key — used for selection, DOM reuse, animated updates and cell slots;
   * may be a dotted path. A key is always a string: `{ id: 7 }` has the key `"7"`. Without one (or where the field is
   * empty) a row's key is its position in the sorted dataset, which moves when the rows are sorted or replaced — so
   * a selection would move with it. Set it whenever rows can be selected.
   */
  @property({ type: String, attribute: 'row-key' }) rowKey = ''

  /**
   * Computes a row's key when no single field holds it, such as a composite `` row => `${row.region}:${row.sku}` ``.
   * Wins over `row-key`; the result is turned into a string. Property only.
   */
  @property({ attribute: false }) getRowKey?: (row: TableRow) => unknown

  /**
   * `single` selects one row at a time, `multiple` supports ⌘/ctrl-click and shift-click ranges. A click selects the
   * row alone; clicking the row that is already the whole selection clears it, and ⌘/ctrl-click or Space toggles one row.
   */
  @property({ type: String }) selection: TableSelectionMode = 'none'

  /** Pure predicate for rows eligible for user and method-based selection. Unset, every row is eligible. */
  @property({ attribute: false }) isRowSelectable?: TableRowSelectable

  /** Adds a leading checkbox column, pinned to the start. */
  @property({ type: Boolean, attribute: 'checkbox-selection' }) checkboxSelection = false

  /**
   * Keys of the selected rows (see `row-key`): an array in the property, `;`-separated in the attribute. Entries are
   * stored as strings, so `[1, 2]` selects the rows whose key field holds `1` and `2`. To select by row rather than
   * by key, use `selectRows()`.
   */
  @property({ converter: rowKeysConverter, reflect: true }) value: string[] = []

  /** The sort, in priority order: `SortModel[]` in the property, `field:asc;other:desc` or a JSON array in the `sort` attribute. */
  @property({ converter: sortModelConverter, attribute: 'sort', reflect: true }) sortModel: SortModel[] = []

  /** Lets shift-click add a column to the sort instead of replacing it. */
  @property({ type: Boolean, attribute: 'multi-sort' }) multiSort = false

  /** Makes every column sortable; a column's own `sortable` still wins. */
  @property({ type: Boolean }) sortable = false

  /** Header sort order, `asc;desc;none` by default. Columns can override it with their own `sort-cycle`. */
  @property({
    attribute: 'sort-cycle',
    converter: {
      ...arrayPropertyConverter,
      fromAttribute: (value: string | null) => (value === null ? ['asc', 'desc', 'none'] : arrayPropertyConverter.fromAttribute(value)),
    },
  })
  sortCycle: TableSortStep[] = ['asc', 'desc', 'none']

  /** Columns are resizable by default; `resizable="false"` turns it off. A column's own `resizable` still wins. */
  @property({ type: Boolean }) resizable = true

  /** Tints odd rows with `--c2-table__row__odd--background`. */
  @property({ type: Boolean, reflect: true }) stripe = false

  /** Smoothly interpolates changed finite numbers when `rows` is replaced. Rows are matched by `row-key`, or by index. */
  @property({ type: Boolean, attribute: 'animate-updates', reflect: true }) animateUpdates = false

  /** Duration of an animated rows update in milliseconds. */
  @property({ type: Number, attribute: 'update-duration' }) updateDuration = 400

  /**
   * Returns extra part names for a body cell from its value and row, added beside `cell` so a stylesheet can reach
   * cells by state: `({ column, value }) => column.field === 'score' && value < 50 ? 'cell-failing' : undefined` and
   * `c2-table::part(cell-failing)`. A string (whitespace-separated names) or an array. Property only.
   */
  @property({ attribute: false }) cellPart?: TableCellPartResolver

  /** Returns inline styles for a row from its current data. Property only; animated updates pass the intermediate row. */
  @property({ attribute: false }) rowStyle?: TableRowStyler

  /**
   * Returns extra part names for a row from its current data, added beside `row` so a stylesheet can reach rows by
   * state: `({ row }) => row.status === 'failed' ? 'row-failed' : undefined` and `c2-table::part(row-failed)`. A string
   * (whitespace-separated names) or an array. Property only; animated updates pass the intermediate row.
   */
  @property({ attribute: false }) rowPart?: TableRowPartResolver

  /** Pulses changed row backgrounds: green for additions/increases, red for removals/decreases, blue otherwise. */
  @property({ type: Boolean, attribute: 'highlight-updates', reflect: true }) highlightUpdates = false

  /** Numeric field that determines whether a modified row highlights as increased or decreased. Defaults to its first changed number. */
  @property({ type: String, attribute: 'update-highlight-field' }) updateHighlightField = ''

  /** `auto` virtualizes past `virtual-threshold` rows; `always` and `never` force it. `variable` measures individual flat or tree rows and open details as they enter the window. */
  @property({ type: String }) virtual: TableVirtualMode = 'auto'

  /** Opts into horizontal cell windowing on fixed-width or flexible (`fr`) columns. Wrapped and intrinsic-width grids render every cell. */
  @property({ type: Boolean, attribute: 'virtual-columns' }) virtualColumns = false

  /**
   * Wraps body cell text onto several lines: rows grow to their content (at least `--c2-table__row--height`) and cells
   * are top-aligned and no longer clipped. Use `virtual="variable"` for measured windowing of wrapped flat or tree rows.
   * Other modes render every wrapped row.
   */
  @property({ type: Boolean }) wrap = false

  /** Row height in pixels used before the first row has been measured. */
  @property({ type: Number, attribute: 'row-height' }) rowHeight = 36

  /** Rows rendered above and below the viewport while virtualizing. */
  @property({ type: Number }) overscan = 6

  /** Row count past which `virtual="auto"` starts windowing. */
  @property({ type: Number, attribute: 'virtual-threshold' }) virtualThreshold = 100

  /** Lazy row source used instead of `rows`; the table requests one block at a time as rows scroll into view. */
  @property({ attribute: false }) dataSource?: TableDataSource

  /** Number of rows the table asks a `dataSource` for at a time. */
  @property({ type: Number, attribute: 'block-size' }) blockSize = 100

  /** Shows the loading state; implied while a `dataSource` resolves its first block. */
  @property({ type: Boolean, reflect: true }) loading = false

  /** Shows the error state with this message. */
  @property({ type: String }) error = ''

  /** Message shown when there are no rows. Defaults to the translatable `empty` message; an empty string shows none. */
  @property({ type: String, attribute: 'empty-message' }) emptyMessage?: string

  /** The page on show, 1-based. Only meaningful while the table is `paginated`; clamped to `pageCount`. */
  @property({ type: Number, reflect: true }) page = 1

  /**
   * Rows per page. `0` leaves paging off; a `c2-table-pagination` or `c2-pagination` slotted into the `footer` sets it
   * from its own `page-size` when the table has none, which is what makes the nested form work with no configuration. A pager
   * given its own `total-items` or `total-pages` larger than `rows` (and no `dataSource`) does not: it pages rows the
   * app loads itself, one page at a time, and keeps its own state.
   * With `rows` the page is sliced in place; with a `dataSource` each page is one request.
   */
  @property({ type: Number, attribute: 'page-size' }) pageSize = 0

  /**
   * Values of the summary row keyed by column `id` (its `field` unless set), such as totals computed by a server.
   * An entry wins over the column's `summary` aggregate. An object in the property, JSON in the attribute.
   */
  @property({ converter: jsonPropertyConverter, attribute: 'summary-values' }) summaryValues?: Record<string, unknown>

  /** Rows the summary aggregates cover: `all` rows, or only the `page` on show. A `dataSource` is only aggregated per page. */
  @property({ type: String, attribute: 'summary-scope' }) summaryScope: TableSummaryScope = 'all'

  /**
   * Height in pixels of a row's detail panel, and the switch of the feature: above 0, every row gets a chevron that
   * opens a panel of this height under it. Declared, like `row-height`, so the rows stay windowed. `c2-group-table`
   * ignores it while its rows are grouped (`group-by`), and `c2-tree-table` while they are a tree (`children-field`).
   */
  @property({ type: Number, attribute: 'detail-height' }) detailHeight = 0

  /** Lets open detail panels grow to their content. With `virtual="variable"`, `detail-height` estimates unmeasured panels. */
  @property({ type: Boolean, attribute: 'detail-auto-height' }) detailAutoHeight = false

  /** Draws the detail panel of an open row. Unset, the panel shows the child in the row's `detail:{key}` slot. */
  @property({ attribute: false }) renderDetail?: TableDetailRenderer

  /** Keys of the rows whose detail panel is open, `;`-separated in the attribute. The table writes it as rows are opened and closed. */
  @property({ converter: rowKeyListConverter, attribute: 'expanded-details' }) expandedDetails?: string[]

  /** Accessible name of the chevron that opens a row's detail panel. Unset, `Details` in the table's language. */
  @property({ type: String, attribute: 'detail-label' }) detailLabel = ''

  /**
   * Adds a caret beside the header checkbox (`selection="multiple"` with `checkbox-selection`) that opens a menu: select
   * this page, select all N rows, or clear the selection. The checkbox itself selects the rows on show. Which of them
   * the user chose is `selectionScope`, and `selection-change` reports it as `scope`.
   */
  @property({ type: Boolean, attribute: 'bulk-select' }) bulkSelect = false

  /**
   * How the current selection was made: `rows` one by one, `page` the page on show, `all` every row. With a
   * `dataSource`, `all` means every row the source holds, not only the keys in `value` (the loaded ones), and rows
   * that arrive later are drawn selected: act on the whole set server side. The table writes it with each selection.
   */
  @property({ type: String, attribute: 'selection-scope' }) selectionScope: TableSelectionScope = 'rows'

  /**
   * Adds a filter to every column's header; a column's own `filterable` still wins. `filter-type` picks its kind, a list
   * of the column's values by default. With a `dataSource`, that list needs the column's `options` or the source's
   * `getFilterValues`, else the column gets no filter; the other types need neither.
   */
  @property({ type: Boolean }) filterable = false

  /**
   * The column filters, keyed by column id: `{ "status": { "include": ["Paid"] } }`. A filterable column's header
   * writes it as the user picks values, and `filter-change` reports it. Applied on the client; with a `dataSource`
   * they go to `getRows` instead. An object in the property, JSON in the attribute.
   */
  @property({ converter: jsonPropertyConverter }) filters: TableFilters = {}

  /** Shows quick filter controls below the column headers. A column can opt out with `inline-filter="false"`. */
  @property({ type: Boolean, attribute: 'inline-filters' }) inlineFilters = false

  /** Case-insensitive query across the configured search columns. Every whitespace-separated word must match a cell. */
  @property({ type: String }) search = ''

  /** Column IDs searched by `search`, including hidden columns when explicitly listed. Defaults to visible columns. */
  @property({ converter: jsonPropertyConverter, attribute: 'search-columns' }) searchColumns?: string[]

  /** Advanced AND/OR/NOT tree, such as the `value` of a `c2-filter-builder`. Rules name columns by ID. */
  @property({ converter: jsonPropertyConverter, attribute: 'advanced-filter' }) advancedFilter?: FilterGroup

  /** Delay in milliseconds before a remote inline filter applies. Local rows filter immediately. */
  @property({ type: Number, attribute: 'filter-debounce' }) filterDebounce = 250

  /** Ordered column overrides keyed by stable ID. A column omitted here retains its declared settings. */
  @property({ converter: jsonPropertyConverter, attribute: 'column-state' }) columnState: TableColumnState[] = []

  /** Enables drag and keyboard reordering of columns. */
  @property({ type: Boolean }) reorderable = false

  /** Header groups, including parent IDs for multiple header levels. */
  @property({ converter: jsonPropertyConverter, attribute: 'header-groups' }) headerGroups: TableHeaderGroup[] = []

  /** IDs of the header groups currently collapsed. */
  @property({ converter: jsonPropertyConverter, attribute: 'collapsed-header-groups' }) collapsedHeaderGroups: string[] = []

  /**
   * The rows to compare with, such as the last payroll run: matched by `row-key` (or `getRowKey`, one is needed), they give each column with
   * `compare` or `variance-threshold` its previous value. An array in the property, JSON in the attribute.
   */
  @property({ converter: jsonPropertyConverter }) baseline?: TableRow[]

  /**
   * Lets the user edit the cells of the columns that have an `editor` (or a `renderEditor`): Enter, F2, a double click
   * or typing opens one editor over the cell, Enter or Tab commits it and moves on, Escape cancels, Delete clears the
   * cell, and a block copied from a spreadsheet pastes from the focused cell. Each change fires `cell-change` and
   * replaces `rows`. The editing code loads on the first edit. Not applied to a `dataSource`.
   */
  @property({ type: Boolean }) editable = false

  /** Decides per cell whether an `editable` table lets it be edited, such as `({ row }) => row.status !== 'approved'`. Property only. */
  @property({ attribute: false }) isCellEditable?: (context: TableCellContext) => boolean

  /**
   * Adjusts a row after one of its cells is edited or pasted, before the table stores it: return the row to keep, such
   * as the debit cleared when a credit is typed, or a total recomputed from a quantity. Property only.
   */
  @property({ attribute: false }) rowRule?: TableRowRule

  @state() protected columnElements: TableColumn[] = []
  @state() private widthOverrides: Record<string, number> = {}
  private readonly pendingInlineFilters = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; filter: TableColumnFilter | undefined; applied: TableColumnFilter | undefined }
  >()
  #lastInternalFilters?: TableFilters
  #inlineValues = new Map<string, TableFilterValue[] | undefined>()
  #lastRenderedColumnIds: string[] = []
  #headerDepth = 0
  #lastSearchColumnIds = ''
  #viewStateJSON?: string
  #restoringState = false
  /** The page `setState()` asked for while there were no local rows to page yet. */
  #awaitedPage?: number
  /** What `setState()` wrote, to tell a page or query the application sets in the same tick. */
  #restoredQuery?: unknown[]
  /** `setState()` came before the local rows: until they arrive, `getState()` still answers with the whole view. */
  #restoreAwaitsRows = false
  /**
   * How to read the order of a `columnState` the table wrote itself: `declared` only sizes, hides or pins columns, whose
   * order stays the declared one; `placed` lists every column there was, so one added since goes where it is declared.
   * `reported` recognizes the state when an application assigns back what `column-state-change` gave it.
   */
  #columnOrder?: { state: TableColumnState[]; kind: 'declared' | 'placed'; reported?: string }
  #reanchorFilter = false
  #dragColumn?: string
  /**
   * Counts the updates that draw what `renderCell` and `renderHeader` make. A press focuses its cell before the button
   * is released, and a renderer that makes a DOM node would put a new one in the place of the pressed one: the browser
   * then sends no click. So an update that only moves the focus is not counted, and leaves that content as it is.
   */
  #redraws = 0
  /** Until an update completes: when a renderer throws, the redraw is still to be done, whatever the next update is for. */
  #redrawing = false
  #focusMoved = false
  @state() protected focusedCell: { row: number; column: number } = { row: HEADER_ROW, column: 0 }
  private readonly slotPresence = new SlotPresenceController(this, ['toolbar', 'footer'])
  protected readonly msg = new LocalizeController(this, tableMessages)
  @state() private remoteTotal = -1

  protected sortedRows: TableRow[] = []
  #blocks = new Map<number, TableRow[]>()
  #blockSelectableKeys = new Map<number, Set<string>>()
  #remoteTotalKnown = false
  #eligibleCache?: { inputs: unknown[]; keys: string[] }
  #selectionSet?: { value: string[]; keys: Set<string> }
  #headerSelectionCache?: { keys: string[]; value: string[]; total: number; result: { all: boolean; some: boolean } }
  #prunedSelection?: unknown[]
  #pendingBlocks = new Set<number>()
  /** A retry is waiting for the blocks that failed: the state is `loading` until they are in. */
  #recovering = false
  /** The `error` a failed request set, told apart from one the application set. */
  #requestError = ''
  #measuredWidths = new Map<string, number>()
  #fixedTrackWidths?: Map<string, number>
  #fixedTrackOverrides = new Map<string, number>()
  #fixedColumnGap = 0
  #fixedHeaderObserver?: ResizeObserver
  #fixedHeaderFrame?: number
  #fixedHeaderCells = new Map<Element, number>()
  #fixedObservedLayout?: string
  #fixedObservedHeader?: Element
  #fixedColumns?: TableColumnConfig[]
  #fixedWindowLayout?: string
  #fixedWindowViewportWidth = 0
  #bodyColumnIndices?: number[]
  #columnObserver?: ResizeObserver
  #columnViewportWidth = 0
  #columnScrollLeft = 0
  #rowObserver?: ResizeObserver
  #rowObserverFrame?: number
  #observedRow?: Element
  #measuredRowHeight = 0
  #selectionAnchor = -1
  protected pendingFocus = false
  #pendingFocusOptions?: FocusOptions
  #requests?: AbortController
  #paused = false

  #abortRequests() {
    this.#requests?.abort()
    this.#requests = undefined
    this.#pendingBlocks.clear()
    this.#recovering = false
  }
  /** The pagers that have announced themselves, so only their events are swallowed — not a pager inside a cell. */
  #pagers = new WeakSet<EventTarget>()
  /** The page size taken from a footer pager, told apart from one the app set, which always wins. */
  #adoptedPageSize = 0
  /** The footer pager's own page size and own total (`0`: none), from its latest announcement. */
  #pagerPageSize = 0
  #pagerTotal = 0
  #pendingScrollTop = false
  #pendingScrollLine?: number
  /** The realtime update code (`animate-updates`) once loaded, and its load while it is on the way. */
  #animation?: RowsAnimation
  #animationLoad?: Promise<RowsAnimation>
  /** `rows` was replaced before that code arrived: the update waits for it rather than skip the animation. */
  #awaitAnimation = false
  #warnedPositionalKeys = false
  #summaryCache?: { inputs: unknown[]; rows: TableRow[]; values: Map<string, unknown> }
  /** The totals of each `running` column, by column key. */
  #runningCache = new Map<string, { inputs: unknown[]; totals: Map<TableRow, number> }>()
  #statusCache?: { source: TableColumnConfig[]; columns: TableColumnConfig[] }
  #openDetails?: { source: string[]; keys: Set<string> }
  #detailCache?: { inputs: unknown[]; lines: number[] }
  #windowCache?: { inputs: unknown[]; range: VirtualScrollRange }
  /** Counts the blocks a `dataSource` delivered, which is when a row of an open detail may appear. */
  #blocksVersion = 0
  /** The column filter popover once loaded, and its load while it is on the way. */
  #filter?: TableFilter
  #filterSlots = new Set<string>()
  #filterSlotObserver?: MutationObserver
  #filterLoad?: Promise<TableFilter>
  #bulk?: TableBulk
  #committingSelection = false
  #pendingTransactionSelection = false
  #bulkWasOpen = false
  #bulkLoad?: Promise<TableBulk>
  #baselineCache?: { inputs: unknown[]; rows: Map<string, TableRow> }
  #baselineWarned = false
  /** The editing module once loaded (`editable`, `addRow`…), and its load while it is on the way. */
  #editing?: TableEditing
  #editingLoad?: Promise<TableEditing>
  /** The window `range-change` last reported, to fire only when it moves. */
  #renderedRange: TableRangeChangeEventDetail = { start: 0, end: 0, keys: [], rows: [] }
  /** Whether `range-change` has fired yet: the first update reports even an empty window. */
  #rangeReported = false
  #transaction?: RowTransactionView
  #transactionIndex?: { rows: TableRow[]; rowKey: string; getRowKey: Table['getRowKey']; positions: Map<string, number> }
  #variableWindow?: VariableRowWindow
  #variableInputs?: unknown[]
  #variableLayoutInputs?: unknown[]
  #variableLayout?: string
  #variableRoom = 440
  #variableRendered?: VirtualScrollRange
  #variableScrollTop?: number
  #variableTarget?: number
  #variableObserver?: ResizeObserver
  #stateObserver?: ResizeObserver
  #stateFrame?: number
  #stateObserved: Element[] = []
  #variableObserved = new Set<Element>()
  #variableFrame?: number

  /**
   * Shared with a `c2-pagination` slotted into the `footer`. Rebuilt rather than mutated whenever the paging state
   * moves: `@lit/context` consumers only re-render on a new object identity.
   */
  @provide({ context: pagerContext })
  private pager: PagerContext | undefined = undefined

  #virtualizer = new VirtualScrollController(this, {
    scrollElement: () => this.viewport,
    itemCount: () => this.rowCount,
    itemHeight: () => this.rowHeightPx,
    overscan: () => this.overscan,
    enabled: () => this.isVirtualized && !this.#usesVariableRows,
    retainWindow: () => !this.structured && !this.#detail && !this.animateUpdates,
    clipOverscan: true,
    updatePadding: (range) => this.#updateWindowPadding(range),
  })

  /** Total number of rows the table knows about: `rows.length`, or the `dataSource` total. */
  get totalRows(): number {
    return this.dataSource ? Math.max(0, this.remoteTotal) : this.sortedRows.length
  }

  /**
   * Number of rows on screen right now: the whole dataset, or one page of it while `paginated`. This is what the
   * virtualizer windows and what `virtual="auto"` measures, so a 25-row page is never virtualized against a
   * million-row total.
   */
  get rowCount(): number {
    const lines = this.lineCount()
    if (lines !== undefined) return this.paginated ? Math.max(0, Math.min(this.pageSize, lines - this.pageStart)) : lines
    if (!this.paginated) return this.dataSource ? this.totalRows : (this.#animation?.transitionRows?.length ?? this.totalRows)
    const onPage = Math.max(0, Math.min(this.pageSize, this.totalRows - this.pageStart))
    if (!this.dataSource) return onPage
    // Once the page is in it is the truth; before that the arithmetic gives the right number of skeleton rows.
    const loaded = this.#blocks.get(this.page - 1)?.length
    if (loaded !== undefined) return loaded
    return this.remoteTotal < 0 ? 0 : onPage
  }

  /**
   * Whether the table is paging its rows. `rows` are sliced in place; a `dataSource` is asked for one page per
   * request. Either way `page-size` is the switch, and a pager slotted into the `footer` sets it.
   */
  get paginated(): boolean {
    return this.pageSize > 0
  }

  /** Number of pages, at least 1. */
  get pageCount(): number {
    if (!this.paginated) return 1
    return Math.max(1, Math.ceil(this.#lineCount / this.pageSize))
  }

  /**
   * Lines the body is made of across every page: the rows, or while grouped the visible group and data rows. Pages
   * and `aria-rowcount` count these, so a collapsed group takes one line.
   */
  get #lineCount(): number {
    return this.lineCount() ?? this.totalRows
  }

  /** Index of the first row of the current page within the whole dataset. */
  protected get pageStart(): number {
    return this.paginated ? (this.page - 1) * this.pageSize : 0
  }

  /** A page is one block, so the existing block cache and request de-duplication carry paging unchanged. */
  get #effectiveBlockSize(): number {
    return this.paginated ? this.pageSize : this.blockSize
  }

  /** Whether the rows are currently windowed. */
  get isVirtualized(): boolean {
    if (this.#usesVariableRows) return true
    if (this.wrap || (this.#detail && this.detailAutoHeight) || this.virtual === 'never') return false
    if (this.virtual === 'always' || this.virtual === 'variable') return true
    return this.rowCount > this.virtualThreshold
  }

  get #usesVariableRows(): boolean {
    return this.virtual === 'variable' && this.supportsVariableRows && !this.animateUpdates && stableTracks(this.resolvedColumns)
  }

  /** Companions may measure their display lines when they have no fixed-height scrolling chrome. */
  protected get supportsVariableRows(): boolean {
    return !this.structured
  }

  protected get rowHeightPx(): number {
    return this.#measuredRowHeight || this.rowHeight
  }

  /** A page of a `dataSource` with a known total has not arrived yet: skeleton rows stand in for it. */
  get #awaitsPage(): boolean {
    return Boolean(this.dataSource) && this.paginated && !this.structured && this.canLoadSourceRows && !this.#paused && !this.#blocks.has(this.page - 1)
  }

  get #isBootstrapping(): boolean {
    return Boolean(this.dataSource) && !this.#paused && this.remoteTotal < 0 && !this.error
  }

  /** The resolved, ordered, visible columns — children first, then the `columns` property, then one per key of the first row. */
  get resolvedColumns(): TableColumnConfig[] {
    let visible = this.allColumns().filter((column) => !column.hidden)
    if (!this.collapsedHeaderGroups?.length && !visible.some((column) => column.groupShow === 'closed')) return visible
    const groups = this.headerGroups ?? []
    const collapsed = new Set(this.collapsedHeaderGroups ?? [])
    const paths = new Map(visible.map((column) => [column, headerGroupPath(column, groups).map((group) => group.id)]))
    // Resolve inner groups first, so an outer collapsed group can choose from their actual visible columns.
    const levels = [...groups].sort(
      (a, b) => headerGroupPath({ field: '', headerGroup: b.id }, groups).length - headerGroupPath({ field: '', headerGroup: a.id }, groups).length,
    )
    for (const group of levels) {
      const members = visible.filter((column) => paths.get(column)?.includes(group.id))
      if (!members.length) continue
      let shown = members.filter((column) => column.headerGroup !== group.id || column.groupShow !== 'closed')
      if (collapsed.has(group.id)) {
        const explicit = members.filter((column) => column.headerGroup === group.id && (column.groupShow === 'always' || column.groupShow === 'closed'))
        shown = explicit.length ? explicit : [shown.find((column) => column.groupShow !== 'open') ?? shown[0] ?? members[0]]
      }
      if (!shown.length) shown = [members[0]]
      const kept = new Set(shown)
      const candidates = new Set(members)
      visible = visible.filter((column) => !candidates.has(column) || kept.has(column))
    }
    return visible
  }

  protected allColumns(): TableColumnConfig[] {
    const declared: TableColumnConfig[] = this.columnElements.length ? this.columnElements : (this.columns ?? this.#autoColumns())
    const states = new Map((this.columnState ?? []).map((state, index) => [state.id, { state, index }]))
    const columns = this.expandColumns(declared)
      .filter((column) => columnKey(column))
      .map((column) => {
        const state = states.get(columnKey(column))?.state
        if (!state || (state.hidden === undefined && state.pinned === undefined)) return column
        return { ...copyColumn(column), hidden: state.hidden ?? column.hidden, pinned: state.pinned === null ? undefined : (state.pinned ?? column.pinned) }
      })
    const kind = this.#columnOrderKind()
    let ordered = columns
    if (kind === 'placed') ordered = this.#orderColumns(columns, states)
    else if (states.size && kind !== 'declared')
      ordered = columns.sort((a, b) => (states.get(columnKey(a))?.index ?? Infinity) - (states.get(columnKey(b))?.index ?? Infinity))
    return [
      ...ordered.filter((column) => column.pinned === 'start'),
      ...ordered.filter((column) => !column.pinned),
      ...ordered.filter((column) => column.pinned === 'end'),
    ]
  }

  #columnOrderKind() {
    const order = this.#columnOrder
    if (!order || !this.columnState?.length) return undefined
    if (order.state !== this.columnState) {
      if (order.reported === JSON.stringify(this.columnState)) order.state = this.columnState
      else this.#columnOrder = undefined
    }
    return this.#columnOrder?.kind
  }

  #writeColumnState(columns: TableColumnState[], kind: 'declared' | 'placed') {
    this.columnState = columns
    this.#columnOrder = { state: this.columnState, kind }
  }

  /** The order of the column state; a column it does not know follows the one it is declared after. */
  #orderColumns(columns: TableColumnConfig[], states: Map<string, { index: number }>): TableColumnConfig[] {
    const index = (column: TableColumnConfig) => states.get(columnKey(column))?.index
    const ordered = columns.filter((column) => index(column) !== undefined).sort((a, b) => index(a)! - index(b)!)
    if (ordered.length === columns.length) return ordered
    const followers = new Map<TableColumnConfig | undefined, TableColumnConfig[]>()
    let previous: TableColumnConfig | undefined
    for (const column of columns) {
      if (index(column) !== undefined) previous = column
      else followers.set(previous, [...(followers.get(previous) ?? []), column])
    }
    return [...(followers.get(undefined) ?? []), ...ordered.flatMap((column) => [column, ...(followers.get(column) ?? [])])]
  }

  /** Current column state, including hidden columns and any user-sized widths, in display order. */
  getColumnState(): TableColumnState[] {
    const states = this.#columnStateById()
    return this.allColumns().map((column) => {
      const id = columnKey(column)
      const width = this.#columnWidthOverride(column, states)
      return { id, ...(width !== undefined ? { width } : {}), hidden: Boolean(column.hidden), pinned: column.pinned ?? null }
    })
  }

  /** Applies a column state snapshot, keeping declarative definitions intact. */
  setColumnState(columns: TableColumnState[]): void {
    this.widthOverrides = {}
    if (!this.hasUpdated) this.#collectColumns()
    const known = new Set(columns.map((column) => column.id))
    const current = this.allColumns()
    const whole = current.length > 0 && current.every((column) => known.has(columnKey(column)))
    const state = columns.map((column) => ({ ...column }))
    if (whole) this.#writeColumnState(state, 'placed')
    else this.columnState = state
    this.#reportColumnState()
  }

  #reportColumnState() {
    const columns = this.getColumnState()
    if (this.#columnOrder) this.#columnOrder.reported = JSON.stringify(columns)
    this.dispatchEvent(
      new CustomEvent<TableColumnStateChangeEventDetail>('column-state-change', {
        detail: { columns, collapsedHeaderGroups: [...(this.collapsedHeaderGroups ?? [])] },
        bubbles: true,
        composed: true,
      }),
    )
  }

  /** Writes sizes, visibility and pins without fixing an order nobody chose. */
  #overrideColumns(columns: TableColumnState[]) {
    this.#writeColumnState(columns, this.columnState?.length ? (this.#columnOrderKind() ?? 'placed') : 'declared')
    this.#reportColumnState()
  }

  #setColumnOverride(id: string, patch: Partial<TableColumnState>) {
    const columns = this.allColumns()
    if (!columns.some((column) => columnKey(column) === id)) return
    const states = this.#columnStateById()
    const previous = states.get(id)
    // Every current column is listed, so one override never moves its column to the front.
    this.#overrideColumns(
      columns.map((column) => {
        const key = columnKey(column)
        const state = states.get(key)
        return key === id ? { ...previous, ...patch, id } : { ...state, id: key }
      }),
    )
  }

  #columnStateById(): Map<string, TableColumnState> {
    const states = new Map<string, TableColumnState>()
    for (const state of this.columnState ?? []) if (!states.has(state.id)) states.set(state.id, state)
    return states
  }

  /** Shows or hides a column without writing into its authored definition. */
  setColumnVisibility(id: string, visible: boolean): void {
    this.#setColumnOverride(id, { hidden: !visible })
  }

  /** Pins a column to either edge, or unpins it with null. */
  pinColumn(id: string, pinned: ColumnPin | null): void {
    this.#setColumnOverride(id, { pinned })
  }

  /** Moves a visible data column to another visible index within the same pinned region. */
  moveColumn(id: string, index: number): void {
    const visible = this.resolvedColumns
    const from = visible.findIndex((column) => columnKey(column) === id)
    const target = visible[index]
    if (from < 0 || !target || from === index || visible[from].pinned !== target.pinned || visible[from].movable === false || target.movable === false) return
    const existing = new Map((this.columnState ?? []).map((state) => [state.id, state]))
    const ordered = this.allColumns().map((column) => columnKey(column))
    const destination = ordered.indexOf(columnKey(target))
    ordered.splice(ordered.indexOf(id), 1)
    ordered.splice(destination, 0, id)
    this.#writeColumnState(
      ordered.map((key) => ({ ...existing.get(key), id: key })),
      'placed',
    )
    this.#reportColumnState()
  }

  /** Restores the declared column order, visibility, pinning and sizing and expands header groups. */
  resetColumns(): void {
    this.collapsedHeaderGroups = []
    this.setColumnState([])
  }

  /** Opens or closes a collapsible header group. */
  setHeaderGroupExpanded(id: string, expanded: boolean): void {
    if (!(this.headerGroups ?? []).some((group) => group.id === id && group.collapsible)) return
    const collapsed = new Set(this.collapsedHeaderGroups ?? [])
    if (expanded) collapsed.delete(id)
    else collapsed.add(id)
    this.collapsedHeaderGroups = [...collapsed]
    this.#reportColumnState()
  }

  /** Captures the serializable view, including column layout, filters, sorting, page, selection and expanded rows. */
  getState(): TableViewState {
    if (!this.hasUpdated) this.#collectColumns()
    const state: TableViewState = {
      version: 1,
      // A view restored before its rows arrive is still whole: auto-generated columns and pages come with the rows.
      columns: this.#restoreAwaitsRows && !this.allColumns().length ? (this.columnState ?? []) : this.getColumnState(),
      collapsedHeaderGroups: this.collapsedHeaderGroups ?? [],
      sort: this.sortModel,
      filters: this.filters ?? {},
      search: this.search ?? '',
      searchColumns: this.searchColumns,
      advancedFilter: this.advancedFilter,
      page: this.#awaitedPage ?? this.page,
      pageSize: this.pageSize,
      value: this.value,
      selectionScope: this.selectionScope,
      ...this.viewExpansionState(),
    }
    // A JSON snapshot also accepts serializable framework-owned proxies and is independent of the live properties.
    return JSON.parse(JSON.stringify(state)) as TableViewState
  }

  /** Restores a saved version-1 view in one update. Columns added since it was saved retain their definitions. */
  setState(state: TableViewState): void {
    this.#collectColumns()
    const snapshot = restoreViewState(state, this.allColumns())
    this.#restoringState = true
    this.#cancelInlineFilters()
    this.widthOverrides = {}
    this.#writeColumnState(snapshot.columns, 'placed')
    this.collapsedHeaderGroups = snapshot.collapsedHeaderGroups ?? []
    this.sortModel = snapshot.sort
    this.filters = snapshot.filters
    this.search = snapshot.search ?? ''
    this.searchColumns = snapshot.searchColumns
    this.advancedFilter = snapshot.advancedFilter
    this.#adoptedPageSize = 0
    this.pageSize = Math.max(0, Math.floor(snapshot.pageSize) || 0)
    this.page = Math.max(1, Math.floor(snapshot.page) || 1)
    this.#restoreAwaitsRows = !this.dataSource && !this.sourceRows().length
    this.#awaitedPage = this.#restoreAwaitsRows ? this.page : undefined
    this.#restoredQuery = this.#viewQuery()
    this.value = snapshot.value
    this.selectionScope = snapshot.selectionScope ?? 'rows'
    this.#committingSelection = true
    this.restoreExpansionState(snapshot)
    this.requestUpdate()
  }

  #viewQuery(): unknown[] {
    return [this.page, this.sortModel, this.filters, this.search, this.searchColumns, this.advancedFilter]
  }

  /** Expansion state owned by this element. Companion tables extend this with their own expanded keys. */
  protected viewExpansionState(): TableViewExpansionState {
    return { expandedDetails: this.expandedDetails }
  }

  protected restoreExpansionState(state: TableViewExpansionState) {
    this.expandedDetails = state.expandedDetails
  }

  protected viewExpansionChanged(changed: PropertyValues): boolean {
    return changed.has('expandedDetails')
  }

  #reportViewState(changed: PropertyValues) {
    const restoring = this.#restoringState
    this.#restoringState = false
    if (
      this.#viewStateJSON !== undefined &&
      !restoring &&
      !this.viewExpansionChanged(changed) &&
      !this.needsSort(changed) &&
      ![
        'columnState',
        'widthOverrides',
        'columnElements',
        'columns',
        'headerGroups',
        'collapsedHeaderGroups',
        'sortModel',
        'filters',
        'advancedFilter',
        'search',
        'searchColumns',
        'page',
        'pageSize',
        'value',
        'selectionScope',
        'rows',
      ].some((key) => changed.has(key))
    )
      return
    const state = this.getState()
    const json = JSON.stringify(state)
    const previous = this.#viewStateJSON
    this.#viewStateJSON = json
    if (json !== previous && (previous !== undefined || restoring))
      this.dispatchEvent(new CustomEvent<TableStateChangeEventDetail>('state-change', { detail: { state }, bubbles: true, composed: true }))
  }

  /** Returns the requested records and columns as typed values for an application-owned exporter. */
  async getExportData(options: TableExportOptions = {}): Promise<TableExportData> {
    if (this.isConnected)
      while (!(await this.updateComplete)) {
        /* Wait for the applied view. */
      }
    options.signal?.throwIfAborted()
    const scope = options.scope ?? 'filtered'
    const all = this.allColumns()
    const definitions = (options.columns ? options.columns.flatMap((id) => all.find((column) => columnKey(column) === id) ?? []) : this.resolvedColumns).map(
      copyColumn,
    )
    const columns = this.exportHeaders(definitions)
    const rows = this.dataSource ? await this.#remoteExportRows({ ...options, scope }, columns) : this.#localExportRows(scope)
    return this.exportRecords(rows, definitions, columns, options)
  }

  protected exportHeaders(definitions: TableColumnConfig[]) {
    return definitions.map((column) => ({
      id: columnKey(column),
      field: column.field,
      header: column.header ?? humanize(column.field || columnKey(column)),
    }))
  }

  protected exportRecords(
    rows: TableRow[],
    definitions: TableColumnConfig[],
    columns: TableExportData['columns'],
    options: TableExportOptions,
  ): TableExportData {
    options.signal?.throwIfAborted()
    const format = options.formatted ? this.#bulkFormatter() : undefined
    return {
      columns,
      rows: rows.map((row, rowIndex) =>
        definitions.map((column) => {
          const value = this.exportCellValue(row, column)
          return options.formatCell ? options.formatCell({ row, rowIndex, column, value }) : format ? format(column, value) : value
        }),
      ),
    }
  }

  /** Exports CSV text, escaping delimiters and formula-like text. The application owns the download. */
  async toCSV(options: TableExportOptions = {}): Promise<string> {
    const [data, { serializeExport }] = await Promise.all([this.getExportData(options), import('./table-export.js')])
    return serializeExport(data, ',', options.includeHeaders !== false)
  }

  /** Exports tab-separated text, using the same scope, formatting and escaping as CSV. */
  async toTSV(options: TableExportOptions = {}): Promise<string> {
    const [data, { serializeExport }] = await Promise.all([this.getExportData(options), import('./table-export.js')])
    return serializeExport(data, '\t', options.includeHeaders !== false)
  }

  protected exportCellValue(row: TableRow, column: TableColumnConfig): unknown {
    return this.cellValue(row, column)
  }

  /** All loaded local records, including rows hidden by a filter. A tree includes its descendants. */
  protected exportSourceRows(): TableRow[] {
    return this.sourceRows()
  }

  #localExportRows(scope: NonNullable<TableExportOptions['scope']>): TableRow[] {
    if (scope === 'filtered') return this.sortedRows
    if (scope === 'page') {
      const rows: TableRow[] = []
      const first = this.pageStart
      const count = this.lineCount() ?? this.sortedRows.length
      const end = this.paginated ? Math.min(first + this.pageSize, count) : count
      for (let line = first; line < end; line++) {
        const row = this.sortedRows[this.rowIndexAt(line)]
        if (row) rows.push(row)
      }
      return rows
    }
    const keys = new Set(this.value)
    if (!keys.size) return []
    const selected = this.sortedRows.filter((row, index) => keys.has(this.keyAt(index, row)) && this.rowSelectable(row, index))
    if (this.#hasRowIdentity && selected.length < keys.size) {
      const shown = new Set(this.sortedRows)
      for (const row of this.exportSourceRows()) {
        const key = this.identityOf(row)
        if (!shown.has(row) && key !== undefined && keys.has(key) && this.rowSelectable(row, -1, key)) selected.push(row)
      }
    }
    return selected
  }

  async #remoteExportRows(
    options: TableExportOptions & { scope: NonNullable<TableExportOptions['scope']> },
    columns: TableExportData['columns'],
  ): Promise<TableRow[]> {
    const source = this.dataSource!
    const { scope, signal } = options
    if (scope === 'page' && !this.canLoadSourceRows) throw new Error(this.error || this.msg.t('remoteGroupLoading'))
    const query = JSON.parse(JSON.stringify(this.sourceQuery())) as Omit<TableRowsRequest, 'start' | 'count' | 'signal'>
    const size = this.#effectiveBlockSize
    if (scope === 'page' && this.structured) {
      const indices: number[] = []
      for (let line = this.pageStart; line < this.pageStart + this.rowCount; line++) {
        const index = this.rowIndexAt(line)
        if (index >= 0) indices.push(index)
      }
      if (!this.paginated) {
        // The current unpaged view includes only expanded group records, even when some are outside the viewport.
        const loaded = indices.map((index) => this.#blocks.get(Math.floor(index / size))?.[index % size])
        if (loaded.every((row) => row !== undefined)) return loaded as TableRow[]
        if (!source.exportRows) throw new Error('The requested export includes unloaded rows. Provide dataSource.exportRows to export the complete result.')
        const total = this.remoteMetadataTotal
        const rows = await source.exportRows({ ...query, scope: 'filtered', columns, selectedKeys: [], selectionScope: 'rows', signal })
        if ((total !== undefined && rows.length !== total) || indices.some((index) => !rows[index])) throw new Error(this.msg.t('remoteGroupRowsMismatch'))
        return indices.map((index) => rows[index])
      }
      const blocks = new Map<number, Promise<TableRow[]>>()
      const total = this.remoteMetadataTotal
      for (const index of indices) {
        const block = Math.floor(index / size)
        if (!blocks.has(block))
          blocks.set(
            block,
            Promise.resolve(
              this.#blocks.get(block) ??
                source.getRows({ ...query, start: block * size, count: size, signal: signal ?? new AbortController().signal }).then((result) => {
                  if (
                    total !== undefined &&
                    ((result.total !== undefined && result.total !== total) || result.rows.length !== Math.max(0, Math.min(size, total - block * size)))
                  ) {
                    throw new Error(this.msg.t('remoteGroupRowsMismatch'))
                  }
                  return result.rows
                }),
            ),
          )
      }
      const rows = await Promise.all(indices.map(async (index) => (await blocks.get(Math.floor(index / size)))?.[index % size]))
      if (rows.some((row) => row === undefined)) throw new Error(this.msg.t('remoteGroupRowsMismatch'))
      return rows as TableRow[]
    }
    if (scope === 'page' && this.paginated) {
      const block = this.page - 1
      return (
        this.#blocks.get(block) ?? (await source.getRows({ ...query, start: block * size, count: size, signal: signal ?? new AbortController().signal })).rows
      )
    }
    const keys = new Set(this.value)
    const entries = [...this.#blocks].sort(([a], [b]) => a - b).flatMap(([block, rows]) => rows.map((row, offset) => ({ row, index: block * size + offset })))
    const complete =
      this.#remoteTotalKnown && this.remoteTotal >= 0 && entries.length === this.remoteTotal && entries.every(({ index }, position) => index === position)
    const all = scope !== 'selected' || (this.selectionScope === 'all' && keys.size > 0 && this.supportsImplicitSelection)
    const selected = all ? entries : entries.filter(({ row, index }) => keys.has(this.keyAt(index, row)) && this.rowSelectable(row, index))
    if ((all && complete) || (!all && selected.length === keys.size)) return selected.map(({ row }) => row)
    if (!source.exportRows) throw new Error('The requested export includes unloaded rows. Provide dataSource.exportRows to export the complete result.')
    const request: TableExportRequest = { ...query, scope, columns, selectedKeys: [...keys], selectionScope: this.selectionScope, signal }
    return source.exportRows(request)
  }

  /** The declared columns as the table draws them: a variant may stand several columns for one (`c2-flowsheet`). */
  protected expandColumns(declared: TableColumnConfig[]): TableColumnConfig[] {
    return declared
  }

  /**
   * A cell's value as drawn and sorted: its field. `row` may be the copy an animated update interpolates, which is why
   * this is not `cellValue`; a variant reads its derived columns here (`c2-flowsheet`).
   */
  protected readCell(row: TableRow, column: TableColumnConfig): unknown {
    return getFieldValue(row, column.field)
  }

  /** Applies a column's pure getter to the value supplied by the base or companion table. */
  protected columnValue(row: TableRow, column: TableColumnConfig): unknown {
    const value = this.readCell(row, column)
    return column.valueGetter ? column.valueGetter({ row, column, value }) : value
  }

  /** The rows the table sorts, filters and draws: `rows`, or what a variant makes of its own input (`c2-flowsheet`). */
  protected sourceRows(): TableRow[] {
    return Array.isArray(this.rows) ? this.rows : NO_ROWS
  }

  /**
   * The key of `row`: `getRowKey(row)`, else its `row-key` field, as a string. Without either it is the row's current
   * position, found by identity among the rows the table holds, and `undefined` when the row is not one of them.
   */
  keyOf(row: TableRow): string | undefined {
    const identity = this.identityOf(row)
    if (identity !== undefined) return identity
    if (this.dataSource) {
      const size = this.#effectiveBlockSize
      for (const [block, rows] of this.#blocks) {
        const index = rows.indexOf(row)
        if (index >= 0) return String(block * size + index)
      }
      return undefined
    }
    const index = this.sortedRows.indexOf(row)
    return index >= 0 ? String(index) : undefined
  }

  /** Tests a key or a row against the selection, including implicit remote selection. A row also checks eligibility. */
  isSelected(row: TableRow | string): boolean {
    if (typeof row === 'string') return this.#isKeySelected(row)
    const key = this.keyOf(row)
    return key !== undefined && ((!this.isRowSelectable && !this.dataSource) || this.rowSelectable(row, this.#indexOfRow(row), key)) && this.#isKeySelected(key)
  }

  /** Whether the row with `key` is selected: in `value`, or every row of a source after "select all" (`bulk-select`). */
  #isKeySelected(key: string): boolean {
    if (this.#selectionSet?.value !== this.value) this.#selectionSet = { value: this.value, keys: new Set(this.value) }
    return this.#selectionSet.keys.has(key) || this.#allOfSource()
  }

  /** "Select all" on a `dataSource` table with `bulk-select`: every row the source holds, loaded or not. */
  #allOfSource(): boolean {
    return this.bulkSelect && this.selectionScope === 'all' && this.supportsImplicitSelection && this.value.length > 0
  }

  /**
   * Selects `rows` by their keys, replacing the selection unless `add` is set; `selection="single"` keeps the last
   * one. Fires `selection-change`, like `selectAll()`. No-op while `selection="none"`.
   */
  selectRows(rows: TableRow[], { add = false }: { add?: boolean } = {}): void {
    if (this.selection === 'none') return
    const keys = rows
      .filter((row) => (!this.isRowSelectable && !this.dataSource) || this.rowSelectable(row, this.#indexOfRow(row)))
      .map((row) => this.keyOf(row))
      .filter((key): key is string => key !== undefined)
    if (this.selection === 'single') {
      this.commitSelection(keys.length ? [keys[keys.length - 1]] : add ? this.value : [])
      return
    }
    this.commitSelection([...new Set([...(add ? this.#selectedKeys() : []), ...keys])])
  }

  /** Removes `rows` from the selection. Fires `selection-change`. */
  deselectRows(rows: TableRow[]): void {
    const keys = new Set(rows.map((row) => this.keyOf(row)))
    this.commitSelection(this.#selectedKeys().filter((key) => !keys.has(key)))
  }

  /** The selected rows, including filtered-out local records with stable keys and loaded remote records. */
  getSelectedRows(): TableRow[] {
    if (!this.dataSource) return this.#localExportRows('selected')
    const selected: TableRow[] = []
    this.forEachLoadedRow((row, key, index) => {
      if (this.#isKeySelected(key) && this.rowSelectable(row, index, key)) selected.push(row)
    })
    return selected
  }

  /** Whether a data row can be selected. Companions apply the same predicate to group or tree selection. */
  protected rowSelectable(row: TableRow, rowIndex: number, key = this.keyAt(rowIndex, row)): boolean {
    return this.sourceRowEligibility(rowIndex, key) !== false && (this.isRowSelectable?.({ row, rowIndex, key }) ?? true)
  }

  /** Eligibility explicitly supplied by a remote block. Undefined when the source left it to the app. */
  protected sourceRowEligibility(index: number, key: string): boolean | undefined {
    return this.dataSource ? this.#blockSelectableKeys.get(Math.floor(index / this.#effectiveBlockSize))?.has(key) : undefined
  }

  /** Whether the source regards select-all as the whole result, without enumerating keys. */
  protected get supportsImplicitSelection(): boolean {
    return Boolean(this.dataSource) && !this.isRowSelectable && !this.#blockSelectableKeys.size
  }

  /** Complete explicit keys when provided by a companion, otherwise the currently loaded eligible rows. */
  protected allSelectionKeys(): string[] {
    return this.#eligibleKeys()
  }

  protected get allSelectionCount(): number {
    return this.supportsImplicitSelection ? this.totalRows : this.allSelectionKeys().length
  }

  #indexOfRow(row: TableRow): number {
    if (!this.dataSource) return this.sortedRows.indexOf(row)
    for (const [block, rows] of this.#blocks) {
      const offset = rows.indexOf(row)
      if (offset >= 0) return block * this.#effectiveBlockSize + offset
    }
    return -1
  }

  #eligibleKeys(): string[] {
    const inputs = [this.sortedRows, this.#animation?.transitionRows, this.#blocksVersion, this.rowKey, this.getRowKey, this.isRowSelectable]
    if (this.#eligibleCache?.inputs.every((value, index) => value === inputs[index])) return this.#eligibleCache.keys
    const keys: string[] = []
    this.forEachLoadedRow((row, key, index) => {
      if (this.rowSelectable(row, index, key)) keys.push(key)
    })
    this.#eligibleCache = { inputs, keys }
    return keys
  }

  /**
   * Selects every row, on every page. With a `dataSource` only the loaded rows have keys to select: `selectionScope`
   * becomes `all`, which tells the application the user meant every row the source holds, and with `bulk-select` the
   * rows that arrive later are drawn selected. A client eligibility predicate limits remote selection to loaded keys
   * with scope `rows`. No-op unless `selection="multiple"`.
   */
  selectAll(): void {
    if (this.selection !== 'multiple') return
    this.commitSelection([...this.allSelectionKeys()], this.dataSource && !this.supportsImplicitSelection ? 'rows' : 'all')
  }

  /**
   * Adds the rows on the page on show to the selection (every row while the table is not paginated), keeping the rows
   * selected on other pages. No-op unless `selection="multiple"`.
   */
  selectPage(): void {
    if (this.selection !== 'multiple') return
    if (!this.paginated && !this.dataSource) return this.selectAll()
    const page = this.#pageKeys()
    const keys = [...new Set([...this.#selectedKeys(), ...page])]
    this.commitSelection(keys, keys.length === page.length ? 'page' : 'rows')
  }

  /** Takes the rows on the page on show out of the selection, keeping those of other pages. */
  #deselectPage() {
    const page = new Set(this.#pageKeys())
    this.commitSelection(this.#selectedKeys().filter((key) => !page.has(key)))
  }

  /** The selected keys as a list: `value`, or every loaded key while "select all" covers a source. */
  #selectedKeys(): string[] {
    if (!this.#allOfSource()) return this.value
    return this.#eligibleKeys()
  }

  /** The keys of the data rows on the page on show, groups and closed rows aside. */
  #pageKeys(): string[] {
    if (this.dataSource && !this.paginated) return this.#eligibleKeys()
    const keys: string[] = []
    const first = this.pageStart
    for (let line = first; line < first + this.rowCount; line++) {
      const index = this.rowIndexAt(line)
      const row = index >= 0 ? this.#rowAt(index) : undefined
      if (row && this.rowSelectable(row, index)) keys.push(this.keyAt(index, row))
    }
    return keys
  }

  /** Every row the table holds with its key: all of them on the client, the fetched blocks with a `dataSource`. */
  protected forEachLoadedRow(visit: (row: TableRow, key: string, index: number) => void) {
    if (this.dataSource) {
      const size = this.#effectiveBlockSize
      for (const [block, rows] of this.#blocks) rows.forEach((row, offset) => visit(row, this.keyAt(block * size + offset, row), block * size + offset))
      return
    }
    const rows = this.#animation?.transitionRows ?? this.sortedRows
    rows.forEach((row, index) => visit(row, this.keyAt(index, row), index))
  }

  /**
   * How many rows the header checkbox counts against on a table that is not paginated: the rows on show, or while
   * grouped or in a tree every row, including those in closed groups and under closed rows.
   */
  protected get rowTotal(): number {
    return this.rowCount
  }

  /** Clears the selection. */
  clearSelection(): void {
    this.commitSelection([], 'rows')
  }

  /**
   * Scrolls the row at `index` into view; while grouped or in a tree, only a row whose groups or parents are open has
   * a place to scroll to.
   */
  scrollToIndex(index: number): void {
    if (!Number.isSafeInteger(index)) return
    const line = this.lineOfRow(index)
    if (line >= 0) this.scrollToLine(line)
  }

  /**
   * Atomically adds, replaces and removes local rows by `row-key` or `getRowKey`. Existing rows keep their input
   * positions and additions append. All keys must be unique; unknown update/removal keys and duplicate adds throw.
   * Unsaved edits of the other rows stay in `getChanges()`; an updated or removed row takes the given version instead.
   * Returns the new immutable array and fires `rows-change`. Remote sources and nested tree rows are unsupported.
   */
  applyRowTransaction({ add = [], update = [], remove = [] }: TableRowTransaction): TableRow[] {
    if (this.dataSource || this.childField || this.sourceRows() !== this.rows || !this.#hasRowIdentity) {
      throw new Error('Row transactions require keyed local flat records.')
    }
    const before = this.rows
    if (!add.length && !update.length && !remove.length) return before
    const keyOf = (row: TableRow) => {
      const key = this.identityOf(row)
      if (key === undefined) throw new Error('Every transaction row must have a key.')
      return key
    }
    const cached = this.#transactionIndex
    let positions = cached?.rows === before && cached.rowKey === this.rowKey && cached.getRowKey === this.getRowKey ? cached.positions : undefined
    if (!positions) {
      positions = new Map()
      before.forEach((row, index) => {
        const key = keyOf(row)
        if (positions!.has(key)) throw new Error(`Duplicate row key: ${key}`)
        positions!.set(key, index)
      })
    }
    const claimed = new Set<string>()
    const claim = (key: string, exists: boolean) => {
      if (claimed.has(key) || positions!.has(key) !== exists) throw new Error(`Invalid transaction key: ${key}`)
      claimed.add(key)
    }
    const next = before.slice()
    const replaced = new Set<TableRow>()
    const updated = new Map<TableRow, number>()
    for (const row of update) {
      const key = keyOf(row)
      claim(key, true)
      const index = positions.get(key)!
      replaced.add(before[index])
      updated.set(row, index)
      next[index] = row
    }
    const dropped = new Set<number>()
    for (const key of remove) {
      claim(key, true)
      const index = positions.get(key)!
      dropped.add(index)
      replaced.add(before[index])
    }
    for (const row of add) claim(keyOf(row), false)
    const after = dropped.size ? next.filter((_, index) => !dropped.has(index)) : next
    for (const row of add) after.push(row)
    if (dropped.size || add.length) positions = new Map(after.map((row, index) => [keyOf(row), index]))
    this.#transactionIndex = { rows: after, rowKey: this.rowKey, getRowKey: this.getRowKey, positions }
    if (this.#editing) {
      const versions = new Map<TableRow, TableRow | undefined>([...dropped].map((index) => [before[index], undefined]))
      for (const row of update) versions.set(before[updated.get(row)!], row)
      this.#editing.transaction(versions, add, after)
    }
    this.#transaction = { before, after, replaced, inserted: [...update, ...add], positions }
    this.rows = after
    if (remove.length) {
      const removed = new Set(remove)
      const selected = this.value.filter((key) => !removed.has(key))
      if (selected.length !== this.value.length) {
        this.value = selected
        this.selectionScope = 'rows'
        this.#committingSelection = true
        this.#pendingTransactionSelection = true
      }
      if (this.expandedDetails?.some((key) => removed.has(key))) this.expandedDetails = this.expandedDetails.filter((key) => !removed.has(key))
    }
    this.dispatchEvent(new CustomEvent<TableRowsChangeEventDetail>('rows-change', { detail: { rows: after, reason: 'transaction' } }))
    return after
  }

  /** Opens the detail panel of the row with `key` (`detail-height`). Does not fire `detail-toggle`. */
  expandDetail(key: string): void {
    this.#setDetailExpanded(key, true)
  }

  /** Closes the detail panel of the row with `key`. */
  collapseDetail(key: string): void {
    this.#setDetailExpanded(key, false)
  }

  /**
   * Adds `row` at `index` (the end by default) of `rows`, as a new row of `getChanges()`, and fires `rows-change`.
   * Resolves to the row once it is drawn, so `scrollToIndex` can reach it.
   */
  async addRow(row: TableRow = {}, index?: number): Promise<TableRow> {
    const editing = await this.#loadEditing()
    return this.#keepSelection(() => editing.addRow(row, index))
  }

  /**
   * Adds a copy of `row` under it, without its `row-key` field, with `overrides` written over it: pass the copy's new
   * key there when `getRowKey` builds keys. Resolves to the copy once it is drawn, or `undefined` when `row` is not a
   * top-level row.
   */
  async duplicateRow(row: TableRow, overrides?: TableRow): Promise<TableRow | undefined> {
    const editing = await this.#loadEditing()
    return this.#keepSelection(() => editing.duplicateRow(row, overrides))
  }

  /** Removes `rows` from `rows` (and from the children of a tree), and from the selection; fires `rows-change`. */
  async deleteRows(rows: TableRow[]): Promise<void> {
    const editing = await this.#loadEditing()
    const drop = new Set(rows)
    await this.#keepSelection(() => editing.deleteRows(rows), drop)
  }

  /**
   * Runs a change of the rows and keeps the selection on the same rows (less the `dropped` ones): without a `row-key`
   * a key is a position, which now points at another row. Fires `selection-change` only if the keys moved.
   */
  async #keepSelection<T>(change: () => T, dropped?: Set<TableRow>): Promise<T> {
    // Every selected row of the dataset, on every page, as `getSelectedRows` returns them.
    const keys = new Set(this.value)
    const selected =
      keys.size && !this.dataSource ? this.#selectableRows().filter((row, index) => keys.has(this.keyAt(index, row)) && !dropped?.has(row)) : undefined
    const result = change()
    await this.updateComplete
    if (selected) {
      const next = selected.map((row) => this.keyOf(row)).filter((key): key is string => key !== undefined)
      if (next.length !== this.value.length || next.some((key, index) => key !== this.value[index])) this.commitSelection(next)
    }
    return result
  }

  /**
   * The rows whose selection survives a change: those on show, plus with a key the ones a filter hides (a selected row
   * stays selected while it is filtered out). Without a key a position is the key, so only the rows on show count.
   */
  #selectableRows(): TableRow[] {
    if (!this.rowKey && !this.getRowKey) return this.sortedRows
    const shown = new Set(this.sortedRows)
    const hidden = this.sourceRows().filter((row) => !shown.has(row))
    return hidden.length ? [...this.sortedRows, ...hidden] : this.sortedRows
  }

  /** The rows added, edited and deleted since the rows were given or `acceptChanges()` ran. */
  getChanges(): TableChanges {
    return this.#editing?.changes() ?? { added: [], updated: [], removed: [] }
  }

  /** Takes the rows as they are as the new baseline, after a save: no cell is marked as changed any more. */
  acceptChanges(): void {
    this.#editing?.accept()
  }

  /** Undoes every change since the baseline: edits, added and deleted rows. Fires `rows-change`. */
  revertChanges(): void {
    this.#editing?.revert()
  }

  /** Checks every cell of the editable columns (`required`, the editor's type, `validate`), marks the invalid ones and resolves to them. */
  async validate(): Promise<TableCellError[]> {
    return (await this.#loadEditing()).validate()
  }

  #loadEditing(): Promise<TableEditing> {
    this.#editingLoad ??= import('./table-editing.js').then(({ TableEditing }) => {
      this.#editing = new TableEditing({
        table: this,
        columns: () => this.#renderColumns(),
        rowAt: (line) => {
          const index = this.rowIndexAt(line)
          const row = this.#sourceRowAt(index)
          return row && { row, index, key: this.keyAt(index, row) }
        },
        canEdit: (line, column) => this.#canEdit(line, column),
        flat: () => !this.structured,
        childrenField: () => this.childField,
        focus: (line, column) => {
          this.focusedCell = { row: line, column }
          this.pendingFocus = true
          this.scrollToLine(line)
        },
        message: (key, ...args) => (this.msg.t as (key: string, ...rest: string[]) => string).call(this.msg, key, ...args),
      })
      if (this.hasUpdated) this.requestUpdate()
      else void this.updateComplete.then(() => this.requestUpdate())
      return this.#editing
    })
    return this.#editingLoad
  }

  /** The note of a wrong cell. Not in the first render: with one from the server, that has to be what the server drew. */
  #note() {
    return (this.hasUpdated && this.#editing?.renderNote()) || nothing
  }

  /** Whether the cell on display line `line` can be edited: an editable column, a data row, and `isCellEditable` agrees. */
  #canEdit(line: number, columnIndex: number): boolean {
    const column = this.#renderColumns()[columnIndex]
    if (!this.editable || this.dataSource || !column || !(column.editor || column.renderEditor) || !column.field || column.valueGetter) return false
    const index = this.rowIndexAt(line)
    const row = this.#sourceRowAt(index)
    // A parent row of a tree shows the rollup of its leaves in such a column, not a value of its own.
    if (!row || (column.rollup && this.rowLevel(line)?.rollup)) return false
    return this.isCellEditable?.({ value: getFieldValue(row, column.field), row, rowIndex: index, column }) ?? true
  }

  /** Starts an edit of a cell once the editing module is in. */
  #beginEdit(line: number, columnIndex: number, trigger: EditTrigger) {
    void this.#loadEditing().then((editing) => editing.begin(line, columnIndex, trigger))
  }

  /**
   * A double click on a cell, or a block pasted from a spreadsheet, in an editable table: handed to the editing module.
   * One listener each on the grid, so the cells carry none. The pasted text is read now: it is gone once the event ends.
   */
  #handleEditGesture = (event: MouseEvent | ClipboardEvent) => {
    const paste = event instanceof ClipboardEvent
    if (
      !this.editable ||
      this.dataSource ||
      event.composedPath().some((node) => node instanceof Element && node.matches('input, select, textarea, .editor-host'))
    )
      return
    const text = paste ? event.clipboardData?.getData('text/plain') : ''
    if (paste && (!text || this.focusedCell.row < 0)) return
    if (paste) event.preventDefault()
    // The path is empty once the event has been dispatched, and the module may still be on its way.
    const path = event.composedPath()
    void this.#loadEditing().then((editing) => editing.gesture(path, text, this.focusedCell))
  }

  // ---- Hooks of a table with lines of its own -----------------------------------------------------------------------
  //
  // A flat table's display lines are its rows. `c2-group-table` and `c2-tree-table` override these to add group rows and tree rows; the
  // defaults below keep `c2-table` free of that code, and cost a flat table one call that returns at once.

  /** The rows in display order: sorted, and in a subclass gathered by group. Free of side effects. */
  protected orderRows(rows: TableRow[]): TableRow[] {
    return this.sortBySortModel(rows)
  }

  /** The rows the table shows, by index: `orderRows`, or in a subclass the flattened tree it builds. */
  protected buildRows(rows: TableRow[]): TableRow[] {
    return this.orderRows(rows)
  }

  /** Whether `changed` holds a property the rows are built from beyond those of a flat table. */
  protected needsSort(_changed: PropertyValues): boolean {
    return false
  }

  /** Whether the display lines are not simply the rows (groups, a tree): a `treegrid`, with no detail panels. */
  protected get structured(): boolean {
    return false
  }

  /** The field holding a row's child rows, or `''` without a tree. */
  protected get childField(): string {
    return ''
  }

  /** Number of display lines across every page when they are not the rows; `undefined` for a flat table. */
  protected lineCount(): number | undefined {
    return undefined
  }

  /** The row index on display line `line`, or -1 for a line that is no data row (a group row). */
  protected rowIndexAt(line: number): number {
    return line
  }

  /** The display line of the row at `index`, or -1 while a closed group or parent hides it. */
  protected lineOfRow(index: number): number {
    return index
  }

  /** A line that is no data row, such as a group row, drawn by the subclass; `undefined` draws the line's data row. */
  protected renderLine(_line: number, _columns: TableColumnConfig[], _pins: Map<string, PinPlacement>): unknown {
    return undefined
  }

  /** The `repeat` key of a line that is no data row. */
  protected lineKey(_line: number): string | undefined {
    return undefined
  }

  /** The place of the data row on line `line` in a hierarchy; `undefined` in a flat table. */
  protected rowLevel(_line: number, _columns?: TableColumnConfig[]): TableRowLevel | undefined {
    return undefined
  }

  /** Whether row `key` shows the mixed state in its checkbox: some of the rows under it are selected. */
  protected isPartial(_key: string): boolean {
    return false
  }

  /** Turns row `key` on or off in `keys`; a tree takes the rows under it along. */
  protected cascade(keys: Set<string>, key: string, on: boolean) {
    if (on) keys.add(key)
    else keys.delete(key)
  }

  /** Adds the rows of a shift-click range to `keys`. */
  protected selectRange(keys: Set<string>, range: string[]) {
    for (const key of range) keys.add(key)
  }

  /** Drawn between the header and the body: the group rows kept under the header. */
  protected renderAbove(_columns: TableColumnConfig[], _pins: Map<string, PinPlacement>): unknown {
    return nothing
  }

  /** Handles a key a hierarchy owns (the treegrid's ←/→, Enter on a group); `true` when it did. */
  protected handleLineKey(_event: KeyboardEvent, _columns: TableColumnConfig[]): boolean {
    return false
  }

  /** Scrolls a line of a hierarchy that windows its own way into view; `true` when it did. */
  protected scrollToStructuredLine(_line: number): boolean {
    return false
  }

  /** Whether the row at `index` counts in the summary row and a running total: in a tree, only the leaves do. */
  protected inSummary(_index: number): boolean {
    return true
  }

  /** What the page-scoped summary depends on beyond the rows: the display lines of a hierarchy. */
  protected lineInputs(): unknown {
    return undefined
  }

  /** A field of the first row the automatic columns leave out: a tree's children field. */
  protected hiddenAutoField(): string {
    return ''
  }

  /** The body scrolled; a subclass with rows kept under the header redraws them. */
  protected onViewportScroll() {
    if (this.virtualColumns && this.viewport) {
      const left = this.viewport.scrollLeft
      if (left !== this.#columnScrollLeft || !this.#fixedTrackWidths) {
        this.#columnScrollLeft = left
        this.#updateColumnWindow()
      }
    }
    if (this.#variableWindow && this.viewport) {
      const range = this.#variableRange(this.viewport.scrollTop)
      if (this.#variableTarget !== undefined && (this.#variableTarget < range.start || this.#variableTarget >= range.end)) this.#variableTarget = undefined
      if (!sameRange(this.#variableRendered, range)) this.requestUpdate()
    }
  }

  /** The rows as the application gave them, in display order: the update's transition rows while one animates. */
  protected get displayRows(): TableRow[] {
    return this.#animation?.transitionRows ?? this.sortedRows
  }

  /** Asks again for what failed to load, keeping the loaded rows and the position. A grouped or tree table, or an `error` the application set itself, reloads from the start. Does nothing while healthy or loading. */
  retry(): void {
    if (!this.dataSource || !this.error) return
    // An error that no request raised (the application's own) is about rows that count as loaded: ask for them again.
    if (this.structured || !this.#blocks.size || this.error !== this.#requestError) return this.refresh()
    // A request left from the outage could bring the error back.
    this.#abortRequests()
    this.error = ''
    this.#paused = false
    this.#ensureBlocks()
    this.#recovering = this.#pendingBlocks.size > 0
  }

  /** Aborts outstanding requests and pauses automatic fetching until refresh or a new query. */
  cancelLoad(): void {
    if (!this.dataSource || !this.#pendingBlocks.size) return
    this.#paused = true
    this.#abortRequests()
    this.requestUpdate()
  }

  /** Drops the `dataSource` cache and reloads the visible rows. */
  refresh(): void {
    this.error = ''
    if (this.dataSource) this.resetRemoteRows()
    this.#inlineValues.clear()
    this.#filter?.refresh()
    this.requestUpdate()
  }

  /** Returns a column's applied filter, if any. */
  getColumnFilter(id: string): TableColumnFilter | undefined {
    return this.filters && Object.prototype.hasOwnProperty.call(this.filters, id) ? this.filters[id] : undefined
  }

  /** Applies a column filter from any UI, and reports the change. */
  setColumnFilter(id: string, filter: TableColumnFilter | undefined): void {
    const pending = this.pendingInlineFilters.get(id)
    if (pending) clearTimeout(pending.timer)
    this.pendingInlineFilters.delete(id)
    const filters = { ...this.filters }
    delete filters[id]
    this.filters = filter && activeFilter(filter) ? { ...filters, [id]: filter } : filters
    this.#lastInternalFilters = this.filters
    this.#reportFilterChange(id)
  }

  /** Clears one column's filter. */
  clearColumnFilter(id: string): void {
    this.setColumnFilter(id, undefined)
  }

  /** Clears column filters, global search and advanced conditions. */
  clearFilters(): void {
    this.#cancelInlineFilters()
    this.filters = {}
    this.#lastInternalFilters = this.filters
    this.search = ''
    this.advancedFilter = undefined
    this.#reportFilterChange('')
  }

  /** Sets the global search from an application control and reports the change. */
  setSearch(search: string): void {
    this.search = search
    this.#reportFilterChange('')
  }

  /** Applies a serializable filter tree from an application control and reports the change. */
  setAdvancedFilter(filter: FilterGroup | undefined): void {
    this.advancedFilter = filter
    this.#reportFilterChange('')
  }

  #reportFilterChange(column: string) {
    this.dispatchEvent(
      new CustomEvent<TableFilterChangeEventDetail>('filter-change', {
        detail: column ? { filters: this.filters, column } : { filters: this.filters, column, search: this.search, advancedFilter: this.advancedFilter },
        bubbles: true,
        composed: true,
      }),
    )
  }

  #cancelInlineFilters() {
    for (const { timer } of this.pendingInlineFilters.values()) clearTimeout(timer)
    this.pendingInlineFilters.clear()
  }

  /** The global-search fields sent to remote sources, including the default set of visible column IDs. */
  #searchColumnIds(): string[] {
    return this.searchColumns ?? this.resolvedColumns.map(columnKey)
  }

  /** Query shared by the row and export sources. Companions may add their server-side operations. */
  protected sourceQuery(): Omit<TableRowsRequest, 'start' | 'count' | 'signal'> {
    return { sort: this.sortModel, ...this.#filterQuery() }
  }

  /** The serializable query shared by the row source and its facet lookup. */
  #filterQuery(): Pick<TableRowsRequest, 'filters' | 'search' | 'searchColumns' | 'advancedFilter'> {
    const search = (this.search ?? '').trim()
    return {
      filters: this.filters ?? {},
      ...(search ? { search, searchColumns: this.#searchColumnIds() } : {}),
      ...(this.advancedFilter ? { advancedFilter: this.advancedFilter } : {}),
    }
  }

  #loadAnimation(): Promise<RowsAnimation> {
    this.#animationLoad ??= import('./table-animation.js').then(({ RowsAnimation }) => {
      this.#animation = new RowsAnimation({
        table: this,
        keyAt: (index, row) => this.keyAt(index, row),
        sortRows: (rows) => this.orderRows(rows),
        hasIdentity: () => this.#hasRowIdentity,
        isTree: () => this.childField !== '',
      })
      return this.#animation
    })
    return this.#animationLoad
  }

  override requestUpdate(...args: Parameters<LitElement['requestUpdate']>) {
    if (args[0] === 'rows' && this.hasUpdated && this.animateUpdates && !this.#animation) this.#awaitAnimation = true
    // The application asks for a redraw. A property is named; and Lit calls this before the private fields exist.
    if (args[0] === undefined && this.hasUpdated) this.#focusMoved = false
    super.requestUpdate(...args)
  }

  /** A snapshot that comes before the realtime code is held for it, so it animates like every later one. */
  protected override scheduleUpdate(): void | Promise<unknown> {
    if (!this.#awaitAnimation) return super.scheduleUpdate()
    this.#awaitAnimation = false
    return this.#loadAnimation().then(
      () => super.scheduleUpdate(),
      () => super.scheduleUpdate(),
    )
  }

  protected override willUpdate(changed: PropertyValues) {
    this.#redrawing ||= !this.#focusMoved || changed.size > 1
    if (this.#redrawing) this.#redraws++
    this.#focusMoved = false
    const transaction = this.#transaction
    this.#transaction = undefined
    if (this.#transactionIndex?.rows !== this.rows || changed.has('rowKey') || changed.has('getRowKey')) this.#transactionIndex = undefined
    const searchIds = (this.search ?? '').trim() ? [...new Set(this.#searchColumnIds())].sort().join('\0') : ''
    const searchFieldsChanged = this.hasUpdated && this.#lastSearchColumnIds !== searchIds
    this.#lastSearchColumnIds = searchIds
    const queryChanged = changed.has('filters') || changed.has('search') || changed.has('searchColumns') || changed.has('advancedFilter') || searchFieldsChanged
    if (queryChanged || changed.has('rows') || changed.has('columns') || changed.has('columnElements') || changed.has('dataSource')) this.#inlineValues.clear()
    if (changed.has('rows') || changed.has('columns') || changed.has('columnElements')) this.#runningCache.clear()
    if (changed.has('dataSource')) this.#cancelInlineFilters()
    if (changed.has('filters')) {
      // Replacing the filter object is authoritative, even when a pending inline draft has no applied filter yet.
      if (this.filters !== this.#lastInternalFilters) this.#cancelInlineFilters()
      else
        for (const [id, pending] of this.pendingInlineFilters) {
          if (this.getColumnFilter(id) !== pending.applied) {
            clearTimeout(pending.timer)
            this.pendingInlineFilters.delete(id)
          }
        }
    }
    // `value` set by the application (not by a selection the table made) is a set of rows: its scope is `rows`.
    if (changed.has('value') && !changed.has('selectionScope') && !this.#committingSelection && changed.get('value') !== undefined) this.selectionScope = 'rows'
    this.#committingSelection = false
    // A whole-result selection belongs to the query that was selected. A new query keeps the known keys but must
    // not silently select (or export) its entire result. A saved view restores its own query and scope together.
    if (
      this.hasUpdated &&
      !this.#restoringState &&
      !changed.has('selectionScope') &&
      this.selectionScope === 'all' &&
      (queryChanged || changed.has('dataSource'))
    ) {
      this.value = [...this.#selectedKeys()]
      this.selectionScope = 'rows'
    }
    if ((changed.has('animateUpdates') && !this.animateUpdates) || (changed.has('updateDuration') && this.updateDuration <= 0)) this.#animation?.cancel()
    // Loaded with `animate-updates`, before the first snapshot comes, rather than on it.
    if (this.animateUpdates) void this.#loadAnimation()
    if (changed.has('rows')) this.#animation?.prepare(changed.get('rows'))
    // Whether a footer pager with its own total pages rows the app loads itself depends on the rows held: decide again.
    if ((changed.has('rows') || changed.has('dataSource')) && this.#pagerPageSize > 0) this.#adoptPagerPageSize()
    if (
      !this.hasUpdated ||
      this.needsSort(changed) ||
      changed.has('dataSource') ||
      changed.has('rows') ||
      queryChanged ||
      changed.has('sortModel') ||
      changed.has('columns') ||
      changed.has('columnElements') ||
      changed.has('columnState') ||
      changed.has('headerGroups') ||
      changed.has('collapsedHeaderGroups')
    )
      if (
        transaction &&
        transaction.before === changed.get('rows') &&
        transaction.after === this.rows &&
        this.hasUpdated &&
        !queryChanged &&
        !this.animateUpdates &&
        !this.#animation?.transitionRows &&
        this.constructor === Table &&
        (this.columns || this.columnElements.length) &&
        !this.advancedFilter &&
        !['sortModel', 'dataSource', 'columns', 'columnElements', 'columnState', 'headerGroups', 'collapsedHeaderGroups', 'rowKey', 'getRowKey'].some((key) =>
          changed.has(key),
        ) &&
        !Object.values(this.filters ?? {}).some((filter) => filter.conditions?.some((condition) => condition.operator === 'last')) &&
        !this.allColumns().some((column) => column.filterPredicate) &&
        transaction.inserted.length <= 64
      )
        this.#applyTransactionView(transaction)
      else this.applySort()
    // Another page size re-cuts the blocks, so the cache has to go; another page does not — and must not, or
    // `remoteTotal` would drop back to "unknown" and the pager would collapse to a single page mid-navigation.
    if (changed.has('dataSource') || changed.has('blockSize') || changed.has('pageSize') || (this.dataSource && (changed.has('sortModel') || queryChanged))) {
      this.resetRemoteRows()
      if (this.hasUpdated && !changed.has('error') && (changed.has('dataSource') || (this.dataSource && (queryChanged || changed.has('sortModel')))))
        this.error = ''
    }
    if (this.isRowSelectable || (this.dataSource && !this.supportsImplicitSelection)) {
      if (this.dataSource && this.selectionScope === 'all') this.selectionScope = 'rows'
      const inputs = [this.value, this.sortedRows, this.#blocksVersion, this.rowKey, this.getRowKey, this.isRowSelectable]
      if (this.value.length && !this.#prunedSelection?.every((input, index) => input === inputs[index])) {
        const blocked = new Set<string>()
        const selected = new Set(this.value)
        this.forEachLoadedRow((row, key, index) => {
          if (selected.has(key) && !this.rowSelectable(row, index, key)) blocked.add(key)
        })
        if (!this.dataSource && this.#hasRowIdentity) {
          const visible = new Set(this.sortedRows)
          for (const row of this.exportSourceRows()) {
            const key = this.identityOf(row)
            if (key !== undefined && selected.has(key) && !visible.has(row) && !this.rowSelectable(row, -1, key)) blocked.add(key)
          }
        }
        const next = this.value.filter((key) => !blocked.has(key))
        if (next.length !== this.value.length) this.value = next
        this.#prunedSelection = [this.value, ...inputs.slice(1)]
      }
    } else this.#prunedSelection = undefined
    let pageRestored = false
    if (this.#restoreAwaitsRows) {
      const rowsArrived = this.dataSource || this.sourceRows().length > 0
      // The page the view was saved on, unless the user or the application has asked for another since.
      const asked = this.#restoringState
        ? this.#viewQuery().some((value, index) => value !== this.#restoredQuery?.[index])
        : ['page', 'pageSize', 'sortModel', 'filters', 'search', 'searchColumns', 'advancedFilter'].some((key) => changed.has(key))
      if (asked) this.#awaitedPage = undefined
      else if (rowsArrived && !this.#restoringState && this.#awaitedPage) {
        this.page = this.#awaitedPage
        pageRestored = true
      }
      if (rowsArrived) {
        this.#awaitedPage = undefined
        this.#restoreAwaitsRows = false
      }
    }
    if (this.paginated) {
      // A new sort is a new dataset; start it at the top rather than on a page that may no longer exist.
      if (this.hasUpdated && !this.#restoringState && !pageRestored && (changed.has('sortModel') || queryChanged)) this.page = 1
      if (!this.dataSource || (this.remoteTotal >= 0 && !this.error)) {
        const clamped = Math.min(Math.max(1, Math.floor(this.page) || 1), this.pageCount)
        if (clamped !== this.page) this.page = clamped
      }
      // `error` is sticky and blocks every further fetch, so asking for another page has to clear it.
      if ((changed.has('page') || changed.has('pageSize')) && this.error && this.canLoadSourceRows) this.error = ''
      if (changed.has('page') && this.hasUpdated) {
        this.#abortRequests()
        this.#paused = false
        this.#selectionAnchor = -1
        this.#pendingScrollTop = true
      }
    }
    if (queryChanged && this.hasUpdated) this.#pendingScrollTop = true
    if (this.#pendingScrollTop) {
      this.#pendingScrollLine = undefined
      this.#virtualizer.resetScroll()
    }
    if (queryChanged || changed.has('sortModel')) this.#selectionAnchor = -1
    this.#syncPagerContext()
    const renderColumns = this.#renderColumns()
    const ids = renderColumns.map(columnKey)
    this.#headerDepth = this.headerGroups?.length ? Math.max(0, ...renderColumns.map((column) => headerGroupPath(column, this.headerGroups).length)) : 0
    const previousId = this.#lastRenderedColumnIds[this.focusedCell.column]
    const layoutChanged = this.#lastRenderedColumnIds.join('\0') !== ids.join('\0')
    if (previousId && layoutChanged) {
      const next = ids.indexOf(previousId)
      this.focusedCell = { ...this.focusedCell, column: next < 0 ? Math.max(0, Math.min(this.focusedCell.column, ids.length - 1)) : next }
      if ((this.renderRoot as ShadowRoot)?.activeElement?.classList.contains('cell')) this.pendingFocus = true
    }
    this.#lastRenderedColumnIds = ids
    if (layoutChanged) this.#editing?.columnsChanged(renderColumns)
    const filtered = this.#filter?.openColumn
    if (filtered && (layoutChanged || changed.has('columns') || changed.has('columnElements'))) {
      this.#filter!.rebind(renderColumns.find((column) => columnKey(column) === filtered && this.#isFilterable(column)))
      this.#reanchorFilter = true
    }
    if (queryChanged || changed.has('dataSource') || changed.has('rows')) this.#filter?.refresh()
    if (this.focusedCell.row !== HEADER_ROW && (this.rowCount === 0 || (this.focusedCell.row === SUMMARY_ROW && !this.hasSummary(this.#renderColumns())))) {
      this.focusedCell = { row: HEADER_ROW, column: this.focusedCell.column }
    }
  }

  #syncPagerContext() {
    const current = this.pager
    if (!this.paginated) {
      if (current) this.pager = undefined
      return
    }
    // Not while a page loads: the pager disables its buttons when busy, which would drop the focus of the one just pressed.
    const busy = !this.error && (this.loading || this.#isBootstrapping)
    const totalItems = this.#lineCount
    if (current && current.page === this.page && current.pageSize === this.pageSize && current.totalItems === totalItems && current.busy === busy) {
      return
    }
    this.pager = {
      page: this.page,
      pageSize: this.pageSize,
      totalItems,
      busy,
      pageChanged: (page) => this.goToPage(page),
      pageSizeChanged: (pageSize) => this.setPageSize(pageSize),
    }
  }

  /** Shows `page`, clamped to the available range, and loads it. Fires `page-change` when the page actually moves. */
  goToPage(page: number): void {
    if (!this.paginated) return
    const previousPage = this.page
    const next = Math.min(Math.max(1, Math.floor(page) || 1), this.pageCount)
    if (next === previousPage) return
    this.page = next
    this.dispatchEvent(
      new CustomEvent<TablePageChangeEventDetail>('page-change', {
        bubbles: true,
        composed: true,
        detail: {
          page: next,
          previousPage,
          pageSize: this.pageSize,
          pageCount: this.pageCount,
          start: (next - 1) * this.pageSize,
          count: this.pageSize,
          totalRows: this.totalRows,
        },
      }),
    )
  }

  /** Changes the rows per page, keeping the first row of the current page on screen. */
  setPageSize(pageSize: number): void {
    const next = Math.floor(pageSize)
    if (!Number.isFinite(next) || next <= 0 || next === this.pageSize) return
    const firstRow = this.pageStart
    // A size picked in a footer pager the table took its size from is still the pager's.
    if (this.#adoptedPageSize > 0 && this.pageSize === this.#adoptedPageSize) this.#adoptedPageSize = next
    this.pageSize = next
    this.page = Math.floor(firstRow / next) + 1
  }

  protected override updated(changed: PropertyValues) {
    this.#redrawing = false
    if (!this.error) this.#requestError = ''
    super.updated(changed)
    if (this.#reanchorFilter) {
      this.#reanchorFilter = false
      const id = this.#filter?.openColumn
      // Header cells are reused by position, so the button that opened the popover may now be another column's.
      if (id) this.#filter!.reanchor(this.#filterButton(id))
    }
    if (this.#pendingScrollTop) {
      this.#pendingScrollTop = false
      if (this.viewport) this.viewport.scrollTop = 0
    }
    this.#warnPositionalKeys()
    if (!this.#usesVariableRows) this.#observeRowHeight()
    else this.#disconnectRowObserver()
    if (this.#pendingScrollLine !== undefined) {
      const line = this.#pendingScrollLine
      this.#pendingScrollLine = undefined
      this.scrollToLine(line)
    }
    if (this.#fixedTrackWidths) this.#observeFixedHeaders()
    else {
      this.#disconnectFixedHeaders()
      this.#measureColumnWidths()
    }
    if (this.#variableWindow && this.isConnected) {
      if (this.#variableScrollTop !== undefined && this.viewport) this.viewport.scrollTop = this.#variableScrollTop
      this.#variableScrollTop = undefined
      this.#measureVariableRows()
      this.#observeVariableRows()
    } else this.#disconnectVariableObserver()
    if (this.virtualColumns && this.viewport && this.isConnected) {
      if (!this.#columnObserver) {
        this.#columnObserver = new ResizeObserver(() => {
          this.#columnViewportWidth = this.viewport?.clientWidth ?? 0
          this.#columnScrollLeft = this.viewport?.scrollLeft ?? 0
          if (!this.#fixedTrackWidths) this.#measureColumnWidths()
          this.#updateColumnWindow()
        })
        this.#columnObserver.observe(this.viewport)
      }
      // Pixel tracks are resolved before rendering. ResizeObserver supplies the viewport's next layout without
      // synchronously querying layout again after each window update.
      if (!this.#fixedTrackWidths) this.#updateColumnWindow()
    } else {
      this.#columnObserver?.disconnect()
      this.#columnObserver = undefined
      this.#columnViewportWidth = 0
    }
    this.#observeState()
    this.#syncFocusToWindow()
    if (this.pendingFocus) {
      this.pendingFocus = false
      const cell = this.renderRoot.querySelector<HTMLElement>('.cell[tabindex="0"]')
      cell?.focus(this.#variableWindow ? { ...this.#pendingFocusOptions, preventScroll: true } : this.#pendingFocusOptions)
      if (cell && this.#variableWindow && !this.#pendingFocusOptions?.preventScroll) this.#revealFocusedColumn(cell)
      this.#pendingFocusOptions = undefined
    }
    this.#editing?.explain()
    if (this.dataSource && this.isConnected) this.#ensureBlocks()
    this.#reportRenderedRange()
    this.#reportViewState(changed)
    if (this.#pendingTransactionSelection) {
      this.#pendingTransactionSelection = false
      this.#emitSelectionChange()
    }
  }

  /**
   * The body rows rendered by the last update: their display lines, the keys of their data rows and `rows`, one
   * `{ line, key, row }` entry per rendered data row. While the table virtualizes this is the window, so a framework
   * filling `cell-slot` columns needs light-DOM children only for those lines (`slot="cell:{line}:{field}"`). With
   * `virtual-columns`, `columnIds` also lists the mounted data column IDs.
   * `range-change` fires whenever it changes.
   */
  get renderedRange(): TableRangeChangeEventDetail {
    const { start, end, keys, rows, columnIds } = this.#renderedRange
    return { start, end, keys: [...keys], rows: rows.map((entry) => ({ ...entry })), ...(columnIds ? { columnIds: [...columnIds] } : {}) }
  }

  #reportRenderedRange() {
    let start = 0
    let end = 0
    const rows: TableRenderedRow[] = []
    if (!this.error && this.rowCount > 0) {
      // The same window `render` drew (`#renderBody` gets `offset + range.start` to `offset + range.end`, clamped the
      // same way while grouped), so each `line` here is the one its cells' `cell:{line}:{field}` slots carry.
      const offset = this.pageStart
      const range = this.#variableRendered ?? this.#window()
      start = offset + range.start
      end = this.structured ? Math.min(offset + range.end, offset + this.rowCount) : offset + range.end
      for (let line = start; line < end; line++) {
        // A line that is no data row (a group row) has no index, and so no row.
        const index = this.rowIndexAt(line)
        const row = this.#sourceRowAt(index)
        if (row) rows.push({ line, key: this.keyAt(index, row), row })
      }
    }
    // Lines are part of the comparison: a re-sort that keeps the same keys in the window moves them to other lines,
    // and every `cell:{line}:{field}` child then belongs to a different row. The row objects are too, so a framework
    // rendering from `detail.rows` sees replaced data (an animated update reports the target rows, once).
    const previous = this.#renderedRange
    const columns = this.virtualColumns ? this.#renderColumns() : undefined
    const columnIds =
      columns && (this.#bodyColumnIndices ?? columns.map((_, index) => index)).map((index) => columnKey(columns[index])).filter((id) => id !== SELECTION_FIELD)
    const unchanged =
      this.#rangeReported &&
      previous.start === start &&
      previous.end === end &&
      previous.columnIds?.join('\0') === columnIds?.join('\0') &&
      previous.rows.length === rows.length &&
      rows.every((entry, i) => entry.line === previous.rows[i].line && entry.key === previous.rows[i].key && entry.row === previous.rows[i].row)
    if (unchanged) return
    this.#rangeReported = true
    this.#renderedRange = { start, end, keys: rows.map((entry) => entry.key), rows, ...(columnIds ? { columnIds } : {}) }
    this.dispatchEvent(new CustomEvent<TableRangeChangeEventDetail>('range-change', { detail: this.renderedRange }))
  }

  override render() {
    const columns = this.#renderColumns()
    const template = this.#gridTemplate(columns)
    this.#prepareFixedTracks(columns, template)
    if (this.virtualColumns && this.viewport && !this.#columnObserver) {
      this.#columnViewportWidth = this.viewport.clientWidth
      this.#columnScrollLeft = this.viewport.scrollLeft
    }
    this.#prepareVariableWindow(columns)
    this.#bodyColumnIndices = this.#columnWindow(columns)
    this.#fixedWindowViewportWidth = this.#columnViewportWidth
    const pins = this.#pinPlacements(columns)
    const range = this.#window()
    this.#variableRendered = this.#variableWindow ? range : undefined
    // The virtualizer windows the page; the body renders dataset indices, so shift its range by the page offset.
    const offset = this.pageStart
    const summary = this.hasSummary(columns)

    return html`
      <div class="toolbar" part="toolbar" ?hidden=${!this.slotPresence.has('toolbar')}>
        <slot name="toolbar" @slotchange=${this.slotPresence.handleSlotChange}></slot>
      </div>
      <div class="viewport" part="viewport" @scroll=${() => this.onViewportScroll()}>
        <div
          class=${classMap({ grid: true, 'grid--wrap': this.wrap })}
          role=${this.structured ? 'treegrid' : 'grid'}
          part="grid"
          aria-rowcount=${this.#lineCount + this.headerRowCount + (summary ? 1 : 0)}
          aria-colcount=${columns.length}
          aria-label=${this.gridLabel || nothing}
          aria-busy=${this.dataState === 'loading' ? 'true' : 'false'}
          style=${styleMap({ '--_grid-template': template })}
          @focusin=${this.#handleCellFocus}
          @keydown=${this.#handleKeyDown}
          @dblclick=${this.#handleEditGesture}
          @paste=${this.#handleEditGesture}
        >
          ${this.#renderHeaders(columns, pins)} ${this.renderAbove(columns, pins)}
          ${range.paddingTop > 0 ? html`<div class="spacer spacer--top" style=${live(`height: ${range.paddingTop}px;`)}></div>` : nothing}
          ${this.#renderBody(columns, pins, offset + range.start, offset + range.end)}
          ${range.paddingBottom > 0 ? html`<div class="spacer spacer--bottom" style=${live(`height: ${range.paddingBottom}px;`)}></div>` : nothing}
          ${summary ? this.#renderSummaryRow(columns, pins) : nothing}
        </div>
      </div>
      <div class="footer" part="footer" ?hidden=${!this.slotPresence.has('footer')}>
        <slot name="footer" @slotchange=${this.slotPresence.handleSlotChange}></slot>
      </div>
      ${this.#filter?.render() ?? nothing} ${this.#bulk?.render() ?? nothing} ${this.#note()}
      <slot class="definitions" @slotchange=${this.#handleDefinitionsChange}></slot>
      <slot name="fallback" class="definitions"></slot>
    `
  }

  #renderBody(columns: TableColumnConfig[], pins: Map<string, PinPlacement>, start: number, end: number): unknown {
    if (this.error) {
      return html`<div class="row row--state" role="row">
        <div class="cell cell--state cell--state-error" role="gridcell" part="state">
          <slot name="error" @slotchange=${this.#handleStateSlotChange}>${this.error || nothing}</slot>
        </div>
      </div>`
    }
    if (this.rowCount === 0) {
      const isLoading = this.dataState === 'loading'
      return html`<div class="row row--state" role="row">
        <div class="cell cell--state" role="gridcell" part="state">
          ${isLoading ? html`<slot name="loading" @slotchange=${this.#handleStateSlotChange}><c2-spinner></c2-spinner></slot>` : html`<slot name="empty" @slotchange=${this.#handleStateSlotChange}>${(this.emptyMessage ?? this.msg.t('empty')) || nothing}</slot>`}
        </div>
      </div>`
    }
    const lines: number[] = []
    // The window is the virtualizer's from the last layout; closing a group shortens the list before it catches up.
    const last = this.structured ? Math.min(end, this.pageStart + this.rowCount) : end
    for (let line = start; line < last; line++) lines.push(line)
    const detail = this.#detail
    return repeat(
      lines,
      (line) => {
        const own = this.lineKey(line)
        if (own !== undefined) return own
        const index = this.rowIndexAt(line)
        const row = this.#rowAt(index)
        return row ? this.keyAt(index, row) : `skeleton:${index}`
      },
      (line) =>
        this.renderLine(line, columns, pins) ??
        (detail ? html`${this.#renderRow(line, columns, pins)}${this.#renderDetailRow(line, columns)}` : this.#renderRow(line, columns, pins)),
    )
  }

  /** Moves the roving tabindex to a cell of display line `line` (a click on a group row, which does not select). */
  protected focusLine(line: number, column = this.focusedCell.column) {
    if (line >= 0) this.focusedCell = { row: line, column }
  }

  #renderHeaderRow(columns: TableColumnConfig[], pins: Map<string, PinPlacement>) {
    return html`
      <div class="row row--header" role="row" aria-rowindex=${this.#headerDepth + 1} part="header-row">
        ${
          this.#fixedTrackWidths
            ? repeat(columns, columnKey, (column, columnIndex) => this.#renderHeaderCell(column, columnIndex, pins))
            : columns.map((column, columnIndex) => this.#renderHeaderCell(column, columnIndex, pins))
        }
      </div>
    `
  }

  #renderHeaders(columns: TableColumnConfig[], pins: Map<string, PinPlacement>) {
    if (!this.#headerDepth && !this.inlineFilters) return this.#renderHeaderRow(columns, pins)
    const groups = this.headerGroups ?? []
    const paths = columns.map((column) => headerGroupPath(column, groups))
    const depth = this.#headerDepth
    return html`<div class="header-stack" role="presentation">
      ${Array.from({ length: depth }, (_, level) => this.#renderHeaderGroupRow(columns, paths, level, pins))} ${this.#renderHeaderRow(columns, pins)}
      ${this.inlineFilters ? this.#renderInlineFilters(columns, pins) : nothing}
    </div>`
  }

  #renderHeaderGroupRow(columns: TableColumnConfig[], paths: TableHeaderGroup[][], level: number, pins: Map<string, PinPlacement>) {
    const segments: { group?: TableHeaderGroup; start: number; count: number }[] = []
    for (let index = 0; index < columns.length; index++) {
      const group = paths[index][level]
      const previous = segments[segments.length - 1]
      // Separate pinned regions, even if they belong to the same group.
      if (previous && previous.group?.id === group?.id && columns[previous.start].pinned === columns[index].pinned) previous.count++
      else segments.push({ group, start: index, count: 1 })
    }
    return html`<div class="row row--header-group" part="header-group-row" role="row" aria-rowindex=${level + 1}>
      ${segments.map(({ group, start, count }) => {
        const column = columns[start].pinned === 'end' ? columns[start + count - 1] : columns[start]
        const collapsed = this.collapsedHeaderGroups?.includes(group?.id ?? '') ?? false
        return html`<div
          class=${classMap({ 'header-group': true, ...this.pinClasses(column, pins) })}
          part="header-group"
          role="columnheader"
          aria-colindex=${start + 1}
          aria-colspan=${count}
          style=${styleMap({ gridColumn: `${start + 1} / span ${count}`, ...this.pinStyle(column, pins) })}
        >
          ${group ? html`<span>${group.label}</span>${group.collapsible ? html`<button class="filter-button" type="button" aria-expanded=${String(!collapsed)} aria-label=${this.msg.t(collapsed ? 'filterExpandGroup' : 'filterCollapseGroup', group.label)} @click=${() => this.setHeaderGroupExpanded(group.id, collapsed)}>${CHEVRON}</button>` : nothing}` : nothing}
        </div>`
      })}
    </div>`
  }

  #renderInlineFilters(columns: TableColumnConfig[], pins: Map<string, PinPlacement>) {
    return html`<div class="row row--inline-filter" role="row" aria-rowindex=${this.#headerDepth + 2} part="inline-filter-row">
      ${columns.map((column, index) => {
        const id = columnKey(column)
        return html`<div
          class=${classMap({ 'inline-filter-cell': true, ...this.pinClasses(column, pins) })}
          part="inline-filter"
          role="gridcell"
          aria-colindex=${index + 1}
          style=${styleMap(this.pinStyle(column, pins))}
        >
          ${
            column.inlineFilter !== false && (this.#isFilterable(column) || this.#hasInlineFilterSlot(column))
              ? html`<slot name=${`inline-filter:${id}`}> ${this.#renderInlineControl(column, index)} </slot>`
              : nothing
          }
        </div>`
      })}
    </div>`
  }

  #renderInlineControl(column: TableColumnConfig, index: number) {
    const id = columnKey(column)
    const pending = this.pendingInlineFilters.get(id)
    const filter = pending ? pending.filter : this.getColumnFilter(id)
    const type = filterTypeOf(column)
    const label = this.msg.t('filterColumn', column.header ?? humanize(column.field || id))
    const apply = (value: TableColumnFilter | undefined) => this.#applyInlineFilter(id, value)
    const open = () => {
      const anchor = this.renderRoot.querySelector<HTMLElement>(`.cell--header[data-column-id="${CSS.escape(id)}"] .filter-button`)
      if (anchor) {
        this.focusedCell = { row: HEADER_ROW, column: index }
        this.#openFilter(column, anchor)
      }
    }
    if (column.renderInlineFilter) return column.renderInlineFilter({ column, filter, apply, clear: () => apply(undefined), open })
    const summary = () =>
      html`<button class="filter-input inline-filter-summary" type="button" aria-label=${label} title=${this.#filterSummary(column, filter)} @click=${open}>
        <span>${this.#filterSummary(column, filter)}</span>${FUNNEL}
      </button>`
    if (type === 'set') {
      const values = this.#inlineChoices(column)
      if (!values || filter?.exclude?.length || filter?.conditions?.length || (filter?.include?.length ?? 0) > 1 || filter?.include?.[0] === '')
        return summary()
      const current = filter?.include?.[0] ?? ''
      return html`<select
        class="filter-input"
        aria-label=${label}
        @change=${(event: Event) => {
          const value = (event.target as HTMLSelectElement).value
          apply(value ? { include: [value] } : undefined)
        }}
      >
        <option value="" ?selected=${current === ''} .selected=${live(current === '')}>${this.msg.t('filterAll')}</option>
        ${values.filter((value) => value.value !== '').map((value) => html`<option value=${value.value} ?selected=${current === value.value} .selected=${live(current === value.value)}>${(value.label ?? value.value) || nothing}</option>`)}
      </select>`
    }
    const condition = filter?.conditions?.[0]
    const operator = type === 'text' ? 'contains' : 'gte'
    if (
      filter?.include?.length ||
      filter?.exclude?.length ||
      (filter?.conditions?.length ?? 0) > 1 ||
      (condition && type !== 'boolean' && condition.operator !== operator)
    )
      return summary()
    if (type === 'boolean') {
      if (condition && !['is_true', 'is_false'].includes(condition.operator)) return summary()
      return html`<select
        class="filter-input"
        aria-label=${label}
        @change=${(event: Event) => {
          const value = (event.target as HTMLSelectElement).value
          apply(value ? { conditions: [{ operator: value, type }] } : undefined)
        }}
      >
        <option value="" ?selected=${!condition} .selected=${live(!condition)}>${this.msg.t('filterAll')}</option>
        <option value="is_true" ?selected=${condition?.operator === 'is_true'} .selected=${live(condition?.operator === 'is_true')}>
          ${this.msg.t('filterTrue')}
        </option>
        <option value="is_false" ?selected=${condition?.operator === 'is_false'} .selected=${live(condition?.operator === 'is_false')}>
          ${this.msg.t('filterFalse')}
        </option>
      </select>`
    }
    return html`<input
      class="filter-input"
      type=${type === 'number' ? 'number' : type === 'date' ? 'date' : 'search'}
      aria-label=${label}
      placeholder=${type === 'text' ? this.msg.t('filterSearchPlaceholder') : type === 'number' ? this.msg.t('filterMinPlaceholder') : this.msg.t('filterInlineDate')}
      .value=${(type === 'number' ? numberValue : live)(condition?.value == null ? '' : String(condition.value))}
      @input=${(event: Event) => {
        const value = (event.target as HTMLInputElement).value
        apply(value ? { conditions: [{ operator, type, value: type === 'number' ? Number(value) : value }] } : undefined)
      }}
    />`
  }

  #inlineChoices(column: TableColumnConfig): TableFilterValue[] | undefined {
    const id = columnKey(column)
    if (this.#inlineValues.has(id)) return this.#inlineValues.get(id)
    const values = new Map<string, TableFilterValue>()
    if (column.options)
      for (const option of column.options) {
        const value = typeof option === 'object' ? option.value : option
        const label = typeof option === 'object' ? option.label : undefined
        values.set(filterText(value), { value: filterText(value), label: label ?? this.formatValue(column, value) })
      }
    if (!this.dataSource && !column.options)
      for (const row of this.filterValueRows(id)) {
        const value = this.cellValue(row, column)
        const key = filterText(value)
        if (!values.has(key)) values.set(key, { value: key, label: this.formatValue(column, value) })
        if (values.size > 50) break
      }
    for (const value of this.getColumnFilter(id)?.include ?? []) if (!values.has(value)) values.set(value, { value, label: value })
    // Wide or remote value lists stay in the searchable popover rather than growing a large inline select.
    const result = values.size > 50 || (this.dataSource && !column.options) ? undefined : [...values.values()]
    this.#inlineValues.set(id, result)
    return result
  }

  #filterSummary(column: TableColumnConfig, filter?: TableColumnFilter): string {
    if (!activeFilter(filter)) return this.msg.t('filterAll')
    const conditions = filter?.conditions?.filter(filterConditionComplete) ?? []
    if (conditions.length > 1) return this.msg.t('filterConditionCount', String(conditions.length))
    if (conditions.length === 1) {
      const { operator, value } = conditions[0]
      const message = filterOperatorMessages[operator as keyof typeof filterOperatorMessages]
      const label = message ? this.msg.t(message) : this.msg.t('filterActive')
      if (value === undefined) return label
      if (operator === 'last' && value && typeof value === 'object' && !Array.isArray(value)) {
        const unit = value.unit === 'month' ? 'filterMonths' : value.unit === 'week' ? 'filterWeeks' : 'filterDays'
        return `${label} ${String(value.amount)} ${this.msg.t(unit)}`
      }
      return `${label} ${Array.isArray(value) ? value.map((entry) => this.formatValue(column, entry)).join(' – ') : this.formatValue(column, value)}`
    }
    const values = filter?.include?.length ? filter.include : (filter?.exclude ?? [])
    const labels = values.map((value) => (value === '' ? this.msg.t('filterBlank') : this.formatValue(column, value))).join(', ')
    return filter?.include?.length ? labels : this.msg.t('filterExcluded', labels)
  }

  #applyInlineFilter(id: string, filter: TableColumnFilter | undefined) {
    if (!this.dataSource || this.filterDebounce <= 0) {
      this.setColumnFilter(id, filter)
      return
    }
    const previous = this.pendingInlineFilters.get(id)
    if (previous) clearTimeout(previous.timer)
    const timer = setTimeout(() => this.setColumnFilter(id, filter), this.filterDebounce)
    this.pendingInlineFilters.set(id, { timer, filter, applied: this.getColumnFilter(id) })
    this.requestUpdate()
  }

  #renderHeaderCell(column: TableColumnConfig, columnIndex: number, pins: Map<string, PinPlacement>) {
    if (column.field === SELECTION_FIELD) {
      const { all: allSelected, some } = this.#headerSelection()
      const bulk = this.bulkSelect && this.selection === 'multiple'
      return html`
        <div
          class=${classMap({ cell: true, 'cell--header': true, 'cell--selection': true, ...this.pinClasses(column, pins) })}
          role="columnheader"
          part="header-cell selection-header-cell"
          data-field=${column.field}
          data-column-id=${columnKey(column)}
          aria-colindex=${columnIndex + 1}
          tabindex=${this.tabIndexFor(HEADER_ROW, columnIndex)}
          style=${styleMap(this.pinStyle(column, pins))}
        >
          <c2-checkbox
            aria-label=${this.msg.t('selectAllRows')}
            ?checked=${allSelected}
            ?indeterminate=${some && !allSelected}
            ?disabled=${this.selection !== 'multiple' || (Boolean(this.dataSource) && !bulk) || ((Boolean(this.isRowSelectable) || (this.dataSource && !this.supportsImplicitSelection)) && !(this.paginated ? this.#pageKeys().length : this.allSelectionCount))}
            @change=${this.#handleSelectAll}
          ></c2-checkbox>
          ${bulk ? this.#renderBulkButton(columnIndex) : nothing}
        </div>
      `
    }

    const sortable = this.#isSortable(column)
    const sortIndex = this.sortModel.findIndex((entry) => sortMatches(column, entry))
    const sort = sortIndex >= 0 ? this.sortModel[sortIndex] : undefined
    const resizable = column.resizable ?? this.resizable
    const drawHeader = column.renderHeader && this.#drawOnce(() => column.renderHeader!({ column }))
    const label = drawHeader ? guard([this.#redraws], drawHeader) : (column.header ?? humanize(column.field || columnKey(column)))

    return html`
      <div
        class=${classMap({
          cell: true,
          'cell--header': true,
          'cell--sortable': sortable,
          'cell--sorted': Boolean(sort),
          [`cell--align-${column.align ?? 'start'}`]: true,
          ...this.pinClasses(column, pins),
        })}
        role="columnheader"
        part="header-cell"
        data-field=${column.field}
        data-column-id=${columnKey(column)}
        aria-colindex=${columnIndex + 1}
        aria-keyshortcuts=${ifDefined(this.reorderable && column.movable !== false ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined)}
        aria-description=${ifDefined(this.reorderable && column.movable !== false ? this.msg.t('moveColumn', column.header ?? humanize(column.field)) : undefined)}
        aria-sort=${ifDefined(sortable ? (sort ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none') : undefined)}
        draggable=${String(this.reorderable && column.movable !== false)}
        tabindex=${this.tabIndexFor(HEADER_ROW, columnIndex)}
        style=${styleMap(this.pinStyle(column, pins))}
        @click=${(event: MouseEvent) => {
          this.focusedCell = { row: HEADER_ROW, column: columnIndex }
          this.#toggleSort(column, event.shiftKey)
        }}
        @dragstart=${(event: DragEvent) => this.#startColumnDrag(event, column)}
        @dragover=${(event: DragEvent) => this.#overColumn(event, column)}
        @drop=${(event: DragEvent) => this.#dropColumn(event, column)}
        @dragend=${() => (this.#dragColumn = undefined)}
      >
        <span class="cell-content">${label}</span>
        ${sortable ? this.#renderSortIcon(sort?.direction) : nothing} ${this.#isFilterable(column) ? this.#renderFilterButton(column, columnIndex) : nothing}
        ${sort && this.sortModel.length > 1 ? html`<span class="sort-order">${sortIndex + 1}</span>` : nothing}
        ${
          resizable
            ? html`<span
                class="resizer"
                part="resizer"
                title=${this.msg.t('fitColumn', column.header ?? humanize(column.field))}
                @pointerdown=${(event: PointerEvent) => this.#startResize(event, column)}
                @click=${(event: MouseEvent) => event.stopPropagation()}
                @dblclick=${(event: MouseEvent) => {
                  event.stopPropagation()
                  this.autoSizeColumn(columnKey(column))
                }}
              ></span>`
            : nothing
        }
      </div>
    `
  }

  #renderSortIcon(direction: SortDirection | undefined) {
    return html`
      <svg
        class=${classMap({ 'sort-icon': true, 'sort-icon--active': Boolean(direction), 'sort-icon--desc': direction === 'desc' })}
        part="sort-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 19V5" />
        <path d="M5 12l7-7 7 7" />
      </svg>
    `
  }

  /** A data row on display line `line`, which is also its row index unless the rows are grouped. */
  #renderRow(line: number, columns: TableColumnConfig[], pins: Map<string, PinPlacement>) {
    const index = this.rowIndexAt(line)
    const row = this.#rowAt(index)
    const key = row ? this.keyAt(index, row) : ''
    // Its place in a hierarchy (a group, a tree), when the table has one: undefined in a flat table.
    const level = this.rowLevel(line, columns)
    const open = level?.expanded
    const detailColumn = row && this.#detail ? columns.find((column) => column.field !== SELECTION_FIELD) : undefined
    const eligible = Boolean(row && this.rowSelectable(row, index, key))
    const selectable = this.selection !== 'none' && eligible
    const selected = key !== '' && eligible && this.#isKeySelected(key)
    const updateState = key ? this.#animation?.states.get(key) : undefined
    const rowStyle = row && updateState !== 'removed' ? this.rowStyle?.({ row, rowIndex: index, key }) : undefined
    const extraParts = row && updateState !== 'removed' ? this.rowPart?.({ row, rowIndex: index, key }) : undefined

    return html`
      <div
        class=${classMap({
          row: true,
          'row--body': true,
          'row--odd': line % 2 === 1,
          'row--selected': selected,
          'row--clickable': selectable,
          'row--highlighted': Boolean(updateState && this.highlightUpdates),
          'row--tree-collapsed': open === false,
          [`row--${updateState}`]: Boolean(updateState),
        })}
        role="row"
        part=${[
          'row',
          selected ? 'row-selected' : '',
          updateState ? `row-${updateState}` : '',
          row && this.#editing?.isNew(this.#sourceRowAt(index) ?? row) ? 'row-new' : '',
          ...(typeof extraParts === 'string' ? extraParts.split(/\s+/) : (extraParts ?? [])),
        ]
          .filter(Boolean)
          .join(' ')}
        data-row-key=${key}
        data-line=${line}
        data-update-state=${ifDefined(updateState)}
        aria-rowindex=${line + this.headerRowCount + 1}
        aria-level=${ifDefined(level?.level)}
        aria-expanded=${ifDefined(open === undefined ? undefined : String(open))}
        aria-busy=${ifDefined(level?.busy ? 'true' : undefined)}
        aria-selected=${ifDefined(selectable ? String(selected) : undefined)}
        aria-hidden=${ifDefined(updateState === 'removed' ? 'true' : undefined)}
        style=${styleMap({ ...rowStyle, '--_update-duration': `${Math.max(0, this.updateDuration)}ms` })}
        @click=${(event: MouseEvent) => this.#handleRowClick(event, line)}
      >
        ${
          this.#bodyColumnIndices
            ? repeat(
                this.#bodyColumnIndices,
                (columnIndex) => columnKey(columns[columnIndex]),
                (columnIndex) => this.#renderCell(row, line, index, columns[columnIndex], columnIndex, pins, level, columns[columnIndex] === detailColumn),
              )
            : columns.map((column, columnIndex) => this.#renderCell(row, line, index, column, columnIndex, pins, level, column === detailColumn))
        }
      </div>
    `
  }

  /**
   * `line` is the cell's display line (focus, keyboard), `rowIndex` the row's index (data, keys). `level` is the row's
   * place in a hierarchy (a group, a tree), from `rowLevel`: its column holds the indentation and the chevron.
   */
  #renderCell(
    row: TableRow | undefined,
    line: number,
    rowIndex: number,
    column: TableColumnConfig,
    columnIndex: number,
    pins: Map<string, PinPlacement>,
    level?: TableRowLevel,
    detail = false,
  ) {
    // The column of a hierarchy holds the indentation and the chevron; every column may show a parent's rollup.
    const own = level && column === level.column
    const indent = own ? level.indent : 0
    const classes = {
      cell: true,
      [`cell--align-${column.align ?? 'start'}`]: true,
      'cell--selection': column.field === SELECTION_FIELD,
      ...this.pinClasses(column, pins),
      ...(column.cellClass ? { [column.cellClass]: true } : {}),
    }
    const shared = {
      class: classMap(classes),
      tabindex: this.tabIndexFor(line, columnIndex),
      style: styleMap({ ...this.pinStyle(column, pins), ...(this.#bodyColumnIndices ? { 'grid-column': String(columnIndex + 1) } : {}) }),
    }

    if (column.field === SELECTION_FIELD) {
      const key = row ? this.keyAt(rowIndex, row) : ''
      const selectable = row && this.rowSelectable(row, rowIndex, key)
      return html`
        <div
          class=${shared.class}
          role="gridcell"
          part="cell selection-cell"
          aria-colindex=${columnIndex + 1}
          tabindex=${shared.tabindex}
          style=${shared.style}
        >
          ${
            row
              ? html`<c2-checkbox
                  aria-label=${this.msg.t('selectRow')}
                  ?checked=${Boolean(selectable) && this.#isKeySelected(key)}
                  ?indeterminate=${this.isPartial(key)}
                  ?disabled=${!selectable}
                  @click=${(event: Event) => event.stopPropagation()}
                  @change=${() => this.#handleCheckboxToggle(line)}
                ></c2-checkbox>`
              : nothing
          }
        </div>
      `
    }

    const id = columnKey(column)
    const value = level?.rollup?.has(id)
      ? level.rollup.get(id)
      : row && (column.running || column.countValue !== undefined || !column.field)
        ? this.cellValue(this.#sourceRowAt(rowIndex) ?? row, column)
        : row && this.columnValue(row, column)
    const draw = row && column.renderCell ? this.#drawOnce(() => column.renderCell!({ value, row, rowIndex, column })) : undefined
    const rendered = row
      ? draw
        ? guard([this.#redraws], draw)
        : value instanceof Map
          ? // A tree parent's `tally` rollup: each value with its count, as the summary row draws it.
            this.formatAggregate(column, value, false)
          : column.editor === 'checkbox'
            ? this.#renderCheckCell(line, columnIndex, column, value)
            : column.format === 'status'
              ? this.#renderStatus(column, value)
              : this.formatValue(column, value)
      : undefined
    // A column comparing with `baseline` shows each cell's change, and marks a change past its threshold.
    const versus = row && this.baseline && (column.compare || column.varianceThreshold !== undefined) ? this.#versus(rowIndex, row, column, value) : undefined
    const flag = row && (column.referenceRange || column.criticalRange) ? this.#flagOf(this.#sourceRowAt(rowIndex) ?? row, column, value) : undefined
    const decoration = row && column.field !== SELECTION_FIELD ? this.cellDecoration(this.#sourceRowAt(rowIndex) ?? row, rowIndex, column, value) : undefined
    // Only once something was edited: until then an editable table renders its cells exactly as a read-only one. The
    // module knows rows as the application gave them, not the interpolated copy an animated update draws.
    const editing = row ? this.#editing : undefined
    const source = editing && this.#sourceRowAt(rowIndex)
    const editor = source ? editing!.editor(source, column, rowIndex) : undefined
    const state = source ? editing!.cellState(source, column) : undefined
    // A `cell-slot` column takes its body from a light-DOM child, which is how React, Vue and Angular render a
    // cell with their own template language instead of building DOM nodes by hand. Whatever `renderCell` or the
    // formatter produced stays as the slot's fallback, so a row with no child still shows its value.
    const content = editor
      ? editor
      : row
        ? column.cellSlot
          ? html`<slot name=${`cell:${line}:${columnKey(column)}`}>${rendered}</slot>`
          : versus?.delta !== undefined || flag || decoration?.mark !== undefined
            ? html`${rendered}${flag?.mark}${decoration?.mark}${versus?.delta}`
            : rendered
        : html`<span class="skeleton" part="skeleton"></span>`

    // A string, not `classMap`: the binding goes from a guarded to a plain value, and `classMap` changes behind its back.
    const contentClass = (output: unknown) =>
      `cell-content${indent > 0 ? ' cell-content--indented' : ''}${typeof Node !== 'undefined' && output instanceof Node ? ' cell-content--node' : ''}`

    // A cell and its content each carry a part named after the column, so one column can be styled from outside —
    // the cell for its box, the content for the text itself, which is what a pill or a chip needs.
    const fieldPart = columnKey(column).replace(/[^\w-]/g, '-')
    return html`
      <div
        class=${
          state || editor || versus?.over || flag
            ? classMap({
                [`cell--flag-${flag?.flag}`]: Boolean(flag),
                ...classes,
                'cell--editing': Boolean(editor),
                'cell--dirty': Boolean(state?.dirty),
                'cell--invalid': Boolean(state?.error),
                'cell--variance': Boolean(versus?.over),
              })
            : shared.class
        }
        role="gridcell"
        part="cell cell-${fieldPart}${state?.dirty ? ' cell-dirty' : ''}${state?.error ? ' cell-invalid' : ''}${versus?.over ? ' cell-variance' : ''}${flag ? ` cell-flag cell-flag-${flag.flag}` : ''}${decoration?.parts ? ` ${decoration.parts}` : ''}"
        aria-colindex=${columnIndex + 1}
        data-column-id=${columnKey(column)}
        aria-invalid=${ifDefined(state?.error ? 'true' : undefined)}
        tabindex=${shared.tabindex}
        style=${shared.style}
        @click=${() => this.#handleCellClick(line, columnIndex, column, value)}
        @c2-context-menu-request=${(event: Event) => this.#handleContextMenuRequest(event, line, columnIndex, column, value)}
      >
        ${own && level.toggle ? level.toggle() : nothing} ${detail && row ? this.#renderDetailToggle(row, rowIndex, line, columnIndex) : nothing}
        <span
          class=${draw && content === rendered ? guard([this.#redraws], () => contentClass(draw())) : contentClass(content)}
          part="cell-content cell-content-${fieldPart}"
          style=${styleMap(indent > 0 ? { '--_group-level': String(indent) } : {})}
          >${content}</span
        >${state?.error ? html`<span class="cell-error">${state.error}</span>` : nothing}
      </div>
    `
  }

  /**
   * What a renderer makes, for the `guard`s that show it. It is made now, before anything of the page changes: an
   * application's error in the middle of Lit's work would leave the rows half replaced. Only an update that moves the
   * focus waits, for a cell that has nothing yet.
   */
  #drawOnce(render: () => unknown): () => unknown {
    let made: { output: unknown } | undefined
    const draw = () => (made ??= { output: render() }).output
    if (this.#redrawing) draw()
    return draw
  }

  /**
   * A cell against the matching row of `baseline`: the change as `compare` shows it, and whether it passes the
   * column's `variance-threshold`. Nothing when either value is not a number.
   */
  #versus(rowIndex: number, row: TableRow, column: TableColumnConfig, value: unknown): { delta?: unknown; over: boolean } | undefined {
    if (!this.rowKey && !this.getRowKey) {
      // Without a key a position would match the baseline, and a sort or a filter moves the rows.
      if (!this.#baselineWarned) console.warn('c2-table: `baseline` matches rows by `row-key` (or `getRowKey`); set one to compare.')
      this.#baselineWarned = true
      return undefined
    }
    const source = this.#sourceRowAt(rowIndex) ?? row
    const inputs = [this.baseline, this.rowKey, this.getRowKey]
    // Keyed once per baseline (and key rule): a lookup per cell, not a search.
    if (!this.#baselineCache?.inputs.every((input, index) => input === inputs[index])) {
      const rows = new Map<string, TableRow>()
      ;(Array.isArray(this.baseline) ? this.baseline : []).forEach((entry, index) => rows.set(this.keyAt(index, entry), entry))
      this.#baselineCache = { inputs, rows }
    }
    const before = this.#baselineCache.rows.get(this.keyAt(rowIndex, source))
    const previous = before && toNumber(this.cellValue(before, column))
    const current = toNumber(value)
    if (previous === undefined || !Number.isFinite(previous) || !Number.isFinite(current)) return undefined
    const change = current - previous
    const threshold = column.varianceThreshold
    const over = threshold !== undefined && (previous === 0 ? change !== 0 : Math.abs(change) > Math.abs(previous) * threshold)
    if (!column.compare) return { over }
    // An unchanged value shows no change: a column of zeros would hide the rows that moved.
    const text =
      change === 0
        ? ''
        : column.compare === 'percent'
          ? previous === 0
            ? ''
            : new Intl.NumberFormat(column.locale, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(
                change / Math.abs(previous),
              )
          : this.formatValue(
              {
                ...column,
                options: undefined,
                format: column.format && column.format !== 'text' && column.format !== 'status' ? column.format : 'number',
                formatOptions: { ...column.formatOptions, signDisplay: 'exceptZero' },
              },
              change,
            )
    const delta = html`<span
      class="delta"
      part="delta delta-${change > 0 ? 'up' : change < 0 ? 'down' : 'flat'}"
      title=${this.msg.t('previousValue', this.formatValue(column, previous))}
      >${text}</span
    >`
    return { delta, over }
  }

  /**
   * Where a cell stands against its row's `critical-range`, then its `reference-range`, and the mark it shows: the
   * short letter a lab report prints (`H`, `L`), its name for a screen reader and the range as its tooltip.
   */
  #flagOf(row: TableRow, column: TableColumnConfig, value: unknown): { flag: TableCellFlag; mark: unknown } | undefined {
    const number = toNumber(value)
    if (!Number.isFinite(number)) return undefined
    const [criticalLow, criticalHigh] = this.#limits(row, column.criticalRange)
    const [low, high] = this.#limits(row, column.referenceRange)
    const flag: TableCellFlag | undefined =
      criticalLow !== undefined && number < criticalLow
        ? 'critical-low'
        : criticalHigh !== undefined && number > criticalHigh
          ? 'critical-high'
          : low !== undefined && number < low
            ? 'low'
            : high !== undefined && number > high
              ? 'high'
              : undefined
    if (!flag) return undefined
    const [letter, name] = {
      low: ['flagLow', 'flagLowName'],
      high: ['flagHigh', 'flagHighName'],
      'critical-low': ['flagCriticalLow', 'flagCriticalLowName'],
      'critical-high': ['flagCriticalHigh', 'flagCriticalHighName'],
    }[flag] as ['flagLow', 'flagLowName']
    const limit = (bound: number | undefined) => (bound === undefined ? '' : this.formatValue(column, bound))
    const range = low === undefined && high === undefined ? '' : `${limit(low)}–${limit(high)}`
    const label = this.msg.t(name)
    const mark = html`<span class="flag" part="flag flag-${flag}" title=${range ? this.msg.t('flagRange', label, range) : label}
      ><span aria-hidden="true">${this.msg.t(letter)}</span><span class="flag-name">${label}</span></span
    >`
    return { flag, mark }
  }

  /** The two limits of a range attribute (`low,high`): each a number, or the field of the row that holds one. */
  #limits(row: TableRow, range?: string): [number | undefined, number | undefined] {
    if (!range) return [undefined, undefined]
    const [low, high] = range.split(',').map((part) => {
      const text = part.trim()
      if (!text) return undefined
      const literal = Number(text)
      const number = Number.isFinite(literal) ? literal : toNumber(getFieldValue(row, text))
      return Number.isFinite(number) ? number : undefined
    })
    return [low, high]
  }

  /**
   * What a body cell adds to its parts and after its content: the names `cellPart` returns, and what a variant adds
   * (`c2-allocation-grid` marks a week over capacity). Called for every rendered cell, so it stays cheap.
   */
  protected cellDecoration(row: TableRow, rowIndex: number, column: TableColumnConfig, value: unknown): { parts?: string; mark?: unknown } | undefined {
    if (!this.cellPart) return undefined
    const parts = this.cellPart({ row, rowIndex, column, value })
    if (!parts) return undefined
    return { parts: Array.isArray(parts) ? parts.join(' ') : String(parts) }
  }

  /** Whether `column` has a filter in its header: its own `filterable`, else the table's. */
  #isFilterable(column: TableColumnConfig): boolean {
    if (
      !column ||
      column.field === SELECTION_FIELD ||
      !(
        column.filterable ??
        (Boolean(column.filterType || column.renderFilter || column.renderInlineFilter) ||
          this.filterable ||
          this.#filterSlots.has(`filter:${columnKey(column)}`))
      )
    )
      return false
    // A data source has no values to list but the ones a column declares in `options`.
    return (
      filterTypeOf(column) !== 'set' ||
      !this.dataSource ||
      Boolean(
        column.options?.length ||
        this.dataSource.getFilterValues ||
        column.renderFilter ||
        column.renderInlineFilter ||
        this.#filterSlots.has(`filter:${columnKey(column)}`),
      )
    )
  }

  #hasInlineFilterSlot(column: TableColumnConfig): boolean {
    return column.field !== SELECTION_FIELD && this.#filterSlots.has(`inline-filter:${columnKey(column)}`)
  }

  #syncFilterSlots() {
    const next = new Set(Array.from(this.children ?? [], (child) => child.slot).filter(isFilterSlot))
    if (next.size === this.#filterSlots.size && [...next].every((slot) => this.#filterSlots.has(slot))) return
    this.#filterSlots = next
    const open = this.#filter?.openColumn
    if (open && !this.allColumns().some((column) => columnKey(column) === open && this.#isFilterable(column))) this.#filter?.disconnect()
    this.requestUpdate()
  }

  /** The filter button of a header: it opens the column's values, and shows when the column is filtered. */
  #renderFilterButton(column: TableColumnConfig, columnIndex: number) {
    const id = columnKey(column)
    const filter = this.filters?.[id]
    const active = activeFilter(filter)
    return html`<button
      class=${classMap({ 'filter-button': true, 'filter-button--active': active })}
      part=${active ? 'filter-button filter-button-active' : 'filter-button'}
      type="button"
      tabindex="-1"
      aria-label=${this.msg.t('filterColumn', column.header ?? humanize(column.field || id))}
      aria-haspopup="dialog"
      aria-expanded=${String(this.#filter?.openColumn === id)}
      @click=${(event: Event) => {
        event.stopPropagation()
        this.focusedCell = { row: HEADER_ROW, column: columnIndex }
        this.#openFilter(column, event.currentTarget as HTMLElement)
      }}
    >
      ${FUNNEL}
    </button>`
  }

  #filterButton(id: string): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.cell--header[data-column-id="${CSS.escape(id)}"] .filter-button`)
  }

  #openFilter(column: TableColumnConfig, anchor: HTMLElement) {
    const pending = this.pendingInlineFilters.get(columnKey(column))
    if (pending) this.setColumnFilter(columnKey(column), pending.filter)
    this.#filterLoad ??= import('./table-filter.js').then(({ TableFilter }) => {
      this.#filter = new TableFilter({
        table: this,
        rowsFor: (id) => (this.dataSource ? [] : this.filterValueRows(id)),
        cellValue: (row, target) => this.cellValue(row, target),
        formatValue: (target, value) => this.formatValue(target, value),
        query: () => this.#filterQuery(),
        sortable: (target) => this.#isSortable(target),
        sort: (target, direction) => {
          this.sortModel = [columnSort(target, direction, this.allColumns())]
          this.dispatchEvent(new CustomEvent<TableSortChangeEventDetail>('sort-change', { detail: { sort: this.sortModel }, bubbles: true, composed: true }))
        },
        message: (key, ...args) => (this.msg.t as (key: string, ...rest: string[]) => string).call(this.msg, key, ...args),
      })
      return this.#filter
    })
    // The first open waits for the code: a press meanwhile means the user went elsewhere, or pressed the button again.
    let pressed = false
    const press = () => (pressed = true)
    document.addEventListener('pointerdown', press, true)
    void this.#filterLoad
      .then((filter) => {
        if (!pressed && this.isConnected && anchor.isConnected) filter.open(column, anchor)
      })
      .finally(() => document.removeEventListener('pointerdown', press, true))
  }

  /**
   * `rows` without those the column filters drop; `skip` leaves one column's filter out (its own value list shows the
   * values the other filters let through). Values compare as text. Not applied to a `dataSource`, which filters itself.
   */
  protected filterRows(rows: TableRow[], skip?: string): TableRow[] {
    const test = this.filterTest(skip)
    return test ? rows.filter(test) : rows
  }

  /** The rows a column's filter counts its values over: those every other filter lets through. */
  protected filterValueRows(skip: string): TableRow[] {
    return this.filterRows(this.sourceRows(), skip)
  }

  /** Whether a row passes every active filter (but `skip`'s); undefined when no filter is active. */
  protected filterTest(skip?: string): ((row: TableRow) => boolean) | undefined {
    if (this.dataSource) return undefined
    const words = (this.search ?? '').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const entries = Object.entries(this.filters ?? {}).filter(([id, filter]) => id !== skip && activeFilter(filter))
    if (!entries.length && !words.length && !this.advancedFilter?.rules?.length) return undefined
    const source = this.allColumns()
    const find = (id: string) => source.find((column) => columnKey(column) === id) ?? { field: id }
    const plain = this.cellValue === Table.prototype.cellValue && this.columnValue === Table.prototype.columnValue && this.readCell === Table.prototype.readCell
    const readFor = (column: TableColumnConfig) => {
      const field = column.field
      return plain && !column.valueGetter && !column.running && column.countValue === undefined && field && !field.includes('.')
        ? (row: TableRow) => row?.[field]
        : (row: TableRow) => this.cellValue(row, column)
    }
    const tests = entries.map(([id, filter]) => {
      const column = find(id)
      return compileColumnFilter(column, filter, readFor(column))
    })
    if (this.advancedFilter) {
      const test = compileFilterGroup<TableRow>(this.advancedFilter, (rule) => {
        if (!filterConditionComplete(rule)) return undefined
        const column = find(rule.field)
        return compileColumnCondition(column, rule, readFor(column))
      })
      if (test) tests.push(test)
    }
    if (words.length) {
      const columns = this.#searchColumnIds()
        .map(find)
        .map((column) => ({ column, read: readFor(column) }))
      const format = this.#bulkFormatter()
      tests.push((row) => {
        const values = columns.map(({ column, read }) => {
          const value = read(row)
          return `${String(value ?? '')} ${format(column, value)}`.toLocaleLowerCase()
        })
        return words.every((word) => values.some((value) => value.includes(word)))
      })
    }
    return tests.length === 1 ? tests[0] : (row) => tests.every((test) => test(row))
  }

  /** The checkbox of a `checkbox` column: toggled in place while the cell can be edited, a read-only mark otherwise. */
  #renderCheckCell(line: number, columnIndex: number, column: TableColumnConfig, value: unknown) {
    return html`<c2-checkbox
      aria-label=${column.header ?? column.field}
      .checked=${live(Boolean(value))}
      ?disabled=${!this.#canEdit(line, columnIndex)}
      @click=${(event: Event) => event.stopPropagation()}
      @change=${() => this.#beginEdit(line, columnIndex, 'edit')}
    ></c2-checkbox>`
  }

  /** Whether rows have a detail panel: `detail-height` is set and the rows are neither grouped nor a tree. */
  get #detail(): boolean {
    return this.detailHeight > 0 && !this.structured
  }

  #isDetailOpen(key: string): boolean {
    const open = this.expandedDetails
    if (!open?.length) return false
    if (this.#openDetails?.source !== open) this.#openDetails = { source: open, keys: new Set(open) }
    return this.#openDetails.keys.has(key)
  }

  #setDetailExpanded(key: string, expanded: boolean): boolean {
    if (this.#isDetailOpen(key) === expanded) return false
    const current = this.expandedDetails ?? []
    this.expandedDetails = expanded ? [...current, key] : current.filter((entry) => entry !== key)
    return true
  }

  #toggleDetail(key: string, row: TableRow, expanded = !this.#isDetailOpen(key)) {
    if (!this.#setDetailExpanded(key, expanded)) return
    this.dispatchEvent(new CustomEvent<TableDetailToggleEventDetail>('detail-toggle', { detail: { key, row, expanded }, bubbles: false, composed: true }))
    // A panel opened at the bottom edge is brought into view, as far as its row stays under the header.
    if (expanded)
      void this.updateComplete.then(async (settled) => {
        if (this.#usesVariableRows) while (!settled) settled = await this.updateComplete
        const panel = [...this.renderRoot.querySelectorAll<HTMLElement>('.row--detail')].find((entry) => entry.dataset.detailKey === key)
        const viewport = this.viewport
        if (!panel || !viewport) return
        const over = panel.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom + this.footerHeight()
        const rowHeight = panel.previousElementSibling?.getBoundingClientRect().height ?? this.rowHeightPx
        const room = panel.getBoundingClientRect().top - rowHeight - viewport.getBoundingClientRect().top - this.headerHeight()
        if (over > 0 && room > 0) viewport.scrollTop += Math.min(over, room)
      })
  }

  /**
   * The lines of the page whose detail panel is open, in order, counted from the page's first line. Found by one walk
   * over the rows, kept until the rows, the page or the open keys change: scrolling never repeats it.
   */
  #detailLines(): number[] {
    const keys = this.expandedDetails
    if (!keys?.length || !this.#detail) return NO_LINES
    const count = this.rowCount
    const first = this.pageStart
    const inputs = [keys, this.sortedRows, this.#animation?.transitionRows, first, count, this.#blocksVersion, this.rowKey, this.getRowKey]
    const cached = this.#detailCache
    if (cached && inputs.every((input, index) => input === cached.inputs[index])) return cached.lines
    const wanted = new Set(keys)
    const lines: number[] = []
    if (this.dataSource) {
      // Only the blocks that arrived can hold an open row: a key that is not loaded costs no walk over the total.
      const size = this.#effectiveBlockSize
      for (const [block, rows] of this.#blocks) {
        rows.forEach((row, position) => {
          const line = block * size + position - first
          if (line >= 0 && line < count && wanted.has(this.keyAt(first + line, row))) lines.push(line)
        })
      }
      lines.sort((a, b) => a - b)
    } else {
      for (let line = 0; line < count && lines.length < wanted.size; line++) {
        const row = this.#sourceRowAt(first + line)
        if (row && wanted.has(this.keyAt(first + line, row))) lines.push(line)
      }
    }
    this.#detailCache = { inputs, lines }
    return lines
  }

  #prepareVariableWindow(columns: TableColumnConfig[]) {
    if (!this.#usesVariableRows) {
      this.#variableWindow = undefined
      this.#variableInputs = undefined
      this.#variableLayoutInputs = undefined
      this.#variableLayout = undefined
      this.#variableScrollTop = undefined
      this.#variableTarget = undefined
      return
    }
    const window = (this.#variableWindow ??= new VariableRowWindow())
    const viewport = this.viewport
    const layout = [
      this.columns,
      this.columnElements,
      this.columnState,
      columns.map(columnKey).join('\0'),
      this.#gridTemplate(columns),
      this.wrap,
      this.rowHeight,
      this.detailHeight,
      this.detailAutoHeight,
      this.renderDetail,
      this.rowStyle,
    ]
    const reset = !this.#variableLayoutInputs?.every((input, index) => input === layout[index])
    const inputs = [
      this.rowCount,
      this.pageStart,
      this.sortedRows,
      this.#blocksVersion,
      this.rowKey,
      this.getRowKey,
      this.#detailLines(),
      this.dataSource,
      this.lineInputs(),
    ]
    const changed = reset || !this.#variableInputs?.every((input, index) => input === inputs[index])
    const scrollTop = this.#variableScrollTop ?? viewport?.scrollTop ?? 0
    if (changed) {
      const anchor = window.anchor(scrollTop, this.#variableRoom)
      this.#configureVariableWindow(window, reset || this.#variableInputs?.[1] !== this.pageStart)
      if (this.#variableInputs && !this.#pendingScrollTop) this.#variableScrollTop = window.restore(anchor, this.#variableRoom)
      this.#variableInputs = inputs
      this.#variableLayoutInputs = layout
    }
    if (this.#pendingScrollTop) {
      this.#variableScrollTop = 0
      this.#variableTarget = undefined
    }
  }

  #configureVariableWindow(window: VariableRowWindow, reset: boolean) {
    window.configure(
      this.rowCount,
      this.rowHeight,
      this.#detailLines(),
      this.detailHeight,
      (index) => this.#sourceRowAt(this.rowIndexAt(this.pageStart + index)),
      reset,
    )
  }

  #variableRange(scrollTop: number): VirtualScrollRange {
    return this.#variableWindow!.range(scrollTop, this.#variableRoom, Math.max(0, Math.floor(this.overscan) || 0))
  }

  #measureVariableRows() {
    const window = this.#variableWindow
    const viewport = this.viewport
    if (!window || !viewport || !viewport.clientHeight || !this.isConnected || this.error) return
    const scrollTop = this.#variableScrollTop ?? viewport.scrollTop
    const anchor = window.anchor(scrollTop, this.#variableRoom)
    const room = Math.max(1, viewport.clientHeight - this.headerHeight() - this.footerHeight())
    const headers = this.renderRoot.querySelectorAll('.cell--header')
    const style = getComputedStyle(this)
    const layout = [
      viewport.clientWidth,
      ...Array.from(headers, (cell) => cell.getBoundingClientRect().width),
      style.font,
      style.getPropertyValue('--c2-table__cell--font-size'),
      style.getPropertyValue('--c2-table__cell__wrap--padding'),
      style.getPropertyValue('--c2-table__row--height'),
    ].join('|')
    let changed = room !== this.#variableRoom
    this.#variableRoom = room
    if (this.#variableLayout !== undefined && this.#variableLayout !== layout) {
      this.#configureVariableWindow(window, true)
      changed = true
    }
    this.#variableLayout = layout
    const details = new Map<number, number>()
    for (const panel of this.renderRoot.querySelectorAll<HTMLElement>('.row--detail:not([hidden])')) {
      details.set(Number(panel.dataset.line), panel.getBoundingClientRect().height)
    }
    let reachedTarget = false
    for (const element of this.renderRoot.querySelectorAll<HTMLElement>('.row--body[data-line]')) {
      const line = Number(element.dataset.line)
      const index = line - this.pageStart
      const row = this.#sourceRowAt(this.rowIndexAt(line))
      if (row && window.measure(index, element.getBoundingClientRect().height, details.get(line), row)) changed = true
      if (row && index === this.#variableTarget) reachedTarget = true
    }
    let next = changed ? window.restore(anchor, room) : scrollTop
    if (this.#variableTarget !== undefined) {
      next = window.scrollTo(this.#variableTarget, next, room)
      if (reachedTarget) this.#variableTarget = undefined
    }
    if (Math.abs(next - viewport.scrollTop) >= 0.5) this.#variableScrollTop = next
    if (this.#variableScrollTop !== undefined || !sameRange(this.#variableRendered, this.#variableRange(next))) this.requestUpdate()
  }

  #observeVariableRows() {
    if (!this.viewport) return
    this.#variableObserver ??= new ResizeObserver(() => {
      if (this.#variableFrame !== undefined) return
      this.#variableFrame = requestAnimationFrame(() => {
        this.#variableFrame = undefined
        this.#measureVariableRows()
      })
    })
    const elements = new Set<Element>([
      this.viewport,
      ...this.renderRoot.querySelectorAll('.row--body, .row--detail:not([hidden]), .header-stack, .row--header, .row--summary'),
    ])
    for (const element of this.#variableObserved) if (!elements.has(element)) this.#variableObserver.unobserve(element)
    for (const element of elements) if (!this.#variableObserved.has(element)) this.#variableObserver.observe(element)
    this.#variableObserved = elements
  }

  /** Keeps the loading, empty or error message in what is seen of the table, for as long as there is one. */
  #observeState() {
    const viewport = this.viewport
    if (!viewport || !this.isConnected || !viewport.querySelector('.cell--state')) {
      this.#disconnectStateObserver()
      return
    }
    this.#fitState()
    // The content too: it may only take its size later, once its element is defined or its styles are there.
    const observed = [viewport, ...this.#stateContent()]
    if (this.#stateObserver && observed.length === this.#stateObserved.length && observed.every((element, index) => element === this.#stateObserved[index]))
      return
    this.#stateObserver?.disconnect()
    this.#stateObserved = observed
    // On the next frame: a message that wraps changes the height of the viewport observed here.
    this.#stateObserver = new ResizeObserver(() => {
      this.#stateFrame ??= requestAnimationFrame(() => {
        this.#stateFrame = undefined
        this.#fitState()
      })
    })
    for (const element of observed) this.#stateObserver.observe(element)
  }

  #handleStateSlotChange = () => this.#observeState()

  /** What the app put in the slot of the state that shows. */
  #stateContent(): Element[] {
    const slot = this.viewport?.querySelector<HTMLSlotElement>('.cell--state slot')
    return (slot?.assignedElements({ flatten: true }) ?? []).map((element) => unwrapContents(element, { onlyChild: false }))
  }

  /**
   * As wide as what is seen of the table, where the message is centred, or as wide as the columns for content that does not
   * fit there. In the `loading` slot, shapes of the rows to come stay on the columns and scroll with them: what holds no
   * text of its own and is wider than what is seen, in the width of the columns, is taken for these.
   */
  #fitState() {
    const viewport = this.viewport
    const cell = viewport?.querySelector<HTMLElement>('.cell--state')
    if (!viewport?.clientWidth || !cell) return
    const seen = viewport.clientWidth
    cell.style.width = '100%'
    const message = (element: Element) => {
      if ([...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) return true
      // The computed width: a rectangle would be scaled with a dialog that is opening. Without a size yet, nothing is known.
      const width = Number.parseFloat(getComputedStyle(element).width)
      return width > 0 && width <= seen
    }
    if (cell.querySelector('slot[name="loading"]') && !this.#stateContent().every(message)) return
    cell.style.width = `min(100%, ${seen}px)`
    if (cell.scrollWidth > cell.clientWidth + 1) cell.style.width = '100%'
  }

  #disconnectStateObserver() {
    if (this.#stateFrame !== undefined) cancelAnimationFrame(this.#stateFrame)
    this.#stateFrame = undefined
    this.#stateObserver?.disconnect()
    this.#stateObserver = undefined
    this.#stateObserved = []
  }

  #disconnectVariableObserver() {
    if (this.#variableFrame !== undefined) cancelAnimationFrame(this.#variableFrame)
    this.#variableFrame = undefined
    this.#variableObserver?.disconnect()
    this.#variableObserver = undefined
    this.#variableObserved.clear()
  }

  /**
   * The window to render: the virtualizer's, which counts uniform rows, moved by the detail panels open above it.
   * Each adds `detail-height` to the offset of the rows after it, so the first visible row is found by walking the
   * open panels, and the spacers carry the panels outside the window. With no panel open it is the virtualizer's own.
   */
  #window(): VirtualScrollRange {
    if (this.#variableWindow) return this.#variableRange(this.#variableScrollTop ?? this.viewport?.scrollTop ?? 0)
    const range = this.#virtualizer.range
    const open = this.#detailLines()
    if (open.length === 0 || !this.isVirtualized) return range
    const height = this.rowHeightPx
    const panel = this.detailHeight
    const count = this.rowCount
    // An update reads the window several times (render, focus, blocks, range-change): computed once per scroll position.
    const inputs = [range, open, this.#virtualizer.scrollTop, height, panel, count, this.overscan]
    const cached = this.#windowCache
    if (cached && inputs.every((input, index) => input === cached.inputs[index])) return cached.range
    // Past the browser's height limit the virtualizer scales the scroll offset; `shift` is what it added to it.
    const shift = Math.max(0, range.start * height - range.paddingTop)
    const offset = this.#virtualizer.scrollTop + shift
    // Find the last row whose top is above the viewport. An open panel belongs to its row even when the row's
    // own cells are out of view. Binary search keeps scrolling cheap when many panels are open.
    let low = 0
    let high = count
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (middle * height + detailCountBefore(open, middle) * panel <= offset) low = middle + 1
      else high = middle
    }
    const first = Math.max(0, low - 1)
    // One more row than the overscan: the virtualizer asks for a render when its own first row changes, which with
    // panels above is up to a row away from when this one does.
    const overscan = Math.max(0, this.overscan) + 1
    const start = Math.max(0, Math.min(first, count - 1) - overscan)
    const end = Math.min(count, start + Math.ceil((this.viewport?.clientHeight || 480) / height) + 1 + overscan * 2)
    const before = detailCountBefore(open, start)
    const inside = detailCountBefore(open, end) - before
    const total = range.paddingTop + (range.end - range.start) * height + range.paddingBottom + open.length * panel
    const paddingTop = Math.max(0, start * height + before * panel - shift)
    const moved = { start, end, paddingTop, paddingBottom: Math.max(0, total - paddingTop - (end - start) * height - inside * panel) }
    this.#windowCache = { inputs, range: moved }
    return moved
  }

  /** A scaled scrollbar may move the spacers without replacing any rendered rows. */
  #updateWindowPadding(range: VirtualScrollRange): boolean {
    const top = this.renderRoot.querySelector<HTMLElement>('.spacer--top')
    const bottom = this.renderRoot.querySelector<HTMLElement>('.spacer--bottom')
    // Let Lit create a missing spacer. The live directive reconciles its height on the next full render.
    if ((range.paddingTop > 0 && !top) || (range.paddingBottom > 0 && !bottom)) return false
    if (top) top.style.height = `${range.paddingTop}px`
    if (bottom) bottom.style.height = `${range.paddingBottom}px`
    return true
  }

  /** The chevron that opens a row's detail panel: a button, since a plain grid row has no expanded state of its own. */
  #renderDetailToggle(row: TableRow, rowIndex: number, line: number, columnIndex: number) {
    const key = this.keyAt(rowIndex, row)
    const open = this.#isDetailOpen(key)
    return html`<button
      class=${classMap({ 'group-toggle': true, 'detail-toggle': true, 'detail-toggle--closed': !open })}
      part="detail-toggle"
      type="button"
      tabindex="-1"
      aria-label=${this.detailLabel || this.msg.t('detailToggle')}
      aria-expanded=${String(open)}
      aria-controls=${open ? `detail-${line}` : nothing}
      @click=${(event: Event) => {
        event.stopPropagation()
        // The click put focus on the button: the keys that follow act on this row, not on the last cell focused.
        this.focusedCell = { row: line, column: columnIndex }
        this.#toggleDetail(key, this.#sourceRowAt(rowIndex) ?? row)
      }}
    >
      ${CHEVRON}
    </button>`
  }

  /**
   * The panel under an open row: a row of the grid with one cell across every column, of the declared height. Its
   * cell is a tab stop, so a panel taller than its content's room scrolls from the keyboard. A renderer runs again
   * only when its row changes, so the panel keeps what the user did in it while the table redraws around it.
   *
   * A closed panel filled from the row's slot stays in the page as `hidden="until-found"`, with no height, so
   * find-in-page reaches its text and opens it. Where the browser has no such state it is not drawn, and neither is
   * a renderer's panel, which is drawn on open.
   */
  #renderDetailRow(line: number, columns: TableColumnConfig[]) {
    const index = this.rowIndexAt(line)
    const row = this.#sourceRowAt(index)
    if (!row) return nothing
    const key = this.keyAt(index, row)
    const open = this.#isDetailOpen(key)
    const renderer = this.renderDetail
    if (!open && (renderer || !FINDABLE)) return nothing
    return html`<div
      class="row row--detail"
      role="row"
      data-detail-key=${key}
      data-line=${line}
      hidden=${open ? nothing : 'until-found'}
      aria-hidden=${open ? nothing : 'true'}
      style=${open ? (this.detailAutoHeight ? 'height:auto' : `height:${this.detailHeight}px`) : nothing}
      @beforematch=${() => this.#toggleDetail(key, row, true)}
    >
      <div class="detail" id="detail-${line}" role="gridcell" part="detail" tabindex=${open ? '0' : nothing} aria-colspan=${columns.length}>
        ${renderer ? guard([renderer, row, index, key], () => renderer({ row, rowIndex: index, key })) : html`<slot name=${`detail:${key}`}></slot>`}
      </div>
    </div>`
  }

  /** Server-provided summary values, or the app's explicit override. */
  protected get effectiveSummaryValues(): Record<string, unknown> | undefined {
    return this.summaryValues
  }

  protected hasSummary(columns: TableColumnConfig[]): boolean {
    if (this.error || this.rowCount === 0) return false
    if (this.effectiveSummaryValues) return true
    return columns.some((column) => column.summary !== undefined || column.summaryLabel !== undefined || column.renderSummary !== undefined)
  }

  /** The summary row's cells: one per column, except that a `summary-span` cell stands in for the columns it covers. */
  protected summaryCells(columns: TableColumnConfig[]): SummaryCell[] {
    const cells: SummaryCell[] = []
    for (let index = 0; index < columns.length;) {
      const column = columns[index]
      const span = Math.min(Math.max(1, Math.floor(column.summarySpan ?? 1) || 1), columns.length - index)
      cells.push({ column, index, span })
      index += span
    }
    return cells
  }

  /**
   * The rows the summary covers and the value of every column, keyed by column id. Cached on its inputs: the table
   * re-renders on every scroll frame while virtualizing, and aggregating a large dataset each time would be wasted.
   */
  protected summaryData(columns: TableColumnConfig[]): { rows: TableRow[]; values: Map<string, unknown> } {
    const pageScope = this.summaryScope === 'page'
    // A `dataSource` only holds the blocks it has fetched, so an aggregate over "all" of it would be a partial sum
    // presented as a total. Its page, once loaded, is complete; otherwise the server's figures come in `summaryValues`.
    const aggregatable = !this.dataSource || (pageScope && this.paginated)
    const start = pageScope ? this.pageStart : 0
    const count = !aggregatable ? 0 : pageScope ? this.rowCount : (this.#animation?.transitionRows ?? this.sortedRows).length
    const inputs = [
      columns.length,
      // The ids too: a variant may derive columns (the periods of an allocation grid) whose set changes at one length.
      ...columns.map(columnKey),
      ...columns.map((column) => column.summary),
      this.columnElements,
      this.columns,
      this.effectiveSummaryValues,
      this.sortedRows,
      this.#animation?.transitionRows,
      this.#animation?.progress,
      this.dataSource ? this.#blocksVersion : undefined,
      pageScope ? this.lineInputs() : undefined,
      start,
      count,
    ]
    const cached = this.#summaryCache
    if (cached && cached.inputs.length === inputs.length && cached.inputs.every((input, index) => input === inputs[index])) return cached

    const rows: TableRow[] = []
    // The rows as given, which computed columns (`running`) are keyed by; `rows` may hold an animated update's copies.
    const sources: TableRow[] = []
    for (let cursor = start; cursor < start + count; cursor++) {
      // The page is made of display lines, so while grouped its rows are those on the page's data lines.
      const index = pageScope ? this.rowIndexAt(cursor) : cursor
      const row = this.#rowAt(index)
      // A row collapsing out during an animated update is already gone from the data, so it no longer counts. In a
      // tree only the leaves count: a parent's figures are its children's, and would be counted twice.
      if (row && this.#animation?.states.get(this.keyAt(index, row)) !== 'removed' && this.inSummary(index)) {
        rows.push(row)
        sources.push(this.#sourceRowAt(index) ?? row)
      }
    }
    const complete =
      !this.dataSource ||
      !pageScope ||
      Array.from({ length: count }, (_, offset) => this.rowIndexAt(start + offset)).every((index) => index < 0 || this.#rowAt(index) !== undefined)
    const values = new Map<string, unknown>()
    const summaryValues = this.effectiveSummaryValues
    for (const column of columns) {
      const key = columnKey(column)
      if (summaryValues && Object.prototype.hasOwnProperty.call(summaryValues, key)) values.set(key, summaryValues[key])
      // Without rows to aggregate a sum would still read 0 — a figure, and a wrong one. Leave the cell to its label.
      else if (!aggregatable || !complete) continue
      else if (typeof column.summary === 'function') values.set(key, column.summary({ column, rows }))
      else if (column.summary && (column.field || column.valueGetter || column.running || column.countValue !== undefined))
        values.set(
          key,
          aggregate(
            column.summary,
            sources.map((row) => this.cellValue(row, column)),
          ),
        )
    }
    this.#summaryCache = { inputs, rows, values }
    return this.#summaryCache
  }

  #renderSummaryRow(columns: TableColumnConfig[], pins: Map<string, PinPlacement>) {
    const { rows, values } = this.summaryData(columns)
    return html`
      <div class="row row--summary" role="row" part="summary-row" aria-rowindex=${this.#lineCount + this.headerRowCount + 1}>
        ${this.summaryCells(columns).map((cell) => this.#renderSummaryCell(cell, rows, values, pins))}
      </div>
    `
  }

  #renderSummaryCell({ column, index, span }: SummaryCell, rows: TableRow[], values: Map<string, unknown>, pins: Map<string, PinPlacement>) {
    const key = columnKey(column)
    const value = values.get(key)
    const explicit = Boolean(this.effectiveSummaryValues && Object.prototype.hasOwnProperty.call(this.effectiveSummaryValues, key))
    let content: unknown
    if (column.renderSummary) content = column.renderSummary({ column, rows, value })
    else if (value !== undefined && value !== null && value !== '') {
      content = this.formatAggregate(column, value, explicit)
    } else content = column.summaryLabel ?? ''

    const focused = this.focusedCell.row === SUMMARY_ROW && this.focusedCell.column >= index && this.focusedCell.column < index + span
    const part = key.replace(/[^\w-]/g, '-')
    // A total that must reach a value, such as shares adding up to 100%: off target, the cell is marked and says so.
    const target = column.summaryTarget
    // Compared as the cell shows them, so 33.33 + 33.33 + 33.34 is on target and a total that reads `100` is never flagged.
    const off =
      target !== undefined &&
      target !== null &&
      typeof value === 'number' &&
      this.formatAggregate(column, value, explicit) !== this.formatAggregate(column, target, explicit)
    const offText = off ? this.msg.t('summaryOffTarget', String(this.formatAggregate(column, target, explicit))) : undefined
    return html`
      <div
        class=${classMap({
          cell: true,
          'cell--summary': true,
          'cell--off-target': off,
          [`cell--align-${column.summaryAlign ?? column.align ?? 'start'}`]: true,
          'cell--selection': column.field === SELECTION_FIELD,
          ...this.pinClasses(column, pins),
          ...(column.cellClass ? { [column.cellClass]: true } : {}),
        })}
        role="gridcell"
        part="summary-cell summary-cell-${part}${off ? ' summary-cell-off-target' : ''}"
        title=${ifDefined(offText)}
        aria-colindex=${index + 1}
        aria-colspan=${ifDefined(span > 1 ? span : undefined)}
        tabindex=${focused ? 0 : -1}
        style=${styleMap({ ...this.pinStyle(column, pins), ...(span > 1 ? { 'grid-column': `span ${span}` } : {}) })}
        @click=${() => (this.focusedCell = { row: SUMMARY_ROW, column: index })}
      >
        ${column.field === SELECTION_FIELD ? nothing : html`<span class="cell-content" part="summary-content summary-content-${part}">${content}</span>`}
      </div>
    `
  }

  #renderColumns(): TableColumnConfig[] {
    const columns = this.resolvedColumns
    if (!this.checkboxSelection) return columns
    const selectionColumn: TableColumnConfig = {
      field: SELECTION_FIELD,
      header: '',
      // With `bulk-select` the column holds the caret too.
      width: this.bulkSelect ? 'var(--c2-table__bulk-selection-cell--width, 64px)' : 'var(--c2-table__selection-cell--width, 44px)',
      minWidth: 32,
      align: 'center',
      pinned: 'start',
    }
    return [selectionColumn, ...columns]
  }

  #autoColumns(): TableColumnConfig[] {
    const first = Array.isArray(this.rows) ? this.rows[0] : undefined
    if (!first) return []
    // A tree's children field holds rows, not a value to show.
    const children = this.hiddenAutoField().split('.')[0]
    return Object.keys(first)
      .filter((field) => field !== children)
      .map((field) => ({ field, header: humanize(field) }))
  }

  #gridTemplate(columns: TableColumnConfig[]): string {
    const states = this.#columnStateById()
    const tracks = columns.map((column) => {
      const override = this.#columnWidthOverride(column, states)
      if (override !== undefined) return `${override}px`
      const width = column.width || '1fr'
      // A bare `fr` track is `minmax(auto, Nfr)`, and a cell's `auto` minimum is 0 (cells clip), so on a narrow
      // screen the fixed tracks take everything and the flexible column collapses. Floor it at `minWidth`;
      // the viewport then scrolls sideways instead.
      return FLEX_TRACK.test(width) ? `minmax(${column.minWidth ?? DEFAULT_MIN_WIDTH}px, ${width.trim()})` : width
    })
    // Resizing a flexible column pins it to pixels. When that leaves no flexible track although the columns had one,
    // the grid would stop filling the table and shrink to the sum of its columns. Let the last column take up the
    // slack instead: it keeps its width as a floor, and the grid still scrolls sideways once the columns outgrow it.
    const hadFlex = columns.some((column) => HAS_FLEX.test(column.width || '1fr'))
    if (hadFlex && !tracks.some((track) => HAS_FLEX.test(track))) {
      const last = tracks.length - 1
      // `minmax()` takes no `fit-content()`, `minmax()` or `repeat()` as its minimum: leave such a track alone.
      if (!/^\s*(fit-content|minmax|repeat)\(/.test(tracks[last])) {
        const max = columns[last].maxWidth
        tracks[last] = `minmax(${tracks[last]}, ${max === undefined ? '1fr' : `${this.#clampWidth(columns[last], max)}px`})`
      }
    }
    return tracks.join(' ')
  }

  /** Resolve declared pixel track widths without synchronous measurements; header resize observations track overrides. */
  #prepareFixedTracks(columns: TableColumnConfig[], template: string) {
    const tracks = template.split(' ')
    if (this.structured || !columns.length || tracks.length !== columns.length || !tracks.every((track) => /^\d*\.?\d+px$/.test(track))) {
      this.#fixedTrackWidths = undefined
      this.#fixedColumns = undefined
      this.#fixedWindowLayout = undefined
      this.#disconnectFixedHeaders()
      return
    }
    const widths = new Map(columns.map((column, index) => [columnKey(column), parseFloat(tracks[index])]))
    if (widths.size !== columns.length) {
      this.#fixedTrackWidths = undefined
      this.#fixedColumns = undefined
      this.#fixedWindowLayout = undefined
      this.#disconnectFixedHeaders()
      return
    }
    const layout = JSON.stringify([template, columns.map((column) => [columnKey(column), column.pinned])])
    if (layout !== this.#fixedWindowLayout) {
      this.#bodyColumnIndices = undefined
      for (const id of this.#fixedTrackOverrides.keys()) {
        if (widths.get(id) !== this.#fixedTrackWidths?.get(id)) this.#fixedTrackOverrides.delete(id)
      }
    }
    this.#fixedWindowLayout = layout
    this.#fixedColumns = columns
    this.#fixedTrackWidths = widths
  }

  #columnWidthOverride(column: TableColumnConfig, states?: Map<string, TableColumnState>): number | undefined {
    const id = columnKey(column)
    const width =
      (Object.prototype.hasOwnProperty.call(this.widthOverrides, id) ? this.widthOverrides[id] : undefined) ??
      (states ? states.get(id) : this.columnState?.find((entry) => entry.id === id))?.width
    return typeof width === 'number' && Number.isFinite(width) && width >= 0 ? this.#clampWidth(column, width) : undefined
  }

  #pinPlacements(columns: TableColumnConfig[]): Map<string, PinPlacement> {
    const placements = new Map<string, PinPlacement>()
    const startColumns = columns.filter((column) => column.pinned === 'start')
    const endColumns = columns.filter((column) => column.pinned === 'end')

    let offset = 0
    startColumns.forEach((column, index) => {
      placements.set(columnKey(column), { side: 'start', offset, edge: index === startColumns.length - 1 })
      offset += this.#columnWidth(column) + this.#fixedColumnGap
    })

    offset = 0
    for (let index = endColumns.length - 1; index >= 0; index--) {
      const column = endColumns[index]
      placements.set(columnKey(column), { side: 'end', offset, edge: index === 0 })
      offset += this.#columnWidth(column) + this.#fixedColumnGap
    }

    return placements
  }

  #columnWidth(column: TableColumnConfig): number {
    const key = columnKey(column)
    return this.#fixedTrackOverrides.get(key) ?? this.#fixedTrackWidths?.get(key) ?? this.#columnWidthOverride(column) ?? this.#measuredWidths.get(key) ?? 0
  }

  /** Reveal the focused column without letting the browser move the measured vertical window. */
  #revealFocusedColumn(cell: HTMLElement) {
    const viewport = this.viewport
    if (!viewport || cell.classList.contains('cell--pinned')) return
    const bounds = viewport.getBoundingClientRect()
    const left = this.renderRoot.querySelector('.cell--header.cell--pinned-edge-start')?.getBoundingClientRect().right ?? bounds.left + viewport.clientLeft
    const right =
      this.renderRoot.querySelector('.cell--header.cell--pinned-edge-end')?.getBoundingClientRect().left ??
      bounds.left + viewport.clientLeft + viewport.clientWidth
    if (right <= left) return
    const rect = cell.getBoundingClientRect()
    if (rect.width > right - left) {
      // When the cell cannot fit, keep the current position if it already covers the viewport. Moving between
      // rows in the same column must not alternately reveal its two edges.
      if (rect.left > left + 0.5) viewport.scrollLeft += rect.left - left
      else if (rect.right < right - 0.5) viewport.scrollLeft += rect.right - right
    } else if (rect.left < left) viewport.scrollLeft += rect.left - left
    else if (rect.right > right) viewport.scrollLeft += rect.right - right
  }

  #columnWindow(columns: TableColumnConfig[]): number[] | undefined {
    if (!this.virtualColumns || this.wrap || this.#usesVariableRows || columns.length === 0) return undefined
    // Removing a cell must not change its track's width. Intrinsic tracks depend on their content and stay mounted.
    if (!stableTracks(columns)) return undefined
    const viewport = this.viewport
    const left = Math.abs(this.#fixedTrackWidths ? this.#columnScrollLeft : (viewport?.scrollLeft ?? 0))
    const right = left + ((this.#fixedTrackWidths ? this.#columnViewportWidth : viewport?.clientWidth) || 800)
    const overscan = 200
    const retain = this.#fixedTrackWidths && this.#fixedWindowViewportWidth === this.#columnViewportWidth && this.#bodyColumnIndices
    const mounted = retain ? new Set(this.#bodyColumnIndices) : undefined
    let coversViewport = Boolean(mounted)
    let offset = 0
    const indices: number[] = []
    columns.forEach((column, index) => {
      const width =
        this.#fixedTrackOverrides.get(columnKey(column)) ??
        this.#fixedTrackWidths?.get(columnKey(column)) ??
        this.#measuredWidths.get(columnKey(column)) ??
        this.#columnWidthOverride(column) ??
        (column.field === SELECTION_FIELD
          ? this.bulkSelect
            ? 64
            : 44
          : FLEX_TRACK.test(column.width || '1fr')
            ? (column.minWidth ?? DEFAULT_MIN_WIDTH)
            : parseFloat(column.width!.trim().replace(/^minmax\(/, '')))
      if (column.pinned || index === this.focusedCell.column || (offset + width >= left - overscan && offset <= right + overscan)) indices.push(index)
      if (mounted && (column.pinned || index === this.focusedCell.column || (offset + width >= left - 50 && offset <= right + 50)) && !mounted.has(index)) {
        coversViewport = false
      }
      offset += width + this.#fixedColumnGap
    })
    if (coversViewport) return this.#bodyColumnIndices
    return indices.length === columns.length ? undefined : indices
  }

  #updateColumnWindow() {
    if (!this.virtualColumns) return
    const next = this.#columnWindow(this.#fixedColumns ?? this.#renderColumns())
    if (next?.join(',') !== this.#bodyColumnIndices?.join(',')) this.requestUpdate()
  }

  protected pinClasses(column: TableColumnConfig, pins: Map<string, PinPlacement>): Record<string, boolean> {
    const pin = pins.get(columnKey(column))
    if (!pin) return {}
    return {
      'cell--pinned': true,
      'cell--pinned-edge-start': pin.side === 'start' && pin.edge,
      'cell--pinned-edge-end': pin.side === 'end' && pin.edge,
    }
  }

  protected pinStyle(column: TableColumnConfig, pins: Map<string, PinPlacement>): Record<string, string> {
    const pin = pins.get(columnKey(column))
    if (!pin) return {}
    return pin.side === 'start' ? { left: `${pin.offset}px` } : { right: `${pin.offset}px` }
  }

  protected tabIndexFor(rowIndex: number, columnIndex: number): number {
    return this.focusedCell.row === rowIndex && this.focusedCell.column === columnIndex ? 0 : -1
  }

  /** A tally's values with their counts, in the order of the column's `options`. */
  protected tallyEntries(column: TableColumnConfig, value: Map<unknown, unknown>): [unknown, unknown][] {
    const order = (column.options ?? []).map((option) => String(typeof option === 'object' ? option.value : option))
    const rank = (entry: unknown) => order.indexOf(String(entry)) + 1 || order.length + 1
    return [...value].sort(([a], [b]) => rank(a) - rank(b))
  }

  /**
   * A summary or group value as its cell shows it. A count is a number of rows, not an amount: a currency or date
   * column must not format it as one. A tally lists each value with its count, as a status where the column has them.
   */
  protected formatAggregate(column: TableColumnConfig, value: unknown, explicit: boolean): unknown {
    if (value instanceof Map) {
      return html`<span class="tally"
        >${this.tallyEntries(column, value).map(
          ([entry, count]) =>
            html`<span class="tally-entry"
              >${column.format === 'status' ? this.#renderStatus(column, entry) : this.formatValue(column, entry)}
              <span class="tally-count">${count}</span></span
            >`,
        )}</span
      >`
    }
    if (column.summary === 'count' && !explicit) return this.formatValue({ field: column.field, format: 'number', locale: column.locale }, value)
    return this.formatValue(column, value)
  }

  /** A value of a `status` column: its mark, painted from its `options` entry, and its label. */
  #renderStatus(column: TableColumnConfig, value: unknown) {
    if (value === null || value === undefined || value === '') return ''
    const option = optionOf(column, value)
    const legend = typeof option === 'object' ? option : undefined
    const label = this.formatValue(column, value)
    return html`<span
      class="status"
      part="status status-${String(value).replace(/[^\w-]/g, '-')}"
      title=${this.msg.t('statusTitle', column.header ?? column.field, label)}
      style=${styleMap(legend?.color ? { '--_status-color': legend.color } : {})}
      ><span class=${legend?.glyph ? 'status-mark status-mark--glyph' : 'status-mark'} part="status-mark" aria-hidden="true">${legend?.glyph ?? nothing}</span
      ><span class="status-label" part="status-label">${label}</span></span
    >`
  }

  /**
   * The value of a cell: its field, or what a computed column makes of the row. `row` is the row as given, which
   * `running` totals are keyed by.
   */
  protected cellValue(row: TableRow, column: TableColumnConfig): unknown {
    if (column.valueGetter) return this.columnValue(row, column)
    if (column.running) return this.#runningTotals(column).get(row)
    if (column.countValue !== undefined) {
      const wanted = String(column.countValue)
      let count = 0
      for (const other of this.#statusColumns()) if (String(this.columnValue(row, other)) === wanted) count++
      return count
    }
    return this.columnValue(row, column)
  }

  /**
   * Every `status` column, hidden ones included: hiding a column changes what the table shows, not what a row's
   * `count-value` counts. Kept until the column definitions change.
   */
  #statusColumns(): TableColumnConfig[] {
    const source = this.columnElements.length ? this.columnElements : (this.columns ?? [])
    if (this.#statusCache?.source !== source) this.#statusCache = { source, columns: source.filter((column) => column.format === 'status') }
    return this.#statusCache.columns
  }

  /**
   * A `running` column's total after each row, accumulated once over the rows in their sorted order whenever they or
   * the column change. Not computed for a `dataSource`, which only holds the rows it has fetched.
   */
  #runningTotals(column: TableColumnConfig): Map<TableRow, number> {
    const key = columnKey(column)
    const inputs = [this.sortedRows, column.running, column.opening, this.dataSource]
    const cached = this.#runningCache.get(key)
    if (cached && cached.inputs.every((input, index) => input === inputs[index])) return cached.totals
    const terms = (column.running ?? '')
      .split(',')
      .map((term) => term.trim())
      .filter(Boolean)
      .map((term) => (term.startsWith('-') ? { field: term.slice(1).trim(), sign: -1 } : { field: term.replace(/^\+/, '').trim(), sign: 1 }))
    const totals = new Map<TableRow, number>()
    let total = Number(column.opening) || 0
    const rows = this.dataSource ? [] : this.sortedRows
    for (let index = 0; index < rows.length; index++) {
      // In a tree only the leaves move the total: a parent's figures are its children's, and would count twice.
      if (!this.inSummary(index)) continue
      const row = rows[index]
      let moved = false
      for (const { field, sign } of terms) {
        const number = toNumber(getFieldValue(row, field))
        if (!Number.isFinite(number)) continue
        total += sign * number
        moved = true
      }
      if (moved) totals.set(row, total)
    }
    this.#runningCache.set(key, { inputs, totals })
    return totals
  }

  protected formatValue(column: TableColumnConfig, value: unknown): string {
    return this.#formatCellValue(column, value)
  }

  #bulkFormatter(): (column: TableColumnConfig, value: unknown) => string {
    if (this.formatValue !== Table.prototype.formatValue) return (column, value) => this.formatValue(column, value)
    const formats = new Map<TableColumnConfig, (value: unknown) => string>()
    return (column, value) => this.#formatCellValue(column, value, formats)
  }

  #formatCellValue(column: TableColumnConfig, value: unknown, formats?: Map<TableColumnConfig, (value: unknown) => string>): string {
    if (value === null || value === undefined || value === '') return ''
    // A `select` or `status` column shows the label of its option.
    const option = optionOf(column, value)
    if (option !== undefined) return typeof option === 'object' ? (option.label ?? String(option.value)) : String(option)
    try {
      const format = formats?.get(column) ?? this.#columnFormatter(column)
      formats?.set(column, format)
      return format(value)
    } catch {
      return String(value)
    }
  }

  /** Formatters are reused within bulk queries, while ordinary cell rendering reads the current column options. */
  #columnFormatter(column: TableColumnConfig): (value: unknown) => string {
    const locale = column.locale
    const extra = column.formatOptions
    try {
      switch (column.format) {
        case 'number':
        case 'percent':
        case 'currency': {
          const base: Intl.NumberFormatOptions =
            column.format === 'currency' ? { style: 'currency', currency: column.currency ?? 'USD' } : column.format === 'percent' ? { style: 'percent' } : {}
          const formatter = new Intl.NumberFormat(locale, numberFormatOptions(base, extra))
          return (value) => formatter.format(Number(value))
        }
        case 'date':
        case 'datetime':
        case 'time': {
          const base: Intl.DateTimeFormatOptions =
            column.format === 'datetime'
              ? { dateStyle: 'medium', timeStyle: 'short' }
              : column.format === 'date'
                ? { dateStyle: 'medium' }
                : { timeStyle: 'short' }
          const formatter = new Intl.DateTimeFormat(locale, dateFormatOptions(base, extra))
          return (value) => formatter.format(new Date(value as string))
        }
        default:
          return String
      }
    } catch {
      return String
    }
  }

  /** `index` is the row's position in the whole dataset, on every page. */
  #rowAt(index: number): TableRow | undefined {
    if (index < 0) return undefined
    if (this.dataSource) {
      const size = this.#effectiveBlockSize
      return this.#blocks.get(Math.floor(index / size))?.[index % size]
    }
    const row = (this.#animation?.transitionRows ?? this.sortedRows)[index]
    return row && this.#animation ? this.#animation.rowAt(index, row) : row
  }

  /** The row at `index` as the application gave it: `#rowAt` without the interpolation of an animated update. */
  #sourceRowAt(index: number): TableRow | undefined {
    if (index < 0) return undefined
    if (this.dataSource) return this.#rowAt(index)
    return (this.#animation?.transitionRows ?? this.sortedRows)[index]
  }

  protected keyAt(index: number, row: TableRow): string {
    return this.identityOf(row) ?? String(index)
  }

  /** The key a row carries itself, from `getRowKey` or `row-key`; `undefined` when it has none and only its position identifies it. */
  protected identityOf(row: TableRow): string | undefined {
    const value = this.getRowKey ? this.getRowKey(row) : this.rowKey ? getFieldValue(row, this.rowKey) : undefined
    return value === null || value === undefined || value === '' ? undefined : String(value)
  }

  get #hasRowIdentity(): boolean {
    return Boolean(this.getRowKey || this.rowKey)
  }

  /** A selectable table without a key selects positions, which re-point at other rows after a sort. Say so, once. */
  #warnPositionalKeys() {
    if (this.#warnedPositionalKeys || this.#hasRowIdentity || (this.selection === 'none' && !this.#detail) || this.rowCount === 0) return
    this.#warnedPositionalKeys = true
    if (this.selection === 'none') {
      console.warn(
        "[c2-table] detail-height without row-key: a row's key is its position, so an open panel moves to another row when the rows are sorted or replaced. Set row-key (or getRowKey) to the field that identifies a row.",
      )
      return
    }
    console.warn(
      `[c2-table] selection="${this.selection}" without row-key: a row's key is its position, so the selection moves to other rows when they are sorted or replaced. Set row-key (or getRowKey) to the field that identifies a row.`,
    )
  }

  protected applySort(refreshFilters = false) {
    const previous = this.sortedRows
    this.sortedRows = this.buildRows(this.filterRows(this.sourceRows()))
    if (this.sortedRows !== previous) this.#runningCache.clear()
    this.#inlineValues.clear()
    if (refreshFilters) this.#filter?.refresh()
  }

  #applyTransactionView(transaction: RowTransactionView) {
    this.#runningCache.clear()
    const test = this.filterTest()
    if (!test && !this.sortModel.length) {
      this.sortedRows = transaction.after
      return
    }
    const kept = this.sortedRows.filter((row) => !transaction.replaced.has(row))
    const inserted = test ? transaction.inserted.filter(test) : transaction.inserted
    if (!this.sortModel.length) {
      const visible = new Set([...kept, ...inserted])
      this.sortedRows = transaction.after.filter((row) => visible.has(row))
      return
    }
    const compare = this.#sortComparator<TableRow>()
    // A stable sort breaks equal values by source order, including a replacement that moved into an equal run.
    const position = (row: TableRow) => transaction.positions.get(this.identityOf(row)!)!
    for (const row of inserted) {
      let low = 0
      let high = kept.length
      while (low < high) {
        const middle = Math.floor((low + high) / 2)
        const existing = kept[middle]
        const order = compare(existing, row) || position(existing) - position(row)
        if (order < 0) low = middle + 1
        else high = middle
      }
      kept.splice(low, 0, row)
    }
    this.sortedRows = kept
  }

  /** Scrolls display line `line` into view, below the header and, while grouped, below the groups stuck under it. */
  protected scrollToLine(line: number) {
    const viewport = this.viewport
    if (!viewport) return
    if (this.#pendingScrollLine !== undefined) {
      this.#pendingScrollLine = line
      return
    }
    if (this.#usesVariableRows) {
      if (this.rowCount === 0) return
      this.#prepareVariableWindow(this.#renderColumns())
      const index = Math.max(0, Math.min(this.rowCount - 1, line - this.pageStart))
      this.#variableTarget = index
      this.#variableScrollTop = this.#variableWindow!.scrollTo(index, this.#variableScrollTop ?? viewport.scrollTop, this.#variableRoom)
      this.requestUpdate()
      return
    }
    // Wrapped rows have their own heights, so the uniform-height arithmetic below would aim at the wrong place; every
    // row is rendered then, so scroll to the row itself.
    if (this.wrap || (this.#detail && this.detailAutoHeight)) {
      const element = this.renderRoot.querySelector<HTMLElement>(`.row--body[data-line="${line}"], .row--group:not(.row--group-echo)[data-line="${line}"]`)
      if (!element) return
      const header = this.headerHeight()
      const top = element.getBoundingClientRect().top - viewport.getBoundingClientRect().top
      const bottom = top + element.getBoundingClientRect().height
      if (top < header) viewport.scrollTop += top - header
      else if (bottom > viewport.clientHeight - this.footerHeight()) viewport.scrollTop += bottom - viewport.clientHeight + this.footerHeight()
      return
    }
    // A caller can change uniform row styling and scroll immediately after updateComplete, before the resize
    // observer runs. Refresh the height and let the next render update the scroll extent before jumping.
    const heightNow = this.#observedRow?.getBoundingClientRect().height ?? 0
    if (heightNow > 0 && Math.abs(heightNow - this.#measuredRowHeight) > 0.01) {
      this.#setMeasuredRowHeight(heightNow)
      if (this.isVirtualized) {
        this.#pendingScrollLine = line
        return
      }
    }
    if (this.scrollToStructuredLine(line)) return
    const height = this.rowHeightPx
    const open = this.#detailLines()
    const range = this.#virtualizer.range
    // Past the browser's height limit the virtualizer scales the scroll: its own arithmetic is the closer one there.
    const scaled = range.paddingTop + (range.end - range.start) * height + range.paddingBottom < this.rowCount * height - 1
    if (open.length === 0 || scaled) {
      // The summary row is sticky at the bottom as the header is at the top: a row under either is out of sight.
      this.#virtualizer.scrollToIndex(line - this.pageStart, this.headerHeight() + this.footerHeight())
      return
    }
    // The panels open above the row push it down by their height.
    const index = line - this.pageStart
    const rowTop = index * height + detailCountBefore(open, index) * this.detailHeight
    const room = viewport.clientHeight - this.headerHeight() - this.footerHeight()
    if (rowTop < viewport.scrollTop) viewport.scrollTop = rowTop
    else if (rowTop + height > viewport.scrollTop + room) viewport.scrollTop = rowTop + height - room
  }

  /** Sorts rows, or tree nodes, by `sortModel`; `read` reads an item's value in a column (a tree node's rollup). */
  protected sortBySortModel<T>(items: T[], read?: (item: T, field: string, column?: TableColumnConfig) => unknown): T[] {
    if (this.dataSource || this.sortModel.length === 0) return items
    return [...items].sort(this.#sortComparator(read))
  }

  #sortComparator<T>(read?: (item: T, field: string, column?: TableColumnConfig) => unknown): (left: T, right: T) => number {
    const columns = this.allColumns()
    // Each sort key's column and comparator, looked up once rather than once per comparison.
    const keys = this.sortModel.map((entry) => {
      const column = columns.find((candidate) => sortMatches(candidate, entry))
      const target = column ?? { field: entry.field }
      const field = target.field
      const plain = !target.valueGetter && this.columnValue === Table.prototype.columnValue && this.readCell === Table.prototype.readCell
      const value = read
        ? (item: T) => read(item, entry.field, column)
        : plain && field && !field.includes('.')
          ? (item: T) => (item as TableRow)?.[field]
          : (item: T) => this.columnValue(item as TableRow, target)
      return { value, comparator: column?.comparator ?? defaultCompare, sign: entry.direction === 'desc' ? -1 : 1 }
    })
    return (left, right) => {
      for (const { value, comparator, sign } of keys) {
        const result = comparator(value(left), value(right))
        if (result !== 0) return sign * result
      }
      return 0
    }
  }

  protected resetRemoteRows() {
    this.#abortRequests()
    this.#paused = false
    this.#blocks.clear()
    this.#blockSelectableKeys.clear()
    this.#blocksVersion++
    const metadataTotal = this.remoteMetadataTotal
    this.remoteTotal = metadataTotal ?? -1
    this.#remoteTotalKnown = metadataTotal !== undefined
  }

  /** A companion can wait for metadata before loading record blocks. */
  protected get canLoadSourceRows(): boolean {
    return true
  }

  /** Server metadata can establish the record count before any row block is loaded. */
  protected setRemoteTotal(total: number) {
    this.remoteTotal = total
    this.#remoteTotalKnown = true
  }

  protected get remoteMetadataTotal(): number | undefined {
    return undefined
  }

  #ensureBlocks() {
    if (this.#paused || !this.dataSource || this.error || !this.canLoadSourceRows) return
    if (this.structured) {
      const range = this.paginated ? { start: 0, end: this.rowCount } : this.#window()
      const blocks = new Set<number>()
      for (let line = range.start; line < Math.min(range.end, this.rowCount); line++) {
        const index = this.rowIndexAt(this.pageStart + line)
        if (index >= 0) blocks.add(Math.floor(index / this.#effectiveBlockSize))
      }
      for (const block of blocks) void this.#fetchBlock(block)
      return
    }
    // Paged: the block is the page, so exactly one request is ever in flight for the rows on screen. This comes
    // before the bootstrap below so `<c2-table page="3">` loads page 3 outright instead of page 1 and then page 3.
    if (this.paginated) {
      void this.#fetchBlock(this.page - 1)
      return
    }
    if (this.remoteTotal < 0) {
      void this.#fetchBlock(0)
      return
    }
    const { start, end } = this.#window()
    if (end <= start) return
    const firstBlock = Math.floor(start / this.blockSize)
    const lastBlock = Math.floor((end - 1) / this.blockSize)
    for (let block = firstBlock; block <= lastBlock; block++) void this.#fetchBlock(block)
  }

  async #fetchBlock(block: number) {
    const dataSource = this.dataSource
    if (!dataSource || this.#blocks.has(block) || this.#pendingBlocks.has(block)) return
    this.#pendingBlocks.add(block)
    const { signal } = (this.#requests ??= new AbortController())
    try {
      const size = this.#effectiveBlockSize
      const result = await dataSource.getRows({ start: block * size, count: size, ...this.sourceQuery(), signal })
      if (signal.aborted || dataSource !== this.dataSource) return
      const metadataTotal = this.remoteMetadataTotal
      if (
        metadataTotal !== undefined &&
        ((result.total !== undefined && result.total !== metadataTotal) || result.rows.length !== Math.max(0, Math.min(size, metadataTotal - block * size)))
      ) {
        throw new Error(this.msg.t('remoteGroupRowsMismatch'))
      }
      this.#blocks.set(block, result.rows ?? [])
      if (result.selectableKeys) this.#blockSelectableKeys.set(block, new Set(result.selectableKeys))
      this.#blocksVersion++
      if (typeof result.total === 'number' && Number.isSafeInteger(result.total) && result.total >= 0) {
        this.setRemoteTotal(result.total)
      } else if (this.remoteTotal < 0) {
        this.remoteTotal = block * size + (result.rows?.length ?? 0)
      }
      this.requestUpdate()
    } catch (error) {
      if (!signal.aborted && dataSource === this.dataSource) {
        this.error = this.#requestError = (error instanceof Error ? error.message : String(error ?? '')) || this.msg.t('loadFailed')
        if (this.remoteTotal < 0) this.remoteTotal = 0
      }
    } finally {
      if (!signal.aborted) this.#pendingBlocks.delete(block)
      if (this.#recovering && !this.#pendingBlocks.size) {
        this.#recovering = false
        this.requestUpdate()
      }
    }
  }

  /**
   * Moves focus to the cell holding the roving tabindex — where Tab would land — so an app can hand focus back to the
   * table, e.g. after a bulk action hides the control that had it. Before the first render it focuses that cell once
   * it exists.
   */
  override focus(options?: FocusOptions) {
    const cell = this.renderRoot?.querySelector<HTMLElement>('.cell[tabindex="0"]')
    if (cell) {
      cell.focus(options)
      return
    }
    // Only a table that has not rendered yet waits: once rendered, a later update must not steal focus back.
    if (this.hasUpdated) return
    this.pendingFocus = true
    this.#pendingFocusOptions = options
  }

  override connectedCallback() {
    super.connectedCallback()
    if ((this.dataSource || this.virtualColumns || this.virtual === 'variable') && this.hasUpdated) this.requestUpdate()
    if (this.hasUpdated && !this.#usesVariableRows) this.#observeRowHeight()
    if (this.hasUpdated && this.#fixedTrackWidths) this.#observeFixedHeaders()
    if (this.hasUpdated) this.#observeState()
    this.#collectColumns()
    this.#syncFilterSlots()
    if (!isServer) {
      this.#filterSlotObserver ??= new MutationObserver((records) => {
        const changed = records.some((record) =>
          record.type === 'attributes'
            ? (record.target as Element).parentElement === this && (isFilterSlot((record.target as Element).slot) || isFilterSlot(record.oldValue))
            : record.target === this &&
              (this.#filterSlots.size > 0 || [...record.addedNodes].some((node) => node instanceof Element && isFilterSlot(node.slot))),
        )
        if (changed) this.#syncFilterSlots()
      })
      this.#filterSlotObserver.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['slot'], attributeOldValue: true })
    }
    // Groups and trees are variants of their own: say so to an app asking another element for them, once each.
    for (const [attribute, property, variant] of VARIANT_ATTRIBUTES) {
      if (warnedVariants.has(attribute) || property in this || !this.hasAttribute(attribute)) continue
      warnedVariants.add(attribute)
      console.warn(`[${this.localName}] ${attribute} is c2-${variant}'s: use <c2-${variant}>, from '@c2n/components/table/${variant}'.`)
    }
    this.addEventListener(COLUMN_CHANGE_EVENT, this.#handleColumnChange)
    this.addEventListener(PAGER_CONNECT_EVENT, this.#handlePagerConnect)
    // The table speaks for its pager: swallow the pager's own events so a consumer sees one `page-change`, from here.
    this.addEventListener('page-change', this.#handlePagerEvent)
    this.addEventListener('page-size-change', this.#handlePagerEvent)
  }

  override disconnectedCallback() {
    super.disconnectedCallback()
    this.#abortRequests()
    this.#filterSlotObserver?.disconnect()
    this.#filterSlotObserver = undefined
    this.#disconnectVariableObserver()
    this.#disconnectStateObserver()
    this.#columnObserver?.disconnect()
    this.#columnObserver = undefined
    this.#columnViewportWidth = 0
    this.#pendingScrollLine = undefined
    this.#disconnectFixedHeaders()
    this.#disconnectRowObserver()
    this.#animation?.cancel()
    const hadDrafts = this.pendingInlineFilters.size > 0
    this.#cancelInlineFilters()
    this.#editing?.disconnect()
    this.#filter?.disconnect()
    this.removeEventListener(COLUMN_CHANGE_EVENT, this.#handleColumnChange)
    this.removeEventListener(PAGER_CONNECT_EVENT, this.#handlePagerConnect)
    this.removeEventListener('page-change', this.#handlePagerEvent)
    this.removeEventListener('page-size-change', this.#handlePagerEvent)
    if (hadDrafts) this.requestUpdate()
  }

  #handleDefinitionsChange = (event: Event) => {
    this.#collectColumns(event.target as HTMLSlotElement)
  }

  /** A column definition changed one of its own properties: re-read them all, keeping the event inside the table. */
  #handleColumnChange = (event: Event) => {
    event.stopPropagation()
    this.#collectColumns(undefined, true)
  }

  /**
   * A pager connected somewhere inside the table. Adopt its page size when the table has none, so the nested form
   * needs no configuration, and keep the event inside the table.
   */
  #handlePagerConnect = (event: Event) => {
    event.stopPropagation()
    if (event.target) this.#pagers.add(event.target)
    const detail = (event as CustomEvent<PagerConnectEventDetail>).detail
    const pageSize = Math.floor(detail?.pageSize ?? 0)
    if (Number.isFinite(pageSize) && pageSize > 0) this.#pagerPageSize = pageSize
    const total = Math.floor(detail?.ownTotal ?? 0)
    this.#pagerTotal = Number.isFinite(total) && total > 0 ? total : 0
    this.#adoptPagerPageSize()
    // Answered at once, so the pager knows whether to keep its own state before the table next renders.
    if (detail) detail.leftToApp = !this.paginated && this.#leavesPagerToApp
  }

  /**
   * A footer pager whose own total is more than the rows the table holds pages a dataset the app loads one page at a
   * time (on a server): the table does not page it. A pager whose total the rows cover (or a `dataSource` table) is
   * paged by the table, as always.
   */
  get #leavesPagerToApp(): boolean {
    return !this.dataSource && this.#pagerTotal > this.rows.length
  }

  /**
   * Takes the footer pager's page size, unless the app set one of its own, or gives it back while the pager is left to
   * the app. Runs when the pager announces and when the rows or the data source change. The size is taken
   * unconditionally otherwise: `dataSource` is usually assigned by script after the markup has parsed, so the pager
   * connects first, and `paginated` gates on the data source separately, once it arrives.
   */
  #adoptPagerPageSize() {
    if (this.pageSize > 0 && this.pageSize !== this.#adoptedPageSize) return
    const next = this.#leavesPagerToApp ? 0 : this.#pagerPageSize
    if (next !== this.pageSize) this.pageSize = next
    this.#adoptedPageSize = next
  }

  /**
   * A pager the table drives re-emits what it just asked for, so the table swallows it and answers with its own
   * event — one `page-change` leaves the table, not two. Three things must still get through: the table's own event
   * (it fires this listener at-target), a `c2-pagination` used inside a cell renderer, and any pager on a table that
   * is not paging, which the author is wiring up by hand.
   */
  #handlePagerEvent = (event: Event) => {
    if (!this.paginated || event.target === this) return
    if (event.target && this.#pagers.has(event.target)) event.stopImmediatePropagation()
  }

  #collectColumns(slot?: HTMLSlotElement, force = false) {
    const target = slot ?? this.renderRoot?.querySelector<HTMLSlotElement>('slot.definitions')
    // A definition may be wrapped: in the docs app every element of an example is an Astro island, so the assigned
    // child is the wrapper and the column is its first element child.
    const children = target?.assignedElements({ flatten: true }) ?? Array.from(this.children ?? []).filter((child) => !child.slot)
    const columns = children
      .map((element) => (element instanceof TableColumn ? element : element.firstElementChild))
      .filter((element): element is TableColumn => element instanceof TableColumn)
    if (force || columns.length !== this.columnElements.length || columns.some((column, index) => column !== this.columnElements[index]))
      this.columnElements = columns
  }

  #toggleSort(column: TableColumnConfig, additive: boolean) {
    if (!this.#isSortable(column)) return
    const existing = this.sortModel.find((entry) => sortMatches(column, entry))
    const cycle = this.#sortCycle(column)
    const direction = cycle[(cycle.indexOf(existing?.direction ?? 'none') + 1) % cycle.length]
    const rest = additive && this.multiSort ? this.sortModel.filter((entry) => !sortMatches(column, entry)) : []
    this.sortModel = direction && direction !== 'none' ? [...rest, columnSort(column, direction, this.allColumns())] : rest
    this.dispatchEvent(new CustomEvent<TableSortChangeEventDetail>('sort-change', { detail: { sort: this.sortModel }, bubbles: true, composed: true }))
  }

  #sortCycle(column: TableColumnConfig): TableSortStep[] {
    return [...new Set((column.sortCycle ?? this.sortCycle ?? []).filter((step) => step === 'asc' || step === 'desc' || step === 'none'))]
  }

  #isSortable(column: TableColumnConfig) {
    return (
      column.field !== SELECTION_FIELD &&
      Boolean((column.field || column.valueGetter) && (column.sortable ?? this.sortable)) &&
      this.#sortCycle(column).some((step) => step !== 'none')
    )
  }

  /**
   * The grid's accessible name: the host's `aria-labelledby` (the text of the elements it names, looked up in the
   * host's own tree) first, as ARIA ranks it, then the host's `aria-label`.
   */
  private get gridLabel(): string {
    const ids = (this.hostAriaLabelledBy ?? '').split(/\s+/).filter(Boolean)
    if (ids.length) {
      const root = this.getRootNode() as Document | ShadowRoot
      const text = ids
        .map((id) => root.getElementById?.(id)?.textContent?.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' ')
      if (text) return text
    }
    return this.hostAriaLabel?.trim() ?? ''
  }

  #handleRowClick(event: MouseEvent, line: number) {
    const index = this.rowIndexAt(line)
    const row = this.#rowAt(index)
    if (!row) return
    const key = this.keyAt(index, row)
    this.dispatchEvent(new CustomEvent<TableRowEventDetail>('row-click', { detail: { row, rowIndex: index, key }, bubbles: true, composed: true }))
    if (!this.#isFromCellControl(event)) this.#activateRow(index, row, key)
    if (this.selection === 'none') return
    this.#applySelection(line, { toggle: event.metaKey || event.ctrlKey, range: event.shiftKey })
  }

  /** Fires `row-activate`. Not bubbling, like `selection-change`: a table nested in a cell must not open the outer row. */
  #activateRow(rowIndex: number, row: TableRow, key: string) {
    this.dispatchEvent(new CustomEvent<TableRowEventDetail>('row-activate', { detail: { row, rowIndex, key }, bubbles: false, composed: false }))
  }

  #handleCellClick(line: number, columnIndex: number, column: TableColumnConfig, value: unknown) {
    const rowIndex = this.rowIndexAt(line)
    const row = this.#rowAt(rowIndex)
    if (!row) return
    this.focusedCell = { row: line, column: columnIndex }
    this.dispatchEvent(
      new CustomEvent<TableCellEventDetail>('cell-click', {
        detail: { row, rowIndex, key: this.keyAt(rowIndex, row), column, value },
        bubbles: true,
        composed: true,
      }),
    )
  }

  /** An enclosing `c2-context-menu` asks what was right-clicked: the cell, with the same detail as `cell-click`. */
  #handleContextMenuRequest(event: Event, line: number, columnIndex: number, column: TableColumnConfig, value: unknown) {
    const rowIndex = this.rowIndexAt(line)
    const row = this.#rowAt(rowIndex)
    if (!row) return
    this.focusedCell = { row: line, column: columnIndex }
    provideContextMenuData(event, this, { row, rowIndex, key: this.keyAt(rowIndex, row), column, value } satisfies TableCellEventDetail)
  }

  #handleCheckboxToggle(index: number) {
    this.#applySelection(index, { toggle: true, range: false })
  }

  #handleSelectAll = (event: Event) => {
    event.stopPropagation()
    // The rows on show: the page while paginated (the other pages keep theirs), every row otherwise. "All N" is the menu's.
    const checked = (event.target as Checkbox).checked
    if (this.paginated) {
      if (checked) this.selectPage()
      else this.#deselectPage()
    } else if (checked) this.selectAll()
    else this.clearSelection()
  }

  /** What the header checkbox shows: every row on show selected, or some of them. */
  #headerSelection(): { all: boolean; some: boolean } {
    if (this.#allOfSource()) return { all: true, some: true }
    if (!this.value.length) return { all: false, some: false }
    const keys = this.paginated ? this.#pageKeys() : this.allSelectionKeys()
    const total = this.paginated ? keys.length : this.allSelectionCount
    const cached = this.#headerSelectionCache
    if (cached?.keys === keys && cached.value === this.value && cached.total === total) return cached.result
    const count = keys.filter((key) => this.#isKeySelected(key)).length
    const result = { all: total > 0 && count >= total, some: count > 0 }
    this.#headerSelectionCache = { keys, value: this.value, total, result }
    return result
  }

  /** The caret beside the header checkbox: a menu of this page, every row and none, loaded on first use. */
  #renderBulkButton(columnIndex: number) {
    return html`<button
      class="filter-button bulk-button"
      part="bulk-select-button"
      type="button"
      tabindex="-1"
      aria-label=${this.msg.t('selectionOptions')}
      aria-haspopup="menu"
      aria-expanded=${String(Boolean(this.#bulk?.isOpen))}
      @pointerdown=${() => {
        // The press light-dismisses an open menu before the click: the click must not open it again.
        this.#bulkWasOpen = Boolean(this.#bulk?.isOpen)
      }}
      @click=${(event: Event) => {
        event.stopPropagation()
        this.focusedCell = { row: HEADER_ROW, column: columnIndex }
        if (this.#bulkWasOpen) this.#bulkWasOpen = false
        else this.#openBulk(event.currentTarget as HTMLElement)
      }}
    >
      ${CHEVRON}
    </button>`
  }

  #openBulk(anchor: HTMLElement) {
    this.#bulkLoad ??= import('./table-bulk.js').then(({ TableBulk }) => {
      this.#bulk = new TableBulk({
        table: this,
        counts: () => ({
          page: this.paginated || this.dataSource ? this.#pageKeys().length : undefined,
          all: this.allSelectionCount,
        }),
        formatCount: (count) => new Intl.NumberFormat(this.msg.locale).format(count),
        message: (key, ...args) => (this.msg.t as (key: string, ...rest: unknown[]) => string).call(this.msg, key, ...args),
      })
      return this.#bulk
    })
    void this.#bulkLoad.then((bulk) => bulk.open(anchor))
  }

  /** `line` is a display line; a range covers the data rows on the lines between the anchor and it. */
  #applySelection(line: number, modifiers: { toggle: boolean; range: boolean }) {
    const index = this.rowIndexAt(line)
    const row = this.#rowAt(index)
    if (!row || !this.rowSelectable(row, index)) return
    const key = this.keyAt(index, row)

    // Clicking the row that is the selection again clears it — with a modifier or without — so a selection can be
    // undone by the same gesture that made it.
    if (this.selection === 'single') {
      this.#selectionAnchor = line
      this.commitSelection(this.value.includes(key) ? [] : [key])
      return
    }

    // A hierarchy may select a row with the rows under it (see `cascade` and `selectRange`).
    if (modifiers.range && this.#selectionAnchor >= 0) {
      const from = Math.min(this.#selectionAnchor, line)
      const to = Math.max(this.#selectionAnchor, line)
      const keys = new Set(modifiers.toggle ? this.value : [])
      const range: string[] = []
      for (let cursor = from; cursor <= to; cursor++) {
        const cursorIndex = this.rowIndexAt(cursor)
        const rangeRow = this.#rowAt(cursorIndex)
        if (rangeRow && this.rowSelectable(rangeRow, cursorIndex)) range.push(this.keyAt(cursorIndex, rangeRow))
      }
      this.selectRange(keys, range)
      this.commitSelection([...keys])
      return
    }

    this.#selectionAnchor = line
    const on = !this.#isKeySelected(key)
    if (modifiers.toggle) {
      const keys = new Set(this.#selectedKeys())
      this.cascade(keys, key, on)
      this.commitSelection([...keys])
      return
    }
    // A plain click narrows the selection to one row (in a tree, with the rows under it); on the row that already is
    // the whole selection, it clears it.
    const next = new Set<string>()
    this.cascade(next, key, true)
    this.commitSelection(next.size === this.value.length && this.value.every((entry) => next.has(entry)) ? [] : [...next])
  }

  protected commitSelection(keys: string[], scope: TableSelectionScope = 'rows') {
    if (scope === this.selectionScope && keys.length === this.value.length && keys.every((key, i) => key === this.value[i])) return
    this.value = keys
    this.selectionScope = scope
    this.#committingSelection = true
    this.#pendingTransactionSelection = false
    this.#emitSelectionChange()
  }

  #emitSelectionChange() {
    this.dispatchEvent(
      new CustomEvent<TableSelectionChangeEventDetail>('selection-change', {
        detail: { value: this.value, rows: this.getSelectedRows(), scope: this.selectionScope },
        bubbles: false,
        composed: true,
      }),
    )
  }

  #startResize(event: PointerEvent, column: TableColumnConfig) {
    event.preventDefault()
    event.stopPropagation()
    const handle = event.currentTarget as HTMLElement
    const headerCell = handle.parentElement
    if (!headerCell) return
    const startWidth = headerCell.getBoundingClientRect().width
    const startX = event.clientX
    const direction = getComputedStyle(headerCell).direction === 'rtl' ? -1 : 1
    const id = columnKey(column)
    const initial = this.widthOverrides
    let width: number | undefined

    const move = (moveEvent: PointerEvent) => {
      width = this.#clampWidth(column, startWidth + direction * (moveEvent.clientX - startX))
      this.widthOverrides = { ...this.widthOverrides, [id]: width }
    }
    const finish = (upEvent: PointerEvent) => {
      if (handle.hasPointerCapture(upEvent.pointerId)) handle.releasePointerCapture(upEvent.pointerId)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', finish)
      handle.removeEventListener('pointercancel', finish)
      handle.classList.remove('resizer--active')
      if (width === undefined) return
      // A press that leaves the divider where it was, or a cancelled drag, sizes nothing: a flexible column stays flexible.
      if (upEvent.type === 'pointercancel' || width === Math.round(startWidth)) {
        this.widthOverrides = initial
        return
      }
      const overrides = { ...this.widthOverrides }
      delete overrides[id]
      this.widthOverrides = overrides
      this.#setColumnOverride(id, { width })
      this.dispatchEvent(
        new CustomEvent<TableColumnResizeEventDetail>('column-resize', {
          detail: { id, field: column.field, width },
          bubbles: true,
          composed: true,
        }),
      )
    }

    handle.setPointerCapture(event.pointerId)
    handle.classList.add('resizer--active')
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', finish)
    handle.addEventListener('pointercancel', finish)
  }

  #clampWidth(column: TableColumnConfig, width: number) {
    return Math.max(column.minWidth ?? DEFAULT_MIN_WIDTH, Math.min(column.maxWidth ?? Infinity, Math.round(width)))
  }

  /** Fits a visible column to its header and currently rendered cell contents, respecting its width bounds. */
  autoSizeColumn(id: string): void {
    const column = this.resolvedColumns.find((candidate) => columnKey(candidate) === id)
    if (column) this.#setColumnOverride(id, { width: this.#contentWidth(column) })
  }

  #contentWidth(column: TableColumnConfig): number {
    const selector = `.cell[data-column-id="${CSS.escape(columnKey(column))}"]`
    let width = column.minWidth ?? DEFAULT_MIN_WIDTH
    for (const cell of this.renderRoot.querySelectorAll<HTMLElement>(selector)) {
      const content = cell.querySelector<HTMLElement>('.cell-content')
      const style = getComputedStyle(cell)
      const padding = parseFloat(style.paddingInlineStart) + parseFloat(style.paddingInlineEnd)
      const extras = [...cell.children]
        .filter((child) => child !== content && !child.classList.contains('resizer'))
        .reduce((sum, child) => sum + child.getBoundingClientRect().width + (parseFloat(style.columnGap) || 0), 0)
      if (content) {
        const range = document.createRange()
        range.selectNodeContents(content)
        // A projected cell's assigned nodes are not part of the range through its shadow slot.
        const projected = content.querySelector('slot')?.assignedElements().length
        const contentWidth = projected ? Math.max(content.scrollWidth, range.getBoundingClientRect().width) : range.getBoundingClientRect().width
        width = Math.max(width, contentWidth + padding + extras + 2)
      }
    }
    return this.#clampWidth(column, Math.ceil(width))
  }

  /** Fits all visible data columns to rendered content or proportionally to the viewport width. */
  autoSizeColumns(mode: 'content' | 'viewport' = 'content'): void {
    const columns = this.resolvedColumns
    if (!columns.length) return
    const widths = columns.map((column) => this.#contentWidth(column))
    if (mode === 'viewport' && this.viewport) {
      const selection = this.#renderColumns().find((column) => column.field === SELECTION_FIELD)
      const budget = this.viewport.clientWidth - (selection ? this.#columnWidth(selection) : 0)
      let remaining = budget
      let candidates = columns.map((_, index) => index)
      while (candidates.length) {
        const sum = candidates.reduce((total, index) => total + widths[index], 0)
        const factor = sum ? remaining / sum : 1
        const bounded = candidates.filter((index) => Math.abs(this.#clampWidth(columns[index], widths[index] * factor) - widths[index] * factor) > 1)
        if (!bounded.length) {
          for (const index of candidates) widths[index] = this.#clampWidth(columns[index], widths[index] * factor)
          break
        }
        for (const index of bounded) {
          widths[index] = this.#clampWidth(columns[index], widths[index] * factor)
          remaining -= widths[index]
        }
        candidates = candidates.filter((index) => !bounded.includes(index))
      }
    }
    const sizes = new Map(columns.map((column, index) => [columnKey(column), widths[index]]))
    const states = new Map((this.columnState ?? []).map((state) => [state.id, state]))
    this.widthOverrides = {}
    this.#overrideColumns(
      this.allColumns().map((column) => {
        const id = columnKey(column)
        const width = sizes.get(id)
        return { ...states.get(id), id, ...(width !== undefined ? { width } : {}) }
      }),
    )
  }

  #startColumnDrag(event: DragEvent, column: TableColumnConfig) {
    if (
      !this.reorderable ||
      column.movable === false ||
      event.composedPath().some((node) => node instanceof Element && node.matches('button, input, select, .resizer'))
    ) {
      event.preventDefault()
      return
    }
    this.#dragColumn = columnKey(column)
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', this.#dragColumn)
    }
  }

  #overColumn(event: DragEvent, column: TableColumnConfig) {
    const dragged = this.resolvedColumns.find((candidate) => columnKey(candidate) === this.#dragColumn)
    if (!dragged || dragged.pinned !== column.pinned || column.movable === false) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  }

  #dropColumn(event: DragEvent, column: TableColumnConfig) {
    const id = this.#dragColumn
    this.#dragColumn = undefined
    if (!id) return
    event.preventDefault()
    this.moveColumn(
      id,
      this.resolvedColumns.findIndex((candidate) => columnKey(candidate) === columnKey(column)),
    )
  }

  // Direct focus (including returning from a dialog) can bypass both clicks and grid navigation.
  #handleCellFocus = (event: FocusEvent) => {
    const cell = event.composedPath()[0]
    if (
      !(cell instanceof HTMLElement) ||
      cell.getRootNode() !== this.renderRoot ||
      !cell.matches('.row--body > .cell[aria-colindex], .row--header > .cell[aria-colindex]')
    )
      return
    const row = cell.classList.contains('cell--header') ? HEADER_ROW : Number(cell.parentElement?.dataset.line)
    const column = Number(cell.getAttribute('aria-colindex')) - 1
    if (row >= HEADER_ROW && column >= 0 && (this.focusedCell.row !== row || this.focusedCell.column !== column)) {
      // An update already on its way draws the cells anew, and so does a `requestUpdate()` that joins this one.
      this.#focusMoved = !this.isUpdatePending
      this.focusedCell = { row, column }
    }
  }

  #handleKeyDown = (event: KeyboardEvent) => {
    const columns = this.#renderColumns()
    if (columns.length === 0) return
    // Keys pressed in a detail panel belong to its content (a child table, a form), not to this grid.
    if (event.composedPath().some((node) => node instanceof Element && node.matches('.row--detail, .row--inline-filter, .row--header-group'))) return
    if (this.#isFromCellControl(event)) return
    let { row, column } = this.focusedCell
    // Keyboard movement stays inside the page: rows are numbered across the whole dataset, so page 2 starts at
    // `first`, not at 0.
    const first = this.pageStart
    const last = first + this.rowCount - 1
    // Rows per viewport, for PageUp/PageDown — unrelated to the `pageSize` property, which is rows per data page.
    const viewportRows = Math.max(1, Math.floor((this.viewport?.clientHeight ?? 0) / this.rowHeightPx) - 1)
    const summary = this.hasSummary(columns)
    // A spanning summary cell covers several column indices; on that row, left/right move from cell to cell.
    const summaryCells = summary ? this.summaryCells(columns) : []
    const summaryCellAt = (index: number) => [...summaryCells].reverse().find((cell) => cell.index <= index) ?? summaryCells[0]
    // A hierarchy's own keys come first: the treegrid's ←/→ on a group or a tree row, Enter on a group.
    if (this.handleLineKey(event, columns)) return
    if (row === HEADER_ROW && this.reorderable && event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const current = columns[column]
      if (current?.field !== SELECTION_FIELD && current?.movable !== false) {
        event.preventDefault()
        const direction = getComputedStyle(this).direction === 'rtl' ? -1 : 1
        const index = this.resolvedColumns.findIndex((candidate) => columnKey(candidate) === columnKey(current))
        this.moveColumn(columnKey(current), index + (event.key === 'ArrowLeft' ? -direction : direction))
        return
      }
    }
    // Alt+↓ on the selection header opens the bulk selection menu, on another header the column's filter, as on a select.
    if (row === HEADER_ROW && event.altKey && event.key === 'ArrowDown' && columns[column]?.field === SELECTION_FIELD && this.bulkSelect) {
      event.preventDefault()
      const caret = this.renderRoot.querySelector<HTMLElement>('.bulk-button')
      if (caret) this.#openBulk(caret)
      return
    }
    if (row === HEADER_ROW && event.altKey && event.key === 'ArrowDown' && this.#isFilterable(columns[column])) {
      event.preventDefault()
      const button = this.#filterButton(columnKey(columns[column]))
      if (button) this.#openFilter(columns[column], button)
      return
    }

    // Alt+↓ opens the row's detail panel and Alt+↑ closes it, from any of its cells.
    if (event.altKey && row >= 0 && (event.key === 'ArrowDown' || event.key === 'ArrowUp') && this.#detail) {
      event.preventDefault()
      const index = this.rowIndexAt(row)
      const data = this.#sourceRowAt(index)
      if (data) this.#toggleDetail(this.keyAt(index, data), data, event.key === 'ArrowDown')
      return
    }

    // An editable cell opens its editor on Enter or F2, takes a typed character as its new value, and Delete clears it.
    if (this.editable && row >= 0 && !event.ctrlKey && !event.metaKey && !event.altKey && this.#canEdit(row, column)) {
      const checkbox = columns[column].editor === 'checkbox' && !columns[column].renderEditor
      const trigger: EditTrigger | undefined =
        // modern-web-ignore: ime-enter the grid cell is not a text field; a composing key comes from an input and is dropped by #isFromCellControl above
        event.key === 'Enter' || event.key === 'F2' || (checkbox && event.key === ' ')
          ? 'edit'
          : event.key === 'Delete' || event.key === 'Backspace'
            ? 'clear'
            : event.key.length === 1 && event.key !== ' ' && !checkbox
              ? { text: event.key }
              : undefined
      if (trigger) {
        event.preventDefault()
        this.#beginEdit(row, column, trigger)
        return
      }
    }

    switch (event.key) {
      case 'ArrowDown':
        if (row === SUMMARY_ROW) break
        row = summary && row >= last ? SUMMARY_ROW : Math.min(last, row + 1)
        break
      case 'ArrowUp':
        if (row === SUMMARY_ROW) row = last
        else row = row <= first ? HEADER_ROW : row - 1
        break
      case 'ArrowRight':
        if (row === SUMMARY_ROW) column = summaryCells.find((cell) => cell.index > column)?.index ?? summaryCellAt(column).index
        else column = Math.min(columns.length - 1, column + 1)
        break
      case 'ArrowLeft':
        if (row === SUMMARY_ROW) column = summaryCells[summaryCells.indexOf(summaryCellAt(column)) - 1]?.index ?? 0
        else column = Math.max(0, column - 1)
        break
      case 'Home':
        if (event.ctrlKey || event.metaKey) row = HEADER_ROW
        column = 0
        break
      case 'End':
        if (event.ctrlKey || event.metaKey) row = summary ? SUMMARY_ROW : last
        column = row === SUMMARY_ROW ? summaryCellAt(columns.length - 1).index : columns.length - 1
        break
      case 'PageDown':
        if (row !== SUMMARY_ROW) row = Math.min(last, Math.max(first, row) + viewportRows)
        break
      case 'PageUp':
        row = Math.max(first, (row === SUMMARY_ROW ? last + 1 : row) - viewportRows)
        break
      // modern-web-ignore: ime-enter the table renders no text field; keys from controls inside a cell (renderCell inputs) are dropped by #isFromCellControl before this grid handler
      case 'Enter':
      case ' ': {
        event.preventDefault()
        if (row === SUMMARY_ROW) return
        if (row === HEADER_ROW) {
          this.#toggleSort(columns[column], event.shiftKey)
          return
        }
        // modern-web-ignore: ime-enter the table renders no text field; keys from controls inside a cell (renderCell inputs) are dropped by #isFromCellControl before this grid handler
        if (event.key === 'Enter') {
          const index = this.rowIndexAt(row)
          const data = this.#rowAt(index)
          if (data) this.#activateRow(index, data, this.keyAt(index, data))
        }
        if (this.selection !== 'none') this.#applySelection(row, { toggle: event.key === ' ' || event.ctrlKey || event.metaKey, range: event.shiftKey })
        return
      }
      default:
        return
    }

    event.preventDefault()
    this.focusedCell = { row, column }
    this.pendingFocus = true
    if (row >= 0) this.scrollToLine(row)
  }

  /**
   * Whether a key comes from a control inside a cell — a slotted button, a `renderCell` input, the row checkbox —
   * rather than from the cell itself. Enter and Space belong to that control (cancelling them here used to stop a
   * slotted button from ever activating from the keyboard), and so does every key while it edits text.
   */
  #isFromCellControl(event: KeyboardEvent | MouseEvent): boolean {
    if (event instanceof MouseEvent) {
      // A click belongs to a control when one sits between the target and the cell, in any shadow root on the way.
      for (const node of event.composedPath()) {
        if (!(node instanceof Element)) continue
        if (node.matches('.cell, .row')) return false
        if (
          node.matches(
            'a[href], button, input, select, textarea, label, summary, [contenteditable=""], [contenteditable="true"], [role="button"], [role="link"]',
          )
        )
          return true
      }
      return false
    }
    const origin = event.composedPath()[0]
    if (!(origin instanceof Element) || origin.matches('.cell')) return false
    // modern-web-ignore: ime-enter not a handler: classifies the key so Enter in a cell's own control (an IME included) is left to that control
    if (event.key === 'Enter' || event.key === ' ') return true
    return origin.matches(
      'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"]), textarea, select, [contenteditable=""], [contenteditable="true"]',
    )
  }

  protected headerHeight(): number {
    return this.renderRoot.querySelector('.header-stack, .row--header')?.getBoundingClientRect().height ?? 0
  }

  protected get headerRowCount(): number {
    return this.#headerDepth + 1 + Number(this.inlineFilters)
  }

  /** Height of the summary row, which stays at the bottom of the viewport and covers the rows under it. */
  protected footerHeight(): number {
    return this.renderRoot.querySelector('.row--summary')?.getBoundingClientRect().height ?? 0
  }

  #observeRowHeight() {
    if (!this.isConnected) return
    // A group row has the height of a data row, so a table with every group closed still measures one.
    const first = this.renderRoot.querySelector('.row--body, .row--group:not(.row--group-echo)')
    if (!first) {
      this.#disconnectRowObserver()
      return
    }
    if (first === this.#observedRow) return
    this.#rowObserver ??= new ResizeObserver((entries) => {
      const entry = entries.find((candidate) => candidate.target === this.#observedRow)
      if (!entry || this.#rowObserverFrame !== undefined) return
      const height = entry.target.getBoundingClientRect().height
      if (height <= 0 || Math.abs(height - this.#measuredRowHeight) <= 0.01) return
      this.#rowObserverFrame = requestAnimationFrame(() => {
        this.#rowObserverFrame = undefined
        if (this.#observedRow) this.#setMeasuredRowHeight(this.#observedRow.getBoundingClientRect().height)
      })
    })
    if (this.#observedRow) this.#rowObserver.unobserve(this.#observedRow)
    this.#observedRow = first
    this.#rowObserver.observe(first, { box: 'border-box' })
    // Measure the initial height once so the first virtual window can settle before any scrolling.
    if (!this.#measuredRowHeight) this.#setMeasuredRowHeight(first.getBoundingClientRect().height)
  }

  #disconnectRowObserver() {
    this.#rowObserver?.disconnect()
    this.#rowObserver = undefined
    this.#observedRow = undefined
    if (this.#rowObserverFrame !== undefined) cancelAnimationFrame(this.#rowObserverFrame)
    this.#rowObserverFrame = undefined
  }

  #setMeasuredRowHeight(height: number) {
    // Not rounded: the spacers model the whole list as `count * height`, so a fraction of a pixel per row turns into
    // thousands of pixels of drift between the scrollbar and the rendered window over a long list.
    if (height > 0 && Math.abs(height - this.#measuredRowHeight) > 0.01) {
      this.#measuredRowHeight = height
      // Only the virtual window (spacers, range) is drawn from the row height; an unvirtualized table renders the same
      // markup, and a second update from `updated()` would only log Lit's change-in-update warning.
      if (this.isVirtualized) this.requestUpdate()
    }
  }

  /** Author styles on the grid part can override the declared pixel tracks. Observe actual header sizes without
   * reading layout after every render or reobserving unchanged cells on scroll. */
  #observeFixedHeaders() {
    if (!this.isConnected || !this.#fixedTrackWidths) return
    const header = this.renderRoot.querySelector('.row--header')
    if (!header || (header === this.#fixedObservedHeader && this.#fixedWindowLayout === this.#fixedObservedLayout)) return
    this.#fixedHeaderObserver ??= new ResizeObserver((entries) => {
      const grid = this.renderRoot.querySelector<HTMLElement>('.grid')
      const gap = grid ? getComputedStyle(grid).columnGap : 'normal'
      const pixels = (parseFloat(gap) || 0) * (gap.endsWith('%') ? grid!.clientWidth / 100 : 1)
      let changed = this.#fixedColumnGap !== pixels
      this.#fixedColumnGap = pixels
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.columnId
        const declared = id && this.#fixedTrackWidths?.get(id)
        const actual = entry.borderBoxSize[0].inlineSize
        if (!id || typeof declared !== 'number' || actual <= 0) continue
        const override = Math.abs(actual - declared) > 0.1 ? actual : undefined
        if (override === this.#fixedTrackOverrides.get(id)) continue
        if (override === undefined) this.#fixedTrackOverrides.delete(id)
        else this.#fixedTrackOverrides.set(id, override)
        changed = true
      }
      if (changed) {
        this.#bodyColumnIndices = undefined
        if (this.#fixedHeaderFrame === undefined) {
          this.#fixedHeaderFrame = requestAnimationFrame(() => {
            this.#fixedHeaderFrame = undefined
            this.requestUpdate()
          })
        }
      }
    })
    const cells = header.querySelectorAll<HTMLElement>('.cell--header[data-column-id]')
    const next = new Map<Element, number>()
    for (const cell of cells) {
      const width = this.#fixedTrackWidths.get(cell.dataset.columnId!)
      if (width === undefined) continue
      next.set(cell, width)
      if (this.#fixedHeaderCells.get(cell) !== width) {
        this.#fixedHeaderObserver.unobserve(cell)
        this.#fixedHeaderObserver.observe(cell, { box: 'border-box' })
      }
    }
    for (const cell of this.#fixedHeaderCells.keys()) if (!next.has(cell)) this.#fixedHeaderObserver.unobserve(cell)
    if (header !== this.#fixedObservedHeader) {
      if (this.#fixedObservedHeader) this.#fixedHeaderObserver.unobserve(this.#fixedObservedHeader)
      this.#fixedHeaderObserver.observe(header, { box: 'border-box' })
    }
    this.#fixedHeaderCells = next
    this.#fixedObservedHeader = header
    this.#fixedObservedLayout = this.#fixedWindowLayout
  }

  #disconnectFixedHeaders() {
    this.#fixedHeaderObserver?.disconnect()
    this.#fixedHeaderObserver = undefined
    this.#fixedHeaderCells.clear()
    this.#fixedTrackOverrides.clear()
    this.#fixedColumnGap = 0
    this.#fixedObservedHeader = undefined
    this.#fixedObservedLayout = undefined
    if (this.#fixedHeaderFrame !== undefined) cancelAnimationFrame(this.#fixedHeaderFrame)
    this.#fixedHeaderFrame = undefined
  }

  #measureColumnWidths() {
    const cells = this.renderRoot.querySelectorAll<HTMLElement>('.cell--header[data-column-id]')
    let pinnedChanged = false
    for (const cell of cells) {
      const key = cell.dataset.columnId
      if (!key) continue
      const measured = cell.getBoundingClientRect().width
      const width = this.virtualColumns ? measured : Math.round(measured)
      if (width > 0 && this.#measuredWidths.get(key) !== width) {
        this.#measuredWidths.set(key, width)
        // Only a pinned column with another one further in on its side offsets anything: the edge column's own width
        // is never read, and re-rendering for it would only log Lit's change-in-update warning.
        const edge = cell.classList.contains('cell--pinned-edge-start') || cell.classList.contains('cell--pinned-edge-end')
        if (cell.classList.contains('cell--pinned') && !edge) pinnedChanged = true
      }
    }
    if (pinnedChanged) this.requestUpdate()
  }

  /** Keeps the roving tabindex on a rendered cell: follows the window when focused, falls back to the header otherwise. */
  #syncFocusToWindow() {
    const { row, column } = this.focusedCell
    if (row < 0) return
    const offset = this.pageStart
    const range = this.#variableRendered ?? this.#window()
    const start = offset + range.start
    const end = offset + range.end
    if (row >= start && row < end) return
    const shadowRoot = this.renderRoot as ShadowRoot
    if (shadowRoot.activeElement) {
      this.focusedCell = { row: Math.min(Math.max(row, start), Math.max(start, end - 1)), column }
      this.pendingFocus = true
    } else {
      this.focusedCell = { row: HEADER_ROW, column }
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'c2-table': Table
  }
}
