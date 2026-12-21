import '@c2n/components/table'
import type { Table } from '@c2n/components/table'
import '@c2n/components/theme.css'
import { elementCount, rowHeightStats, type GridAdapter } from './adapter.ts'
import { rowBuffer, rowHeight, type Column, type Row } from './scenarios.ts'

const root = document.querySelector<HTMLElement>('#grid')!
let table: Table
let columns: Column[]
const shadow = () => table.shadowRoot!
const bodyRows = () => [...shadow().querySelectorAll<HTMLElement>('.row--body[data-line]')]
const centerCell = () => {
  const bounds = shadow().querySelector<HTMLElement>('.viewport')!.getBoundingClientRect()
  return shadow()
    .elementFromPoint(bounds.left + bounds.width * 0.5, bounds.top + bounds.height * 0.5)
    ?.closest<HTMLElement>('.row--body .cell')
}
const definitionsFor = (columns: Column[]) =>
  columns.map(({ field, title, width, pinned }) => ({
    field,
    header: title,
    width: `${width}px`,
    pinned,
    ...(field === 'score' ? { filterable: true, filterType: 'number' as const } : {}),
  }))

export const adapter: GridAdapter = {
  mount(rows, definitions, scenario) {
    columns = definitions
    table = document.createElement('c2-table')
    table.setAttribute('aria-label', 'Benchmark orders')
    table.style.width = '100%'
    table.style.height = '100%'
    table.style.setProperty('--c2-table__row--height', `${rowHeight - 1}px`)
    table.rowKey = 'id'
    table.rowHeight = rowHeight
    table.overscan = rowBuffer
    table.sortable = true
    table.virtual = scenario.mode === 'wrapped' ? 'variable' : 'always'
    table.virtualColumns = scenario.mode !== 'wrapped'
    table.wrap = scenario.mode === 'wrapped'
    table.columns = definitionsFor(columns)
    table.rows = rows
    root.replaceChildren(table)
  },
  async settle() {
    while (!(await table.updateComplete)) {
      // Some table updates render the initial window on a follow-up pass.
    }
  },
  scrollToRow(index) {
    table.scrollToIndex(index)
  },
  scrollToColumn(field) {
    const index = columns.findIndex((column) => column.field === field)
    const left = columns.slice(0, index).reduce((total, column) => total + column.width, 0)
    const pinned = columns.filter((column) => column.pinned === 'start').reduce((total, column) => total + column.width, 0)
    shadow().querySelector<HTMLElement>('.viewport')!.scrollLeft = Math.max(0, left - pinned)
  },
  scrollElement() {
    return shadow().querySelector<HTMLElement>('.viewport')!
  },
  mutationRoot: shadow,
  hasVisibleCell() {
    return !!centerCell()
  },
  centerRow: () => {
    const line = centerCell()?.closest<HTMLElement>('.row--body')?.dataset.line
    return line === undefined ? undefined : Number(line)
  },
  centerColumn: () => centerCell()?.dataset.columnId,
  header: (field) => shadow().querySelector<HTMLElement>(`[role="columnheader"][data-column-id="${field}"]`),
  cellText: (index, field) => shadow().querySelector<HTMLElement>(`.row--body[data-line="${index}"] [data-column-id="${field}"]`)?.textContent?.trim(),
  sort() {
    table.sortModel = [{ field: 'score', direction: 'desc' }]
  },
  filter(minimum) {
    table.setColumnFilter('score', { conditions: [{ type: 'number', operator: 'gte', value: minimum }] })
  },
  clearFilter() {
    table.setColumnFilter('score', undefined)
  },
  setColumnVisible(field, visible) {
    table.setColumnVisibility(field, visible)
  },
  setColumns(definitions) {
    columns = definitions
    table.columns = definitionsFor(columns)
  },
  resizeColumn(field, width) {
    table.setColumnState(table.getColumnState().map((state) => (state.id === field ? { ...state, width } : state)))
  },
  update(rows) {
    table.applyRowTransaction({ update: rows })
  },
  count: () => table.rowCount,
  renderedRow(index) {
    return table.renderedRange.rows.find((entry) => entry.line === index)?.row as Row | undefined
  },
  hasColumn(field) {
    return !!bodyRows()[0]?.querySelector(`[data-column-id="${field}"]`)
  },
  rowHeights: () => rowHeightStats(bodyRows()),
  stats() {
    const rows = bodyRows()
    return {
      logicalRows: rows.length,
      rowElements: rows.length,
      cells: shadow().querySelectorAll('.row--body > .cell').length,
      elements: elementCount(root),
      ...rowHeightStats(rows),
    }
  },
  destroy() {
    table.remove()
    // Drop the detached grid reference so retained-memory sampling does not include it.
    table = undefined as unknown as Table
    columns = []
  },
}
