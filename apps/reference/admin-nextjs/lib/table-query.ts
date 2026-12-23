/**
 * The server's half of `restTableSource` (`@c2n/data/rest.js`): what a table asks, checked and turned into SQL.
 *
 * Anyone can write such a query, so nothing of it is trusted: a field must be in the list the route gives, an operator
 * must be one this file knows, sizes are capped, and every value is a bound parameter. The `type` a condition carries
 * is a hint for servers that do not know their columns; this one does, and only reads `set`: values picked in a list, compared exactly.
 *
 * Results match what `c2-table` does with local rows (`@c2n/core/filter-model.js`): text ignores case, a missing value
 * is not equal to anything, and is kept by "is not".
 */
import { and, asc, desc, not, or, sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { HttpError } from './http.ts'

export type FieldType = 'text' | 'number' | 'date'
export interface QueryField {
  column: PgColumn
  type: FieldType
}
export type QueryFields = Readonly<Record<string, QueryField>>

const MAX_COUNT = 200
const MAX_RULES = 100
const MAX_DEPTH = 5

const field = z.string().min(1).max(64)
const scalar = z.union([z.string().max(200), z.number(), z.boolean(), z.null()])
const rule = z.object({
  field,
  operator: z.string().max(32),
  type: z.string().max(16).optional(),
  value: z
    .union([scalar, z.array(scalar).max(1000), z.object({ amount: z.number().int().positive().max(1000), unit: z.enum(['day', 'week', 'month']) })])
    .optional(),
})
type Rule = z.infer<typeof rule>
interface Group {
  op: 'and' | 'or'
  not?: boolean
  rules: (Rule | Group)[]
}
const group: z.ZodType<Group> = z.lazy(() =>
  z.object({ op: z.enum(['and', 'or']), not: z.boolean().optional(), rules: z.array(z.union([group, rule])).max(MAX_RULES) }),
)

const base = z.object({
  sort: z
    .array(z.object({ field, direction: z.enum(['asc', 'desc']) }))
    .max(8)
    .default([]),
  search: z.string().max(200).optional(),
  searchFields: z.array(field).max(50).optional(),
  filter: group.optional(),
})
const rowsQuery = base.extend({ start: z.coerce.number().int().min(0).max(10_000_000), count: z.coerce.number().int().min(1).max(MAX_COUNT) })
const valuesQuery = base.extend({ field, valueSearch: z.string().max(200).optional(), selected: z.array(z.string().max(200)).max(1000).default([]) })
const exportQuery = base.extend({
  scope: z.enum(['filtered', 'selected', 'page']).default('filtered'),
  selectedKeys: z.array(z.string().max(64)).max(10_000).default([]),
  selectionScope: z.string().max(16).default('rows'),
})
export type TableQuery = z.infer<typeof base>

/** The address of a `GET`, as the same object a `POST` carries. */
function fromAddress(params: URLSearchParams): Record<string, unknown> {
  const query: Record<string, unknown> = Object.fromEntries(params)
  const list = (name: string) => params.get(name)?.split(',').filter(Boolean)
  if (params.has('sort'))
    query.sort = list('sort')?.map((entry) => (entry.startsWith('-') ? { field: entry.slice(1), direction: 'desc' } : { field: entry, direction: 'asc' }))
  if (params.has('searchFields')) query.searchFields = list('searchFields')
  for (const name of ['filter', 'selected']) {
    const text = params.get(name)
    if (text === null) continue
    // Parsing recurses: nesting is stopped here, before it can exhaust the stack.
    if (text.length > 20_000) throw new HttpError(400, 'The query is too long.')
    try {
      query[name] = JSON.parse(text)
    } catch {
      throw new HttpError(400, `"${name}" is not JSON.`)
    }
  }
  return query
}

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  assertDepth(input)
  const result = schema.safeParse(input)
  if (!result.success) throw new HttpError(400, 'The query is not valid.')
  return result.data
}

function assertDepth(input: unknown) {
  const filter = (input as { filter?: unknown } | null)?.filter
  const walk = (node: unknown, depth: number): number => {
    if (depth > MAX_DEPTH) throw new HttpError(400, 'The filter is nested too deeply.')
    const rules = (node as { rules?: unknown } | null)?.rules
    return Array.isArray(rules) ? rules.reduce((total: number, entry) => total + walk(entry, depth + 1), 0) : 1
  }
  if (walk(filter, 0) > MAX_RULES) throw new HttpError(400, 'The filter has too many conditions.')
}

export const parseRowsQuery = (params: URLSearchParams) => parse(rowsQuery, fromAddress(params))
export const parseValuesQuery = (params: URLSearchParams) => parse(valuesQuery, fromAddress(params))
export const parseExportQuery = (body: unknown) => parse(exportQuery, body)

export function findField(fields: QueryFields, name: string): QueryField {
  // `hasOwn`: "constructor" is a property of every object, and no field.
  if (!Object.hasOwn(fields, name)) throw new HttpError(400, `There is no field "${name.slice(0, 64)}".`)
  return fields[name]
}

