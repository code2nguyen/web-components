import { and, count, eq, inArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, schema } from '../db/client.ts'
import { ORDER_STATUSES, type OrderStatus } from '../db/schema.ts'
import { HttpError } from './http.ts'
import { findField, toOrderBy, toWhere, type QueryFields, type parseExportQuery, type parseRowsQuery, type parseValuesQuery } from './table-query.ts'

const { orders } = schema

/** What a table may sort, filter and search. A column that is not here cannot be asked about, even by name. */
export const ORDER_FIELDS: QueryFields = {
  number: { column: orders.number, type: 'text' },
  customer: { column: orders.customer, type: 'text' },
  email: { column: orders.email, type: 'text' },
  city: { column: orders.city, type: 'text' },
  status: { column: orders.status, type: 'text' },
  amount: { column: orders.amount, type: 'number' },
  placedOn: { column: orders.placedOn, type: 'date' },
}

const row = {
  id: orders.id,
  number: orders.number,
  customer: orders.customer,
  email: orders.email,
  city: orders.city,
  status: orders.status,
  amount: orders.amount,
  placedOn: orders.placedOn,
}
const record = { ...row, note: orders.note, version: orders.version, updatedAt: orders.updatedAt }

// Every function takes the tenant first, and `ofTenant` is in every condition: a query without it reads other people's data.
const ofTenant = (organizationId: string) => eq(orders.organizationId, organizationId)

export async function listOrders(organizationId: string, query: ReturnType<typeof parseRowsQuery>) {
  const where = and(ofTenant(organizationId), toWhere(ORDER_FIELDS, query))
  const [rows, [{ total }]] = await Promise.all([
    db
      .select(row)
      .from(orders)
      .where(where)
      .orderBy(...toOrderBy(ORDER_FIELDS, query, orders.id))
      .limit(query.count)
      .offset(query.start),
    db.select({ total: count() }).from(orders).where(where),
  ])
  return { rows, total }
}

export interface OrderSummary {
  /** The last 30 days, today included, and the 30 before them. Cancelled orders and drafts bring no revenue. */
  revenue: { current: number; previous: number; daily: number[] }
  placed: { current: number; previous: number }
  statuses: Record<OrderStatus, number>
  /** What the paid orders that were not shipped are worth. */
  toShip: number
}

export async function summarizeOrders(organizationId: string): Promise<OrderSummary> {
  const earned = sql`${orders.status} in ('paid', 'shipped')`
  const [days, statuses] = await Promise.all([
    db
      .select({
        age: sql<number>`current_date - ${orders.placedOn}`,
        placed: count(),
        revenue: sql<number>`coalesce(sum(${orders.amount}) filter (where ${earned}), 0)::float8`,
      })
      .from(orders)
      .where(and(ofTenant(organizationId), sql`${orders.placedOn} > current_date - 60`, sql`${orders.placedOn} <= current_date`))
      .groupBy(orders.placedOn),
    db
      .select({ status: orders.status, orders: count(), amount: sql<number>`sum(${orders.amount})::float8` })
      .from(orders)
      .where(ofTenant(organizationId))
      .groupBy(orders.status),
  ])
  const summary: OrderSummary = {
    revenue: { current: 0, previous: 0, daily: Array<number>(30).fill(0) },
    placed: { current: 0, previous: 0 },
    statuses: { draft: 0, paid: 0, shipped: 0, cancelled: 0 },
    toShip: 0,
  }
  for (const { age, placed, revenue } of days) {
    const period = age < 30 ? 'current' : 'previous'
    summary.placed[period] += placed
    summary.revenue[period] += revenue
    if (age < 30) summary.revenue.daily[29 - age] = revenue
  }
  for (const entry of statuses) {
    summary.statuses[entry.status] = entry.orders
    if (entry.status === 'paid') summary.toShip = entry.amount
  }
  return summary
}

/** The values of a column with their counts: the most frequent, plus those already picked, which must stay listed. */
export async function listOrderValues(organizationId: string, query: ReturnType<typeof parseValuesQuery>) {
  const { column } = findField(ORDER_FIELDS, query.field)
  const value = sql<string>`coalesce(${column}::text, '')`
  const search = query.valueSearch?.trim() && sql`strpos(lower(${value}), lower(${query.valueSearch.trim()})) > 0`
  const wanted = query.selected.length ? inArray(value, query.selected) : undefined
  const values = await db
    .select({ value, count: count() })
    .from(orders)
    .where(and(ofTenant(organizationId), toWhere(ORDER_FIELDS, query), search ? or(search, wanted) : undefined))
    .groupBy(value)
    .orderBy(...(wanted ? [sql`(${wanted}) desc`] : []), sql`count(*) desc`, value)
    .limit(200)
  return { values }
}

export async function exportOrders(organizationId: string, query: ReturnType<typeof parseExportQuery>) {
  const ids = query.selectedKeys.map(Number).filter((id) => Number.isInteger(id) && id > 0 && id < 2 ** 31)
  // "Selected" with every row of the filter picked is the filter itself: the browser only knows the keys it loaded.
  const picked = query.scope === 'selected' && query.selectionScope !== 'all' ? inArray(orders.id, ids) : undefined
  const rows = await db
    .select(row)
    .from(orders)
    .where(and(ofTenant(organizationId), picked ?? toWhere(ORDER_FIELDS, query)))
    .orderBy(...toOrderBy(ORDER_FIELDS, query, orders.id))
    .limit(200_000)
  return { rows }
}

