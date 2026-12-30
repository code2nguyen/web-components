# AI readiness — changes since 41c3fd2

Full run: every component scored; the 23 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 97.9/100** (-0.2) · component readiness 98.1 (-0.3) · discovery 94.3 · held-out 74.8 (new set) · agent 100 · lab requirements 67.9 (-2.2, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| masonry | 93.4 A | -6.6 | — | examples/usage, composition/slots-shown |
| password-field | 95.3 A | -4.5 | api/attributes-defaults | examples/attributes-shown, examples/usage |
| markdown | 95.2 A | -3.9 | — | api/attributes-defaults, examples/attributes-shown, examples/usage |
| page-header | 95.3 A | -3.1 | — | examples/attributes-shown |
| tree | 98.3 A | -0.6 | — | examples/attributes-shown |
| slider | 99.7 A | -0.1 | — | api/attributes-defaults |
| chat-history | 93.9 A | new | — | — |
| condensing-page-header | 90.3 A | new | — | — |
| cron-editor | 99.2 A | new | — | — |
| custom-todo-list | 92.2 A | new | — | — |
| editable-avatar | 96.3 A | new | — | — |
| editable-masonry | 97.2 A | new | — | — |
| flow-editor | 94.2 A | new | — | — |
| mind-map-editor | 97.2 A | new | — | — |
| new-password-field | 90.5 A | new | — | — |
| range-slider | 99.8 A | new | — | — |
| recent-search-field | 85.8 B | new | — | — |
| sortable-tree | 87.4 B | new | — | — |
| speed-dial | 97.2 A | new | — | — |
| streaming-markdown | 92.5 A | new | — | — |
| table-pagination | 91.7 A | new | — | — |
| search-field | 100 A | +0.5 | examples/attributes-shown | — |
| pagination | 99.6 A | +0.6 | examples/attributes-shown | api/attributes-defaults |

## What is still missing

### masonry — 93.4 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Composition knowledge · Named slots used in an example** (50%): 1/2 missing: c2-masonry-item[move-icon]

### password-field — 95.3 (A)

- **API documentation · Attribute defaults stated** (94%): 1/16 missing: caps-lock-text
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: aria-label, autocomplete, required, minlength, maxlength, revealed

### markdown — 95.2 (A)

- **API documentation · Attribute defaults stated** (88%): 1/8 missing: value
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: image-origins, math, breaks, heading-anchors, code

### page-header — 95.3 (A)

- **Usage examples · Attributes demonstrated in examples** (0%): 0% shown; not: parent-href, parent-label, more-actions-label

### tree — 98.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (88%): 53% shown; not: selection-propagation, has-children, href, target, expanded, selected

### slider — 99.7 (A)

- **API documentation · Attribute defaults stated** (83%): 2/12 missing: aria-label, aria-labelledby

### chat-history — 93.9 (A)

- **Usage examples · Attributes demonstrated in examples** (67%): 40% shown; not: has-more, loading, jump-label
- **Composition knowledge · Named slots used in an example** (60%): 2/5 missing: c2-chat-history[start], c2-chat-history[jump-icon]

### condensing-page-header — 90.3 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (42%): 25% shown; not: parent-href, parent-label, more-actions-label
- **Composition knowledge · Named slots used in an example** (44%): 5/9 missing: c2-condensing-page-header[parent], c2-condensing-page-header[leading], c2-condensing-page-header[meta], c2-condensing-page-header[navigation], c2-condensing-page-header[toolbar]

### cron-editor — 99.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: name, week-start, with-time, required, aria-label

### custom-todo-list — 92.2 (A)

- **Usage examples · Attributes demonstrated in examples** (94%): 56% shown; not: heading-placeholder, heading-level, icon, progress, persist-tasks, readonly
- **Composition knowledge · Named slots used in an example** (33%): 2/3 missing: c2-custom-todo-list[subheading], c2-custom-todo-list[empty]

### editable-avatar — 96.3 (A)

- **Composition knowledge · Named slots used in an example** (67%): 1/3 missing: c2-editable-avatar[badge]

### editable-masonry — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### flow-editor — 94.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (61%): 37% shown; not: groups, direction, fit-min-zoom, locked, selected, no-card

### mind-map-editor — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### new-password-field — 90.5 (A)

- **API documentation · Attribute defaults stated** (91%): 2/22 missing: requirements-message, caps-lock-text
- **Usage examples · Attributes demonstrated in examples** (61%): 36% shown; not: autocomplete, strength-labels, requirements-message, name, required, maxlength
- **Composition knowledge · Named slots used in an example** (33%): 4/6 missing: c2-new-password-field[prefix-icon], c2-new-password-field[show-icon], c2-new-password-field[hide-icon], c2-new-password-field[supporting-text]

### range-slider — 99.8 (A)

- **API documentation · Attribute defaults stated** (88%): 2/16 missing: aria-label, aria-labelledby

### recent-search-field — 85.8 (B)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (38%): 23% shown; not: recent-limit, recent-label, value, aria-label, name, disabled
- **Composition knowledge · Named slots used in an example** (25%): 3/4 missing: c2-recent-search-field[search-icon], c2-recent-search-field[clear-icon], c2-recent-search-field[suffix-icon]

### sortable-tree — 87.4 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (75%): 45% shown; not: checkbox-selection, selection-propagation, disabled, expand-on-click, has-children, href
- **Composition knowledge · Named slots used in an example** (0%): 5/5 missing: c2-sortable-tree[empty], c2-tree-item[label], c2-tree-item[icon], c2-tree-item[actions], c2-tree-item[toggle-icon]

### speed-dial — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### streaming-markdown — 92.5 (A)

- **API documentation · Attribute defaults stated** (90%): 1/10 missing: value
- **Usage examples · Usage examples in the docs** (30%): 1 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (50%): 30% shown; not: reveal, image-policy, image-origins, math, heading-offset, heading-anchors

### table-pagination — 91.7 (A)

- **API documentation · Attribute defaults stated** (96%): 1/23 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (43%): 26% shown; not: page-size-options, hide-range, page-size-label, range-template, variant, total-pages
- **Composition knowledge · Named slots used in an example** (50%): 2/4 missing: c2-table-pagination[first-icon], c2-table-pagination[last-icon]

### pagination — 99.6 (A)

- **API documentation · Attribute defaults stated** (94%): 1/18 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (93%): 56% shown; not: boundary-count, previous-label, next-label, first-label, last-label, page-template

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **67.9/100** (hit@1 57%, hit@3 78% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, overlap-chart, depth-chart |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 4 | confirm-dialog, hold-button, popconfirm |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, month-planner, scheduler |
| catalog-filter/R4: The price range narrows by a minimum and a maximum, set by dragging, by the arrow keys, or by typing. | slider, number-input | 2 | range-slider, slider, number-input |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, form-builder |
| pricing-page/R4: On a phone the cards stack, Team first, and the comparison table scrolls sideways in its frame with the feature column kept visible. | table, card | 3 | group-table, allocation-grid, table |
