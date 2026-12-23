# @c2n/data

Data connectors for the [c2n web components](https://code2nguyen.github.io/web-components). `readDataFile` reads a CSV, TSV or Excel (`.xlsx`) file into columns and rows that `c2-table` takes as they are. It runs in the browser, where nothing is uploaded, and on a server. `restTableSource` and `restListSource` connect a `c2-table` or a `c2-virtual-list` to an HTTP API.

```bash
npm install @c2n/data
```

```ts
import { readDataFile } from '@c2n/data/file.js'

const { columns, rows, warnings } = await readDataFile(file)
table.columns = columns
table.rows = rows
```

The Excel parser ([`read-excel-file`](https://www.npmjs.com/package/read-excel-file)) is a separate chunk, loaded for an `.xlsx` only. Files over 256 KB are parsed in a worker.

## Data from an API

```ts
import { restTableSource } from '@c2n/data/rest.js'

// The table's own columns, hidden ones included.
table.dataSource = restTableSource({ url: '/api/orders', columns })
```

The table then pages, sorts, filters and searches on the server. The [guide](https://code2nguyen.github.io/web-components/guides/remote-data/) lists what the server receives and must check, and how to plug in tokens, exports and another format. The rest of this page is about files.

## What a value becomes

| In the file                                                         | In `rows`                                            |
| ------------------------------------------------------------------- | ---------------------------------------------------- |
| A column of numbers                                                 | numbers                                              |
| Codes: `00123`, `+33612`, a number too long to be exact             | text, unchanged                                      |
| A date in Excel, or `2026-03-15`                                    | `'2026-03-15'`                                       |
| A date with a time                                                  | `'2026-03-15T09:30:00'`                              |
| `03/04/2026` in a CSV                                               | text, unless `dateOrder` says `'dmy'` or `'mdy'`     |
| `1,5` in a CSV                                                      | text, unless `decimal` is `','`                      |
| `1 234,50` in a CSV, with `decimal: ','`                            | `1234.5`. `552 100 554` stays text: it may be a code |
| `1.234` in a CSV with semicolons, where it may be 1234              | text, unless `decimal` is `'.'`                      |
| A column of mixed values                                            | text                                                 |
| An Excel cell formatted as a time (`h:mm`) or a duration (`[h]:mm`) | text: `'09:30:00'`, `'36:00:00'`, `'00:01:23.400'`   |
| An empty cell, or an Excel error (`#DIV/0!`, with a warning)        | `null`                                               |
| A formula                                                           | the result Excel saved, never computed               |

`types: { zip: 'text', amount: 'number' }` overrides the type found for a column. The full option list is in the type `ReadDataFileOptions`.

A workbook written by a library that saves no results (openpyxl, for one) has no value for its formulas: those cells are `null`, with a warning, until someone opens and saves it in Excel. In a merged range, only the first cell has the value.

## Errors and warnings

A file that cannot be read rejects with a `DataFileError`. Its `code` is `unsupported-format` (legacy `.xls` included), `encrypted`, `too-large` (with the `limit` it exceeded), `unreadable` (changed since the user picked it), `malformed` or `sheet-not-found`. An aborted read rejects with the reason of its `signal`.

What could be worked around is in `warnings`, each with a `code` and a `count`: `encoding-guessed`, `missing-header`, `renamed-column`, `uneven-rows`, `invalid-value`, `error-value`, `missing-result`, `unclosed-quote`. Neither holds text for the user: word them in your app.

## Limits

| Limit           | Default   |                                                                                                                       |
| --------------- | --------- | --------------------------------------------------------------------------------------------------------------------- |
| `bytes`         | 20 MB     | size of the file                                                                                                      |
| `unpackedBytes` | 200 MB    | size of what is read of an `.xlsx`, once unpacked                                                                     |
| `rows`          | 100,000   | header excluded                                                                                                       |
| `columns`       | 500       |                                                                                                                       |
| `cells`         | 5,000,000 | rows times columns; the span of a workbook's sheet, from A1 to its last cell with the empty ones, may be 4 times that |

A file over a limit is refused, never shortened. A server that accepts files from others should lower them.

## The worker

It is found with `new URL('./data-file-worker.js', import.meta.url)`, which Vite, webpack, Rollup-based and esbuild-based setups treat differently. When it was not emitted or does not start within 5 seconds, when a content security policy refuses it, or when the options cannot be sent to it (a reactive proxy), the page parses the file itself. Nothing breaks, but the page can stall on a large file. A policy needs `worker-src 'self'`.

## License

MIT
