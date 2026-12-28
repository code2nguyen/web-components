# Docs site design review

The designer reviews every page of the docs site (`apps/ui`), and the site gets a new look. Started 2026-12-27. The rules that result are in `apps/ui/AGENTS.md` and `docs/agents/ui-design.md`; this file only tracks the work.

| Step                      | What                                                                                                                                     | State       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| 1. New look               | Two directions mocked on real pages. Chosen: "Stage", which gives the width to the components                                            | Done        |
| 2. Shared layout          | Header, tabs, section links, cards, code, API reference (filter, sections with counts, methods and properties), component directory      | Built       |
| 3. Gallery columns        | 1, 2 or 3 per row for each grid, measured at the three widths                                                                            | Built       |
| 4. Component by component | Docs, Gallery and API of each component in light, dark and on a phone, by category                                                       | Below       |
| 5. Other pages            | Blocks first (it still has the old dots, gradient and large title), then home, getting started, guides, examples, icons, blog, changelog | Not started |

A few components are products in themselves and get an opening page of their own, in the same shared frame. **Table** has one: a large grid with switches, the code that goes with them, and a page per topic. **Charts** has one: every chart by what it shows, one example to switch between three, and a page per topic. To judge next: flow, scheduler, page editor.

## For the component review

Found while building the layout. A defect of a component is listed here for a decision, not changed on the way.

- Line chart: date labels touch each other on a long time axis, year axes read "2,021" and "2,021.5", and a time axis of less than a minute repeats "8:22 AM".
- Sankey chart: labels overlap at phone width.
- Carousel, and a few other galleries: the example is written for a narrow card, and stays narrow in a wide one.
- Form: a name is squeezed to "Ada Lo" in the repeated group at 360px.
- Filter builder: the value of a chip cuts the bottom of letters such as "g".
- Gauge chart: the needle crosses the value in the middle of the Default card.
- Line chart, gauge chart and others: the title of the card and the title inside the example say the same thing.
- Date selector and progress: their gallery pages log a hydration mismatch now and then (a page script sets a property before the component has taken over its server-rendered markup, as in `HistogramExamplesRuntime.astro`).
- Table: weak contrast in the light theme (3.9 to 4.2:1) in Payroll review, Account statement and Timesheet grid (`gallery:audit`).
- Table: the filter row uses the browser's own selects and date fields, and its "Min amount" hint is cut in a narrow column.
- Table: the label of a right-aligned column does not line up with its numbers when the column can be resized.
- Table: a selected row is a very strong blue in the dark theme.
- Table: the tint of a live update is darker on a pinned column, where it is applied twice.
- Table: the text of a `status` cell sits 1px below the text of the other cells.
- Table: a checkbox cell stands about 3px too high in its row.
- Table: a click that starts an edit also selects the row.
- Table: the empty and error messages are centred on the whole width of the columns, so a table that scrolls sideways can cut them.
- Area chart: it does not start at zero on its own, so its area says too much; the pages set `y-min="0"`.
- Charts drawn by ECharts: axis labels, slice labels and tooltips do not use the font of the page (`--c2-chart--font-family` is `inherit`).
- Charts drawn by ECharts: no attribute hides the axes or the grid, as `axes` and `grid` do for line, area and bar. The phone cards of the Charts page cut them off instead.
- Gauge chart: `marks="none"` keeps the numbers of the scale, which run into the value on a small one. Without `label-field` it writes the number of the row, "0", under the value, as its own Default card shows.
- Butterfly, bubble and state timeline: the labels of the axis touch each other when narrow. State timeline: two letters and "…" for a name that has room.
- Radar chart: the name at the top is cut when the chart is low.
- Line, area and bar: `color="var(--…)"` on a series draws nothing useful, although other charts take a variable.
- Line, area and bar: after `updateData`, the names on the axis can be those of the old rows, so a bar stands above the wrong month (`COMPONENT-FEEDBACK.md`).
- Map chart: when its library cannot load it prints the browser's error, address included, where the others say "Could not load chart".
- A chart inside a `c2-tabs` that has not rendered yet keeps the light colours in dark mode (`COMPONENT-FEEDBACK.md`).
- Names mix "Address field" and "Angle Slider".

## Components

### Chart (26)

- [ ] area-chart
- [ ] bar-chart
- [ ] boxplot-chart
- [ ] bubble-chart
- [ ] bullet-chart
- [ ] butterfly-chart
- [ ] candlestick-chart
- [ ] chord-chart
- [ ] depth-chart
- [ ] gauge-chart
- [ ] heatmap-chart
- [ ] histogram-chart
- [ ] line-chart
- [ ] map-chart
- [ ] overlap-chart
- [ ] pie-chart
- [ ] pyramid-chart
- [ ] radar-chart
- [ ] radial-bar-chart
- [ ] sankey-chart
- [ ] scatter-chart
- [ ] sparkline
- [ ] state-timeline
- [ ] sunburst-chart
- [ ] treemap-chart
- [ ] waterfall-chart

### Table (8)

- [ ] aging-table
- [ ] allocation-grid
- [ ] flowsheet
- [ ] group-table
- [ ] pivot-table
- [ ] spreadsheet
- [ ] table (Docs page done)
- [ ] tree-table

### Planning (8)

- [ ] gantt
- [ ] kanban
- [ ] matrix-board
- [ ] month-planner
- [ ] notepad
- [ ] scheduler
- [ ] todo-list
- [ ] week-planner

### Editors & viewers (18)

