# AI readiness — changes since b4e3832

Scored 25 new or modified components; the other 245 keep their last score. Full report: [report.md](report.md).

**AI readiness 98.3/100** (0) · component readiness 98.7 (0) · discovery 94.6 · held-out 76.8 (0) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| area-chart | 89.9 B | 0 | — | — |
| bar-chart | 89.5 B | 0 | — | — |
| boxplot-chart | 90 A | 0 | — | — |
| bubble-chart | 89.2 B | 0 | — | — |
| bullet-chart | 92.2 A | 0 | — | — |
| butterfly-chart | 89 B | 0 | — | — |
| candlestick-chart | 89 B | 0 | — | — |
| chord-chart | 88.5 B | 0 | — | — |
| depth-chart | 90.8 A | 0 | — | — |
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

