import './setup.ts'
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { compileFilterCondition, compileFilterGroup, type FilterGroup } from '@c2n/core/filter-model.js'
import { restTableSource, type RestFilterRule } from '@c2n/data/rest.js'
import { db, pool, schema } from '../../db/client.ts'
import { listOrders, listOrderValues, ORDER_FIELDS, summarizeOrders } from '../../lib/orders.ts'
import { parseRowsQuery, parseValuesQuery } from '../../lib/table-query.ts'

after(() => pool.end())

const NORTH = 'org-north'
type Row = Record<string, unknown> & { id: number }
// A few names a pattern or a script would trip on.
await db.insert(schema.orders).values(
  ['100%_real', 'back\\slash', "'; drop table orders; --", 'ÉCLAIR'].map((customer, i) => ({
    organizationId: NORTH,
    number: `X-${i}`,
    customer,
    email: `x${i}@example.com`,
    status: 'paid' as const,
    amount: 84 + i / 10,
    placedOn: new Date(Date.now() - i * 5 * 86_400_000).toISOString().slice(0, 10),
  })),
)
const all: Row[] = (await db.select().from(schema.orders).orderBy(schema.orders.id)).filter(({ organizationId }) => organizationId === NORTH)
const table = {
  columns: [
    { field: 'number' },
    { field: 'customer' },
    { field: 'email' },
    { field: 'city' },
    { field: 'status', options: ['paid'] },
    { field: 'amount', format: 'currency' },
    { field: 'placedOn', format: 'date' },
  ],
}

/** The ids the server answers for a request of the table, through the connector and the route's own parser. */
async function ask(
  request: Partial<Parameters<ReturnType<typeof restTableSource>['getRows']>[0]>,
): Promise<{ ids: number[]; filter?: FilterGroup; total: number }> {
  let filter: FilterGroup | undefined
  const source = restTableSource({
    url: '/orders',
    columns: table.columns,
    fetch: async (url) => {
      const query = parseRowsQuery(new URL(url, 'http://x').searchParams)
      filter = query.filter as FilterGroup | undefined
      return Response.json(await listOrders(NORTH, query))
    },
  })
  const ids: number[] = []
  let total = 0
  for (let start = 0; start === 0 || start < Math.min(total, 4000); start += 200) {
    const result = await source.getRows({ start, count: 200, sort: [], filters: {}, signal: new AbortController().signal, ...request })
    total = result.total!
    ids.push(...result.rows.map(({ id }) => id as number))
  }
  return { ids, filter, total }
}

test('the server keeps the rows the table itself would keep, for every operator', async () => {
  const day = all[5].placedOn as string
  const filters: Parameters<typeof ask>[0]['filters'][] = [
    { customer: { conditions: [{ operator: 'eq', value: 'GRACE hopper' }] } },
    { customer: { conditions: [{ operator: 'neq', value: 'Grace Hopper' }] } },
    { city: { conditions: [{ operator: 'neq', value: 'Paris' }] } },
    { city: { conditions: [{ operator: 'contains', value: 'A' }] } },
    { city: { conditions: [{ operator: 'not_contains', value: 'a' }] } },
    { city: { conditions: [{ operator: 'starts_with', value: 'z' }] } },
    { city: { conditions: [{ operator: 'ends_with', value: 'N' }] } },
    { city: { conditions: [{ operator: 'empty' }] } },
    { city: { conditions: [{ operator: 'not_empty' }] } },
    { city: { conditions: [{ operator: 'in', value: ['paris', 'LYON'] }] } },
    { city: { conditions: [{ operator: 'not_in', value: ['paris', 'LYON'] }] } },
    { city: { include: ['Paris', ''] } },
    { city: { include: [''] } },
    { city: { exclude: ['Paris'] } },
    { city: { exclude: ['Paris', ''] } },
    { status: { include: ['draft'] }, amount: { conditions: [{ operator: 'gt', value: 100 }] } },
    { amount: { conditions: [{ operator: 'eq', value: 84 }] } },
    { amount: { conditions: [{ operator: 'neq', value: 84 }] } },
    { amount: { conditions: [{ operator: 'lt', value: 20 }] } },
    { amount: { conditions: [{ operator: 'lte', value: 84.1 }] } },
    { amount: { conditions: [{ operator: 'gte', value: '400' }] } },
    { amount: { conditions: [{ operator: 'between', value: [50, 84.1] }] } },
    { amount: { conditions: [{ operator: 'empty' }] } },
    {
      amount: {
        op: 'or',
        conditions: [
          { operator: 'lt', value: 20 },
          { operator: 'gt', value: 480 },
        ],
      },
    },
    { placedOn: { conditions: [{ operator: 'eq', value: day }] } },
    { placedOn: { conditions: [{ operator: 'before', value: day }] } },
    { placedOn: { conditions: [{ operator: 'after', value: day }] } },
    { placedOn: { conditions: [{ operator: 'between', value: ['2026-01-01', '2026-02-28'] }] } },
    { placedOn: { conditions: [{ operator: 'last', value: { amount: 11, unit: 'day' } }] } },
    { placedOn: { conditions: [{ operator: 'last', value: { amount: 3, unit: 'week' } }] } },
    { placedOn: { conditions: [{ operator: 'last', value: { amount: 1, unit: 'month' } }] } },
    { customer: { conditions: [{ operator: 'contains', value: '%_' }] } },
    { customer: { conditions: [{ operator: 'contains', value: '\\' }] } },
    { customer: { conditions: [{ operator: 'contains', value: "'; drop table" }] } },
    { customer: { include: ['100%_real'] } },
  ]
  let matched = 0
  await Promise.all(
    filters.map(async (entry) => {
      const { ids, filter } = await ask({ filters: entry })
      const keeps = compileFilterGroup<Row>(filter!, (rule) => {
        const test = compileFilterCondition(rule, (rule as RestFilterRule).type)
        return (row) => test(row[rule.field])
      })!
      const expected = all.filter(keeps).map(({ id }) => id)
      matched += Number(expected.length > 0)
      assert.deepEqual(ids, expected, JSON.stringify(entry))
    }),
  )
  // Two empty results always agree: all but "an amount is missing" must have found something.
  assert.equal(matched, filters.length - 1)
})