- [ ] change-review
- [ ] code-editor
- [ ] code-viewer
- [ ] diff-viewer
- [ ] file-preview
- [ ] flow-player
- [ ] flow
- [ ] image-annotator
- [ ] image-cropper
- [ ] json-editor
- [ ] json-viewer
- [ ] log-viewer
- [ ] mind-map
- [ ] page-editor
- [ ] pan-zoom
- [ ] schema-tree
- [ ] selection-toolbar
- [ ] terminal

### Layout (27)

- [ ] accordion
- [ ] action-bar
- [ ] app-shell
- [ ] backdrop
- [ ] beam
- [ ] border-beam
- [ ] card
- [ ] carousel
- [ ] dashboard
- [ ] details
- [ ] device-frame
- [ ] floating-panel
- [ ] header
- [ ] in-view
- [ ] marquee
- [ ] masonry
- [ ] master-detail
- [ ] overflow-list
- [ ] page-header
- [ ] save-bar
- [ ] scroll-area
- [ ] separator
- [ ] split-panel
- [ ] sticky
- [ ] swipe-action
- [ ] video-grid
- [ ] visually-hidden

### Data display (48)

- [ ] attachment
- [ ] audio-player
- [ ] audio-visualizer
- [ ] avatar
- [ ] badge
- [ ] bar-list
- [ ] barcode
- [ ] chip-group
- [ ] comparison-bar
- [ ] countdown
- [ ] delta
- [ ] description-list
- [ ] distribution-bar
- [ ] file-browser
- [ ] format-date
- [ ] format-number
- [ ] google-map
- [ ] highlight
- [ ] image-compare
- [ ] image
- [ ] indicator
- [ ] kbd
- [ ] list-item
- [ ] list
- [ ] marker
- [ ] math
- [ ] mermaid
- [ ] meter
- [ ] order-book
- [ ] org-chart
- [ ] payment-card
- [ ] qr-code
- [ ] range-indicator
- [ ] relative-time
- [ ] reorder-list
- [ ] stat
- [ ] status-light
- [ ] steps
- [ ] text-annotator
- [ ] text-effect
- [ ] timeline
- [ ] trace-waterfall
- [ ] transcript
- [ ] tree
- [ ] truncate
- [ ] video-player
- [ ] video-tile
- [ ] virtual-list

### Inputs (77)

- [ ] address-field
- [ ] angle-slider
- [ ] autocomplete
- [ ] barcode-scanner
- [ ] camera-capture
- [ ] card-input
- [ ] cascader
- [ ] checkbox-group
- [ ] checkbox
- [ ] chip
- [ ] choice-matrix
- [ ] color-area
- [ ] color-select
- [ ] color-slider
- [ ] date-fields
- [ ] date-input
- [ ] date-selector
- [ ] date-strip
- [ ] date-time-picker
- [ ] document-checklist
- [ ] duration-input
- [ ] emoji-picker
- [ ] facet-list
- [ ] fieldset
- [ ] filter-builder
- [ ] form-field
- [ ] form
- [ ] fx-converter
- [ ] image-uploader
- [ ] import-mapper
- [ ] inline-edit
- [ ] input-matrix
- [ ] json-form
- [ ] key-value-editor
- [ ] keypad
- [ ] label
- [ ] mask-input
- [ ] money-input
- [ ] month-picker
- [ ] native-select
- [ ] number-input
- [ ] otp-input
- [ ] password-field
- [ ] phone-input
- [ ] promo-code-field
- [ ] quantity-picker
- [ ] query-input
- [ ] questionnaire
- [ ] quick-time-menu
- [ ] radio
- [ ] rate
- [ ] record-merge
- [ ] recurrence-editor
- [ ] rich-text-editor
- [ ] scorecard
- [ ] search-field
- [ ] secret-field
- [ ] select
- [ ] shortcut-sheet
- [ ] shortcut
- [ ] signature-pad
- [ ] slider
- [ ] switch
- [ ] tag-input
- [ ] text-field
- [ ] textarea
- [ ] theme-select
- [ ] tier-editor
- [ ] time-input
- [ ] time-range-picker
- [ ] time-slot-picker
- [ ] totp-code
- [ ] tree-select
- [ ] unit-input
- [ ] upload
- [ ] view-options
- [ ] wheel-picker

### Buttons (6)

- [ ] button-group
- [ ] button
- [ ] copy-button
- [ ] float-button
- [ ] icon-button
- [ ] split-button

### Navigation (15)

- [ ] bottom-nav
- [ ] breadcrumb
- [ ] command
- [ ] context-menu
- [ ] index-bar
- [ ] link-button
- [ ] menu
- [ ] menubar
- [ ] navigation-menu
- [ ] pagination
- [ ] side-nav
- [ ] skip-link
- [ ] tab-nav
- [ ] table-of-contents
- [ ] tabs

### Feedback (23)

- [ ] banner
- [ ] beacon
- [ ] celebration
- [ ] confirm-dialog
- [ ] hover-card
- [ ] loading-overlay
- [ ] modal
- [ ] navigation-progress
- [ ] notification-center
- [ ] overlay
- [ ] popconfirm
- [ ] progress
- [ ] scroll-progress
- [ ] share-sheet
- [ ] sheet
- [ ] skeleton
- [ ] spinner
- [ ] status-panel
- [ ] toast
- [ ] toggletip
- [ ] tooltip
- [ ] tour
- [ ] working-indicator

### Chat (9)

- [ ] chat-input
- [ ] chat-message-list
- [ ] chat-message
- [ ] citation-list
- [ ] citation
- [ ] comment-thread
- [ ] markdown
- [ ] reaction-bar
- [ ] streaming-text