/** `%`, `_` and `\` mean themselves in what a user types. */
const pattern = (value: unknown) => String(value ?? '').replace(/[\\%_]/g, '\\$&')
const asText = ({ column }: QueryField) => sql`${column}::text`

/** A value as the column's type, or a 400: Postgres would answer "invalid input syntax" with a 500. */
function operand({ type }: QueryField, value: unknown): SQL {
  if (type === 'number') {
    const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
    if (!Number.isFinite(number)) throw new HttpError(400, 'A number was expected in the filter.')
    return sql`${String(number)}::numeric`
  }
  if (type === 'date') {
    const day = typeof value === 'string' ? value.slice(0, 10) : ''
    const time = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day) : NaN
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) throw new HttpError(400, 'A date was expected in the filter.')
    return sql`${day}::date`
  }
  return sql`lower(${String(value ?? '')})`
}

function condition(fields: QueryFields, { field: name, operator, value, type: hint }: Rule): SQL {
  const target = findField(fields, name)
  const { column, type } = target
  const left = type === 'text' ? sql`lower(${column})` : sql`${column}`
  const text = asText(target)
  const list = () => (Array.isArray(value) ? value : [value])
  switch (operator) {
    case 'empty':
      return type === 'text' ? sql`coalesce(${column}, '') = ''` : sql`${column} is null`
    case 'not_empty':
      return type === 'text' ? sql`coalesce(${column}, '') <> ''` : sql`${column} is not null`
    case 'eq':
      return sql`${left} = ${operand(target, value)}`
    case 'neq':
      return sql`${left} is distinct from ${operand(target, value)}`
    case 'lt':
    case 'before':
      return sql`${left} < ${operand(target, value)}`
    case 'lte':
      return sql`${left} <= ${operand(target, value)}`
    case 'gt':
    case 'after':
      return sql`${left} > ${operand(target, value)}`
    case 'gte':
      return sql`${left} >= ${operand(target, value)}`
    case 'between': {
      const [from, to] = list()
      return sql`${left} between ${operand(target, from)} and ${operand(target, to)}`
    }
    case 'in':
    case 'not_in': {
      const values = list()
      if (!values.length) throw new HttpError(400, 'The filter has an empty list.')
      const exact = type === 'text' && hint === 'set'
      const match = sql`${exact ? text : left} in (${sql.join(
        values.map((entry) => (exact ? sql`${String(entry ?? '')}` : operand(target, entry))),
        sql`, `,
      )})`
      return operator === 'in' ? match : sql`(${column} is null or not ${match})`
    }
    case 'contains':
      return sql`${text} ilike ${`%${pattern(value)}%`}`
    case 'not_contains':
      return sql`coalesce(${text}, '') not ilike ${`%${pattern(value)}%`}`
    case 'starts_with':
      return sql`${text} ilike ${`${pattern(value)}%`}`
    case 'ends_with':
      return sql`${text} ilike ${`%${pattern(value)}`}`
    case 'last': {
      if (type !== 'date' || !value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'A period was expected in the filter.')
      const today = sql`(now() at time zone 'utc')::date`
      const { amount, unit } = value
      const start =
        unit === 'month' ? sql`(${today} - make_interval(months => ${amount}::int))::date` : sql`${today} - ${amount * (unit === 'week' ? 7 : 1) - 1}::int`
      return sql`${column} between ${start} and ${today}`
    }
    default:
      throw new HttpError(400, `The operator "${operator}" is not supported.`)
  }
}

function tree(fields: QueryFields, node: Rule | Group): SQL | undefined {
  if (!('rules' in node)) return condition(fields, node)
  const parts = node.rules.map((entry) => tree(fields, entry))
  const joined = node.op === 'or' ? or(...parts) : and(...parts)
  // A comparison with a missing value is neither true nor false in SQL: without `coalesce`, NOT would lose the row.
  return joined && node.not ? not(sql`coalesce((${joined}), false)`) : joined
}

/** The conditions of a query. `and()` them with the tenant's: this function knows nothing of who asks. */
export function toWhere(fields: QueryFields, query: TableQuery): SQL | undefined {
  const words = query.search?.trim().split(/\s+/).filter(Boolean).slice(0, 10) ?? []
  const searched = (query.searchFields?.length ? query.searchFields : Object.keys(fields)).map((name) => asText(findField(fields, name)))
  // Every word, in any of the fields.
  const search = words.map((word) => or(...searched.map((text) => sql`${text} ilike ${`%${pattern(word)}%`}`)))
  return and(query.filter && tree(fields, query.filter), ...search)
}

/** `tie` makes the order total: without it, rows with equal values may repeat on two pages, or be on none. */
export function toOrderBy(fields: QueryFields, query: TableQuery, tie: PgColumn): SQL[] {
  const order = (direction: string | undefined) => (direction === 'desc' ? desc : asc)
  return [...query.sort.map(({ field, direction }) => order(direction)(findField(fields, field).column)), order(query.sort.at(-1)?.direction)(tie)]
}
