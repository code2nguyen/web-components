import { toQuery } from './rest-query.ts'
import type { RestListSource, RestListSourceOptions, RestQuery, RestRequest, RestSort, RestTableSource, RestTableSourceOptions } from './rest-types.ts'

export type * from './rest-types.ts'

/** Longer addresses are cut or refused by some servers and proxies. */
const MAX_URL_QUERY = 2000

/**
 * A request that failed. `status` and `body` are what the server answered; both are missing when it did not answer,
 * and `cause` then says why. The `message` is what the user may see: empty unless `errorMessage` gives one.
 */
export class DataSourceError extends Error {
  readonly status?: number
  /** The parsed JSON, or the text of an answer that is not JSON. Not for display: it may hold a stack trace. */
  readonly body?: unknown

  constructor(message: string, options: { status?: number; body?: unknown; cause?: unknown } = {}) {
    super(message, 'cause' in options ? { cause: options.cause } : undefined)
    this.name = 'DataSourceError'
    this.status = options.status
    this.body = options.body
  }
}

type Transport = Pick<RestTableSourceOptions, 'fetch' | 'errorMessage'>
type Params = Record<string, unknown>

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

async function send({ url, init }: RestRequest, signal: AbortSignal | undefined, options: Transport): Promise<{ body: unknown; response: Response }> {
  const fail = (details: { status?: number; body?: unknown; cause?: unknown }) => {
    // An aborted request is not a failure: it ends with the reason of its signal, as with `fetch`.
    signal?.throwIfAborted()
    return new DataSourceError(options.errorMessage?.(details) ?? '', details)
  }
  let response: Response
  let text: string
  try {
    response = await (options.fetch ?? ((url, init) => fetch(url, init)))(url, { ...init, signal })
    text = await response.text()
  } catch (cause) {
    // The app's own `fetch` may have said more than we can.
    if (cause instanceof DataSourceError) throw cause
    throw fail({ cause })
  }
  let body: unknown = text
  let invalid: unknown
  try {
    body = JSON.parse(text)
  } catch (cause) {
    invalid = cause
  }
  if (!response.ok) throw fail({ status: response.status, body })
  if (invalid) throw fail({ status: response.status, body, cause: invalid })
  return { body, response }
}

/** The answer has a shape nobody can draw: an error of the app, said to its developer in the console through `cause`. */
function unexpected(expected: string, response: Response, body: unknown, options: Transport): DataSourceError {
  const details = { status: response.status, body, cause: new TypeError(`The answer has no ${expected}. Give \`parse\` to read another format.`) }
  return new DataSourceError(options.errorMessage?.(details) ?? '', details)
}

function toRequest(url: string, method: 'GET' | 'POST', params: Params): RestRequest {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (method === 'POST') return { url, init: { method, headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(params) } }
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || (Array.isArray(value) && !value.length)) continue
    if (name === 'sort') query.set(name, joined((value as RestSort[]).map(({ field, direction }) => (direction === 'desc' ? `-${field}` : field))))
    else if (name === 'searchFields') query.set(name, joined(value as string[]))
    else query.set(name, typeof value === 'object' ? JSON.stringify(value) : String(value))
  }
  const length = query.toString().length
  if (length > MAX_URL_QUERY) throw new RangeError(`The query is ${length} characters long, over the ${MAX_URL_QUERY} a GET can carry. Set method: 'POST'.`)
  return { url: `${url}${url.includes('?') ? '&' : '?'}${query}`, init: { method, headers } }
}

function joined(fields: string[]): string {
  const field = fields.find((field) => field.includes(','))
  if (field) throw new RangeError(`The field "${field}" has a comma, which separates fields in a GET. Set method: 'POST'.`)
  return fields.join(',')
}

const queryRequest = (options: Pick<RestTableSourceOptions, 'url' | 'method' | 'serialize'>, query: RestQuery) =>
  options.serialize?.(query) ?? toRequest(options.url, options.method ?? 'GET', { ...query })

/**
 * The `dataSource` of a `c2-table` whose rows come from an HTTP API.
 *
 * ```ts
 * table.dataSource = restTableSource({ url: '/api/orders', columns: table.columns })
 * ```
 *
 * It asks `GET /api/orders?start=0&count=50&sort=-created_at,name&search=…&filter={…}` and expects
 * `{ "rows": [], "total": 0 }`. The server must check every part of the query: anyone can write one.
 */
