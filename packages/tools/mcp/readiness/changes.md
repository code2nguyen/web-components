# AI readiness — changes since 47efbfc

Scored 15 new or modified components; the other 255 keep their last score. Full report: [report.md](report.md).

**AI readiness 98.2/100** (0) · component readiness 98.5 (-0.1) · discovery 94.6 · held-out 76.3 (0) · agent 100 · lab requirements 70.4 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| gantt | 91.1 A | -7.8 | — | examples/usage, composition/slots-shown |
| kanban | 92.3 A | -6.6 | — | examples/usage, composition/related-documented |
| week-planner | 94.4 A | -5.6 | — | composition/slots-shown |
| month-planner | 95.1 A | -3.7 | — | composition/slots-shown |
| matrix-board | 97.2 A | -2.8 | — | examples/usage |
| notepad | 97 A | -1.9 | — | composition/slots-shown |
| allocation-grid | 92.2 A | 0 | — | — |
| flowsheet | 91.3 A | 0 | — | — |
| group-table | 93 A | 0 | — | — |
| overlay | 98.7 A | 0 | — | — |
| quick-time-menu | 99.2 A | 0 | — | — |
| scheduler | 100 A | 0 | — | — |
| table | 98.3 A | 0 | — | — |
| todo-list | 100 A | 0 | — | — |
| tree-table | 91.6 A | 0 | — | — |

## What is still missing

### gantt — 91.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Composition knowledge · Named slots used in an example** (33%): 2/3 missing: c2-gantt[list-header], c2-gantt[duration-header]

### kanban — 92.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 2/2 missing: c2-menu, c2-menu-item

### week-planner — 94.4 (A)

- **Composition knowledge · Named slots used in an example** (50%): 1/2 missing: c2-week-planner[heading]

### month-planner — 95.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Composition knowledge · Named slots used in an example** (67%): 1/3 missing: c2-month-planner[heading]

### matrix-board — 97.2 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)

### notepad — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Composition knowledge · Named slots used in an example** (75%): 1/4 missing: c2-notepad[toolbar]

### allocation-grid — 92.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (44%): 26% shown; not: group-display, subtotal-label, hide-grand-total, expanded-groups, groups-collapsed, empty-group-label
- **Composition knowledge · Other components it is shown with are named in its docs** (67%): 1/3 missing: c2-spinner

### flowsheet — 91.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (40%): 24% shown; not: readings-field, observations, times, group-display, subtotal-label, hide-grand-total
- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-spinner

### group-table — 93 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (51%): 31% shown; not: hide-grand-total, expanded-groups, empty-group-label, aria-labelledby, columns, sort
- **Composition knowledge · Other components it is shown with are named in its docs** (80%): 1/5 missing: c2-spinner

### overlay — 98.7 (A)

- **API documentation · Public methods described** (67%): 1/3 missing: show()
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: open, offset, cross-offset, disabled-cross-axis

### quick-time-menu — 99.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: morning, evening, min, max, clearable, required

### table — 98.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Composition knowledge · Other components it is shown with are named in its docs** (83%): 1/6 missing: c2-skeleton

### tree-table — 91.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (46%): 27% shown; not: aria-labelledby, columns, sort, multi-sort, sortable, sort-cycle
- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-spinner

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **70.4/100** (hit@1 61%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, overlap-chart, depth-chart |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, month-planner, scheduler |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
| pricing-page/R4: On a phone the cards stack, Team first, and the comparison table scrolls sideways in its frame with the feature column kept visible. | table, card | 3 | group-table, allocation-grid, table |
