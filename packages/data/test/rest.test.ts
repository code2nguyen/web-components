import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileFilterCondition, compileFilterGroup, type FilterOperator, type FilterRule } from '@c2n/core/filter-model.js'
import {
  DataSourceError,
  restListSource,
  restTableSource,
  toFormErrors,
  type RestFilterRule,
  type RestTableQuery,
  type RestTableSourceOptions,
} from '../src/rest.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const signal = () => new AbortController().signal

/** A source whose requests are kept, answered with `answer`. */
function source(options: Partial<RestTableSourceOptions> = {}, answer: () => Response | Promise<Response> = () => json({ rows: [], total: 0 })) {
  const calls: { url: URL; init: RequestInit; body: Record<string, unknown> | undefined }[] = []
  const table = restTableSource({
    url: '/api/orders',
    fetch: async (url, init) => {
      calls.push({ url: new URL(url, 'http://app.test'), init, body: init.body ? JSON.parse(String(init.body)) : undefined })
      return answer()
    },
    ...options,
  })
  return { table, calls }
}
const request = (extra: Partial<Parameters<ReturnType<typeof restTableSource>['getRows']>[0]> = {}) => ({
  start: 0,
  count: 50,
  sort: [],
  filters: {},
  signal: signal(),
  ...extra,
})
const filterOf = async (extra: Parameters<typeof request>[0], options: Partial<RestTableSourceOptions> = {}) => {
  const { table, calls } = source({ method: 'POST', ...options })
  await table.getRows(request(extra))
  return calls[0].body?.filter as { op: 'and' | 'or'; rules: RestFilterRule[] } | undefined
}

test('a block of rows is a GET whose address holds only what is asked', async () => {
  const { table, calls } = source({ url: '/api/orders?tenant=7' }, () => json({ rows: [{ id: 1 }], total: 90 }))
  assert.deepEqual(await table.getRows(request({ start: 50 })), { rows: [{ id: 1 }], total: 90 })
  assert.equal(calls[0].url.pathname + calls[0].url.search, '/api/orders?tenant=7&start=50&count=50')
  assert.equal(calls[0].init.method, 'GET')
})

test('sort, search and filters are written with fields, not column ids', async () => {
  const columns = [
    { id: 'when', field: 'created_at', format: 'date' },
    { columnId: 'who', id: 'html-id', field: 'customer.name' },
  ]
  const { table, calls } = source({ columns })
  await table.getRows(
    request({
      sort: [
        { field: 'created_at', columnId: 'when', direction: 'desc' },
        { field: 'customer.name', direction: 'asc' },
      ],
      search: ' ada ',
      searchColumns: ['who', 'total'],
      filters: { when: { conditions: [{ operator: 'gte', value: '2026-01-01' }] } },
    }),
  )
  const query = calls[0].url.searchParams
  assert.equal(query.get('sort'), '-created_at,customer.name')
  assert.equal(query.get('search'), 'ada')
  assert.equal(query.get('searchFields'), 'customer.name,total')
  assert.deepEqual(JSON.parse(query.get('filter')!), { op: 'and', rules: [{ field: 'created_at', operator: 'gte', value: '2026-01-01', type: 'date' }] })
})

test('columns can be a function, read at each request', async () => {
  let columns = [{ id: 'a', field: 'first' }]
  const options = { columns: () => columns, method: 'POST' as const }
  const { table, calls } = source(options)
  const filters = { a: { include: ['x'] } }
  await table.getRows(request({ filters }))
  columns = [{ id: 'a', field: 'second' }]
  await table.getRows(request({ filters }))
  assert.deepEqual(
    calls.map(({ body }) => (body as { filter: { rules: FilterRule[] } }).filter.rules[0].field),
    ['first', 'second'],
  )
})

