import { filterConditionComplete, type FilterNode, type FilterRule, type FilterValueType } from '@c2n/core/filter-model.js'
import type { RestColumn, RestFilterGroup, RestFilterNode, RestQuery, RestTableQuery } from './rest-types.ts'

const columnId = (column: RestColumn) => ('columnId' in column ? column.columnId : column.id) || column.field

/** The type the table itself compares a condition with, from the condition, its column, then its operator and value. */
function conditionType(column: RestColumn, { operator, value }: Pick<FilterRule, 'operator' | 'value'>): FilterValueType {
  if (column.filterType && column.filterType !== 'auto') return column.filterType
  if (column.options?.length || column.format === 'status' || column.editor === 'select') return 'set'
  if (column.editor === 'checkbox') return 'boolean'
  if (column.format === 'date' || column.format === 'datetime' || column.editor === 'date') return 'date'
  if (column.editor === 'number' || ['number', 'currency', 'percent'].includes(column.format ?? '')) return 'number'
  if (['in', 'not_in', 'has_any', 'has_all', 'has_none'].includes(operator)) return 'text'
  if (['before', 'after', 'last'].includes(operator)) return 'date'
  const operands = Array.isArray(value) ? value : [value]
  const sample = operands.find((operand) => operand != null)
  if (typeof sample === 'number') return 'number'
  if (typeof sample === 'boolean' || operator === 'is_true' || operator === 'is_false') return 'boolean'
  const ordered = ['lt', 'lte', 'gt', 'gte', 'between'].includes(operator)
  return ordered && operands.every((operand) => typeof operand === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(operand)) ? 'date' : 'text'
}

/** Column ids become fields here, once: a server knows fields only. */
export function toQuery(request: RestTableQuery, columns: readonly RestColumn[]): Omit<RestQuery, 'start' | 'count'> {
  const find = (id: string): RestColumn => columns.find((column) => columnId(column) === id) ?? { field: id }
  const rule = (id: string, condition: { operator: string; value?: FilterRule['value']; type?: FilterValueType }): RestFilterNode => {
    const column = find(id)
    const { operator, value } = condition
    return { field: column.field, operator, ...(value === undefined ? {} : { value }), type: condition.type ?? conditionType(column, condition) }
  }
  const advanced = (nodes: readonly FilterNode[]): RestFilterNode[] =>
    nodes.flatMap((node): RestFilterNode[] => {
      if (!('rules' in node)) return filterConditionComplete(node) ? [rule(node.field, node)] : []
      const rules = advanced(node.rules)
      return rules.length ? [{ op: node.op, rules, ...(node.not ? { not: true } : {}) }] : []
    })

  const rules: RestFilterNode[] = []
  for (const [id, filter] of Object.entries(request.filters ?? {})) {
    const { field } = find(id)
    if (filter?.include?.length) {
      const values = filter.include.filter((value) => value !== '')
      const either: RestFilterNode[] = values.length ? [{ field, operator: 'in', value: values, type: 'set' }] : []
      // The table lists a missing value as ''. A database has no such text, so it is its own condition.
      if (values.length < filter.include.length) either.push({ field, operator: 'empty', type: 'set' })
      rules.push(either.length > 1 ? { op: 'or', rules: either } : either[0])
    }
    if (filter?.exclude?.length) {
      const values = filter.exclude.filter((value) => value !== '')
      if (values.length) rules.push({ field, operator: 'not_in', value: values, type: 'set' })
      if (values.length < filter.exclude.length) rules.push({ field, operator: 'not_empty', type: 'set' })
    }
    const conditions = (filter?.conditions ?? []).filter(filterConditionComplete).map((condition) => rule(id, condition))
    if (filter?.op === 'or' && conditions.length > 1) rules.push({ op: 'or', rules: conditions })
    else rules.push(...conditions)
  }
  if (request.advancedFilter?.rules) rules.push(...advanced([request.advancedFilter]))

  const search = request.search?.trim()
  const filter: RestFilterGroup | undefined = rules.length ? { op: 'and', rules } : undefined
  return {
    sort: request.sort.map(({ field, direction, columnId }) => ({ field: field || find(columnId ?? '').field, direction })),
    ...(search ? { search, ...(request.searchColumns ? { searchFields: [...new Set(request.searchColumns.map((id) => find(id).field))] } : {}) } : {}),
    ...(filter ? { filter } : {}),
  }
}
