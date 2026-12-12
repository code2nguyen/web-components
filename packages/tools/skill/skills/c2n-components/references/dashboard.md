# Recipe: a dashboard

A page of figures someone watches: KPIs, charts and short tables over a time range. Follow the usual workflow (`SKILL.md`, or `get_workflow_guide` `workflow`); this recipe names the components to look up and how they fit together. Call `get_component` for each one before writing it: no attribute here is a substitute for its API.

## Components

| Need                            | Component                                                                                                                              |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| The grid of panels              | `c2-dashboard` of `c2-dash-card` panes (resizable, `storage-key` keeps the sizes); `c2-masonry` for tiles of different sizes           |
| A panel's surface               | the pane's own `--c2-dash-card--background`, `--c2-dash-card--border` and `--c2-dash-card--border-radius` (it is transparent at rest)  |
| A KPI                           | `c2-stat`, with a `c2-delta` or a `c2-sparkline` in its `trend` slot                                                                   |
| A chart                         | `c2-line-chart`, `c2-area-chart`, `c2-bar-chart`, … with `c2-chart-series` children (`search_components` with the question it answers) |
| A ranking or a share            | `c2-bar-list`, `c2-distribution-bar`, `c2-meter`                                                                                       |
| A short table                   | `c2-table` with `c2-table-column` children (`references/data-tables.md`, `get_workflow_guide` `data-tables`)                           |
| The time range and refresh      | `c2-time-range-picker`                                                                                                                 |
| Numbers and dates               | `c2-format-number`, `c2-format-date`, `c2-relative-time` ("updated 2 minutes ago")                                                     |
| Loading, empty and error states | `c2-skeleton` while a panel loads, `c2-status-panel` for no data or a failed request                                                   |

## Build it

1. Lay out the page first: a `c2-page-header` with the title and the `c2-time-range-picker` in its actions, then one `c2-dashboard`. Give the dashboard a height (or `min-height`) when its rows use `fr`; use its `layouts` for narrow screens instead of your own media queries.
2. Give every `c2-dash-card` its surface through its `--c2-dash-card--*` variables on one class, the title in its `header` slot and panel actions in `actions`. A chart or table in the pane fills it, so no `height: 100%` chain is needed. (A `c2-card` inside the pane is a second box below the pane's header: use one or the other.)
3. Start a KPI row from `c2-stat` cards, not hand-built boxes: the value through `c2-format-number` in its `value` slot, and a `c2-delta` (it picks the good or bad colour) or a `c2-sparkline` in its `trend` slot.
4. Feed every panel from the same time range: reload each panel's data on the picker's `change` (a new range) and on its `refresh` (the refresh button and each auto-refresh tick, shown once `refresh-intervals` is set), showing `c2-skeleton` meanwhile.
5. Take the series colours from the theme's chart tokens (`--c2-theme--chart-series-1` to `-8`, `get_theme`), not hex literals, so dark mode works.

## Start from

`search_examples` with "dashboard", "kpi" or "stat", and `get_examples` with `view: "index"` for `c2-dashboard` and `c2-stat`. A complete one: the Signal Forge Observability example app (Next.js), at `https://code2nguyen.github.io/web-components/examples/observability-nextjs`, which lays its dashboard out with `c2-dashboard`. Other example apps show KPI rows and charts in their own layouts: take the panels from them, not the layout.
