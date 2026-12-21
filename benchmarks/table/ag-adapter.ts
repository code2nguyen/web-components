import {
  ClientSideRowModelApiModule,
  ClientSideRowModelModule,
  CellStyleModule,
  ColumnApiModule,
  ModuleRegistry,
  NumberFilterModule,
  RowApiModule,
  RowAutoHeightModule,
  ScrollApiModule,
  createGrid,
  themeQuartz,
  type GridApi,
  type ColDef,
} from 'ag-grid-community'
import { elementCount, rowHeightStats, type GridAdapter } from './adapter.ts'
import { rowBuffer, rowHeight, type Column, type Row, type Scenario } from './scenarios.ts'

ModuleRegistry.registerModules([
  ClientSideRowModelModule,
  ClientSideRowModelApiModule,
  CellStyleModule,
  ColumnApiModule,
  NumberFilterModule,
  RowApiModule,
  RowAutoHeightModule,
  ScrollApiModule,
])

const root = document.querySelector<HTMLElement>('#grid')!
let api: GridApi<Row>
const rows = () => [...root.querySelectorAll<HTMLElement>('.ag-row[row-index]')]
const theme = themeQuartz.withParams({ fontFamily: 'system-ui, sans-serif', fontSize: 14, rowHeight, headerHeight: rowHeight, cellHorizontalPadding: 12 })
const centerCell = () => {
  const bounds = root.querySelector<HTMLElement>('.ag-grid-viewport')!.getBoundingClientRect()
  return document.elementFromPoint(bounds.left + bounds.width * 0.5, bounds.top + bounds.height * 0.5)?.closest<HTMLElement>('.ag-row .ag-cell')
}
const definitionsFor = (columns: Column[], scenario: Scenario): ColDef<Row>[] =>
  columns.map(({ field, title, width, pinned }) => ({
    field,
    headerName: title,
    width,
    minWidth: width,
    pinned: pinned === 'start' ? 'left' : pinned === 'end' ? 'right' : undefined,
    ...(field === 'score' ? { filter: 'agNumberColumnFilter' } : {}),
    ...(scenario.mode === 'wrapped' && field === 'description'
      ? { wrapText: true, autoHeight: true, cellStyle: { lineHeight: '17px', paddingBlock: '8px' } }
      : {}),
  }))

export const adapter: GridAdapter = {
  mount(data, columns, scenario) {
    api = createGrid<Row>(root, {
      theme,
      rowData: data,
      getRowId: ({ data }) => data.id,
      rowHeight,
      headerHeight: rowHeight,
      rowBuffer,
      animateRows: false,
      suppressColumnVirtualisation: scenario.mode === 'wrapped',
      defaultColDef: { sortable: true, resizable: true, cellDataType: false },
      columnDefs: definitionsFor(columns, scenario),
    })
  },
  async settle() {
    // The common harness waits for paint and checks the requested rendered row.
  },
  scrollToRow(index) {
    api.ensureIndexVisible(index, 'top')
  },
  scrollToColumn(field) {
    api.ensureColumnVisible(field, 'start')
  },
  scrollElement() {
    // AG Grid 37 uses one physical scrolling viewport for both axes.
    return root.querySelector<HTMLElement>('.ag-grid-viewport')!
  },
  mutationRoot: () => root,
  hasVisibleCell() {
    return !!centerCell()
  },
  centerRow: () => {
    const index = centerCell()?.closest('.ag-row')?.getAttribute('row-index')
    return index == null ? undefined : Number(index)
  },
  centerColumn: () => centerCell()?.getAttribute('col-id') ?? undefined,
  header: (field) => root.querySelector<HTMLElement>(`[role="columnheader"][col-id="${field}"]`),
  cellText: (index, field) => root.querySelector<HTMLElement>(`.ag-row[row-index="${index}"] .ag-cell[col-id="${field}"]`)?.textContent?.trim(),
  sort() {
    api.applyColumnState({ state: [{ colId: 'score', sort: 'desc' }] })
  },
  filter(minimum) {
    api.setFilterModel({ score: { filterType: 'number', type: 'greaterThanOrEqual', filter: minimum } })
  },
  clearFilter() {
    api.setFilterModel(null)
  },
  setColumnVisible(field, visible) {
    api.applyColumnState({ state: [{ colId: field, hide: !visible }] })
  },
  setColumns(columns, scenario) {
    api.setGridOption('columnDefs', definitionsFor(columns, scenario))
  },
  resizeColumn(field, width) {
    api.applyColumnState({ state: [{ colId: field, width }] })
  },
  update(rows) {
    api.applyTransaction({ update: rows })
  },
  count: () => api.getDisplayedRowCount(),
  renderedRow(index) {
    if (!root.querySelector(`.ag-row[row-index="${index}"]`)) return undefined
    return api.getDisplayedRowAtIndex(index)?.data
  },
  hasColumn(field) {
    return !!root.querySelector(`.ag-row .ag-cell[col-id="${field}"]`)
  },
  rowHeights: () => rowHeightStats(rows()),
  stats() {
    const mounted = rows()
    return {
      logicalRows: new Set(mounted.map((row) => row.getAttribute('row-index'))).size,
      rowElements: mounted.length,
      cells: root.querySelectorAll('.ag-row .ag-cell').length,
      elements: elementCount(root),
      ...rowHeightStats(mounted),
    }
  },
  destroy() {
    api.destroy()
    api = undefined as unknown as GridApi<Row>
    root.replaceChildren()
  },
}
