# Recipe: connect data

Rows from the application's HTTP API, or from a CSV or Excel file the user picks. `@c2n/data` does both: plain functions, a package of its own (`npm install @c2n/data`), no `c2-*` element, so `get_component` does not know it. This recipe is its reference. Do not write the requests, a CSV parser or an Excel reader by hand. For the table around the data, see `references/data-tables.md` (`get_workflow_guide` `data-tables`).

| Need                                          | Use                                                              |
| --------------------------------------------- | ---------------------------------------------------------------- |
| A `c2-table` paged and filtered by a server   | `restTableSource` from `@c2n/data/rest.js`, as its `dataSource`  |
| A `c2-virtual-list` fed by a server           | `restListSource` from `@c2n/data/rest.js`, as its `dataSource`   |
| A server's validation messages in a `c2-form` | `toFormErrors` from `@c2n/data/rest.js`                          |
| Look at a file: CSV, TSV or `.xlsx`           | `readDataFile` from `@c2n/data/file.js` into a `c2-table`        |
| Save a file's rows as the app's records       | `readDataFile`, then `c2-import-mapper`, then the app's endpoint |
| Rows already in memory                        | the `rows` property: no connector                                |

The option types are exported too (`RestTableSourceOptions`, `ReadDataFileOptions`), and `@c2n/data` has the version number of `@c2n/components`.

## A table from an API

```ts
import '@c2n/components/table'
import '@c2n/components/search-field'
import { restTableSource } from '@c2n/data/rest.js'

const columns = [
  { field: 'number', header: 'Order', filterType: 'text' as const },
  { field: 'status', header: 'Status', filterType: 'set' as const },
  { field: 'amount', header: 'Total', filterType: 'number' as const, align: 'end' as const },
  // A day (2026-04-03) is midnight UTC: without the time zone, a viewer in America sees the day before.
  { field: 'placedOn', header: 'Placed on', filterType: 'date' as const, format: 'date' as const, formatOptions: { timeZone: 'UTC' } },
]
table.columns = columns
table.searchColumns = ['number', 'status']
table.dataSource = restTableSource({
  url: '/api/orders',
  filterValuesUrl: '/api/orders/values', // the list in a `set` column's filter; or give the column `options`
  exportUrl: '/api/orders/export', // every matching row for toCSV(); without it, an export of rows not loaded yet fails
  columns, // all of them, hidden ones too: table.resolvedColumns lacks the hidden ones
  fetch: async (url, init) => {
    const headers = new Headers(init.headers)
    headers.set('authorization', `Bearer ${await getToken()}`)
    const response = await fetch(url, { ...init, headers })
    if (response.status === 401) location.assign('/sign-in')
    return response
  },
})
search.addEventListener('search', ({ detail }) => table.setSearch(detail.value))
```

- The markup is `<c2-table row-key="id" sortable filterable aria-label="Orders">`. `sortable` and `filterable` give every header its sort and its filter: no filter bar to write. A column's `filterType` picks its filter; a `set` column lists its `options`, or asks `filterValuesUrl`, and with neither has no filter. `sort="placedOn:desc"` (the property is `sortModel`) is the first sort. Add `page-size="50"` and a `c2-table-pagination slot="footer"` for pages; without them the table loads blocks as the user scrolls, and needs a height.
- The table asks again when the sort, a filter, the search, the page or `dataSource` changes, and aborts the request it no longer needs. `table.refresh()` loads the rows again after a change on the server, `table.retry()` after an error.
- A failed request puts the table in its error state, with its own translated text. `errorMessage: ({ status }) => '…'` changes it. That state has no button: fill the `error` slot with a `c2-status-panel` whose `c2-button` calls `table.retry()`. The rejection is a `DataSourceError` (also from `@c2n/data/rest.js`) with `status` and `body`: never show `body`.
- `await table.toCSV({ scope: 'filtered' })` gives the text of every matching row, formula-like text escaped. Values are raw (`formatted: true` writes them as the cells show them), and `columns: ['number', …]` picks the columns, hidden ones included. It rejects when the export request fails. Put it in a `Blob` with a leading `'\ufeff'` for Excel, and download it from the app.
- Other options: `method: 'POST'` sends the query as JSON, needed when filters make the address longer than 2,000 characters (the request fails and says so); `serialize(query)` returns `{ url, init }` and `parse(body)` returns `{ rows, total }`, for an API with its own format; `columns` may be a function.
- `restListSource({ url, … })` is the same for a list: the server receives `start`, `count`, `search` and `sort`, and answers `{ items, total }`.

