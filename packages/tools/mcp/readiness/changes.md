# AI readiness — changes since 28c530d

Scored 35 new or modified components; the other 239 keep their last score. Full report: [report.md](report.md).

**AI readiness 98.1/100** (0) · component readiness 98.4 (-0.1) · discovery 94.3 · held-out 76 (0) · agent 100 · lab requirements 70.4 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| button | 99.5 A | -0.5 | — | examples/attributes-shown |
| text-field | 98.6 A | -0.3 | — | — |
| area-chart | 89.7 B | 0 | — | — |
| bar-chart | 90.3 A | 0 | — | — |
| boxplot-chart | 89.9 B | 0 | — | — |
| bubble-chart | 89.1 B | 0 | — | — |
| bullet-chart | 92.1 A | 0 | — | — |
| butterfly-chart | 88.9 B | 0 | — | — |
| candlestick-chart | 88.9 B | 0 | — | — |
| chord-chart | 88.5 B | 0 | — | — |
| depth-chart | 90.6 A | 0 | — | — |
| form | 100 A | 0 | — | — |
| gauge-chart | 90 A | 0 | — | — |
| heatmap-chart | 92.5 A | 0 | — | — |
| histogram-chart | 92 A | 0 | — | — |
| hold-button | 88.7 B | 0 | — | — |
| line-chart | 93.6 A | 0 | — | — |
| map-chart | 91.4 A | 0 | — | — |
| mention-field | 90.2 A | new | — | — |
| mention-textarea | 99.2 A | new | — | — |
| overlap-chart | 91.8 A | 0 | — | — |
| page-header | 98.4 A | 0 | — | — |
| pie-chart | 90 A | 0 | — | — |
| progress-button | 90.1 A | new | — | — |
| pyramid-chart | 89.4 B | 0 | — | — |
| radar-chart | 89.7 B | 0 | — | — |
| radial-bar-chart | 89.8 B | 0 | — | — |
| sankey-chart | 91.3 A | 0 | — | — |
| scatter-chart | 89.7 B | 0 | — | — |
| selection-toolbar | 100 A | 0 | — | — |
| sparkline | 90.9 A | 0 | — | — |
| sunburst-chart | 92.8 A | 0 | — | — |
| textarea | 100 A | 0 | — | — |
| treemap-chart | 92.7 A | 0 | — | — |
| waterfall-chart | 89.4 B | 0 | — | — |

## What is still missing

### button — 99.5 (A)

- **Usage examples · Attributes demonstrated in examples** (90%): 54% shown; not: selected, toggle, type, value, name, aria-haspopup

### text-field — 98.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### area-chart — 89.7 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/46 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (64%): 39% shown; not: grid, axes, y2-min, y2-max, zoom, cursor
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-area-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bar-chart — 90.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/47 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: bar-gap, grid, axes, y2-min, zoom, cursor
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### boxplot-chart — 89.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-boxplot-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bubble-chart — 89.1 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/46 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (78%): 47% shown; not: y-scale, renderer, revision, series, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bubble-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bullet-chart — 92.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/53 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (82%): 49% shown; not: max-field, color-field, precision, renderer, revision, series
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bullet-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### butterfly-chart — 88.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (49%): 29% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-butterfly-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### candlestick-chart — 88.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: renderer, revision, series, x-field, x-type, legend-action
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

### depth-chart — 90.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (58%): 35% shown; not: mid, mirror, price-precision, size-precision, y-min, y-max
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-depth-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### gauge-chart — 90 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/45 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (72%): 43% shown; not: pointer, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-gauge-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### heatmap-chart — 92.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/54 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (97%): 58% shown; not: aggregate, group-order, week-start, legend-interaction, scale-filter, renderer
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-heatmap-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### histogram-chart — 92 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/53 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (54%): 33% shown; not: bin-count, bar-width, bar-gap, grid, axes, y-min
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-histogram-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### hold-button — 88.7 (B)

- **Usage examples · Attributes demonstrated in examples** (52%): 31% shown; not: selected, toggle, type, value, name, aria-label
- **Composition knowledge · Named slots used in an example** (20%): 4/5 missing: c2-hold-button[success-icon], c2-hold-button[error-icon], c2-hold-button[suffix-icon], c2-hold-button[running-icon]

### line-chart — 93.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/45 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (89%): 53% shown; not: grid, axes, y2-min, y2-max, cursor, revision
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-line-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### map-chart — 91.4 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/62 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (86%): 52% shown; not: region-key, projection, domain, max-zoom, renderer, revision
- **Composition knowledge · Named slots used in an example** (67%): 2/6 missing: c2-map-chart[tooltip], c2-map-chart[empty]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### mention-field — 90.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: readonly, disabled, error, minlength, pattern, type
- **Composition knowledge · Named slots used in an example** (20%): 4/5 missing: c2-mention-field[suffix-icon], c2-mention-field[clear-icon], c2-mention-field[help-icon], c2-mention-field[supporting-text]

### mention-textarea — 99.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: cols, wrap, autocomplete, disabled, readonly, required

### overlap-chart — 91.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (50%): 30% shown; not: sets-field, size-field, selected, selected-set, renderer, revision
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-overlap-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### page-header — 98.4 (A)

- **Usage examples · Attributes demonstrated in examples** (67%): 40% shown; not: parent-href, parent-label, more-actions-label

### pie-chart — 90 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (71%): 43% shown; not: start-angle, sort, renderer, revision, series, x-field
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-pie-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### progress-button — 90.1 (A)

- **Usage examples · Attributes demonstrated in examples** (33%): 20% shown; not: disabled, selected, toggle, type, value, name
- **Composition knowledge · Named slots used in an example** (40%): 3/5 missing: c2-progress-button[prefix-icon], c2-progress-button[suffix-icon], c2-progress-button[running-icon]

### pyramid-chart — 89.4 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (60%): 36% shown; not: sort, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-pyramid-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### radar-chart — 89.7 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (66%): 39% shown; not: min, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-radar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### radial-bar-chart — 89.8 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: max, start-angle, renderer, revision, series, x-field
- **Composition knowledge · Named slots used in an example** (86%): 1/7 missing: c2-radial-bar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sankey-chart — 91.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: renderer, revision, series, x-field, label-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-sankey-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### scatter-chart — 89.7 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (66%): 39% shown; not: large, large-threshold, renderer, revision, series, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-scatter-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sparkline — 90.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (56%): 33% shown; not: grid, axes, y-min, y-max, y2-min, y2-max
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-sparkline[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sunburst-chart — 92.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/47 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: children-field, labels, breadcrumb, renderer, revision, series
- **Composition knowledge · Named slots used in an example** (86%): 1/7 missing: c2-sunburst-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### treemap-chart — 92.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: children-field, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-treemap-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### waterfall-chart — 89.4 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-waterfall-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

