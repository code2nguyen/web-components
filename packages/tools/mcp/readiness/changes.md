# AI readiness — changes since c4fd9b3

Scored 8 new or modified components; the other 261 keep their last score. Full report: [report.md](report.md).

**AI readiness 98.6/100** (-0.1) · component readiness 99.3 (0) · discovery 94.5 · held-out 78.2 (0) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| facet-list | 100 A | 0 | — | — |
| heatmap-chart | 97.3 A | 0 | — | — |
| markdown | 99.1 A | 0 | — | — |
| pagination | 99 A | 0 | — | — |
| reaction-bar | 100 A | 0 | — | — |
| table | 98.9 A | 0 | — | — |
| view-options | 100 A | 0 | — | — |
| virtual-list | 100 A | 0 | — | — |

## What is still missing

### heatmap-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/53 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend

### markdown — 99.1 (A)

- **API documentation · Attribute defaults stated** (90%): 1/10 missing: value
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: reveal, image-origins, math, heading-anchors, code

### pagination — 99 (A)

- **API documentation · Attribute defaults stated** (96%): 1/23 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (80%): 48% shown; not: boundary-count, page-size-options, hide-range, previous-label, next-label, first-label

### table — 98.9 (A)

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
