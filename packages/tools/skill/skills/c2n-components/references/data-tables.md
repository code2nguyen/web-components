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

## Build it

1. Declare the columns as `c2-table-column` children (`field`, `header`, `width`, `align`, `format`), not as a `<table>` or a hand-built grid. Give the table a `row-key` so selection and updates follow the record, and an `aria-label`.
2. Set `rows` as a property (an array) for data the app already holds; use `dataSource` for server-side paging, sorting and filtering, so the table asks for one block at a time. Set `loading`, `error` and the `empty` slot rather than drawing those states yourself.
3. Format values with the column's `format` (`currency`, `date`, …) or a `renderCell` function that returns c2 elements (a `c2-badge` for a status). `renderCell` returns a Lit template, not framework markup: to render cells with the framework's own templates, mark the column `cell-slot` and render light-DOM children (`references/frameworks.md`, `get_workflow_guide` `frameworks`).
4. Put the search and filter controls in the table's `toolbar` slot, and keep the filter state in the app: it is what reloads `rows` or the `dataSource`.
5. With `selection="multiple"` and `checkbox-selection`, show a `c2-action-bar` while `selection-change` reports a selection. Run the bulk action on `getSelectedRows()` only when the table holds every row (`rows`). With a `dataSource`, add `bulk-select` so the user can choose every row, not only the loaded ones; `getSelectedRows()` returns only the loaded rows, so send the server the selected keys (`detail.value`), or, when `detail.scope` is `all`, the filter that selected them.
6. Restyle rows and cells by state with `rowPart` and `cellPart` (`c2-table::part(row-failed)`), not by styling the table's internals.

## Start from

`search_examples` with the data ("orders table", "editable grid", "grouped rows"), and `get_examples` with `view: "index"` for `c2-table`: its gallery has dozens of cards. A complete one: the Orders Admin example app (Angular), at `https://code2nguyen.github.io/web-components/examples/orders-admin-angular`: a `c2-group-table` with view options and a bulk action bar.