test('groups nest, and NOT keeps rows whose value is missing', async () => {
  const advancedFilter: FilterGroup = {
    op: 'or',
    rules: [
      { op: 'and', not: true, rules: [{ field: 'city', operator: 'contains', value: 'a' }] },
      {
        op: 'and',
        rules: [
          { field: 'status', operator: 'eq', value: 'draft' },
          { field: 'city', operator: 'eq', value: 'Paris' },
        ],
      },
    ],
  }
  const { ids } = await ask({ advancedFilter })
  const expected = all.filter(
    ({ city, status }) =>
      !String(city ?? '')
        .toLowerCase()
        .includes('a') ||
      (status === 'draft' && city === 'Paris'),
  )
  assert.deepEqual(
    ids,
    expected.map(({ id }) => id),
  )
  assert.ok(expected.some(({ city }) => city === null))
})

test('each word of a search is found in any of the fields', async () => {
  const { ids } = await ask({ search: 'hopper  PARIS', searchColumns: ['customer', 'city'] })
  const expected = all.filter(({ customer, city }) => /hopper/i.test(String(customer)) && city === 'Paris')
  assert.ok(expected.length)
  assert.deepEqual(
    ids,
    expected.map(({ id }) => id),
  )
})

test('pages of a sort with equal values hold each row once', async () => {
  const { ids, total } = await ask({ sort: [{ field: 'status', direction: 'desc' }] })
  assert.equal(total, all.length)
  assert.equal(new Set(ids).size, all.length)
})

test('the values of a column are counted under the other filters, those picked first', async () => {
  const params = new URLSearchParams({
    field: 'city',
    valueSearch: 'par',
    selected: '["Oslo"]',
    filter: JSON.stringify({ op: 'and', rules: [{ field: 'status', operator: 'eq', value: 'paid' }] }),
  })
  const { values } = await listOrderValues(NORTH, parseValuesQuery(params))
  const paid = (city: string) => all.filter((row) => row.status === 'paid' && row.city === city).length
  assert.deepEqual(values, [
    { value: 'Oslo', count: paid('Oslo') },
    { value: 'Paris', count: paid('Paris') },
  ])
})

test('the figures count the last 30 days, the 30 before, and one organization', async () => {
  const summary = await summarizeOrders(NORTH)
  const age = (row: Row) => Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(row.placedOn as string)) / 86_400_000)
  const recent = all.filter((row) => age(row) < 30)
  const earned = recent.filter(({ status }) => status === 'paid' || status === 'shipped').reduce((sum, { amount }) => sum + (amount as number), 0)
  assert.equal(summary.placed.current, recent.length)
  assert.ok(Math.abs(summary.revenue.current - earned) < 0.01)
  assert.ok(Math.abs(summary.revenue.daily.reduce((sum, day) => sum + day, 0) - earned) < 0.01)
  assert.equal(summary.placed.previous, all.filter((row) => age(row) >= 30 && age(row) < 60).length)
  assert.equal(
    Object.values(summary.statuses).reduce((sum, count) => sum + count, 0),
    all.length,
  )
})

test('a query the table would not send is refused, not run', () => {
  const parse = (query: Record<string, unknown>) =>
    parseRowsQuery(
      new URLSearchParams(
        Object.entries({ start: 0, count: 50, ...query }).map(([name, value]) => [name, typeof value === 'object' ? JSON.stringify(value) : String(value)]),
      ),
    )
  const nested = (depth: number): object => (depth ? { op: 'and', rules: [nested(depth - 1)] } : { field: 'city', operator: 'empty' })
  for (const query of [
    { count: 201 },
    { count: 0 },
    { start: -1 },
    { start: 'x' },
    { filter: '{' },
    { filter: nested(9) },
    { filter: { op: 'xor', rules: [] } },
    { filter: { op: 'and', rules: Array(101).fill({ field: 'city', operator: 'empty' }) } },
  ]) {
    assert.throws(() => parse(query), { name: 'HttpError', status: 400 }, JSON.stringify(query).slice(0, 80))
  }
})

test('a field, operator or value the server does not know is a 400', async () => {
  const run = (query: object) => listOrders(NORTH, { start: 0, count: 10, sort: [], ...query } as ReturnType<typeof parseRowsQuery>)
  const rule = (field: string, operator: string, value?: unknown) => ({ filter: { op: 'and', rules: [{ field, operator, value }] } })
  for (const query of [
    rule('organizationId', 'eq', 'org-south'),
    rule('constructor', 'empty'),
    rule('note', 'empty'),
    rule('city', 'matches', 'x'),
    rule('amount', 'gt', 'abc'),
    rule('placedOn', 'eq', '2026-02-31'),
    rule('placedOn', 'last', 'x'),
    { sort: [{ field: 'id; drop table orders', direction: 'asc' }] },
    { search: 'x', searchFields: ['password'] },
  ])
    await assert.rejects(run(query), { name: 'HttpError', status: 400 }, JSON.stringify(query))
  assert.equal(Object.hasOwn(ORDER_FIELDS, 'note'), false)
})
