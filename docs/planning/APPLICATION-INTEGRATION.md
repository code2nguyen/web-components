# Application integration: data, auth and usage events

Plan agreed on 2026-12-22. Status: phases 1 and 2 (the file and REST connectors) are built in `packages/data`, phase 3 (the reference app) in `apps/reference/admin-nextjs`, phase 4 (the `login` and `account-security` blocks, with the Authentication guide) in `apps/ui/src/blocks`, and phase 5 (`trackComponents`, with the Usage events guide) in `packages/core`. Phase 6 is built: the `connect-data` recipe of the skill and the MCP server.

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
| 5     | Usage events bridge                                           | `@c2n/core`                         | 3          |
| 6     | Guides, MCP and skill coverage                                | ships with each phase, audited here | 1 to 5     |

The file connector comes first because it needs no server, so it can be shown live on the static docs site.

## `@c2n/data`

A public, framework-independent package of plain functions, with subpath exports only, like `@c2n/core`. An app that
reads CSV never downloads the Excel parser.

| Export              | Purpose                                        |
| ------------------- | ---------------------------------------------- |
| `@c2n/data/file.js` | `readDataFile()`: CSV, TSV and Excel. Built    |
| `@c2n/data/rest.js` | `restTableSource()`, `restListSource()`. Built |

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

The options and the result are documented in the [types](../../packages/data/src/types.ts), the behaviour in the
[README](../../packages/data/README.md).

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
- **Limit before parsing.** Defaults: 20 MB, 100,000 rows, 500 columns, 5 million cells. An `.xlsx` is a zip, so
  its unpacked size is checked too: a small file can expand to gigabytes. Exceeding a limit is an error, never a
  silently shortened dataset.
- **Fail with a code.** `DataFileError.code` is `unsupported-format`, `encrypted`, `too-large`, `malformed`,
  or `sheet-not-found`. The app writes the message.
  An aborted read rejects with the signal's own reason, like `fetch`.

**Not supported:** legacy `.xls`, `.xlsb`, macros, styles, charts, images and writing `.xlsx`. An `.xls` file gets
`unsupported-format`, so the app can ask for a `.xlsx` or CSV copy.

**CSV parser.** `parseCsv` and `detectDelimiter` moved from `c2-import-mapper` to `@c2n/core/csv.js`. The import mapper
re-exports them, so its public API did not change.

**Excel parser.** Chosen: [`read-excel-file`](https://www.npmjs.com/package/read-excel-file), loaded on demand.

| Candidate         | Finding (npm, 2026-12-22)                                                                                                                                | Decision |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `read-excel-file` | MIT, maintained, read-only. 19 KB gzipped without its worker, 22 KB with it                                                                              | Chosen   |
| `xlsx` (SheetJS)  | npm still has 0.18.5, which has known prototype pollution and denial-of-service advisories. Fixed versions are published only on the vendor's own server | Reject   |
| `exceljs`         | Last published in December 2024, 9 direct dependencies, reads and writes                                                                                 | Reject   |

Checked with files from openpyxl, XlsxWriter and LibreOffice (both Excel date systems, Zip64, formulas, errors, a
password-protected file); not yet with files saved by Excel, Google Sheets or Numbers themselves.

- 100,000 rows of 10 columns take about 4 s, so files over 256 KB are parsed in a worker, with the page as a fallback.
- The parser's own worker starts from a `blob:` URL, which a strict Content Security Policy blocks. The package uses the
  single-thread build inside its own module worker.
- The parser fills every gap between cells, so a tiny file with one cell at `XFD1048576` would exhaust memory. The
  package follows the cell addresses first and refuses such a file.
- Its releases are frequent and move internal files, so the version is pinned and only its public API is used.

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
  no message by default, so the table shows its own translated one, plus `status` and `body`: a server's stack trace
  never reaches the user. For forms,
  `toFormErrors(error)` maps a validation response to what `c2-form`'s `waitUntil` accepts.
- **Requests.** The abort signal goes to `fetch`. No automatic retry and no cache: both belong to the app's `fetch`.
- **One condition tree.** Column filters and the advanced filter are sent as one tree, so a server handles one format.
- **Optional parts.** `getFilterValues` and `exportRows` exist only when their URL is given, because the table changes
  behaviour when they are present. Exports are always sent by `POST`. `getGroups` is left out: servers have no common
  format for groups, and an app adds its own by spreading the source.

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

The code, reset and passkey views are one `login` block, because people move between them. The signup block's login page
shows it. `account-security` holds the passkeys and sessions.

Each block takes functions (`onLogin`, `onVerifyCode`) and never imports a provider, stores a token or decides a
permission. A guide shows Better Auth and one hosted provider. No `@c2n/auth` package.

## Usage events

One function in `@c2n/core/track-components.js` that listens to component events and calls the app's own `track()`:

```ts
const stop = trackComponents({
  events: ['valid-submit', 'sort-change', 'click'],
  track: ({ event, component, name }) => posthog.capture(event, { component, name }),
})
```

- **Off by default.** It sends nothing itself, and only listed events are reported.
- **No content.** It reports the component, the event and an app-supplied `data-track` name. `event.detail` can hold row
  data, form values and search text, so it is never forwarded. An app that needs a value adds it explicitly.
- **Which events reach `document`:** those that bubble, once the components had their say (a radio group stops the
  events of its options), and the others in the capture phase only. An event that is not composed stays inside the
  shadow root of an app's own element (`roots` adds those).
- **Function or recipe:** a function, because leaving out the parts is easy to get wrong in a copy. It is in `@c2n/core`,
  which is already published, so no package is added.

Session replay, heatmaps and dashboards are out of scope: existing products do them.

## Coding agents

Measured on 2026-12-23 with new agents that had only the MCP server and the skill, on two tasks: an orders table read
from an API with its server, and a page that imports a French CSV or Excel file with its server.

- **Before:** the sources named `@c2n/data` but not its options, errors or protocol. Both agents left it unused and
  wrote about 1,500 lines, with a CSV reader, an Excel reader and a request protocol of their own.
- **After the `connect-data` recipe:** both used the connectors, about 1,200 lines in all, and their code compiled and
  worked in a browser on the first run. They also found mistakes in the recipe, now corrected.
- **Still written by hand:** the server's half of the table query (about 400 lines). The recipe lists what to check and
  links the reference app's file. A published helper would tie the package to a database library.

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

## Decisions

Agreed on 2026-12-22: the package is named `@c2n/data`; it depends on `read-excel-file`; the reference app uses Next.js,
Postgres, Drizzle and Better Auth.