export async function findOrder(organizationId: string, id: number) {
  if (!Number.isInteger(id) || id < 1 || id >= 2 ** 31) return undefined
  const [found] = await db
    .select(record)
    .from(orders)
    .where(and(ofTenant(organizationId), eq(orders.id, id)))
    .limit(1)
  return found
}
type OrderRecord = NonNullable<Awaited<ReturnType<typeof findOrder>>>
/** An order as the browser has it: JSON holds no dates. */
export type Order = Omit<OrderRecord, 'updatedAt'> & { updatedAt: string }

const line = (max: number) => z.string().trim().min(1, 'Required').max(max, `At most ${max} characters`)
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .nullish()
    .transform((value) => value || null)
const isDay = (value: string) => {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value
}
const editable = z.object({
  customer: line(120),
  email: z.string().trim().max(254).pipe(z.email('Enter an email address')),
  city: optional(80),
  status: z.enum(ORDER_STATUSES, 'Choose a status'),
  amount: z.preprocess(
    // `Number('')` is 0: an amount that is missing would be saved as free.
    (value) => (typeof value === 'number' || (typeof value === 'string' && value.trim()) ? value : undefined),
    z.coerce
      .number('Enter an amount')
      .min(0, 'Cannot be negative')
      .max(9_999_999_999, 'Too large')
      // Rounding would save another amount than the one typed; a sum made by Excel, 90.30000000000001, is still 90.30.
      .refine((value) => Math.abs(Number(value.toFixed(2)) - value) < 1e-5, 'At most 2 decimals')
      .transform((value) => Number(value.toFixed(2))),
  ),
  placedOn: z.string().trim().refine(isDay, 'Enter a date'),
  note: optional(2000),
})
const update = editable.extend({ version: z.number().int().positive() })

function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors = new Map<string, string>()
  for (const { path, message } of error.issues) {
    const field = String(path[0] ?? '')
    if (!errors.has(field)) errors.set(field, message)
  }
  return Object.fromEntries(errors)
}

/** Saves an order, unless someone saved it since the caller read it: then a 409 with what it now holds. */
export async function updateOrder(organizationId: string, id: number, input: unknown): Promise<OrderRecord> {
  const parsed = update.safeParse(input)
  if (!parsed.success) throw new HttpError(422, 'Some values are not valid.', { errors: fieldErrors(parsed.error) })
  const { version, ...values } = parsed.data
  const current = await findOrder(organizationId, id)
  if (!current) throw new HttpError(404, 'There is no such order.')
  if (current.status === 'shipped' && values.status === 'draft') {
    throw new HttpError(422, 'Some values are not valid.', { errors: { status: 'A shipped order cannot go back to draft' } })
  }
  // The version is in the condition, not compared before: two saves at once cannot both match it.
  const [saved] = await db
    .update(orders)
    .set({ ...values, version: version + 1, updatedAt: new Date() })
    .where(and(ofTenant(organizationId), eq(orders.id, id), eq(orders.version, version)))
    .returning(record)
  if (!saved) throw new HttpError(409, 'Someone else changed this order.', { current: await findOrder(organizationId, id) })
  return saved
}

export const MAX_IMPORT = 5000
const importRow = editable.omit({ note: true }).extend({ number: line(40) })

/**
 * Saves the records of a file. The page checked them, and this checks them again: a request can come from anywhere.
 * Good records are saved and the others reported, by their position in what was sent.
 */
export async function importOrders(organizationId: string, input: unknown) {
  const list = z.object({ records: z.array(z.unknown()).min(1).max(MAX_IMPORT) }).safeParse(input)
  if (!list.success) throw new HttpError(422, `Send between 1 and ${MAX_IMPORT} records.`)
  const rejected: { row: number; field: string; message: string }[] = []
  const accepted = new Map<string, { row: number; values: z.infer<typeof importRow> }>()
  list.data.records.forEach((entry, row) => {
    const parsed = importRow.safeParse(entry)
    if (!parsed.success) {
      for (const [field, message] of Object.entries(fieldErrors(parsed.error))) rejected.push({ row, field, message })
    } else if (accepted.has(parsed.data.number)) rejected.push({ row, field: 'number', message: 'Twice in the file' })
    else accepted.set(parsed.data.number, { row, values: parsed.data })
  })
  if (accepted.size) {
    const saved = await db
      .insert(orders)
      .values([...accepted.values()].map(({ values }) => ({ ...values, organizationId })))
      .onConflictDoNothing({ target: [orders.organizationId, orders.number] })
      .returning({ number: orders.number })
    const numbers = new Set(saved.map(({ number }) => number))
    for (const [number, { row }] of accepted) if (!numbers.has(number)) rejected.push({ row, field: 'number', message: 'Already exists' })
    return { imported: saved.length, rejected: rejected.sort((a, b) => a.row - b.row) }
  }
  return { imported: 0, rejected }
}
