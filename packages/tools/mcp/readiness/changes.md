# AI readiness — changes since c538d93

Full run: every component scored; the 1 whose result moved are listed. Full report: [report.md](report.md).

**AI readiness 98.1/100** (0) · component readiness 98.4 (0) · discovery 94.3 · held-out 76 (0) · agent 100 · lab requirements 70.1 (-0.3, 23 requirements)

| Component | Score | Change | Got better | Got worse |
| --- | ---: | ---: | --- | --- |
| form-builder | 92.9 A | new | — | — |

## What is still missing

### form-builder — 92.9 (A)

- **API documentation · Attribute defaults stated** (75%): 1/4 missing: schema
- **API documentation · Property-only API described (renderers, data sources)** (67%): 2/6 missing: canUndo, canRedo
- **API documentation · Public methods described** (60%): 2/5 missing: undo(), redo()
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 2/2 missing: c2-menu, c2-menu-item

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **70.1/100** (hit@1 61%, hit@3 78% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, overlap-chart, depth-chart |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 4 | confirm-dialog, hold-button, popconfirm |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, month-planner, scheduler |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 3 | candlestick-chart, border-beam, select |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, form-builder |
| pricing-page/R4: On a phone the cards stack, Team first, and the comparison table scrolls sideways in its frame with the feature column kept visible. | table, card | 3 | group-table, allocation-grid, table |
