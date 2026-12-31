# Recipe: a dashboard

A page of figures someone watches: KPIs, charts and short tables over a time range. Follow the usual workflow (`SKILL.md`, or `get_workflow_guide` `workflow`); this recipe names the components to look up and how they fit together. Call `get_component` for each one before writing it: no attribute here is a substitute for its API.

## Components

| Need                            | Component                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The grid of panels              | `c2-dashboard` of `c2-dash-card` panes (resizable, `storage-key` keeps the sizes); `c2-masonry` for tiles of different sizes, `c2-editable-masonry` when people rearrange them |
| A panel's surface               | the pane's own `--c2-dash-card--background`, `--c2-dash-card--border` and `--c2-dash-card--border-radius` (it is transparent at rest)                                          |
| A KPI                           | `c2-stat`, with a `c2-delta` or a `c2-sparkline` in its `trend` slot                                                                                                           |
| A chart                         | `c2-line-chart`, `c2-area-chart`, `c2-bar-chart`, … with `c2-chart-series` children (`search_components` with the question it answers)                                         |
| A ranking or a share            | `c2-bar-list`, `c2-distribution-bar`, `c2-meter`                                                                                                                               |
| A short table                   | `c2-table` with `c2-table-column` children (`references/data-tables.md`, `get_workflow_guide` `data-tables`)                                                                   |
| The time range and refresh      | `c2-time-range-picker`                                                                                                                                                         |
| Numbers and dates               | `c2-format-number`, `c2-format-date`, `c2-relative-time` ("updated 2 minutes ago")                                                                                             |
| Loading, empty and error states | `c2-skeleton` while a panel loads, `c2-status-panel` for no data or a failed request                                                                                           |

## Actual versus target

For completion against an 85% goal, use a bullet chart. The series draws the actual value, the target field places the marker and the band thresholds give the scale. Use the same units for all three. For a ranking without a target, use a bar list. For a comparison across multiple series, use a bar chart.

```html
<c2-bullet-chart
  aria-label="Completion against goal"
  label-field="metric"
  target-field="goal"
  bands-field="bands"
  data='[{"metric":"Completion (%)","actual":78,"goal":85,"bands":[60,85,100]}]'
>
  <c2-chart-series field="actual" label="Actual"></c2-chart-series>
</c2-bullet-chart>
```

## Build it

1. Lay out the page first: a `c2-page-header` with the title and the `c2-time-range-picker` in its actions, then one `c2-dashboard`. Give the dashboard a height (or `min-height`) when its rows use `fr`; use its `layouts` for narrow screens instead of your own media queries.
2. Give every `c2-dash-card` its surface through its `--c2-dash-card--*` variables on one class, the title in its `header` slot and panel actions in `actions`. A chart or table in the pane fills it, so no `height: 100%` chain is needed. (A `c2-card` inside the pane is a second box below the pane's header: use one or the other.)
3. Start a KPI row from `c2-stat` cards, not hand-built boxes: the value through `c2-format-number` in its `value` slot, and a `c2-delta` (it picks the good or bad colour) or a `c2-sparkline` in its `trend` slot.
4. Feed every panel from the same time range: reload each panel's data on the picker's `change` (a new range) and on its `refresh` (the refresh button and each auto-refresh tick, shown once `refresh-intervals` is set), showing `c2-skeleton` meanwhile.
5. Take the series colours from the theme's chart tokens (`--c2-theme--chart-series-1` to `-8`, `get_theme`), not hex literals, so dark mode works.

## Layout

- Order by the question the page answers. The KPI row comes first (three to five `c2-stat`, not eight), then the one chart that explains them in the widest pane, then breakdowns and short tables.
- One figure per `c2-stat`, with its comparison in `trend`. A stat with no comparison or target says little: add the period it is compared with in `description`.
- Every pane has a title that says what it shows and in which unit ("Revenue, EUR per day"), so a chart reads without its neighbours.
- Give panes one surface style on one class, and no second box inside. Panes in a row share a height; the grid does that when they are in the same row.
- The time range is set once, in the page header. Do not repeat a range control per pane unless a pane really has its own.
- A loading pane keeps its size (`c2-skeleton` filling it), so the grid does not jump when data arrives. An empty or failed pane says so inside itself with a `c2-status-panel`; the other panes stay.

For the decisions that are the same on every screen (emphasis, space, colour, states, wording), see `references/design.md` (`get_workflow_guide` `design`).

## Start from

`search_examples` with "dashboard", "kpi" or "stat", and `get_examples` with `view: "index"` for `c2-dashboard` and `c2-stat`. A complete one: the Signal Forge Observability example app (Next.js), at `https://code2nguyen.github.io/web-components/examples/observability-nextjs`, which lays its dashboard out with `c2-dashboard`. Other example apps show KPI rows and charts in their own layouts: take the panels from them, not the layout.
