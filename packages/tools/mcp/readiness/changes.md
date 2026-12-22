# AI readiness — changes since 3c07cb1

Full run: every component scored; the 26 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 98.6/100** (0) · component readiness 99.3 (0) · discovery 94.6 · held-out 78.2 (0) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| sankey-chart | 97.9 A | -0.2 | api/attributes-defaults | examples/attributes-shown |
| area-chart | 96.9 A | -0.1 | — | examples/attributes-shown |
| boxplot-chart | 97.8 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| bullet-chart | 97 A | -0.1 | — | examples/attributes-shown |
| butterfly-chart | 96.8 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| chord-chart | 97.9 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| depth-chart | 97.1 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| gauge-chart | 97.3 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| line-chart | 97.8 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| map-chart | 97.2 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| overlap-chart | 97 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| pie-chart | 96.8 A | -0.1 | — | examples/attributes-shown |
| pyramid-chart | 97.5 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| radar-chart | 97.2 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| radial-bar-chart | 97.7 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| sunburst-chart | 97.9 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| waterfall-chart | 97.3 A | -0.1 | api/attributes-defaults | examples/attributes-shown |
| bubble-chart | 98.2 A | 0 | — | examples/attributes-shown |
| candlestick-chart | 96.3 A | 0 | api/attributes-defaults | examples/attributes-shown |
| flow-player | 97.2 A | new | — | — |
| histogram-chart | 97.6 A | 0 | api/attributes-defaults | examples/attributes-shown |
| sparkline | 96.8 A | 0 | api/attributes-defaults | examples/attributes-shown |
| treemap-chart | 97.6 A | 0 | api/attributes-defaults | examples/attributes-shown |
| bar-chart | 97.1 A | +0.1 | api/attributes-defaults, examples/attributes-shown | — |
| scatter-chart | 96.5 A | +0.1 | api/attributes-defaults, examples/attributes-shown | — |
| flow | 98.9 A | +0.8 | examples/attributes-shown | — |

## What is still missing

### sankey-chart — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/34 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (81%): 48% shown; not: renderer, revision, series, x-field, label-field, x-type

### area-chart — 96.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (58%): 35% shown; not: points, grid, axes, y-min, y-max, zoom

### boxplot-chart — 97.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (77%): 46% shown; not: renderer, revision, series, x-field, x-type, legend-action

### bullet-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/51 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (85%): 51% shown; not: max-field, color-field, precision, renderer, revision, series

### butterfly-chart — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/33 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (57%): 34% shown; not: renderer, revision, series, x-field, x-type, legend-action

### chord-chart — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/32 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (81%): 48% shown; not: renderer, revision, series, x-field, label-field, x-type

### depth-chart — 97.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: mid, mirror, price-precision, size-precision, y-min, y-max

### gauge-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (67%): 40% shown; not: start-angle, end-angle, progress, renderer, revision, series

### line-chart — 97.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (77%): 46% shown; not: grid, axes, y-max, zoom, cursor, revision

### map-chart — 97.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/61 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (91%): 54% shown; not: region-key, projection, domain, max-zoom, renderer, revision

### overlap-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (61%): 37% shown; not: sets-field, size-field, selected, selected-set, renderer, revision

### pie-chart — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (57%): 34% shown; not: start-angle, sort, renderer, revision, series, x-field

### pyramid-chart — 97.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (72%): 43% shown; not: renderer, revision, series, x-field, x-type, legend-action

### radar-chart — 97.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (65%): 39% shown; not: min, start-angle, renderer, revision, series, x-field

### radial-bar-chart — 97.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (75%): 45% shown; not: renderer, revision, series, x-field, x-type, legend-action

### sunburst-chart — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/45 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (80%): 48% shown; not: children-field, breadcrumb, renderer, revision, series, x-field

### waterfall-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (67%): 40% shown; not: renderer, revision, series, x-field, x-type, legend-action

### bubble-chart — 98.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (85%): 51% shown; not: size-max, renderer, revision, series, x-type, legend-action

### candlestick-chart — 96.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (45%): 27% shown; not: open-field, close-field, low-field, high-field, renderer, revision

### flow-player — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### histogram-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/49 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: bar-width, bar-gap, axes, y-min, y-max, zoom

### sparkline — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (56%): 33% shown; not: grid, axes, y-min, y-max, zoom, revision

### treemap-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: children-field, renderer, revision, series, x-field, x-type

### bar-chart — 97.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: grid, axes, y-min, y-max, zoom, cursor

### scatter-chart — 96.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (51%): 31% shown; not: large, large-threshold, renderer, revision, series, label-field

### flow — 98.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **73.3/100** (hit@1 65%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | candlestick-chart, trace-waterfall, overlap-chart |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, scheduler, details |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
