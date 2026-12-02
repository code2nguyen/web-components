# AI readiness — changes since 6c7c31e

Full run: every component scored; the 5 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 99.2/100** (+0.8) · component readiness 99.2 (0) · discovery 97.8 · held-out 78.3 (0) · agent 100 · lab requirements 73.3 (0, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| heatmap-chart | 98.3 A | 0 | — | api/fits |
| text-field | 98.6 A | +2.3 | examples/elements-shown | — |
| search-field | 99.5 A | +3.7 | composition/slots-shown | — |
| import-mapper | 100 A | +4.5 | composition/slots-shown | — |
| virtual-list | 100 A | +5.1 | examples/attributes-shown, composition/slots-shown | — |

## What is still missing

### heatmap-chart — 98.3 (A)

- **API documentation · get_component answers in full in one response** (99%): 16238 characters even shortened: cut at 16000
- **API documentation · Attributes typed** (98%): 1/52 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/52 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend

### text-field — 98.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out

### search-field — 99.5 (A)

- **Usage examples · Attributes demonstrated in examples** (90%): 54% shown; not: name, debounce, history-key, recent-limit, escape, recent-label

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
