# AI readiness — changes since 402a3e1

Scored 34 new or modified components; the other 236 keep their last score. Full report: [report.md](report.md).

**AI readiness 98.2/100** (-0.1) · component readiness 98.6 (-0.1) · discovery 94.6 · held-out 76.3 (-0.5) · agent 100 · lab requirements 70.4 (-2.9, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| tree-table | 91.6 A | -4.9 | — | examples/attributes-shown, examples/usage, composition/related-documented |
| flowsheet | 91.3 A | -4.7 | — | examples/usage, composition/related-documented |
| allocation-grid | 92.2 A | -4.2 | — | examples/attributes-shown, examples/usage, composition/related-documented |
| group-table | 93 A | -3.1 | examples/attributes-shown | examples/usage, composition/related-documented |
| spreadsheet | 95.8 A | -2.9 | — | examples/usage |
| aging-table | 97.2 A | -2.8 | — | examples/usage |
| pivot-table | 97.2 A | -2.8 | — | examples/usage |
| table | 98.3 A | -0.6 | — | composition/related-documented |
| area-chart | 89.9 B | 0 | — | — |
| bar-chart | 89.5 B | 0 | — | — |
| boxplot-chart | 90 A | 0 | — | — |
| bubble-chart | 89.2 B | 0 | — | — |
| bullet-chart | 92.2 A | 0 | — | — |
| butterfly-chart | 89 B | 0 | — | — |
| candlestick-chart | 89 B | 0 | — | — |
| chord-chart | 88.5 B | 0 | — | — |
| depth-chart | 90.8 A | 0 | — | — |
| filter-builder | 100 A | 0 | — | — |
| gauge-chart | 90.1 A | 0 | — | — |
| heatmap-chart | 92.5 A | 0 | — | — |
| histogram-chart | 92.2 A | 0 | — | — |
| line-chart | 93.8 A | 0 | — | — |
| map-chart | 91.4 A | 0 | — | — |
| overlap-chart | 91.9 A | 0 | — | — |
| pie-chart | 90 A | 0 | — | — |
| pyramid-chart | 89.5 B | 0 | — | — |
| radar-chart | 89.8 B | 0 | — | — |
| radial-bar-chart | 89.8 B | 0 | — | — |
| sankey-chart | 91.3 A | 0 | — | — |
| scatter-chart | 89.8 B | 0 | — | — |
| sparkline | 91 A | 0 | — | — |
| sunburst-chart | 92.9 A | 0 | — | — |
| treemap-chart | 92.8 A | 0 | — | — |
| waterfall-chart | 89.5 B | 0 | — | — |

## What is still missing

### tree-table — 91.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (46%): 27% shown; not: aria-labelledby, columns, sort, multi-sort, sortable, sort-cycle
- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-spinner

### flowsheet — 91.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (40%): 24% shown; not: readings-field, observations, times, group-display, subtotal-label, hide-grand-total
- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-spinner

### allocation-grid — 92.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (44%): 26% shown; not: group-display, subtotal-label, hide-grand-total, expanded-groups, groups-collapsed, empty-group-label
- **Composition knowledge · Other components it is shown with are named in its docs** (67%): 1/3 missing: c2-spinner

### group-table — 93 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (51%): 31% shown; not: hide-grand-total, expanded-groups, empty-group-label, aria-labelledby, columns, sort
- **Composition knowledge · Other components it is shown with are named in its docs** (80%): 1/5 missing: c2-spinner

### spreadsheet — 95.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (93%): 1/15 missing: styles
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### aging-table — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### pivot-table — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### table — 98.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Composition knowledge · Other components it is shown with are named in its docs** (83%): 1/6 missing: c2-skeleton

### area-chart — 89.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: grid, axes, zoom, cursor, revision, series
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-area-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bar-chart — 89.5 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (50%): 30% shown; not: bar-gap, grid, axes, y-min, y-max, zoom
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### boxplot-chart — 90 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (71%): 43% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-boxplot-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bubble-chart — 89.2 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/45 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (80%): 48% shown; not: y-scale, renderer, revision, series, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bubble-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bullet-chart — 92.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/52 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: max-field, color-field, precision, renderer, revision, series
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bullet-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### butterfly-chart — 89 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/34 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (51%): 30% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-butterfly-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### candlestick-chart — 89 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (75%): 45% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-candlestick-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### chord-chart — 88.5 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/33 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: renderer, revision, series, x-field, label-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-chord-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### depth-chart — 90.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (61%): 37% shown; not: mid, mirror, price-precision, size-precision, y-min, y-max
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-depth-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### gauge-chart — 90.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: pointer, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-gauge-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### heatmap-chart — 92.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/54 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (97%): 58% shown; not: aggregate, group-order, week-start, legend-interaction, scale-filter, renderer
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-heatmap-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### histogram-chart — 92.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/50 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (58%): 35% shown; not: bin-count, bar-width, bar-gap, grid, axes, y-min
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-histogram-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### line-chart — 93.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (92%): 55% shown; not: grid, axes, cursor, revision, series, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-line-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### map-chart — 91.4 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/62 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (86%): 52% shown; not: region-key, projection, domain, max-zoom, renderer, revision
- **Composition knowledge · Named slots used in an example** (67%): 2/6 missing: c2-map-chart[tooltip], c2-map-chart[empty]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### overlap-chart — 91.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (51%): 31% shown; not: sets-field, size-field, selected, selected-set, renderer, revision
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-overlap-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### pie-chart — 90 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: start-angle, sort, renderer, revision, series, x-field
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-pie-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### pyramid-chart — 89.5 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (61%): 37% shown; not: sort, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-pyramid-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### radar-chart — 89.8 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (68%): 41% shown; not: min, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-radar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### radial-bar-chart — 89.8 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (65%): 39% shown; not: max, start-angle, renderer, revision, series, x-field
- **Composition knowledge · Named slots used in an example** (86%): 1/7 missing: c2-radial-bar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sankey-chart — 91.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: renderer, revision, series, x-field, label-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-sankey-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### scatter-chart — 89.8 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (68%): 41% shown; not: large, large-threshold, renderer, revision, series, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-scatter-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sparkline — 91 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (58%): 35% shown; not: grid, axes, y-min, y-max, zoom, revision
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-sparkline[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sunburst-chart — 92.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/46 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (70%): 42% shown; not: children-field, labels, breadcrumb, renderer, revision, series
- **Composition knowledge · Named slots used in an example** (86%): 1/7 missing: c2-sunburst-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### treemap-chart — 92.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (71%): 43% shown; not: children-field, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-treemap-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### waterfall-chart — 89.5 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (60%): 36% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-waterfall-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **70.4/100** (hit@1 61%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, overlap-chart, depth-chart |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, scheduler, details |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
| pricing-page/R4: On a phone the cards stack, Team first, and the comparison table scrolls sideways in its frame with the feature column kept visible. | table, card | 3 | group-table, allocation-grid, table |