### What the server receives and answers

| Request                | Carries                                                                                                                  | Answers                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `GET url`              | `start`, `count`, and when used `sort=-placedOn,number` (`-`: descending), `search`, `searchFields=a,b`, `filter` (JSON) | `{ "rows": [], "total": 1234 }`                    |
| `GET filterValuesUrl`  | the same without `start`, `count` and `sort`, plus `field`, `valueSearch`, `selected` (a JSON list)                      | `{ "values": [{ "value": "paid", "count": 12 }] }` |
| `POST exportUrl`, JSON | `sort`, `search`, `searchFields`, `filter`, plus `scope`, `fields`, `selectedKeys`, `selectionScope`                     | `{ "rows": [] }`                                   |

In a JSON body, `sort` is `[{ "field", "direction": "asc" | "desc" }]`, and `searchFields` and `selected` are arrays. `scope` is `filtered`, `selected` or `page`. For `selected`, `selectionScope: "all"` means every row the filter matches, and any other value the rows of `selectedKeys`.

`filter` is one tree: a group `{ "op": "and" | "or", "rules": […], "not"?: true }` holds groups and rules, and a rule is `{ "field", "operator", "value"?, "type": "text" | "number" | "date" | "boolean" | "set" }`.

| Operators                                                | `value`                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------- |
| `eq`, `neq`, `lt`, `lte`, `gt`, `gte`, `before`, `after` | one value                                                                   |
| `contains`, `not_contains`, `starts_with`, `ends_with`   | text, compared without case                                                 |
| `between`                                                | `[from, to]`, both included                                                 |
| `in`, `not_in`                                           | a list; a missing value is a rule of its own (`empty`)                      |
| `last`                                                   | `{ "amount": 7, "unit": "day" \| "week" \| "month" }`, today (UTC) included |
| `empty`, `not_empty`, `is_true`, `is_false`              | none                                                                        |
| `has_any`, `has_all`, `has_none`                         | a list, for a field that holds a list                                       |

With the type `set` (values picked in a list) text compares exactly, otherwise without case. A missing value equals nothing, and is kept by `neq`, `not_in` and `not_contains`. Numbers are JSON numbers, dates `YYYY-MM-DD`; but the values of a `set` rule are always strings (`["2026"]`, `["true"]`), also for a field of numbers or booleans: convert them to the field's type.

### The server must check every part

Anyone can send such a query. Answer 400 to what does not fit:

1. Allow-list the fields (`Object.hasOwn(FIELDS, name)`, not `in`) and the operators, in `sort`, `searchFields`, `filter`, `fields` and `field`.
2. Limit `count` (200), the length of `search`, the number of rules (100), the depth of the filter (5, checked before any recursion of your own) and the size of a body, while reading it.
3. Pass values as bound parameters. Escape `%`, `_` and `\` in a `LIKE`.
4. Add the user's own restriction (their organization) with `and`, outside the client's tree, to every endpoint. Take it from the session, never from the query.
5. End every sort with a unique field, or rows with equal values repeat or vanish between pages.
6. Export a capped number of rows. Refuse beyond it (422) rather than shorten, and let the page say to narrow the filters.

## A file into a table

```ts
import { DataFileError, readDataFile } from '@c2n/data/file.js'

