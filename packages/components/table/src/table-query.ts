import { compileFilterCondition, filterConditionComplete, type FilterValueType } from '@c2n/core/filter-model.js'
import { filterText } from './table-shared.js'
import type { TableColumnConfig, TableColumnFilter, TableFilterCondition, TableRow } from './table-types.js'

/** An unconfigured `filterable` column keeps its original value-list filter. */
export function filterTypeOf(column: TableColumnConfig, fallback: 'auto' | 'set' = 'set'): FilterValueType {
  const type = column.filterType ?? fallback
  if (type !== 'auto') return type
  if (column.options?.length || column.format === 'status' || column.editor === 'select') return 'set'
  if (column.editor === 'checkbox') return 'boolean'
  if (column.format === 'date' || column.format === 'datetime' || column.editor === 'date') return 'date'
  if (column.editor === 'number' || ['number', 'currency', 'percent'].includes(column.format ?? '')) return 'number'
  return 'text'
}

/** Rules from a filter builder carry the operand but may have no type or matching column format. */
export function conditionType(column: TableColumnConfig, condition: TableFilterCondition): FilterValueType {
  if (condition.type) return condition.type
  const inferred = filterTypeOf(column, 'auto')
  if ((column.filterType && column.filterType !== 'auto') || inferred !== 'text') return inferred
  // Choice selections carry IDs, which may themselves be date-like strings or numbers.
  if (['in', 'not_in', 'has_any', 'has_all', 'has_none'].includes(condition.operator)) return 'text'
  const value = Array.isArray(condition.value) ? condition.value.find((entry) => entry != null) : condition.value
  if (['before', 'after', 'last'].includes(condition.operator)) return 'date'
  if (typeof value === 'number') return 'number'
  if (typeof value === 'boolean') return 'boolean'
  // An ordered comparison of calendar days is unambiguous. Equality on an untyped string can instead be a single enum
  // choice, so use the column's date configuration for calendar-day equality.
  const operands = Array.isArray(condition.value) ? condition.value : [condition.value]
  if (
    ['lt', 'lte', 'gt', 'gte', 'between'].includes(condition.operator) &&
    operands.length &&
    operands.every((operand) => typeof operand === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(operand))
  )
    return 'date'
  return 'text'
}

export function activeFilter(filter?: TableColumnFilter): boolean {
  return Boolean(filter?.include?.length || filter?.exclude?.length || filter?.conditions?.some(filterConditionComplete))
}

export function compileColumnCondition(column: TableColumnConfig, condition: TableFilterCondition, read: (row: TableRow) => unknown) {
  const type = conditionType(column, condition)
  const test = compileFilterCondition(condition, type)
  if (!column.filterPredicate) return (row: TableRow) => test(read(row))
  return (row: TableRow) => {
    const value = read(row)
    return column.filterPredicate?.({ row, column, value, condition }) ?? test(value)
  }
}

export function compileColumnFilter(column: TableColumnConfig, filter: TableColumnFilter, read: (row: TableRow) => unknown) {
  const include = filter.include?.length ? new Set(filter.include) : undefined
  const exclude = new Set(filter.exclude ?? [])
  const conditions = (filter.conditions ?? []).filter(filterConditionComplete).map((condition) => compileColumnCondition(column, condition, read))
  if (!include && !exclude.size && conditions.length === 1) return conditions[0]
  return (row: TableRow) => {
    if (include || exclude.size) {
      const text = filterText(read(row))
      if ((include && !include.has(text)) || exclude.has(text)) return false
    }
    return !conditions.length || (filter.op === 'or' ? conditions.some((test) => test(row)) : conditions.every((test) => test(row)))
  }
}