test('the values picked in a filter, a missing one included, become conditions that compare text', async () => {
  const filters = { city: { include: ['Paris', ''], exclude: [] }, state: { include: [''] }, status: { exclude: ['void', ''] } }
  assert.deepEqual((await filterOf({ filters }))?.rules, [
    {
      op: 'or',
      rules: [
        { field: 'city', operator: 'in', value: ['Paris'], type: 'set' },
        { field: 'city', operator: 'empty', type: 'set' },
      ],
    },
    { field: 'state', operator: 'empty', type: 'set' },
    { field: 'status', operator: 'not_in', value: ['void'], type: 'set' },
    { field: 'status', operator: 'not_empty', type: 'set' },
  ])
})

test('nested conditions keep their operators, and incomplete ones are left out', async () => {
  const filter = await filterOf({
    filters: { amount: { op: 'or', conditions: [{ operator: 'lt', value: 5 }, { operator: 'gt', value: 50 }, { operator: 'eq' }] } },
    advancedFilter: {
      op: 'or',
      not: true,
      rules: [
        { field: 'status', operator: 'eq', value: 'open' },
        { field: 'status', operator: 'eq', value: '' },
        { op: 'and', rules: [{ field: 'x', operator: 'contains' }] },
      ],
    },
  })
  assert.deepEqual(filter, {
    op: 'and',
    rules: [
      {
        op: 'or',
        rules: [
          { field: 'amount', operator: 'lt', value: 5, type: 'number' },
          { field: 'amount', operator: 'gt', value: 50, type: 'number' },
        ],
      },
      { op: 'or', not: true, rules: [{ field: 'status', operator: 'eq', value: 'open', type: 'text' }] },
    ],
  })
  assert.equal(
    await filterOf({ filters: { a: {}, b: { include: [], conditions: [{ operator: 'eq' }] } }, advancedFilter: { op: 'and', rules: [] } }),
    undefined,
  )
})

test('every operator reaches the server with its value and a type', async () => {
  const cases: Record<FilterOperator, [value: FilterRule['value'], type: string]> = {
    eq: ['a', 'text'],
    neq: [3, 'number'],
    in: [['a', 'b'], 'text'],
    not_in: [['1'], 'text'],
    has_any: [['a'], 'text'],
    has_all: [['a'], 'text'],
    has_none: [['a'], 'text'],
    contains: ['a', 'text'],
    not_contains: ['a', 'text'],
    starts_with: ['a', 'text'],
    ends_with: ['a', 'text'],
    lt: [1, 'number'],
    lte: ['2026-01-02', 'date'],
    gt: [1, 'number'],
    gte: ['b', 'text'],
    between: [['2026-01-02', '2026-02-02'], 'date'],
    before: ['2026-01-02', 'date'],
    after: ['2026-01-02', 'date'],
    last: [{ amount: 2, unit: 'week' }, 'date'],
    empty: [undefined, 'text'],
    not_empty: [undefined, 'text'],
    is_true: [undefined, 'boolean'],
    is_false: [undefined, 'boolean'],
  }
  for (const [operator, [value, type]] of Object.entries(cases)) {
    const condition = value === undefined ? { operator } : { operator, value }
    assert.deepEqual((await filterOf({ filters: { a: { conditions: [condition] } } }))?.rules, [{ field: 'a', ...condition, type }], operator)
  }
})

test('the type of a condition comes from the condition, then its column', async () => {
  const typeFor = async (column: object, type?: 'text') =>
    (await filterOf({ filters: { a: { conditions: [{ operator: 'eq', value: '1', type }] } } }, { columns: [{ field: 'a', ...column }] }))?.rules[0].type
  assert.equal(await typeFor({ filterType: 'number' }), 'number')
  assert.equal(await typeFor({ filterType: 'number' }, 'text'), 'text')
  assert.equal(await typeFor({ filterType: 'auto', format: 'currency' }), 'number')
  assert.equal(await typeFor({ format: 'datetime' }), 'date')
  assert.equal(await typeFor({ options: ['a'] }), 'set')
  assert.equal(await typeFor({ editor: 'checkbox' }), 'boolean')
  assert.equal(await typeFor({}), 'text')
})

