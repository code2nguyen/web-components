# Variant audit: which features should be a component of their own

On 2026-12-30 every component was read against one criterion, set by the maintainer:

- a feature that **can work alone** and **costs a lot of code** becomes a variant: a companion element that extends the base, with its own import;
- a feature that is **simple**, or that **needs another feature** of the component, stays inside.

The rule itself is in [`component-foundation.md`](../agents/component-foundation.md) ("Variants are companion elements"). `c2-table` was sorted the same way earlier ([`TABLE-VARIANTS.md`](TABLE-VARIANTS.md)). Every split removes published attributes from the base, so it ships in a breaking release. The maintainer approved the fifteen clear cases on 2026-12-30 and all of them are done; those under "Split later, or decide first" still need a decision.

Sizes are gzipped source (TypeScript, SCSS and messages, comments left out) and the share is of the component's own source. They rank the candidates; the built size is a little over half of them. Measure the bundle again before and after a split, as rule 4 of the [action plan](COMPONENT-ACTION-PLAN.md#rules-for-every-step) asks.

## Done with this rule

| Base                           | Variant                                             | Effect on the base                                                                                                       |
| ------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `c2-button`                    | `c2-progress-button`, `c2-hold-button`              | keeps a small hook; the feature weighed more than the button                                                             |
| `c2-textarea`, `c2-text-field` | `c2-mention-textarea`, `c2-mention-field`           | unchanged                                                                                                                |
| `c2-chat-message-list`         | `c2-chat-history`                                   | 4.3 kB built instead of 9.0; the history costs 10.2                                                                      |
| `c2-markdown`                  | `c2-streaming-markdown`                             | 9.5 kB built instead of 12.1; the streaming element costs 13.3                                                           |
| `c2-mind-map`                  | `c2-mind-map-editor`                                | 13.5 kB built instead of 19.7; the editor costs 22.1. Folding stays in the base without a history, which the editor adds |
| `c2-todo-list`                 | `c2-custom-todo-list`                               | 20.1 kB built instead of 28.6; the custom list costs 31.9. The task icon picker stays in the base                        |
| `c2-bar-chart`                 | none: lines over the bars stay (`type` of a series) | under 1 kB of 56 kB, and they need its axes, groups and stacks                                                           |
| `c2-page-header`               | `c2-condensing-page-header`                         | 6.9 kB built instead of 9.8; the condensing header costs 10.9                                                            |
| `c2-recurrence-editor`         | `c2-cron-editor`                                    | 14.4 kB built instead of 15.8; the cron editor costs 17.3                                                                |
| `c2-flow`                      | `c2-flow-editor`                                    | 44.2 kB built instead of 56.8; the editor costs 60.4                                                                     |
| `c2-float-button`              | `c2-speed-dial`                                     | 2.3 kB built instead of 6.8; the dial costs 7.8                                                                          |
| `c2-avatar`                    | `c2-editable-avatar`                                | 5.1 kB built instead of 6.6; the editable one costs 7.9                                                                  |
| `c2-tree`                      | `c2-sortable-tree`                                  | 11.8 kB built instead of 17.5; the sortable one costs 23.1                                                               |
| `c2-masonry`                   | `c2-editable-masonry`                               | 7.2 kB built instead of 11.9; the editable one costs 13.8                                                                |
| `c2-pagination`                | `c2-table-pagination`                               | 7.3 kB built instead of 8.3, and no `@c2n/select` (11.4 more)                                                            |
| `c2-slider`                    | `c2-range-slider`                                   | 4.9 kB built instead of 7.0; the range slider is 8.3                                                                     |
| `c2-search-field`              | `c2-recent-search-field`                            | 4.9 kB built instead of 6.9, and no `@c2n/overlay` (3.4 more)                                                            |
| `c2-password-field`            | `c2-new-password-field`                             | 4.8 kB built instead of 8.2; the new password field is 9.6                                                               |

## Split later, or decide first

They pass the criterion, but the cut is deep, the gain small, or many places use them.

