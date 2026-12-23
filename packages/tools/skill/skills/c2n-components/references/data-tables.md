# Recipe: data tables

A list of records to scan, sort, filter, select and act on: orders, users, invoices, logs. Follow the usual workflow (`SKILL.md`, or `get_workflow_guide` `workflow`); this recipe names the components to look up and how they fit together. Call `get_component` for each one before writing it: `c2-table` has many attributes, and this recipe names only the features to look for.

## Components

| Need                                       | Component                                                                                                                  |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| The grid                                   | `c2-table` with `c2-table-column` children: sorting, selection, pinning, resizing, column filters, virtual scrolling       |
| Rows in collapsible groups                 | `c2-group-table`                                                                                                           |
| Rows nested to any depth                   | `c2-tree-table`                                                                                                            |
| Totals by row and column fields            | `c2-pivot-table`                                                                                                           |
| Cells the user edits like a sheet          | `c2-table` with `editable` and an `editor` per column; `c2-spreadsheet` for formulas                                       |
| Paging                                     | `c2-pagination` in the table's `footer` slot                                                                               |
| Search and filters above the table         | `c2-search-field`, `c2-filter-builder` (sentence chips), `c2-query-input` (`key:value` text), `c2-facet-list` in a sidebar |
| Columns, grouping and order the user picks | `c2-view-options`                                                                                                          |
| Bulk actions on the selection              | `c2-action-bar`                                                                                                            |
| A row's actions                            | `c2-menu` from a `c2-icon-button` in a column's cell; `c2-confirm-dialog` or `c2-popconfirm` before a destructive one      |
| Status and figures in cells                | `c2-badge`, `c2-status-light`, `c2-format-number`, `c2-format-date`, `c2-sparkline`                                        |
| Opening a record                           | `c2-master-detail`, a `c2-sheet`, or a detail panel under the row (`detail-height`)                                        |

## Before adding a row of buttons

- **Jump to the last page.** Put a `c2-pagination` with `variant="simple"` and `show-first-last` in the table's `footer` slot when you know the page count. The table owns the page: listen to `page-change` on the `c2-table` (`event.detail.page`), or call `table.goToPage()`. The slotted pager does not fire its own event, and with a `dataSource` the table already requests the page. If the server only gives a next cursor, omit a last-page jump until you can resolve the end.
- **Choose the selection source.** For checked rows, bind `c2-action-bar` count to the number of selected keys and clear the table selection on `clear`. Use `c2-selection-toolbar` for a browser text range, such as a highlighted passage.
- **Undo a bulk action.** Use `c2-action-bar` to start the action. Confirm the result with a managed toast: `toast.show({ message, actionLabel: 'Undo', duration: 6000 })`. The region (`getToastRegion()`) fires `toast-action` (`event.detail.id`), dismisses the toast after the action and removes it when the time runs out. Keep the affected IDs and the inverse operation in the app. A standalone `c2-toast` with a `<c2-button slot="action">` child has no timer and stays after a click: the app hides it after Undo and when the offer expires.

## Build it

1. Declare the columns as `c2-table-column` children (`field`, `header`, `width`, `align`, `format`), not as a `<table>` or a hand-built grid. Give the table a `row-key` so selection and updates follow the record, and an `aria-label`.
2. Set `rows` as a property (an array) for data the app already holds; use `dataSource` for server-side paging, sorting and filtering, so the table asks for one block at a time. For an HTTP API, do not write the requests by hand: `restTableSource({ url, columns })` from `@c2n/data/rest.js` is that `dataSource`, and its guide (`/guides/remote-data/`) lists what the server receives and must check. Set `loading`, `error` and the `empty` slot rather than drawing those states yourself.
   For a CSV, TSV or Excel file the user picks, `readDataFile(file)` from the separate `@c2n/data` package (`npm install @c2n/data`, import `@c2n/data/file.js`) returns typed `columns` and `rows` to assign to the table. To map a file onto the app's own fields before saving it, use `c2-import-mapper` instead, which takes the names of the columns (`mapper.columns = columns.map((column) => column.field)`, `mapper.rows = rows`), and validate again on the server.
3. Format values with the column's `format` (`currency`, `date`, …) or a `renderCell` function that returns c2 elements (a `c2-badge` for a status). `renderCell` returns a Lit template, not framework markup: to render cells with the framework's own templates, mark the column `cell-slot` and render light-DOM children (`references/frameworks.md`, `get_workflow_guide` `frameworks`).
4. Put the search and filter controls in the table's `toolbar` slot, and keep the filter state in the app: it is what reloads `rows` or the `dataSource`.
5. With `selection="multiple"` and `checkbox-selection`, show a `c2-action-bar` while `selection-change` reports a selection. Run the bulk action on `getSelectedRows()` only when the table holds every row (`rows`). With a `dataSource`, add `bulk-select` so the user can choose every row, not only the loaded ones; `getSelectedRows()` returns only the loaded rows, so send the server the selected keys (`detail.value`), or, when `detail.scope` is `all`, the filter that selected them.
6. Restyle rows and cells by state with `rowPart` and `cellPart` (`c2-table::part(row-failed)`), not by styling the table's internals.

## Layout

- Columns in the order a reader identifies and then judges a row: the name or number that identifies the record first (pin it when the table scrolls sideways), then status, then figures, then dates, the row's actions last.
- Text aligns to the start, numbers and amounts to the end (`align`), with the unit in the header or the format, not repeated in each cell. For a record state in a 110px column, render one compact `c2-badge` with visible text per row. For example, use `<c2-badge tone="warning">On hold</c2-badge>`, `<c2-badge tone="info">In review</c2-badge>`, `<c2-badge tone="success">Released</c2-badge>` or `<c2-badge tone="danger">Rejected</c2-badge>`. Use `c2-status-light` with a label for live conditions such as a press being online.
- Show the columns needed to choose a row, not every field: the rest belongs to the record's page or the detail panel, or behind `c2-view-options`.
- The toolbar reads search first, then filters, with view options at the far end. The page's main action ("New order") is in the page header, marked `primary`; actions on selected rows are in the `c2-action-bar`, not in the header.
- Several row actions fold into one `c2-menu` behind a `c2-icon-button` with an `aria-label`; at most one frequent action stays visible in the row.
- Long cell text is clamped (`c2-truncate`) or wraps; it never pushes the table wider than its container.
- The `empty` slot distinguishes no records yet (say what they are and offer to create one) from no match (name the filters and offer to clear them).

For the decisions that are the same on every screen (emphasis, space, colour, states, wording), see `references/design.md` (`get_workflow_guide` `design`).

## Start from

`search_examples` with the data ("orders table", "editable grid", "grouped rows"), and `get_examples` with `view: "index"` for `c2-table`: its gallery has dozens of cards. A complete one: the Orders Admin example app (Angular), at `https://code2nguyen.github.io/web-components/examples/orders-admin-angular`: a `c2-group-table` with view options and a bulk action bar.
