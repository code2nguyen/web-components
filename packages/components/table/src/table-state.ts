import type { FilterGroup, FilterNode } from '@c2n/core/filter-model.js'
import type { SortModel, TableColumnConfig, TableViewState } from './table-types.js'
import { columnKey } from './table-shared.js'

/** Old field-based sorts remain valid; explicit IDs disambiguate duplicate fields and computed columns. */
export function sortMatches(column: TableColumnConfig, sort: SortModel): boolean {
  return sort.columnId !== undefined ? columnKey(column) === sort.columnId : (column.field || columnKey(column)) === sort.field
}

export function columnSort(column: TableColumnConfig, direction: SortModel['direction'], columns: TableColumnConfig[]): SortModel {
  const id = columnKey(column)
  const duplicate = columns.filter((candidate) => candidate.field === column.field).length > 1
  return { field: column.field || id, direction, ...(id !== column.field || duplicate ? { columnId: id } : {}) }
}

function pruneGroup(group: FilterGroup, known: (field: string) => boolean): FilterGroup | undefined {
  const rules: FilterNode[] = (group.rules ?? []).flatMap((node): FilterNode[] => {
    if ('rules' in node) {
      const child = pruneGroup(node, known)
      return child ? [child] : []
    }
    return known(node.field) ? [node] : []
  })
  return rules.length ? { ...group, rules } : undefined
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const strings = (value: unknown): boolean => value === undefined || (Array.isArray(value) && value.every((entry) => typeof entry === 'string'))
const optionalBoolean = (value: unknown): boolean => value === undefined || typeof value === 'boolean'

function validColumnFilter(value: unknown): boolean {
  return (
    record(value) &&
    strings(value.include) &&
    strings(value.exclude) &&
    (value.op === undefined || value.op === 'and' || value.op === 'or') &&
    (value.conditions === undefined ||
      (Array.isArray(value.conditions) &&
        value.conditions.every(
          (condition) =>
            record(condition) &&
            typeof condition.operator === 'string' &&
            (condition.type === undefined || (typeof condition.type === 'string' && ['text', 'number', 'date', 'boolean', 'set'].includes(condition.type))),
        )))
  )
}

function validGroup(value: unknown): boolean {
  return (
    record(value) &&
    (value.op === 'and' || value.op === 'or') &&
    optionalBoolean(value.not) &&
    Array.isArray(value.rules) &&
    value.rules.every((node) => record(node) && ('rules' in node ? validGroup(node) : typeof node.field === 'string' && typeof node.operator === 'string'))
  )
}

/** Leaves new columns at their defaults and drops conditions referencing columns removed since the save. */
export function restoreViewState(state: TableViewState, columns: TableColumnConfig[]): TableViewState {
  if (state?.version !== 1) throw new TypeError('Unsupported table view state version')
  const snapshot = JSON.parse(JSON.stringify(state)) as TableViewState
  if (
    !Array.isArray(snapshot.columns) ||
    snapshot.columns.some(
      (column) =>
        !column ||
        typeof column.id !== 'string' ||
        (column.width !== undefined && !Number.isFinite(column.width)) ||
        !optionalBoolean(column.hidden) ||
        (column.pinned !== undefined && column.pinned !== null && column.pinned !== 'start' && column.pinned !== 'end'),
    ) ||
    !Array.isArray(snapshot.sort) ||
    snapshot.sort.some(
      (sort) =>
        !sort ||
        typeof sort.field !== 'string' ||
        (sort.columnId !== undefined && typeof sort.columnId !== 'string') ||
        (sort.direction !== 'asc' && sort.direction !== 'desc'),
    ) ||
    !snapshot.filters ||
    typeof snapshot.filters !== 'object' ||
    Array.isArray(snapshot.filters) ||
    Object.values(snapshot.filters).some((filter) => !validColumnFilter(filter)) ||
    !Array.isArray(snapshot.value) ||
    snapshot.value.some((key) => typeof key !== 'string') ||
    !strings(snapshot.searchColumns) ||
    !strings(snapshot.collapsedHeaderGroups) ||
    !strings(snapshot.expandedDetails) ||
    !strings(snapshot.expandedGroups) ||
    !strings(snapshot.expandedRows) ||
    !optionalBoolean(snapshot.groupsCollapsed) ||
    !optionalBoolean(snapshot.treeExpanded) ||
    (snapshot.advancedFilter !== undefined && !validGroup(snapshot.advancedFilter)) ||
    (snapshot.search !== undefined && typeof snapshot.search !== 'string') ||
    (snapshot.page !== undefined && !Number.isFinite(snapshot.page)) ||
    (snapshot.pageSize !== undefined && !Number.isFinite(snapshot.pageSize)) ||
    (snapshot.selectionScope !== undefined && !['rows', 'page', 'all'].includes(snapshot.selectionScope))
  ) {
    throw new TypeError('Invalid table view state')
  }
  // Auto-generated columns may not exist yet, for example when a view is applied before its rows arrive.
  if (!columns.length) return snapshot
  const ids = new Set(columns.map(columnKey))
  const fields = new Set(columns.map((column) => column.field))
  const oldIds = new Set(snapshot.columns.map((column) => column.id))
  // A filter can intentionally target a raw field which has no displayed column; retain such application filters.
  const known = (field: string) => ids.has(field) || fields.has(field) || !oldIds.has(field)
  snapshot.columns = snapshot.columns.filter((column) => ids.has(column.id))
  snapshot.sort = snapshot.sort.filter((sort) => (sort.columnId === undefined ? known(sort.field) : ids.has(sort.columnId)))
  snapshot.filters = Object.fromEntries(Object.entries(snapshot.filters).filter(([id]) => known(id)))
  if (snapshot.advancedFilter) snapshot.advancedFilter = pruneGroup(snapshot.advancedFilter, known)
  if (snapshot.searchColumns) snapshot.searchColumns = snapshot.searchColumns.filter(known)
  return snapshot
}