| Base                  | Feature                                                    | Size        | Variant                 | Why not first                                                                                  |
| --------------------- | ---------------------------------------------------------- | ----------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `c2-spreadsheet`      | formulas, which `plain-table` switches off                 | 8.1 kB, 28% | `c2-editable-table`     | reversed: the plain table becomes the base. Undo, paste and row insertion all rewrite formulas |
| `c2-reorder-list`     | `swipeable`, `swipe-actions`                               | 3.0 kB, 17% | `c2-swipe-list`         | one pointer session decides between a swipe and a drag; `c2-todo-list` uses it                 |
| `c2-button-group`     | `selection`, `value`, `appearance="segmented"`             | 2.3 kB, 37% | `c2-toggle-group`       | used across the library and by most apps: the largest migration here                           |
| `c2-week-planner`     | painting hours: `paint`, `ranges`, `copyDay()`             | 2.2 kB, 16% | `c2-schedule-painter`   | `ranges` also shows without `paint`; the gestures are already lazy                             |
| `c2-rich-text-editor` | `merge-fields`, `insertMergeField()`                       | 2.2 kB, 15% | `c2-merge-field-editor` | nodes, plugins and keys all need hooks                                                         |
| `c2-pivot-table`      | `configurable` field list                                  | 2.2 kB, 18% | `c2-pivot-builder`      | `c2-aging-table` extends the same base and offers it too                                       |
| `c2-heatmap-chart`    | `layout="calendar"`                                        | 2.2 kB, 5%  | `c2-calendar-heatmap`   | a data shape of its own, but a small share of the chart                                        |
| `c2-select`           | `searchable`, `creatable`                                  | 2.0 kB, 22% | `c2-search-select`      | people expect it as an attribute, and it lives inside the panel: leans to stay                 |
| `c2-barcode`          | `format="datamatrix"`                                      | 1.9 kB, 25% | `c2-data-matrix`        | could load lazily with no break                                                                |
| `c2-view-options`     | saved views: `views`, `view-id`                            | 1.5 kB, 16% | `c2-saved-views`        | saves what the sections of the base edit, so it hardly works alone                             |
| `c2-meter`            | `segments`, `overage`                                      | 1.1 kB, 28% | `c2-segmented-meter`    | small in bytes                                                                                 |
| `c2-progress`         | `marks`, `renderMark`                                      | 0.9 kB, 22% | `c2-milestone-progress` | small in bytes                                                                                 |
| `c2-flow`             | messages: `send()`, `recording`                            | 5.7 kB, 12% | `c2-flow-simulation`    | two variants of one base cannot be combined, and the docs use both: decide after **variant-2** |
| `c2-description-list` | comparing columns: `differences-only`, `column-selectable` | 2.9 kB, 35% | `c2-comparison-list`    | the item needs a variant too                                                                   |
| `c2-image-annotator`  | drawing, unused when only reviewing                        | 4.2 kB, 40% | base `c2-image-review`  | breaks nothing, but worth it only if apps review without drawing                               |
| `c2-scheduler`        | finding a time: `proposal`, `findFreeTime`                 | 1.7 kB, 10% | `c2-meeting-scheduler`  | under the guide size and tied to the bar gesture                                               |

## Smaller downloads without a split

Nothing breaks: the code moves behind an `import()` or its own entry.

- `c2-log-viewer`: the find bar (4.7 kB). `c2-spreadsheet`: the right-click menu (3 kB) and formula help (3.3 kB).
- Every chart: `area-select` (2.1 kB), which only some of them offer. `c2-pan-zoom`: the `minimap` (2.2 kB). `c2-month-planner`: the drag gestures (1.7 kB).
- Packages an optional feature imports for everyone: `@c2n/autocomplete` in `c2-address-field` (`provider`), `@c2n/menu` in `c2-page-header` (folded actions), `@c2n/qr-code` in `c2-share-sheet`, `@c2n/date-time-picker` in `c2-quick-time-menu`, `@c2n/text-field` in `c2-virtual-list` (`searchable`), `@c2n/json-form` in `c2-json-editor` (`schema`).
- Entries that pull in their siblings: `c2-google-map` (route and Street View, on purpose today: one import for the package), `c2-avatar` (`c2-avatar-group`), `c2-toast` (`c2-toast-region`).

## Looked costly, stays

Each needs the component around it: `c2-kanban` editing and cards across boards, `c2-time-input` picker, `c2-navigation-menu` mobile mode, `c2-page-editor` tables and menus, `c2-notepad` papers, `c2-tree-select` search, `c2-autocomplete` `multiple`, `c2-transcript` search, `c2-import-mapper` preview, `c2-carousel` autoplay, `c2-heatmap-chart` colour key, `c2-map-chart` layers, `c2-camera-capture` quality hints, `c2-date-selector` comparison range, `c2-keypad` `display="pin"`, `c2-angle-slider` `mode="arc"`, `c2-split-button` `mode="choice"`, and the grid features of `c2-table`.

The other packages have no feature over the guide size. Elements under 3.5 kB in all, and the less usual chart types, were judged from their documented API only.