// <c2-upload accept=".csv,.tsv,.xlsx" aria-label="File">: without an `uploadHandler` nothing is sent.
// It says itself that a file of another type is refused.
let reading: AbortController | undefined
upload.addEventListener('upload-remove', () => reading?.abort())
upload.addEventListener('files-selected', async ({ detail }) => {
  reading?.abort() // a file picked earlier must not replace this one
  const { signal } = (reading = new AbortController())
  try {
    const { columns, rows, warnings } = await readDataFile(detail.files[0], { decimal: ',', dateOrder: 'dmy', signal })
    table.filters = {} // they may name columns the new file lacks
    table.sortModel = []
    table.columns = columns
    table.rows = rows
    showWarnings(warnings)
  } catch (error) {
    if (signal.aborted) return
    if (!(error instanceof DataFileError)) throw error
    showProblem(error.code)
    upload.clear() // so that another file can be picked
  }
})
```

- **Result:** `{ name, format, sheets, sheet, columns, rows, warnings }`. A column is `{ field, header, type, … }`, ready for `c2-table`; a row is an object keyed by `field`, with strings, numbers, booleans and `null` for an empty cell. Dates are `YYYY-MM-DD` text. `field` is the header made unique, with a dot replaced by a space; `sheets` lists the names, hidden sheets included. Blank rows are dropped, so an index in `rows` is not the row number of the sheet.
- **Types are inferred:** `00123` stays the text `00123`, but a column of `1.10` and `2026.10` becomes the numbers `1.1` and `2026.1`: declare references of that kind as `text` in `types`. A CSV column becomes numbers or dates only when all its cells are. `03/04/2026` needs `dateOrder: 'dmy' | 'mdy'`, and `1,5` or `1 234,50` needs `decimal: ','`; without them they stay text. Excel cells have their own type: a number that the sheet shows as `00123` through its format is `123`, so ask for such a column to be stored as text.
- **Options:** `decimal`, `dateOrder`, `types: { 'Header': 'text' | 'number' | 'boolean' | 'date' | 'datetime' }` (what does not fit becomes `null`, with a warning), `sheet` (name or index; default the first visible), `headerRow` (index or `false`), `delimiter`, `encoding`, `format`, `limits`, `signal`, `worker`.
- **Limits**, by default 20 MB (`bytes`), 100,000 `rows`, 500 `columns`, 200 MB unpacked (`unpackedBytes`) and 5,000,000 `cells`. A file over one is refused, never cut. On a server that reads files of others, set lower ones.
- **`error.code`**, for the app to word: `unsupported-format` (an old `.xls` too), `encrypted` (a password), `too-large` (`error.limit` names the limit), `unreadable` (changed since it was picked), `malformed`, `sheet-not-found`.
- **`warnings`**, each `{ code, count, column?, row? }`, with the `field` of the column and the index of the first row in `rows`: `encoding-guessed`, `missing-header`, `renamed-column`, `uneven-rows`, `invalid-value`, `error-value` (such as `#DIV/0!`), `missing-result` (a formula saved without its result), `unclosed-quote`. Show them before an import.

## A file into the app's records

```ts
const limits = { rows: 10_000 }
const { columns: found } = await readDataFile(file, { limits })
// Again, all as text: a reference such as 2026.10 must not be read as the number 2026.1. The fields below parse the rest.
const types = Object.fromEntries(found.map((column) => [column.field, 'text' as const]))
const { columns, rows, warnings } = await readDataFile(file, { limits, types })
mapper.fields = [
  { key: 'number', label: 'Order number', required: true, aliases: ['order', 'numéro'] },
  { key: 'amount', label: 'Amount', required: true, validate: (value: string) => (parseAmount(value) === undefined ? 'Not an amount.' : undefined) },
  { key: 'placedOn', label: 'Order date', required: true, validate: (value: string) => (parseDay(value) === undefined ? 'Not a date.' : undefined) },
]
mapper.columns = columns.map((column) => column.field) // names, not the column objects
mapper.rows = rows
```