export function restTableSource(options: RestTableSourceOptions): RestTableSource {
  const columns = () => (typeof options.columns === 'function' ? options.columns() : (options.columns ?? []))
  const { filterValuesUrl, exportUrl } = options
  return {
    async getRows({ start, count, signal, ...request }) {
      const { body, response } = await send(queryRequest(options, { start, count, ...toQuery(request, columns()) }), signal, options)
      const result = options.parse ? options.parse(body, response) : body
      if (!isRecord(result) || !Array.isArray(result.rows)) throw unexpected('`rows` array', response, body, options)
      return { rows: result.rows, ...(typeof result.total === 'number' ? { total: result.total } : {}) }
    },
    ...(filterValuesUrl
      ? {
          async getFilterValues({ field, search, selected, signal, rowSearch, searchColumns, filters, advancedFilter }) {
            const query = toQuery({ sort: [], filters, search: rowSearch, searchColumns, advancedFilter }, columns())
            const params = { field, valueSearch: search || undefined, selected, ...query }
            const { body, response } = await send(toRequest(filterValuesUrl, options.method ?? 'GET', params), signal, options)
            const values = isRecord(body) ? body.values : body
            if (!Array.isArray(values)) throw unexpected('`values` array', response, body, options)
            // A database sends numbers, booleans and nulls. The table names a value by its text, a missing one by ''.
            return values.map((entry) => (isRecord(entry) ? { ...entry, value: String(entry.value ?? '') } : { value: String(entry ?? '') }))
          },
        }
      : {}),
    ...(exportUrl
      ? {
          async exportRows({ scope, columns: exported, selectedKeys, selectionScope, signal, ...request }) {
            const params = { ...toQuery(request, columns()), scope, fields: exported.map(({ field }) => field), selectedKeys, selectionScope }
            const { body, response } = await send(toRequest(exportUrl, 'POST', params), signal, options)
            const rows = isRecord(body) ? body.rows : body
            if (!Array.isArray(rows)) throw unexpected('`rows` array', response, body, options)
            return rows
          },
        }
      : {}),
  }
}

/** The `dataSource` of a `c2-virtual-list` whose items come from an HTTP API, asked as {@link restTableSource} does. */
export function restListSource(options: RestListSourceOptions): RestListSource {
  return {
    async getItems({ start, count, search, sort, signal }) {
      const trimmed = search.trim()
      const query: RestQuery = { start, count, sort: sort ? [sort] : [], ...(trimmed ? { search: trimmed } : {}) }
      const { body, response } = await send(queryRequest(options, query), signal, options)
      const result = options.parse ? options.parse(body, response) : isRecord(body) ? { items: body.items ?? body.rows, total: body.total } : undefined
      if (!Array.isArray(result?.items)) throw unexpected('`items` array', response, body, options)
      return { items: result.items, ...(typeof result.total === 'number' ? { total: result.total } : {}) }
    },
  }
}

/**
 * The messages of a validation answer, by field, as `c2-form` takes them; `undefined` when there are none.
 *
 * ```ts
 * waitUntil(save(values).catch((error) => { throw toFormErrors(error) ?? error }))
 * ```
 *
 * It takes a {@link DataSourceError} or a parsed body, and reads `{ errors: { email: 'Taken' } }`, a list of messages per
 * field, and `{ errors: [{ field: 'email', message: 'Taken' }] }` (`path` and `name` are read as `field`).
 */
export function toFormErrors(error: unknown): Record<string, string> | undefined {
  const body = error instanceof DataSourceError ? error.body : error instanceof Error ? undefined : error
  const errors = isRecord(body) ? body.errors : undefined
  const messages = new Map<string, string>()
  const add = (field: unknown, message: unknown) => {
    const name = Array.isArray(field) ? field.join('.') : field
    const first = Array.isArray(message) ? message.find((entry) => typeof entry === 'string' && entry) : message
    if (typeof name === 'string' && typeof first === 'string' && first && !messages.has(name)) messages.set(name, first)
  }
  if (Array.isArray(errors)) {
    for (const entry of errors) if (isRecord(entry)) add(entry.field ?? entry.path ?? entry.name, entry.message)
  } else if (isRecord(errors)) {
    for (const [field, message] of Object.entries(errors)) add(field, message)
  }
  return messages.size ? Object.fromEntries(messages) : undefined
}
