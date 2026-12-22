# Application integration: data, auth and usage events

Plan written on 2026-12-22. Status: proposed, nothing built yet.

c2n has the interface of a business application but nothing that connects it to one. The components accept remote data
(`dataSource`), server errors (`c2-form`) and session state (`SessionTimeout`), and no example app calls a real API.
This plan adds the missing connections without turning c2n into a backend framework.

## Boundary

The boundary of the [AI-native roadmap](AGENT-NATIVE-APPLICATION-FRAMEWORK.md) stays: the application owns
authorization, persistence and its choice of services.

| c2n provides                                                       | The application keeps                               |
| ------------------------------------------------------------------ | --------------------------------------------------- |
| Connectors from a REST API or a file to the existing component API | The API, the database, query validation, tenancy    |
| Copyable auth screens that call the app's functions                | Identity provider, sessions, permission enforcement |
| A bridge from component events to the app's `track()`              | Analytics vendor, consent, retention                |

Nothing here is added to `@c2n/components`: an app that wants only the interface does not download it.

## Deliverables

| Phase | Deliverable                                                   | Where                               | Depends on |
| ----- | ------------------------------------------------------------- | ----------------------------------- | ---------- |
| 1     | File connector: CSV, TSV and Excel (`.xlsx`)                  | new package `@c2n/data`             | none       |
| 2     | REST connector                                                | `@c2n/data`                         | none       |
| 3     | Reference app: login, roles, a server-side table, file import | `apps/reference/admin-nextjs`       | 1, 2       |
| 4     | Auth blocks                                                   | `apps/ui/src/blocks`                | 3          |
| 5     | Usage events bridge                                           | decided after 3                     | 3          |
| 6     | Guides, MCP and skill coverage                                | ships with each phase, audited here | 1 to 5     |

The file connector comes first because it needs no server, so it can be shown live on the static docs site.

## `@c2n/data`

A public, framework-independent package of plain functions, with subpath exports only, like `@c2n/core`. An app that
reads CSV never downloads the Excel parser.

| Export              | Purpose                                                      |
| ------------------- | ------------------------------------------------------------ |
| `@c2n/data/file.js` | `readDataFile()`: detects the format, loads the right parser |
| `@c2n/data/csv.js`  | CSV and TSV only                                             |
| `@c2n/data/xlsx.js` | Excel only                                                   |
| `@c2n/data/rest.js` | `restTableSource()`, `restListSource()`                      |

The component packages are private, so `@c2n/data` cannot depend on `@c2n/table` for its types. It declares the request
and result shapes structurally, using `@c2n/core/filter-model.js`, and a type test asserts that they stay assignable to
the real `TableDataSource` and `VirtualListDataSource`.

### File connector

A file becomes one neutral dataset that every data component can take:

```ts
import { readDataFile } from '@c2n/data/file.js'

upload.addEventListener('files-selected', async ({ detail }) => {
  const dataset = await readDataFile(detail.files[0])
  table.columns = dataset.columns
  table.rows = dataset.rows
})
```

```ts
interface ReadDataFileOptions {
  /** Default: from the file's content, then its extension. */
  format?: 'csv' | 'tsv' | 'xlsx'
  /** Sheet name or zero-based index. Default: the first sheet. */
  sheet?: string | number
  /** Zero-based row holding the headers, or `false` when the file has none. Default: 0. */
  headerRow?: number | false
  /** CSV only. Default: detected. */
  delimiter?: string
  /** CSV only. Default: byte-order mark, then UTF-8. */
  encoding?: string
  /** Type per column, by key. Overrides what is inferred. */
  types?: Record<string, 'text' | 'number' | 'boolean' | 'date' | 'datetime'>
  limits?: { bytes?: number; rows?: number; columns?: number }
  signal?: AbortSignal
}

interface DataFile {
  name: string
  format: 'csv' | 'tsv' | 'xlsx'
  /** Every sheet of a workbook, so the app can offer a choice. Empty for CSV. */
  sheets: string[]
  sheet?: string
  /** Usable as `c2-table` columns. Keys are unique, even when headers repeat or are blank. */
  columns: DataFileColumn[]
  rows: Record<string, unknown>[]
  /** Problems that did not stop the read: a ragged row, a renamed duplicate header. */
  warnings: DataFileWarning[]
}
```

