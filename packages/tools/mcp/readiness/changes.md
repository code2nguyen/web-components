# AI readiness — changes since 1a74e55

Full run: every component scored; the 60 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 98.4/100** (+0.4) · component readiness 99.2 (+0.8) · discovery 93.9 · held-out 78.3 (new set) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| app-shell | 99.2 A | +0.6 | composition/slots-shown | — |
| autocomplete | 99.7 A | +1.4 | composition/slots-shown | — |
| list-item | 98.9 A | +1.4 | composition/slots-shown | — |
| questionnaire | 100 A | +1.4 | composition/slots-shown | — |
| bullet-chart | 97 A | +1.5 | examples/elements-shown, examples/attributes-shown | — |
| heatmap-chart | 98.3 A | +1.5 | examples/elements-shown | — |
| map-chart | 97.3 A | +1.5 | examples/elements-shown, examples/attributes-shown | — |
| tree | 98.7 A | +1.5 | composition/slots-shown | — |
| candlestick-chart | 96.2 A | +1.6 | examples/elements-shown, examples/attributes-shown | — |
| menu | 98.2 A | +1.6 | examples/elements-shown | — |
| tier-editor | 96.3 A | +1.6 | composition/slots-shown | — |
| inline-edit | 97 A | +1.8 | composition/slots-shown | — |
| attachment | 99.6 A | +1.9 | composition/slots-shown | — |
| form | 99.7 A | +1.9 | composition/slots-shown | — |
| key-value-editor | 100 A | +2.1 | composition/slots-shown | — |
| checkbox-group | 99.6 A | +2.2 | examples/attributes-shown, composition/slots-shown | — |
| import-mapper | 95.5 A | +2.2 | composition/slots-shown | — |
| bubble-chart | 98.2 A | +2.7 | examples/elements-shown, examples/attributes-shown | — |
| histogram-chart | 97.6 A | +2.7 | examples/elements-shown, examples/attributes-shown | — |
| pyramid-chart | 97.5 A | +2.7 | examples/elements-shown, examples/attributes-shown | — |
| sunburst-chart | 97.9 A | +2.7 | examples/elements-shown, examples/attributes-shown | — |
| butterfly-chart | 96.8 A | +2.8 | examples/elements-shown, examples/attributes-shown | — |
| change-review | 100 A | +2.8 | examples/usage | — |
| document-checklist | 97.7 A | +2.8 | examples/usage | — |
| mind-map | 100 A | +2.8 | examples/usage | — |
| radial-bar-chart | 97.7 A | +2.8 | examples/elements-shown, examples/attributes-shown | — |
| scroll-progress | 100 A | +2.8 | examples/usage | — |
| share-sheet | 100 A | +2.8 | examples/usage | — |
| skip-link | 100 A | +2.8 | examples/usage | — |
| symbols | 92 A | +2.8 | examples/gallery | — |
| tour | 96.4 A | +2.8 | examples/usage | — |
| trace-waterfall | 100 A | +2.8 | examples/usage | — |
| treemap-chart | 97.6 A | +2.8 | examples/elements-shown, examples/attributes-shown | — |
| video-player | 100 A | +2.8 | examples/usage | — |
| waterfall-chart | 97.3 A | +2.8 | examples/elements-shown, examples/attributes-shown | — |
| boxplot-chart | 97.8 A | +3 | examples/elements-shown, examples/attributes-shown | — |
| dashboard | 98.9 A | +3.2 | examples/usage, examples/attributes-shown | — |
| masonry | 100 A | +3.3 | examples/usage, examples/attributes-shown | — |
| visually-hidden | 100 A | +3.5 | examples/gallery | — |
| color-select | 99.1 A | +3.6 | examples/usage, examples/attributes-shown | — |
| menubar | 100 A | +3.6 | examples/usage, examples/attributes-shown | — |
| toast | 100 A | +3.6 | examples/elements-shown, examples/attributes-shown | — |
| chord-chart | 98 A | +3.7 | examples/elements-shown, examples/attributes-shown | — |
| comparison-bar | 100 A | +3.7 | composition/slots-shown | — |
| payment-card | 100 A | +3.7 | composition/slots-shown | — |
| sankey-chart | 98 A | +3.7 | examples/elements-shown, examples/attributes-shown | — |
| view-options | 100 A | +3.7 | composition/slots-shown | — |
| mat-icon | 98 A | +4.6 | examples/gallery | — |
| context-menu | 98.5 A | +4.9 | examples/usage, examples/attributes-shown | — |
| index-bar | 100 A | +4.9 | examples/usage | — |
| beacon | 98.8 A | +5 | examples/usage | — |
| card-input | 99.2 A | +5.6 | composition/slots-shown | — |
| pan-zoom | 99.2 A | +5.6 | composition/slots-shown | — |
| working-indicator | 100 A | +5.6 | composition/slots-shown | — |
| phosphor-icons | 100 A | +6.9 | api/css-described, examples/gallery | — |
| selection-toolbar | 100 A | +7.4 | examples/usage, examples/attributes-shown, composition/slots-shown | — |
| image | 99.6 A | +7.5 | composition/slots-shown | — |
| shortcut | 100 A | +9.3 | examples/usage, examples/gallery, examples/attributes-shown | — |
| task-icons | 100 A | +14.5 | examples/usage, examples/gallery, examples/attributes-shown | — |
| feather-icons | 100 A | +15 | api/css-described, examples/gallery | — |

