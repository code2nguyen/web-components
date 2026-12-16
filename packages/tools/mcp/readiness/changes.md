# AI readiness — changes since 0f56ad3

Full run: every component scored; the 2 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 98.4/100** (0) · component readiness 99.2 (0) · discovery 93.9 · held-out 78.4 (+0.1) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| histogram-chart | 98.7 A | 0 | api/fits | — |
| sunburst-chart | 99 A | 0 | api/fits | — |

## What is still missing

### histogram-chart — 98.7 (A)

- **API documentation · get_component answers in full in one response** (99%): 16147 characters even shortened: cut at 16000
- **API documentation · Attributes typed** (98%): 1/48 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/48 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 45% shown; not: bar-width, bar-gap, axes, y-min, y-max, zoom

### sunburst-chart — 99 (A)

- **API documentation · get_component answers in full in one response** (99%): 16230 characters even shortened: cut at 16000
- **API documentation · Attributes typed** (98%): 1/44 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (81%): 49% shown; not: children-field, breadcrumb, renderer, revision, series, x-field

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
