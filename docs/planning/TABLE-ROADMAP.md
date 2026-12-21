# Data table roadmap

Plan agreed on 2026-12-20 after studying [AG Grid's key features](https://www.ag-grid.com/javascript-data-grid/key-features/) and [Community and Enterprise capabilities](https://www.ag-grid.com/javascript-data-grid/community-vs-enterprise/).

The goal is to make `c2-table` a complete record-oriented data grid for business applications, administrative interfaces, financial dashboards and data exploration. The first priorities are filtering, interactive column management and saved views.

## Component responsibilities

- `c2-table` owns record display, selection, sorting, filtering, column management, paging, data loading, summaries, export and existing record editing.
- `c2-group-table` owns grouped records and their aggregates. `c2-tree-table` owns hierarchical records and their rollups. `c2-flowsheet` and `c2-allocation-grid` retain their domain-specific calculations and presentation.
- `c2-pivot-table` owns pivot analysis and its configurable field list. `c2-chart` draws visualizations of table data.
- `c2-spreadsheet` owns spreadsheet-style rectangular cell selection, range copying and filling, spreadsheet shortcuts, undo/redo history, batch cell editing and selection aggregates. Those capabilities are outside the table roadmap. The table keeps its existing inline record editing, validation, change tracking and paste support.

The earlier [table variants audit](TABLE-VARIANTS.md) covers the rationale for the companion elements. All new table capabilities follow the [component foundation](../agents/component-foundation.md).

## Current baseline

The [table source](../../packages/components/table/src/table.ts), [public types](../../packages/components/table/src/table-types.ts), and [table gallery](../../apps/ui/src/content/gallery/table.mdx) already cover the following capabilities.

| Area        | Available today                                                                                                                      | Remaining opportunity                                                                     |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Filtering   | Per-column include/exclude filters, searchable value lists, local value counts, serializable `filters` and remote filtering requests | Typed conditions, global search, advanced filters, inline filter row, remote value lookup |
| Columns     | Declarative and array definitions, generated columns from rows, stable IDs, sizing, pinning, visibility, renderers and formats       | Interactive management, auto-fit, grouped headers, computed value getter                  |
| Sorting     | Single and multiple sorts, custom comparators                                                                                        | Configurable sort cycles                                                                  |
| Selection   | Single or multiple rows, checkboxes, page/all selection                                                                              | Conditional row selectability                                                             |
| Views       | Independently configurable filters, sorting, page, selection and column definitions                                                  | Unified serializable view state, column width/order persistence and reset                 |
| Editing     | Typed editors, custom editors, row rules, validation, changes and row operations                                                     | Existing record editing is adequate for this roadmap                                      |
| Export      | `c2-pivot-table` has a CSV API, and `c2-table` has toolbar and footer action slots                                                   | Table CSV/TSV and optional Excel export                                                   |
| Analytics   | Summary row, group and tree companions, pivot table, row detail, baseline comparisons                                                | Interactive grouping, remote aggregation and chart composition                            |
| Performance | Windowed rows, remote blocks, paging, realtime highlights and animations                                                             | Horizontal virtualization, variable-height virtualization and incremental updates         |

## Implementation plan

### Phase 1 — Filtering and search (P0)

Implemented on 2026-12-20. The legacy value list, typed conditions, optional inline controls, renderer and slot overrides, global search, shared advanced filter tree and remote facet queries use the same applied model.

- [x] Add typed column filters for text, number, date, boolean and set values, with empty/not-empty conditions. Support equality, containment, prefixes/suffixes, numeric/date comparisons and ranges where applicable. Infer sensible defaults from a column's format or options while allowing an explicit type. Keep `filterable` with no new configuration compatible with today's value filter.
- [x] Add compound column conditions and custom filter renderers. Extend the existing serializable `TableFilters` shape compatibly, including persisted `{ include, exclude }` entries. Use one filter evaluation path for the grid and its facets.
- [x] Allow the application to provide its own filtering UI. Offer a column-level `renderFilter` function (receiving the column, current filter, draft/apply/clear/close callbacks and choices) and a named column filter slot for framework-authored markup. Expose column filter getter, setter and clear methods plus `filter-change` so a toolbar, drawer or entirely external UI can drive the same filter model without enabling the built-in header controls. Keep the table's popover anchoring, focus and keyboard behavior when replacing its contents.
- [x] Add global search across configured columns, with a declarative property and an example slotted `c2-search-field`. Combine it with column filters before sorting, grouping, summaries and pagination. Support a clear action and accurate result counts.
- [x] Reuse the `c2-filter-builder` rule model for advanced AND/OR/NOT conditions and nested groups. The [filter builder](../../apps/ui/src/content/components/filter-builder.mdx) already has typed operators and asynchronous choices. Share the data model and evaluation in an appropriate common module and show how to bind the builder to the table through its toolbar.
- [x] Implement optional inline filters below column headers. Keep the inputs and existing filter popover synchronized to the same applied state. Provide a replaceable rendering hook and accessible keyboard operation.
- [x] Extend the `dataSource` contract to carry typed conditions, global search and advanced filters. Add optional asynchronous lookup of distinct values and counts, with loading/error handling, cancellation or stale-response protection and preservation of selected choices. Today the remote filter button requires declared column `options`; the new lookup should also support dynamic and high-cardinality fields.
- [x] Offer filter-management examples with removable active filters, clear-all and a slotted search field. Show both local and simulated server-backed data with paging and stale-request handling.

Proposed markup, with API names subject to implementation review.

```html
<c2-table filterable sortable>
  <c2-table-column field="name" filter-type="text"></c2-table-column>
  <c2-table-column field="status" filter-type="set"></c2-table-column>
  <c2-table-column field="amount" filter-type="number"></c2-table-column>
  <c2-table-column field="created" filter-type="date"></c2-table-column>
</c2-table>
```

References: [column filters](https://www.ag-grid.com/javascript-data-grid/filtering/), [quick filter](https://www.ag-grid.com/javascript-data-grid/filter-quick/), [floating filters](https://www.ag-grid.com/javascript-data-grid/floating-filters/), [advanced filter](https://www.ag-grid.com/javascript-data-grid/filter-advanced/) and [server-side filtering](https://www.ag-grid.com/javascript-data-grid/server-side-model-filtering/).

### Phase 2 — Column management (P1)

Implemented on 2026-12-20. The column state API, drag and keyboard moves, fitting, grouped headers and menu compositions are demonstrated in the table gallery. The five table-family entry budgets were adjusted to their measured sizes (approximately 10 kB gzip growth per entry) for the new state, search and header capabilities. Typed popover UI remains lazy.

- [x] Introduce a column state model keyed by the existing stable column ID. Cover ordering, visibility, width and pinning, with public methods and events. Support both declarative child columns and array definitions, including newly added or removed columns.
- [x] Add opt-in drag-and-drop column reordering with a keyboard equivalent. Preserve pinned regions, sort/filter identity and the focused logical column across reordering.
- [x] Add automatic sizing to fit content or the available viewport, alongside the current manual resize. Define the measurement scope for remote and virtualized rows and respect column width bounds.
- [x] Add grouped, multilevel headers with optional collapsing of child columns. Account for sticky headers, pinned columns, virtualization and accessible header names.
- [x] Publish a column chooser and a column menu composition with visibility, pin/unpin, order, fit and reset actions using existing menu and checkbox components. Supply the table methods those controls need.

Candidate methods include `moveColumn()`, `setColumnVisibility()`, `pinColumn()`, `autoSizeColumn()` and `resetColumns()`. Keep the table's column state independent of author-owned light-DOM attributes.

References: [column moving](https://www.ag-grid.com/javascript-data-grid/column-moving/), [column sizing](https://www.ag-grid.com/javascript-data-grid/column-sizing/) and [column groups](https://www.ag-grid.com/javascript-data-grid/column-groups/).

### Phase 3 — Saved views, data access and export (P1)

Implemented on 2026-12-20. The review of Phases 1 and 2 also addressed stale inline filter drafts, initial remote search column IDs, restored width bounds, focus and editing after column changes, and remote custom filter slots.

- [x] Define a versioned, serializable table view state and `getState()` / `setState()` methods, with an event for user changes. Include column state, sorting, column/advanced filters, search, pagination, selection and expanded group/detail keys where supported by the component. Restore a view against updated data or column definitions with stable IDs.
- [x] Add a generic column value getter for computed values. Use the same raw value for display, filtering, sorting, aggregation and export, with formatting and renderers responsible for presentation. Document how remote sources interpret computed columns.
- [x] Add CSV and TSV export APIs, supporting filtered/sorted rows, selected rows, current page and visible columns. Allow application-specific value formatting and protect untrusted text against spreadsheet formula injection. Define the remote-data contract so exports covering the complete result set can be delegated to the application or its data source.
- [x] Evaluate Excel export as an optional, separately loaded integration. The table exposes typed `getExportData()` for application-owned workbook integrations. A bundled XLSX writer is deferred to avoid adding a file-format dependency to the table.
- [x] Publish saved-view and export toolbar examples, including persistence across a table's recreation and multiple presets. Applications own persistence, naming, permissions and downloading the exported file.

References: [grid state](https://www.ag-grid.com/javascript-data-grid/grid-state/) and [CSV export](https://www.ag-grid.com/javascript-data-grid/csv-export/).

### Phase 4 — Analytical capabilities (P2)

Started on 2026-12-20. The Phase 3 review tightened restore validation and column discovery, required an authoritative remote total for cache-only complete exports, aligned selected-record access with filtering and remote bulk selection, and prevented a changed query from inheriting whole-result selection. Completed with the analytical controls, pivot drill-down, server grouping, and the chart-from-table block.

- [x] Add configurable sort cycles and conditional row selectability, including consistent page/all selection behavior.
- [x] Compose interactive grouping controls around `c2-group-table`. Support choosing grouping fields, their order, and aggregate configuration using its existing grouping model.
- [x] Define optional remote grouping and aggregation contracts for the relevant companion components. Remote groups must report their own totals, group counts, children and selection semantics. The plain table already delegates sorting and filtering, and can supply remote summaries through `summaryValues`. `dataSource.getGroups()` supplies the ordered hierarchy, record ranges, server aggregates and eligible counts; the existing row source loads visible record blocks. Whole-group and whole-result selection use complete eligible keys when supplied, with loaded-key selection available otherwise.
- [x] Compose a pivot analysis view using `c2-pivot-table` and a table for record drill-down. Use the pivot component's existing field list and aggregate model.
- [x] Create a [chart-from-table block](../../apps/ui/src/blocks/chart-from-table/) using the table's selected or filtered record data with `c2-bar-chart` (P3). The seven framework exports and Next.js consumer fixture are verified.

References: [row grouping](https://www.ag-grid.com/javascript-data-grid/grouping/), [aggregation](https://www.ag-grid.com/javascript-data-grid/aggregation/), [pivoting](https://www.ag-grid.com/javascript-data-grid/pivoting/) and [integrated charts](https://www.ag-grid.com/javascript-data-grid/integrated-charts/).

### Phase 5 — Performance (P2)

- [x] Measure horizontal virtualization on wide tables, including pinned columns, grouped headers and framework-rendered cell slots. `virtual-columns` windows body cells on content-independent tracks and reports their IDs in `range-change`. Headers, summaries, pinned and focused cells retain their logical positions.
- [x] Evaluate variable-height row virtualization. Known-height details stay virtualized, and the window searches their offsets in logarithmic time. Arbitrary wrapped heights require measured row offsets, anchoring during measurement, and invalidation on column resizing. Retain the current wrapped layout until that work can be verified independently.
- [x] Add key-based incremental row updates or transactions for high-frequency data. `applyRowTransaction` validates the entire operation, preserves immutable records and updates the flat sorted/filtered view incrementally when its inputs are stable.
- [x] Compare the resulting performance with the existing table benchmarks in `packages/components/table/test/`, including flat, grouped, pinned and remote tables at realistic data sizes.

**Phase 5 measurements (Chromium, 2026-12-20).** The new benchmark runs with `pnpm run bench:table packages/components/table/test/table.phase5.bench.spec.ts`. The median of three runs uses 122 columns, pinned edges, grouped headers and a framework-style slotted cell every fourth column. Local datasets hold 10,000 rows, the remote source holds 250,000.

| Case    | Mount, all → windowed | Scroll, all → windowed | Mounted body cells, all → windowed |
| ------- | --------------------: | ---------------------: | ---------------------------------: |
| Flat    |        90.3 → 15.7 ms |         78.7 → 17.5 ms |                        3,172 → 364 |
| Grouped |        84.7 → 18.2 ms |         81.5 → 14.6 ms |                        3,050 → 350 |
| Remote  |        92.0 → 15.3 ms |        110.9 → 33.8 ms |                        3,172 → 364 |

Twenty-five updates to a sorted and filtered 100,000-row dataset took 328 ms by replacing the array and 24.8 ms using transactions after building the key index. Sorting 250,000 rows took 52.2 ms after optimizing the ordinary field accessor (703.8 ms before the optimization). The 1,000-row wrapped mount measured 86.4 ms against 1.3 ms for the uniform window; the older wrapped benchmark baseline is 13.5 ms and still exceeds its tolerance. With 5,000 known-height expanded panels in 10,000 rows, scrolling to row 8,000 took 5 ms and kept 28 body rows mounted. The old baseline remains intact for further wrapped-layout investigation.

References: [DOM virtualization](https://www.ag-grid.com/javascript-data-grid/dom-virtualisation/) and [high-frequency updates](https://www.ag-grid.com/javascript-data-grid/data-update-high-frequency/).

### Stabilization

- [x] Add opt-in measured row heights (`virtual="variable"`) for flat and tree tables, including wrapped content, pinned columns, local and remote data, dynamic detail panels, stable scroll anchoring, and keyboard navigation. Leave the existing uniform and full layouts available; grouped sticky headers and intrinsic column widths use those paths.
- [x] Review the combined filtering, sorting, selection, grouping and state APIs. Late custom filter slots now enable their header and inline controls, and invalid persisted state is rejected before the active view changes.
- [x] Verify custom filter and cell rendering in React, Vue, Angular and Svelte, including framework-owned slot content in the measured window. The table consumer fixtures build each framework and exercise both filter slots, distant scrolling and the reported cell-slot range.
- [x] Stress-test combined large datasets, remote grouping, pinned columns and realtime transactions. A 100,000-row, 83-data-column remote group source verifies bounded row and cell windows, filtering, refresh and state restoration. A 10,000-row local grouped feed verifies transaction rollups and preserved selection.
- [x] Complete branch-level release review and prepare the pull request. The full branch and follow-up reviews are complete. All 26 pre-PR gates passed, including 1,256 changed-component Chromium tests and 758 unit tests. The affected cross-browser suites passed 940 tests, followed by 12 focused date and choice tests. The full repository browser run passed 16,771 of 18,212 cases with 1,424 expected skips and 17 failures in other components. Five failures passed on a serial rerun, and all 12 persistent failures reproduced on unmodified `develop` (3313af144). Four framework consumer builds, the component and docs builds, CSS and slot documentation, bundle size, published manifests, app markup, lifecycle, reachability and MCP smoke passed. The default table-family MCP responses now fit their response budget, with explicit requests for the full sections available.

**Measured-row benchmark (Chromium, 2026-12-20).** Three-run median for wrapped text with independent column widths, measured using identical records and comparing the existing full layout with `virtual="variable"`.

|   Rows | Mount, full → measured | Distant scroll, full → measured | Mounted rows, full → measured |
| -----: | ---------------------: | ------------------------------: | ----------------------------: |
|  1,000 |          50.9 → 2.4 ms |                  16.1 → 29.6 ms |                    1,000 → 13 |
| 10,000 |         557.7 → 1.7 ms |                  56.9 → 31.5 ms |                   10,000 → 13 |

Measured rows use a sparse prefix-sum index with estimates for unvisited rows, ResizeObserver for content changes, and explicit scroll anchoring. These platform features are supported by the repository's browser window. The uniform controller also refreshes its range before rendering when mode, count, height or overscan changes.

**Legacy benchmark investigation.** The original harness timed only the first Lit render, omitting follow-up rendering that mounts the initial uniform window. Unmodified `develop` also took 78.3 ms for the 1,000-row full wrapped layout against the historical 13.5 ms baseline from a different machine. The harness now times through the settled render and final layout. On the same machine, using the same corrected harness, the baseline from `develop` (3313af144) and the feature branch measured:

| Workload                     |  Develop | Feature branch |
| ---------------------------- | -------: | -------------: |
| 1,000-row uniform mount      |   5.6 ms |         5.0 ms |
| 250,000-row uniform mount    |   5.3 ms |         5.1 ms |
| 100 streamed row updates     |  63.9 ms |        67.8 ms |
| Sort 250,000 rows            | 184.5 ms |        50.8 ms |
| 1,000-row full wrapped mount |  84.4 ms |        87.2 ms |

All 12 workloads fall within the existing tolerance using the corrected measurement, with the largest increase approximately 10%. The checked-in benchmark baseline was recorded from the unmodified develop source with this harness; its tolerance remains unchanged.

**Release review benchmark.** After fixing the code review findings, the combined legacy and Phase 5 benchmark suite passed all 19 tests. The 250,000-row uniform mount measured 4.9 ms and sorting the dataset took 50.8 ms. A 10,000-row wrapped mount measured 584.4 ms with the full layout and 2.1 ms with measured virtualization (13 rows, distant scroll 28.7 ms). The wide flat, grouped and remote windows mounted 364, 350 and 364 body cells respectively, and 25 transactions on 100,000 rows took 23.2 ms compared with 311.3 ms for replacement.

## Implementation principles and delivery checks

- Preserve existing table defaults and public APIs. Extend the current model so stored filters and column definitions continue to work.
- Keep generic table features in the base and specialized operations in the relevant companions. Reuse existing c2 elements within interfaces and load optional functionality lazily.
- Provide declarative markup and in-memory state where applicable, plus consistent typed request/result contracts for remote data. The application supplies remote operations.
- Use action zones for application commands. Add reusable compositions for search, column selection, filter summaries, saved views, export and analytics in the gallery or Blocks collection.
- For each implemented feature, document the API, messages, CSS variables and parts as applicable. Add gallery demonstrations, verify keyboard and screen-reader behavior, and ensure the generated manifest, MCP registry and docs expose the feature. Run the relevant component tests, build and repository checks described in [changing a component](../agents/changing-a-component.md).

**Delivery order:** Complete filtering and interactive column management first, then saved views and export. Start the more advanced analytical and performance work after those foundations are in place.