## What is still missing

### app-shell — 99.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: navigation-opened, desktop-mode, aside-opened, navigation-label, storage-key, label

### autocomplete — 99.7 (A)

- **API documentation · Property-only API typed** (80%): 1/5 missing: selectedItem

### list-item — 98.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### bullet-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/50 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/50 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (87%): 52% shown; not: max-field, color-field, precision, renderer, revision, series

### heatmap-chart — 98.3 (A)

- **API documentation · get_component answers in full in one response** (99%): 16184 characters even shortened: cut at 16000
- **API documentation · Attributes typed** (98%): 1/52 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/52 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend

### map-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/60 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/60 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (92%): 55% shown; not: region-key, projection, domain, max-zoom, renderer, revision

### tree — 98.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (95%): 57% shown; not: selection-propagation, expand-on-click, has-children, href, target, expanded

### candlestick-chart — 96.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (46%): 28% shown; not: open-field, close-field, low-field, high-field, renderer, revision

### menu — 98.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Validation · Validator knows its properties (property bindings checkable)** (67%): 1/3 missing: c2-menu-row

### tier-editor — 96.3 (A)

- **API documentation · Attribute defaults stated** (95%): 1/22 missing: tiers
- **Usage examples · Attributes demonstrated in examples** (91%): 55% shown; not: entries, name, key-placeholder, value-placeholder, duplicate-message, pattern-message
- **Composition knowledge · Named slots used in an example** (71%): 2/7 missing: c2-tier-editor[show-icon], c2-tier-editor[hide-icon]

### inline-edit — 97 (A)

- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-list-item

### attachment — 99.6 (A)

- **API documentation · Slots described** (80%): 1/5 missing: (default)

### form — 99.7 (A)

- **Usage examples · Attributes demonstrated in examples** (93%): 56% shown; not: validate-on, error-summary, errors, warn-unsaved

### checkbox-group — 99.6 (A)

- **API documentation · Attribute defaults stated** (76%): 4/17 missing: aria-label, aria-label, aria-labelledby, aria-describedby

### import-mapper — 95.5 (A)

- **Composition knowledge · Named slots used in an example** (60%): 2/5 missing: c2-import-mapper[loading], c2-import-mapper[error]

### bubble-chart — 98.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/43 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (87%): 52% shown; not: size-max, renderer, revision, series, x-type, legend-action

### histogram-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/48 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/48 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 45% shown; not: bar-width, bar-gap, axes, y-min, y-max, zoom

### pyramid-chart — 97.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: renderer, revision, series, x-field, x-type, legend-action

### sunburst-chart — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/44 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (81%): 49% shown; not: children-field, breadcrumb, renderer, revision, series, x-field

### butterfly-chart — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/32 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/32 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: renderer, revision, series, x-field, x-type, legend-action

### document-checklist — 97.7 (A)

- **Usage examples · Attributes demonstrated in examples** (51%): 31% shown; not: multiple, variant, accept, max-files, max-size, auto-upload

### radial-bar-chart — 97.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/40 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (77%): 46% shown; not: renderer, revision, series, x-field, x-type, legend-action

### symbols — 92 (A)

- **Usage examples · Attributes demonstrated in examples** (0%): 0% shown; not: label

### tour — 96.4 (A)

- **Usage examples · Attributes demonstrated in examples** (24%): 14% shown; not: open, current, storage-key, autostart, skip-limit, skip-delay

### treemap-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/39 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (75%): 45% shown; not: children-field, renderer, revision, series, x-field, x-type

### waterfall-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/35 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: renderer, revision, series, x-field, x-type, legend-action

### boxplot-chart — 97.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/39 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (79%): 47% shown; not: renderer, revision, series, x-field, x-type, legend-action

### dashboard — 98.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### color-select — 99.1 (A)

- **API documentation · Attribute defaults stated** (50%): 1/2 missing: color

### chord-chart — 98 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/31 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/31 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: renderer, revision, series, x-field, label-field, x-type

### sankey-chart — 98 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/33 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/33 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: renderer, revision, series, x-field, label-field, x-type

### mat-icon — 98 (A)

- **Validation · Validator knows its properties (property bindings checkable)** (0%): 1/1 missing: c2-mat-icon

### context-menu — 98.5 (A)

- **Composition knowledge · Other components it is shown with are named in its docs** (75%): 1/4 missing: c2-table-column

### beacon — 98.8 (A)

- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: open, current, autostart, skip-limit, skip-delay

### card-input — 99.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: name, required, readonly

### pan-zoom — 99.2 (A)

- **API documentation · Attributes typed** (86%): 2/14 missing: max-zoom, zoom-step
- **API documentation · Attribute defaults stated** (86%): 2/14 missing: zoom, view

### image — 99.6 (A)

- **Usage examples · Attributes demonstrated in examples** (91%): 55% shown; not: srcset, sizes, placeholder-src, referrerpolicy, crossorigin

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **73.3/100** (hit@1 65%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, candlestick-chart, state-timeline |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, date-strip |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, scheduler, details |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, autocomplete |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
