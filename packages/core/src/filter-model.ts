/** Serializable condition tree shared by filter editors and collection views. */
export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'in'
  | 'not_in'
  | 'has_any'
  | 'has_all'
  | 'has_none'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'lt'
  | 'lte'
  | 'gt'
  | 'gte'
  | 'between'
  | 'before'
  | 'after'
  | 'last'
  | 'empty'
  | 'not_empty'
  | 'is_true'
  | 'is_false'

export interface FilterRelativeDate {
  amount: number
  unit: 'day' | 'week' | 'month'
}

export type FilterValue = string | number | boolean | null | FilterValue[] | { [key: string]: FilterValue }

export interface FilterRule {
  field: string
  operator: string
  value?: FilterValue
}

export interface FilterGroup {
  op: 'and' | 'or'
  rules: FilterNode[]
  not?: boolean
}

export type FilterNode = FilterRule | FilterGroup
export type FilterValueType = 'text' | 'number' | 'date' | 'boolean' | 'set'

const empty = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
const text = (value: unknown) => String(value ?? '').toLocaleLowerCase()
const number = (value: unknown) => (typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN)

/** Dates compare by calendar day. ISO date/time strings retain their date component; Date objects use their UTC day. */
function day(value: unknown): number {
  const iso = value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString() : typeof value === 'string' ? value : ''
  if (!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(iso)) return NaN
  const date = Date.parse(iso.slice(0, 10))
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === iso.slice(0, 10) ? date : NaN
}

export function filterConditionComplete(rule: Pick<FilterRule, 'operator' | 'value'>): boolean {
  switch (rule.operator) {
    case 'between':
      return Array.isArray(rule.value) && rule.value.length === 2 && rule.value.every((value) => !empty(value))
    case 'last': {
      const value = rule.value as Partial<FilterRelativeDate> | undefined
      return !!value && Number.isInteger(value.amount) && (value.amount ?? 0) > 0 && ['day', 'week', 'month'].includes(value.unit ?? '')
    }
    case 'eq':
    case 'neq':
    case 'in':
    case 'not_in':
    case 'has_any':
    case 'has_all':
    case 'has_none':
    case 'contains':
    case 'not_contains':
    case 'starts_with':
    case 'ends_with':
    case 'lt':
    case 'lte':
    case 'gt':
    case 'gte':
    case 'before':
    case 'after':
      return !empty(rule.value)
    default:
      // Built-in valueless and application-defined operators may intentionally omit a value.
      return true
  }
}

/** Compiles a rule into a value predicate. Applications can provide other operators through their own evaluator. */
export function compileFilterCondition(rule: Pick<FilterRule, 'operator' | 'value'>, type: FilterValueType, now = new Date()): (value: unknown) => boolean {
  const { operator, value } = rule
  if (!filterConditionComplete(rule)) return () => true
  const normalized: (item: unknown) => string | number =
    type === 'number' ? number : type === 'date' ? day : type === 'text' ? text : (item: unknown) => String(item ?? '')
  const compareTo = (target: unknown) => {
    const b = normalized(target)
    return (actual: unknown): number => {
      const a = normalized(actual)
      if (typeof a === 'number' && typeof b === 'number') return Number.isFinite(a) && Number.isFinite(b) ? a - b : NaN
      return a === b ? 0 : a < b ? -1 : 1
    }
  }
  switch (operator) {
    case 'empty':
      return empty
    case 'not_empty':
      return (actual) => !empty(actual)
    case 'is_true':
      return (actual) => actual === true
    case 'is_false':
      return (actual) => actual === false
    case 'eq':
    case 'neq': {
      const compare = compareTo(value)
      return (actual) => (!empty(actual) && compare(actual) === 0) === (operator === 'eq')
    }
    case 'contains':
    case 'not_contains': {
      const target = text(value)
      return (actual) => text(actual).includes(target) === (operator === 'contains')
    }
    case 'starts_with': {
      const target = text(value)
      return (actual) => text(actual).startsWith(target)
    }
    case 'ends_with': {
      const target = text(value)
      return (actual) => text(actual).endsWith(target)
    }
    case 'lt':
    case 'before': {
      const compare = compareTo(value)
      return (actual) => !empty(actual) && compare(actual) < 0
    }
    case 'lte': {
      const compare = compareTo(value)
      return (actual) => !empty(actual) && compare(actual) <= 0
    }
    case 'gt':
    case 'after': {
      const compare = compareTo(value)
      return (actual) => !empty(actual) && compare(actual) > 0
    }
    case 'gte': {
      const compare = compareTo(value)
      return (actual) => !empty(actual) && compare(actual) >= 0
    }
    case 'between': {
      const [from, to] = value as FilterValue[]
      const lower = compareTo(from)
      const upper = compareTo(to)
      return (actual) => !empty(actual) && lower(actual) >= 0 && upper(actual) <= 0
    }
    case 'in':
    case 'not_in': {
      const values = new Set((Array.isArray(value) ? value : [value]).map(normalized).filter((value) => !Number.isNaN(value)))
      return (actual) => values.has(normalized(actual)) === (operator === 'in')
    }
    case 'has_any':
    case 'has_all':
    case 'has_none': {
      const values = (Array.isArray(value) ? value : [value]).map(normalized)
      return (actual) => {
        const present = new Set((Array.isArray(actual) ? actual : []).map(normalized))
        return operator === 'has_all' ? values.every((item) => present.has(item)) : values.some((item) => present.has(item)) === (operator === 'has_any')
      }
    }
    case 'last': {
      const { amount, unit } = value as unknown as FilterRelativeDate
      const end = day(now)
      const start = new Date(end)
      if (unit === 'month') {
        const date = start.getUTCDate()
        start.setUTCDate(1)
        start.setUTCMonth(start.getUTCMonth() - amount)
        const last = new Date(start)
        last.setUTCMonth(last.getUTCMonth() + 1, 0)
        start.setUTCDate(Math.min(date, last.getUTCDate()))
      } else start.setUTCDate(start.getUTCDate() - amount * (unit === 'week' ? 7 : 1) + 1)
      return (actual) => day(actual) >= start.getTime() && day(actual) <= end
    }
    default:
      return () => false
  }
}

/** Compiles nested AND/OR/NOT trees once per query, so a row can be tested without interpreting the tree again. */
export function compileFilterGroup<T>(
  group: FilterGroup,
  compile: (rule: FilterRule) => ((item: T) => boolean) | undefined,
): ((item: T) => boolean) | undefined {
  if (!Array.isArray(group?.rules)) return undefined
  const tests = group.rules.flatMap((node) => {
    if (!node || typeof node !== 'object') return []
    const test = 'rules' in node ? compileFilterGroup(node, compile) : compile(node)
    return test ? [test] : []
  })
  if (!tests.length) return undefined
  return (item) => (group.op === 'or' ? tests.some((test) => test(item)) : tests.every((test) => test(item))) !== Boolean(group.not)
}
