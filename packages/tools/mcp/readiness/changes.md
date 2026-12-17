# AI readiness — changes since 20f2a11

Scored 5 new or modified components; the other 263 keep their last score. Full report: [report.md](report.md).

**AI readiness 98.4/100** (0) · component readiness 99.3 (+0.1) · discovery 93.9 · held-out 78.1 (-0.1) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| navigation-menu | 97.7 A | 0 | — | — |
| sheet | 99.4 A | 0 | — | — |
| side-nav | 100 A | 0 | — | — |
| tree-select | 97.9 A | 0 | — | — |
| document-checklist | 98.1 A | +0.4 | examples/attributes-shown | — |

## What is still missing

### navigation-menu — 97.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (76%): 45% shown; not: open-delay, close-delay, mobile-breakpoint, mobile-label, mobile-open, auto-current

### sheet — 99.4 (A)

- **API documentation · Slots described** (75%): 1/4 missing: (default)

### tree-select — 97.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (79%): 48% shown; not: items, open, selection-propagation, value-display, max-chips, search-placeholder

### document-checklist — 98.1 (A)

- **Usage examples · Attributes demonstrated in examples** (60%): 36% shown; not: multiple, variant, accept, max-files, max-size, auto-upload

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **73.3/100** (hit@1 65%, hit@3 83% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, candlestick-chart, state-timeline |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, time-slot-picker |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 3 | confirm-dialog, popconfirm, phone-input |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, scheduler, details |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, citation-list |
