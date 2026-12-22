# AI readiness — changes since 12c7e68

Full run: every component scored; the 36 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 98.7/100** (0) · component readiness 99.3 (0) · discovery 95.1 · held-out 78.2 (-0.1) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| toggletip | 99.4 A | -0.6 | — | api/methods-described |
| hover-card | 98 A | -0.5 | — | api/methods-described |
| overlay | 98.7 A | -0.5 | — | api/methods-described |
| popconfirm | 99.3 A | -0.5 | — | api/methods-described |
| tooltip | 99.5 A | -0.5 | — | api/methods-described |
| bubble-chart | 98.2 A | 0 | api/attributes-typed | — |
| chord-chart | 98 A | 0 | api/attributes-typed | — |
| histogram-chart | 97.6 A | 0 | api/attributes-typed | — |
| map-chart | 97.3 A | 0 | api/attributes-typed | — |
| treemap-chart | 97.6 A | 0 | api/attributes-typed | — |
| area-chart | 97 A | +0.1 | api/attributes-typed | — |
| autocomplete | 99.8 A | +0.1 | api/properties-typed | — |
| bar-chart | 97 A | +0.1 | api/attributes-typed | — |
| boxplot-chart | 97.9 A | +0.1 | api/attributes-typed | — |
| bullet-chart | 97.1 A | +0.1 | api/attributes-typed | — |
| butterfly-chart | 96.9 A | +0.1 | api/attributes-typed | — |
| candlestick-chart | 96.3 A | +0.1 | api/attributes-typed | — |
| depth-chart | 97.2 A | +0.1 | api/attributes-typed | — |
| gauge-chart | 97.4 A | +0.1 | api/attributes-typed | — |
| heatmap-chart | 97.3 A | +0.1 | api/attributes-typed | — |
| line-chart | 97.9 A | +0.1 | api/attributes-typed | — |
| overlap-chart | 97.1 A | +0.1 | api/attributes-typed | — |
| pie-chart | 96.9 A | +0.1 | api/attributes-typed | — |
| pyramid-chart | 97.6 A | +0.1 | api/attributes-typed | — |
| radar-chart | 97.3 A | +0.1 | api/attributes-typed | — |
| radial-bar-chart | 97.8 A | +0.1 | api/attributes-typed | — |
| sankey-chart | 98.1 A | +0.1 | api/attributes-typed | — |
| scatter-chart | 96.4 A | +0.1 | api/attributes-typed | — |
| sparkline | 96.8 A | +0.1 | api/attributes-typed | — |
| sunburst-chart | 98 A | +0.1 | api/attributes-typed | — |
| waterfall-chart | 97.4 A | +0.1 | api/attributes-typed | — |
| flow | 98.1 A | +0.2 | api/attributes-typed | — |
| spreadsheet | 98.7 A | +0.3 | api/attributes-typed | — |
| pan-zoom | 99.7 A | +0.5 | api/attributes-typed | — |
| scheduler | 100 A | +0.5 | api/events-typed | — |
| quantity-picker | 99.4 A | +0.6 | api/attributes-typed, api/properties-typed | — |

## What is still missing

### toggletip — 99.4 (A)

- **API documentation · Public methods described** (67%): 1/3 missing: show()

### hover-card — 98 (A)

- **API documentation · Public methods described** (67%): 1/3 missing: show()
- **API documentation · Slots described** (50%): 1/2 missing: (default)

### overlay — 98.7 (A)

- **API documentation · Public methods described** (67%): 1/3 missing: show()
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: open, offset, cross-offset, disabled-cross-axis

### popconfirm — 99.3 (A)

- **API documentation · Public methods described** (67%): 1/3 missing: show()
- **Usage examples · Attributes demonstrated in examples** (95%): 57% shown; not: open, disabled, pending

### tooltip — 99.5 (A)

- **API documentation · Public methods described** (67%): 1/3 missing: show()

### bubble-chart — 98.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (87%): 52% shown; not: size-max, renderer, revision, series, x-type, legend-action

### chord-chart — 98 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/31 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: renderer, revision, series, x-field, label-field, x-type

### histogram-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/48 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 45% shown; not: bar-width, bar-gap, axes, y-min, y-max, zoom

### map-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/60 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (92%): 55% shown; not: region-key, projection, domain, max-zoom, renderer, revision

### treemap-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (75%): 45% shown; not: children-field, renderer, revision, series, x-field, x-type

### area-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (60%): 36% shown; not: points, grid, axes, y-min, y-max, zoom

### autocomplete — 99.8 (A)

- **API documentation · Property-only API typed** (83%): 1/6 missing: selectedItem

### bar-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (61%): 37% shown; not: grid, axes, y-min, y-max, zoom, cursor

### boxplot-chart — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (79%): 47% shown; not: renderer, revision, series, x-field, x-type, legend-action

### bullet-chart — 97.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/50 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (87%): 52% shown; not: max-field, color-field, precision, renderer, revision, series

### butterfly-chart — 96.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/32 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: renderer, revision, series, x-field, x-type, legend-action

### candlestick-chart — 96.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (46%): 28% shown; not: open-field, close-field, low-field, high-field, renderer, revision

### depth-chart — 97.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (65%): 39% shown; not: mid, mirror, price-precision, size-precision, y-min, y-max

### gauge-chart — 97.4 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: start-angle, end-angle, progress, renderer, revision, series

### heatmap-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/52 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend

### line-chart — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (79%): 47% shown; not: grid, axes, y-max, zoom, cursor, revision

### overlap-chart — 97.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: sets-field, size-field, selected, selected-set, renderer, revision

### pie-chart — 96.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: start-angle, sort, renderer, revision, series, x-field

### pyramid-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: renderer, revision, series, x-field, x-type, legend-action

### radar-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (67%): 40% shown; not: min, start-angle, renderer, revision, series, x-field

### radial-bar-chart — 97.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (77%): 46% shown; not: renderer, revision, series, x-field, x-type, legend-action

### sankey-chart — 98.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/33 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: renderer, revision, series, x-field, label-field, x-type

### scatter-chart — 96.4 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (48%): 29% shown; not: large, large-threshold, renderer, revision, series, label-field

### sparkline — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (57%): 34% shown; not: grid, axes, y-min, y-max, zoom, revision

### sunburst-chart — 98 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (81%): 49% shown; not: children-field, breadcrumb, renderer, revision, series, x-field

### waterfall-chart — 97.4 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: renderer, revision, series, x-field, x-type, legend-action

### flow — 98.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: no-double-click-add, fit-min-zoom, locked, selected, no-card, no-context-menu

### spreadsheet — 98.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (93%): 1/15 missing: styles

### pan-zoom — 99.7 (A)

- **API documentation · Attribute defaults stated** (86%): 2/14 missing: zoom, view

### quantity-picker — 99.4 (A)

- **API documentation · Attributes described** (93%): 1/14 missing: value
- **API documentation · Attribute defaults stated** (86%): 2/14 missing: max-total, max

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **73.3/100** (hit@1 65%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, candlestick-chart, state-timeline |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, scheduler, details |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