**Two uses, one read:**

- **Explore a file in the browser.** The app assigns `rows` and `columns`. The table already sorts, filters, searches,
  groups and exports local rows, so the connector returns rows and not a `dataSource`: a second query engine would have
  to match the table's own behaviour exactly. `c2-chart`, `c2-pivot-table` and `c2-virtual-list` take the same rows.
- **Import a file into the backend.** The app gives `columns` and `rows` to `c2-import-mapper`, which maps and checks
  them, then posts `records()`. The server validates every record again.

**Rules:**

- **Infer types cautiously.** A CSV column becomes a number only when every value is one and none has a leading zero,
  so postal codes and account numbers stay text. Integers too large to be exact also stay text. Ambiguous dates such as
  `03/04/2026` stay text unless `types` says otherwise; only ISO dates are inferred.
- **Return calendar dates as `YYYY-MM-DD` text,** with `formatOptions: { timeZone: 'UTC' }` on the column. The table
  formats dates in the viewer's time zone, so without it `2023-03-15` shows as 14 March in New York.
- **Never run a file's content.** Formulas are not evaluated; the value Excel saved is used. Cell text is data and is
  never inserted as HTML. Headers such as `__proto__` cannot become object keys.
- **Limit before parsing.** Defaults to settle in phase 1: 20 MB, 100,000 rows, 500 columns. An `.xlsx` is a zip, so
  its unpacked size is checked too: a small file can expand to gigabytes. Exceeding a limit is an error, never a
  silently shortened dataset.
- **Fail with a code.** `DataFileError.code` is `unsupported-format`, `encrypted`, `too-large`, `malformed`,
  `sheet-not-found` or `aborted`. The app writes the message.

**Not supported:** legacy `.xls`, `.xlsb`, macros, styles, charts, images and writing `.xlsx`. An `.xls` file gets
`unsupported-format`, so the app can ask for a `.xlsx` or CSV copy.

**CSV parser.** `c2-import-mapper` already has `parseCsv` and `detectDelimiter`. Move them to `@c2n/core/csv.js` and
re-export them from the import mapper, whose public API does not change.