test('the tree selects the rows the filters of the table select', async () => {
  const rows = [
    { city: 'Paris', amount: 3 },
    { city: null, amount: 30 },
    { city: 'Rome', amount: 300 },
  ]
  const select = async (filters: RestTableQuery['filters']) => {
    const tree = await filterOf({ filters }, { columns: [{ field: 'city' }, { field: 'amount', format: 'number' }] })
    const matches = compileFilterGroup<(typeof rows)[number]>(tree!, (rule) => {
      const test = compileFilterCondition(rule, (rule as RestFilterRule).type)
      return (row) => test(row[rule.field as 'city'])
    })!
    return rows.filter(matches).map(({ amount }) => amount)
  }
  assert.deepEqual(await select({ city: { include: ['Paris', ''] } }), [3, 30])
  assert.deepEqual(await select({ city: { exclude: ['Paris'] } }), [30, 300])
  assert.deepEqual(await select({ city: { exclude: [''] }, amount: { conditions: [{ operator: 'gt', value: 3 }] } }), [300])
})

test('a query too long for an address, or a field with a comma, asks for a POST', async () => {
  const long = { filters: { a: { include: ['x'.repeat(2100)] } } }
  await assert.rejects(source().table.getRows(request(long)), { name: 'RangeError', message: /method: 'POST'/ })
  await assert.rejects(source().table.getRows(request({ sort: [{ field: 'a,b', direction: 'asc' }] })), { name: 'RangeError', message: /comma/ })
  const { table, calls } = source({ method: 'POST' })
  await table.getRows(request({ ...long, sort: [{ field: 'a,b', direction: 'asc' }] }))
  assert.deepEqual(calls[0].body?.sort, [{ field: 'a,b', direction: 'asc' }])
})

test('serialize and parse replace the format', async () => {
  const { table, calls } = source(
    {
      serialize: ({ start, count }) => ({ url: `/odata?$skip=${start}&$top=${count}`, init: { headers: { 'x-api': '1' } } }),
      parse: (body, response) => ({ rows: (body as { value: Record<string, unknown>[] }).value, total: Number(response.headers.get('x-total')) }),
    },
    () => new Response('{"value":[{"id":1}]}', { headers: { 'x-total': '12' } }),
  )
  assert.deepEqual(await table.getRows(request()), { rows: [{ id: 1 }], total: 12 })
  assert.equal(calls[0].url.search, '?$skip=0&$top=50')
  assert.ok(calls[0].init.signal)
})

test('a failed request says nothing to the user, and everything to the app', async () => {
  const trace = 'Error: at db.query (/srv/secret.js:1)'
  const { table } = source({}, () => new Response(trace, { status: 500 }))
  await assert.rejects(table.getRows(request()), (error) => {
    assert.ok(error instanceof DataSourceError)
    assert.deepEqual([error.message, error.status, error.body], ['', 500, trace])
    return true
  })
  const worded = source({ errorMessage: ({ status }) => (status === 403 ? 'Not allowed' : 'Failed') }, () => json({ code: 'role' }, 403))
  await assert.rejects(worded.table.getRows(request()), { message: 'Not allowed', body: { code: 'role' } })
})

test('no answer, an answer that is not JSON and one without rows are failures too', async () => {
  const cause = new TypeError('Failed to fetch')
  await assert.rejects(source({}, () => Promise.reject(cause)).table.getRows(request()), { name: 'DataSourceError', status: undefined, cause })
  await assert.rejects(source({}, () => new Response('<html>')).table.getRows(request()), { status: 200, body: '<html>' })
  for (const body of [null, [], { rows: 'x' }]) {
    await assert.rejects(source({}, () => json(body)).table.getRows(request()), (error: DataSourceError) => /`rows` array/.test(String(error.cause)))
  }
  const own = new DataSourceError('Signed out', { status: 401 })
  await assert.rejects(source({}, () => Promise.reject(own)).table.getRows(request()), (error) => error === own)
})