- `c2-import-mapper` matches the columns to the `fields` by itself, without case or accents, and the user corrects it. `mapper.view = 'preview'` shows the rows with their errors, `errors-only` only the wrong ones. A field's `validate(value, record)` returns a message or nothing. It runs on filled cells only (`required` handles the empty ones), and `record` holds the row's other mapped values. Its `toolbar` slot takes the app's own buttons (Back, Preview, Import).
- `mapper.validate()` returns `{ valid, missing, errors, checked }`: `missing` are keys of required fields without a column, and an error is `{ row, column, field, value, message }`, with `row` from 0. `mapper.records()` returns every row as an object of **strings** keyed by field, wrong ones included: send them only when `valid`, or leave out the rows named in `errors`.
- **A record holds the text of the file:** `1234.5` from Excel, `1 234,50` from a CSV. The field types `number` and `date` accept both and convert neither, and `date` also accepts `03/04/2026` in either order. So parse amounts and dates with one function of the app, used by the field's `validate` and by the server:

```ts
export function parseAmount(text: string): number | undefined {
  const trimmed = text.trim()
  // 1 234,50, also with the no-break spaces of French numbers
  const compact = /^-?\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?$/.test(trimmed) ? trimmed.replace(/\s/g, '') : trimmed
  if (/^-?[1-9]\d{0,2}[.,]\d{3}$/.test(compact)) return undefined // 1.500 is 1500 to some and 1.5 to others: ask
  const ungrouped = /^-?\d{1,3}(?:\.\d{3})+,\d+$/.test(compact) ? compact.replaceAll('.', '') : compact // 1.234,50
  const plain = ungrouped.replace(',', '.')
  if (!/^-?\d{1,12}(\.\d+)?$/.test(plain)) return undefined
  const cents = Number(Number(plain).toFixed(2))
  return Math.abs(cents - Number(plain)) < 1e-6 ? cents : undefined // an Excel formula gives 3.3000000000000003 for 3.30
}
export function parseDay(text: string): string | undefined {
  const day = text.trim().replace(/[T ]\d{1,2}:\d{2}.*$/, '') // Excel may add a time
  const local = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(day) // day first
  const iso = local ? `${local[4]}-${local[3].padStart(2, '0')}-${local[1].padStart(2, '0')}` : day
  const time = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(iso) : NaN
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(iso) ? iso : undefined
}
```

- **On the server, validate again:** check the user's permission, take their organization from the session, cap the body while reading it and the number of records, pick the known fields from each record, parse them with the same functions, and refuse a duplicate key. Answer `{ imported, rejected: [{ row, field, message }] }` and let the page list the rejected rows. When rows were left out before sending, keep their original index beside each record.

## A form saved to an API

`c2-form` puts a server's messages on its fields when the promise given to `waitUntil` rejects with them. `toFormErrors` reads them from the parsed body, or from a `DataSourceError`: `{ "errors": { "email": "Taken" } }`, a list per field, or `{ "errors": [{ "field": "email", "message": "Taken" }] }`. It returns `undefined` when there are none. `c2-form` shows a message in the `c2-form-field` whose control has that `name`, or in its error summary when there is none (not with `error-summary="none"`). It shows nothing for any other failure: the app says that the save failed, and still rejects, or the form counts as saved.

```ts
form.addEventListener('valid-submit', ({ detail }) => {
  detail.waitUntil(
    (async () => {
      const response = await fetch('/api/members', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(detail.values) })
      if (response.ok) return
      throw toFormErrors(await response.json().catch(() => undefined)) ?? new Error(`HTTP ${response.status}`)
    })().catch((reason) => {
      if (reason instanceof Error) toasts.show({ variant: 'error', message: 'The member could not be saved.' }) // a c2-toast-region
      throw reason
    }),
  )
})
```

## Start from

The guides [Data from an API](https://code2nguyen.github.io/web-components/guides/remote-data/) and [Data files](https://code2nguyen.github.io/web-components/guides/data-files/) say the same with a live demo. The [reference app](https://github.com/code2nguyen/web-components/tree/develop/apps/reference/admin-nextjs) has it all on Next.js and Postgres: `lib/table-query.ts` is the server's half, with the checks above, and can be copied.