**Excel parser.** Proposed: [`read-excel-file`](https://www.npmjs.com/package/read-excel-file), loaded on demand.

| Candidate         | Finding (npm, 2026-12-22)                                                                                                                                | Decision |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `read-excel-file` | MIT, maintained, read-only. 19 KB gzipped without its worker, 22 KB with it                                                                              | Proposed |
| `xlsx` (SheetJS)  | npm still has 0.18.5, which has known prototype pollution and denial-of-service advisories. Fixed versions are published only on the vendor's own server | Reject   |
| `exceljs`         | Last published in December 2024, 9 direct dependencies, reads and writes                                                                                 | Reject   |

Tried on version 9.3.32 in Node with handmade workbooks:

- Leading zeros, booleans, saved formula results and both Excel date systems (1900 and 1904) read correctly.
- 50,000 rows of 10 columns took 1.1 s, so parsing must leave the main thread.
- An error cell (`#DIV/0!`) reads as empty, with no way to tell. Document it.
- Its browser build starts a worker from a `blob:` URL, which a strict Content Security Policy blocks. Use its
  single-thread build inside a module worker of our own, with a main-thread fallback.

Still to check in phase 1: files saved by Excel, Google Sheets, LibreOffice and Numbers, encrypted files, and how to
apply the unpacked-size limit before this parser expands the file.

### REST connector

```ts
import { restTableSource } from '@c2n/data/rest.js'

table.dataSource = restTableSource({
  url: '/api/orders',
  columns: table.columns,
  fetch: authorizedFetch, // optional: tokens, tenant headers, a 401 redirect
})
```

The connector turns a `TableRowsRequest` into a request and the response into `{ rows, total }`. `serialize` and `parse`
replace either half for an API with its own shape.

- **Default wire format.** `GET` with `start`, `count`, `sort=-created_at,name`, `search` and `filter` as JSON. A
  query over 2,000 characters fails with an explanation unless the app sets `method: 'POST'`.
- **Fields, not column ids.** Table filters, `searchColumns` and advanced rules use column ids, while the server knows
  fields. The connector translates them with `columns`, and adds the type a condition omits.
- **Errors.** `c2-table` shows the message of whatever `getRows` throws. The connector throws a `DataSourceError` with
  a generic message plus `status` and `body`, so a server's stack trace never reaches the user. For forms,
  `toFormErrors(error)` maps a validation response to what `c2-form`'s `waitUntil` accepts.
- **Requests.** The abort signal goes to `fetch`. No automatic retry and no cache: both belong to the app's `fetch`.
- **Optional parts.** `getFilterValues`, `exportRows` and `getGroups` exist only when their URL is given, because the
  table changes behaviour when they are present.

The server must treat the query as untrusted: allow-list fields and operators, cap `count`, use bound parameters and
apply the user's permissions. The reference app includes that code as an example, not as a published package. Supabase
and OData mappings are added when someone needs them.

## Reference app

A small order administration app: **Next.js, Postgres, Drizzle and Better Auth**. The goal is to find what is really
missing, so each gap becomes a component fix or a connector change.

| Screen   | What it proves                                                                                  |
| -------- | ----------------------------------------------------------------------------------------------- |
| Sign in  | Password, one-time code, passkey, reset, errors from a real provider                            |
| Orders   | Server-side paging, sorting, filters, search and export over at least 100,000 rows              |
| Order    | Save with server validation, a conflicting edit, `SyncStatus`                                   |
| Import   | CSV or `.xlsx`, mapping, preview, server validation, a report of rejected rows                  |
| Members  | Invitations and two roles, with the server refusing a forbidden action even if its button shows |
| Sessions | Active sessions, sign-out everywhere, the idle warning from `SessionTimeout`                    |

It cannot live in `apps/examples/*`: every app there is built as static files and embedded in the docs site under
`/demo/`. It gets its own workspace path, `apps/reference/*`, and is not deployed at first. It must run locally with one
command and seeded data, and its tests run in CI. Public hosting is a separate decision, with a cost and an owner.

## Auth blocks

Extracted from the working reference app, not designed in advance. Copyable source, like the other
[blocks](BLOCKS-AND-INTERACTIONS.md): sign-in, one-time code, password reset, and account with sessions. Extend the
existing `validated-signup` block, which already has a sign-in page, instead of duplicating it.

Each block takes functions (`onSignIn`, `onVerifyCode`) and never imports a provider, stores a token or decides a
permission. A guide shows Better Auth and one hosted provider. No `@c2n/auth` package.

## Usage events

One function that listens to component events and calls the app's own `track()`:

```ts
const stop = trackComponents({
  track: (event) => posthog.capture(event.name, event.properties),
  events: ['valid-submit', 'sort-change', 'filter-change'],
})
```

- **Off by default.** It sends nothing itself, and only listed events are reported.
- **No content.** It reports the component, the event and an app-supplied `data-track` name. `event.detail` can hold row
  data, form values and search text, so it is never forwarded. An app that needs a value adds it explicitly.
- **To check first:** which events reach `document` from inside shadow roots. The reference app settles whether this is
  a package or a 40-line recipe in a guide.

Session replay, heatmaps and dashboards are out of scope: existing products do them.

## Done when

- **Phase 1:** a `.csv` and a `.xlsx` with the same content give the same dataset. A docs demo opens a visitor's own
  file, and the file never leaves the browser. Unit tests cover encodings, quoting, duplicate headers, dates in a
  time zone west of UTC, limits and hostile files. Browser tests run the worker in Chromium, Firefox and WebKit.
- **Phase 2:** the type test passes, and tests cover every filter operator, aborted requests and error responses.
- **Phase 3:** every screen above works against a real database, and each workaround it needed has a component feedback
  entry.
- **Phase 6:** given only the MCP server and the skill, a coding agent connects a table to an API and imports a file.

Each new public package needs its first version published by hand, then a trusted publisher on npm: see
[release and changelog](../agents/release-and-changelog.md).

## Decisions needed

1. **Package name.** Proposed: `@c2n/data`.
2. **Excel dependency.** Proposed: `read-excel-file`, a runtime dependency of `@c2n/data` only.
3. **Reference stack.** Proposed: Next.js, Postgres, Drizzle, Better Auth.