test('an aborted request ends with the reason of its signal, whenever it is aborted', async () => {
  const reason = new Error('superseded')
  for (const answer of [
    (controller: AbortController) => {
      controller.abort(reason)
      return Promise.reject(new TypeError('network'))
    },
    (controller: AbortController) => {
      controller.abort(reason)
      return json({}, 500)
    },
  ]) {
    const controller = new AbortController()
    await assert.rejects(source({}, () => answer(controller)).table.getRows(request({ signal: controller.signal })), (error) => error === reason)
  }
})

test('the values of a column are asked for only when there is an address for them', async () => {
  assert.equal('getFilterValues' in source().table, false)
  assert.equal('exportRows' in source().table, false)
  const { table, calls } = source({ filterValuesUrl: '/api/values', columns: [{ id: 'c', field: 'city' }] }, () =>
    json({ values: [{ value: 'Paris', count: 2 }, { value: null, count: 1 }, 7] }),
  )
  const values = await table.getFilterValues!({
    field: 'status',
    search: 'pa',
    filters: { c: { include: ['Paris'] } },
    rowSearch: 'ada',
    selected: ['a,b'],
    signal: signal(),
  })
  assert.deepEqual(values, [{ value: 'Paris', count: 2 }, { value: '', count: 1 }, { value: '7' }])
  const query = Object.fromEntries(calls[0].url.searchParams)
  assert.deepEqual(
    { ...query, filter: JSON.parse(query.filter) },
    {
      field: 'status',
      valueSearch: 'pa',
      selected: '["a,b"]',
      search: 'ada',
      filter: { op: 'and', rules: [{ field: 'city', operator: 'in', value: ['Paris'], type: 'set' }] },
    },
  )
})

test('an export posts the query with the keys selected', async () => {
  const { table, calls } = source({ exportUrl: '/api/export' }, () => json({ rows: [{ id: 1 }] }))
  const rows = await table.exportRows!({
    sort: [{ field: 'id', direction: 'asc' }],
    filters: {},
    scope: 'selected',
    columns: [{ id: 'x', field: 'id', header: 'Id' }],
    selectedKeys: ['1'],
    selectionScope: 'rows',
  })
  assert.deepEqual(rows, [{ id: 1 }])
  assert.equal(calls[0].init.method, 'POST')
  assert.deepEqual(calls[0].body, { sort: [{ field: 'id', direction: 'asc' }], scope: 'selected', fields: ['id'], selectedKeys: ['1'], selectionScope: 'rows' })
})

test('a list reads items or rows', async () => {
  const urls: string[] = []
  const answers = [{ items: [1], total: 9 }, { rows: [2] }]
  const list = restListSource({
    url: '/api/people',
    fetch: async (url) => {
      urls.push(url)
      return json(answers.shift())
    },
  })
  assert.deepEqual(await list.getItems({ start: 0, count: 20, search: ' ', signal: signal() }), { items: [1], total: 9 })
  assert.deepEqual(await list.getItems({ start: 20, count: 20, search: 'a', sort: { field: 'name', direction: 'desc' }, signal: signal() }), { items: [2] })
  assert.deepEqual(urls, ['/api/people?start=0&count=20', '/api/people?start=20&count=20&sort=-name&search=a'])
  await assert.rejects(
    restListSource({ url: '/x', fetch: async () => json({}) }).getItems({ start: 0, count: 1, search: '', signal: signal() }),
    DataSourceError,
  )
})

test('validation answers become the errors of a form', () => {
  const answer = (body: unknown) => new DataSourceError('', { status: 422, body })
  assert.deepEqual(toFormErrors(answer({ errors: { email: 'Taken', name: ['', 'Too short'], age: 3 } })), { email: 'Taken', name: 'Too short' })
  assert.deepEqual(
    toFormErrors({
      errors: [{ field: 'email', message: 'Taken' }, { path: ['items', 0, 'sku'], message: 'Unknown' }, { field: 'email', message: 'Second' }, null],
    }),
    { email: 'Taken', 'items.0.sku': 'Unknown' },
  )
  for (const other of [answer('oops'), answer({ errors: {} }), new Error('x'), undefined]) assert.equal(toFormErrors(other), undefined)
})
