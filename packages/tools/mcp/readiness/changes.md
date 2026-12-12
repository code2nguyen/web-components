# AI readiness — changes since 783ce13

Full run: every component scored; the 8 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 98.4/100** (0) · component readiness 99.2 (0) · discovery 93.9 · held-out 78.3 (0) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| modal | 94.2 A | -3.9 | examples/attributes-shown | composition/related-documented |
| month-planner | 98.8 A | -1.2 | — | api/fits |
| page-editor | 98.5 A | -1.2 | — | api/fits |
| gantt | 98.9 A | -1.1 | — | api/fits |
| tree-select | 97.9 A | -1.1 | — | api/fits |
| tree | 98.9 A | +0.2 | examples/attributes-shown | — |
| inline-edit | 97.5 A | +0.5 | — | — |
| quick-time-menu | 99.2 A | +1.7 | examples/attributes-shown | — |

## What is still missing

### modal — 94.2 (A)

- **API documentation · Slots described** (75%): 1/4 missing: (default)
- **Usage examples · Attributes demonstrated in examples** (95%): 57% shown; not: open, label, no-scroll-lock
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-countdown

### month-planner — 98.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### page-editor — 98.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (93%): 56% shown; not: name, aria-label, disabled, required

### gantt — 98.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### tree-select — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (79%): 48% shown; not: items, open, selection-propagation, value-display, max-chips, search-placeholder

### tree — 98.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### inline-edit — 97.5 (A)

- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-list-item

### quick-time-menu — 99.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: morning, evening, min, max, clearable, required

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **73.3/100** (hit@1 65%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, candlestick-chart, state-timeline |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, time-slot-picker |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, scheduler, details |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, autocomplete |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
