# AI readiness — c2n 1.0.44

> Given a user requirement, can an AI independently find the correct c2n component, understand its API, generate valid code and use it correctly?

## AI readiness: 97.9/100 (A)

Component readiness 50% · discovery 20% · agent run 30%.

**Component readiness: 98.1/100 (A)** over 290 components · **Discovery: 94.3/100** (hit@1 93%, hit@3 95% over 101 requirements) · **Agent: 100/100** (28/28 tasks)

**Complete component Markdown:** 290/290 public docs pages, with a versioned API reference (reported separately from the headline score).

## Dimensions

| Dimension | Weight | Score | |
| --- | ---: | ---: | --- |
| Identity and purpose — Does the AI understand what the component does and when to use it? | 15% | 100 | `████████████████████` |
| API documentation — Are properties, types, defaults, slots, events and CSS variables documented? | 25% | 98.9 | `████████████████████` |
| Usage examples — Are there valid, realistic code examples covering the API? | 20% | 95.9 | `███████████████████░` |
| Composition knowledge — Does the AI understand compatible children, slots and related components? | 15% | 94.6 | `███████████████████░` |
| Framework integration — Does it know how to import, configure and use the component in each framework? | 15% | 100 | `████████████████████` |
| Validation — Can generated usage be checked against the real API and compiled? | 10% | 99.8 | `████████████████████` |

Grades: A 276 · B 14 · C 0 · D 0 · F 0

## Where the points go

Library points lost per check (averaged over components). Fix the top rows first.

| Dimension | Check | Components | Points lost |
| --- | --- | ---: | ---: |
| Usage examples | Attributes demonstrated in examples | 90 | 0.43 |
| Composition knowledge | Named slots used in an example | 42 | 0.42 |
| Composition knowledge | Other components it is shown with are named in its docs | 34 | 0.39 |
| Usage examples | Usage examples in the docs | 35 | 0.35 |
| API documentation | get_component answers in full in one response | 50 | 0.2 |
| Usage examples | Every element appears in an example | 9 | 0.04 |
| API documentation | Attribute defaults stated | 54 | 0.03 |
| API documentation | Slots described | 8 | 0.03 |
| Validation | Validator knows its properties (property bindings checkable) | 3 | 0.02 |
| API documentation | Public methods described | 6 | 0.01 |
| API documentation | Attributes typed | 4 | 0.01 |
| API documentation | Property-only API described (renderers, data sources) | 1 | 0 |

## Discovery misses

Requirements where `search_components` did not rank an expected component first.

| Requirement | Expected | Rank | Top 3 |
| --- | --- | ---: | --- |
| Wiping a device should need a press of a full second, so nobody does it with a stray tap | hold-button, confirm-dialog | — | context-menu, swipe-action, toggletip |
| Two-factor authentication code entry | otp-input, totp-code | 2 | qr-code, otp-input, totp-code |
| Double-check with the user before they cancel their subscription | confirm-dialog, popconfirm, modal | 2 | banner, confirm-dialog, checkbox |
| Let shoppers order the results cheapest first or newest first | select, native-select, view-options | — | promo-code-field, flowsheet, pagination |
| A control to only show the items that are available right now | switch, checkbox, facet-list | 8 | description-list, context-menu, masonry |
| Tell the user what share of the export is done | progress | — | action-bar, image-annotator, pie-chart |
| Let accountants change values right in the rows of a list of bills | table, spreadsheet | 6 | list, tree, aging-table |

## Held-out requirements

Requirements written by an agent that never saw the components or the search (`readiness/heldout.json`), searched the same way: **73.5/100** (hit@1 62%, hit@3 80% over 97 requirements). Not part of the headline, and its misses are deliberately not listed: it measures whether a change to the search, the keywords or the intents generalizes, which it stops doing once anyone tunes against it. A gain on the discovery benchmark above with none here is overfitting.

## Lab requirements

The requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way: **67.5/100** (hit@1 57%, hit@3 74% over 23 requirements). Not part of the headline: nobody tuned the search for these words, so a miss here is a word developers use that the docs do not. Measured by a later changed run than the rest of this report: a lab file or a component's docs moved it.

| Requirement | Build used | Rank | Top 3 |
| --- | --- | ---: | --- |
| appointment-booking/R1: The three services are shown at once and one is picked; each shows its duration and price. | radio, format-number | — | trace-waterfall, overlap-chart, depth-chart |
| appointment-booking/R2: The calendar offers 2 to 15 March only; Sundays, 13 March and past days cannot be picked and say why to a screen reader. | date-strip, date-selector | 2 | time-range-picker, date-selector, heatmap-chart |
| appointment-booking/R5: Name and phone are required; the errors show on the fields when "Confirm booking" is chosen. | form, form-field, text-field | 5 | phone-input, time-slot-picker, confirm-dialog |
| appointment-booking/R6: Confirming shows progress, then the confirmation; a refused number shows its error on the phone field. | form, phone-input | 4 | confirm-dialog, hold-button, popconfirm |
| appointment-booking/R8: On a phone the steps stack and the summary follows them. | card, form | — | steps, month-planner, scheduler |
| catalog-filter/R4: The price range narrows by a minimum and a maximum, set by dragging, by the arrow keys, or by typing. | slider, number-input | 2 | range-slider, slider, number-input |
| catalog-filter/R7: "Clear filters" resets search, facets, price and stock in one action. | button | — | facet-list, candlestick-chart, select |
| catalog-filter/R8: Sort by Featured, Price: low to high, Price: high to low, or Name. | select | 4 | range-indicator, candlestick-chart, border-beam |
| pricing-page/R3: Each FAQ question opens and closes its answer; closed answers are still found by the browser's find-in-page. | details | 2 | accordion, details, streaming-markdown |
| pricing-page/R4: On a phone the cards stack, Team first, and the comparison table scrolls sideways in its frame with the feature column kept visible. | table, card | 3 | group-table, allocation-grid, table |

## Agent run

default model, 2026-11-19. A task passes when the code uses an expected tag and attribute and `validate_markup` finds no error.

| Task | Found | Valid | Correct | c2n tool calls | Notes |
| --- | :-: | :-: | :-: | ---: | --- |
| data-grid | ✓ | ✓ | ✓ | 6 |  |
| toast | ✓ | ✓ | ✓ | 10 |  |
| country-combobox | ✓ | ✓ | ✓ | 6 |  |
| simple-select | ✓ | ✓ | ✓ | 9 |  |
| kanban | ✓ | ✓ | ✓ | 7 |  |
| row-actions | ✓ | ✓ | ✓ | 10 |  |
| right-click | ✓ | ✓ | ✓ | 10 |  |
| wizard | ✓ | ✓ | ✓ | 7 |  |
| empty-state | ✓ | ✓ | ✓ | 8 |  |
| price | ✓ | ✓ | ✓ | 4 |  |
| stars | ✓ | ✓ | ✓ | 13 |  |
| folder-tree | ✓ | ✓ | ✓ | 12 |  |
| llm-answer | ✓ | ✓ | ✓ | 7 |  |
| chat-composer | ✓ | ✓ | ✓ | 6 |  |
| upload-progress | ✓ | ✓ | ✓ | 3 |  |
| hint | ✓ | ✓ | ✓ | 7 |  |
| copy | ✓ | ✓ | ✓ | 5 |  |
| tabs | ✓ | ✓ | ✓ | 4 |  |
| faq | ✓ | ✓ | ✓ | 6 |  |
| toggle | ✓ | ✓ | ✓ | 4 |  |
| revenue-trend | ✓ | ✓ | ✓ | 6 |  |
| user-avatar | ✓ | ✓ | ✓ | 4 |  |
| status-pill | ✓ | ✓ | ✓ | 4 |  |
| slider | ✓ | ✓ | ✓ | 4 |  |
| segmented | ✓ | ✓ | ✓ | 6 |  |
| arrow-icon | ✓ | ✓ | ✓ | 4 |  |
| form-validation | ✓ | ✓ | ✓ | 5 |  |
| schema-form | ✓ | ✓ | ✓ | 8 |  |

## Components (lowest first)

| Component | Score | Identity | API | Usage | Composition | Framework | Validation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| recent-search-field | 85.8 B | 100 | 100 | 71 | 44 | 100 | 100 |
| sortable-tree | 87.4 B | 100 | 96 | 80 | 50 | 100 | 100 |
| chord-chart | 88.5 B | 100 | 95 | 72 | 69 | 100 | 100 |
| hold-button | 88.7 B | 100 | 100 | 89 | 40 | 100 | 100 |
| butterfly-chart | 88.9 B | 100 | 95 | 74 | 69 | 100 | 100 |
| candlestick-chart | 88.9 B | 100 | 95 | 74 | 69 | 100 | 100 |
| bubble-chart | 89.1 B | 100 | 95 | 75 | 69 | 100 | 100 |
| pyramid-chart | 89.4 B | 100 | 95 | 76 | 69 | 100 | 100 |
| waterfall-chart | 89.4 B | 100 | 95 | 76 | 69 | 100 | 100 |
| area-chart | 89.7 B | 100 | 95 | 78 | 69 | 100 | 100 |
| radar-chart | 89.7 B | 100 | 95 | 78 | 69 | 100 | 100 |
| scatter-chart | 89.7 B | 100 | 95 | 78 | 69 | 100 | 100 |
| radial-bar-chart | 89.8 B | 100 | 95 | 77 | 70 | 100 | 100 |
| boxplot-chart | 89.9 B | 100 | 95 | 79 | 69 | 100 | 100 |
| gauge-chart | 90 A | 100 | 95 | 79 | 69 | 100 | 100 |
| pie-chart | 90 A | 100 | 95 | 79 | 69 | 100 | 100 |
| progress-button | 90.1 A | 100 | 100 | 84 | 55 | 100 | 100 |
| mention-field | 90.2 A | 100 | 100 | 96 | 40 | 100 | 100 |
| bar-chart | 90.3 A | 100 | 95 | 81 | 69 | 100 | 100 |
| condensing-page-header | 90.3 A | 100 | 100 | 72 | 72 | 100 | 100 |
| new-password-field | 90.5 A | 100 | 99 | 91 | 50 | 100 | 100 |
| depth-chart | 90.6 A | 100 | 95 | 90 | 58 | 100 | 100 |
| sparkline | 90.9 A | 100 | 95 | 84 | 69 | 100 | 100 |
| gantt | 91.1 A | 100 | 96 | 86 | 67 | 100 | 100 |
| flowsheet | 91.3 A | 100 | 96 | 72 | 88 | 100 | 100 |
| sankey-chart | 91.3 A | 100 | 95 | 86 | 69 | 100 | 100 |
| map-chart | 91.4 A | 100 | 95 | 91 | 63 | 100 | 100 |
| tree-table | 91.6 A | 100 | 96 | 73 | 88 | 100 | 100 |
| table-pagination | 91.7 A | 100 | 100 | 87 | 63 | 100 | 100 |
| overlap-chart | 91.8 A | 100 | 95 | 88 | 69 | 100 | 100 |
| histogram-chart | 92 A | 100 | 95 | 89 | 69 | 100 | 100 |
| bullet-chart | 92.1 A | 100 | 95 | 90 | 69 | 100 | 100 |
| allocation-grid | 92.2 A | 100 | 96 | 73 | 92 | 100 | 100 |
| custom-todo-list | 92.2 A | 100 | 100 | 99 | 50 | 100 | 100 |
| kanban | 92.3 A | 100 | 96 | 86 | 75 | 100 | 100 |
| heatmap-chart | 92.5 A | 100 | 95 | 92 | 69 | 100 | 100 |
| streaming-markdown | 92.5 A | 100 | 99 | 64 | 100 | 100 | 100 |
| treemap-chart | 92.7 A | 100 | 95 | 93 | 69 | 100 | 100 |
| sunburst-chart | 92.8 A | 100 | 95 | 93 | 70 | 100 | 100 |
| form-builder | 92.9 A | 100 | 92 | 100 | 67 | 100 | 100 |
| group-table | 93 A | 100 | 96 | 74 | 95 | 100 | 100 |
| masonry | 93.4 A | 100 | 100 | 86 | 75 | 100 | 100 |
| line-chart | 93.6 A | 100 | 95 | 97 | 69 | 100 | 100 |
| chat-history | 93.9 A | 100 | 100 | 92 | 70 | 100 | 100 |
| flow-editor | 94.2 A | 100 | 96 | 77 | 100 | 100 | 100 |
| week-planner | 94.4 A | 100 | 100 | 100 | 63 | 100 | 100 |
| month-planner | 95.1 A | 100 | 95 | 100 | 75 | 100 | 100 |
| markdown | 95.2 A | 100 | 99 | 77 | 100 | 100 | 100 |
| page-header | 95.3 A | 100 | 100 | 76 | 100 | 100 | 100 |
| password-field | 95.3 A | 100 | 100 | 77 | 100 | 100 | 100 |
| spreadsheet | 95.8 A | 100 | 95 | 86 | 100 | 100 | 100 |
| editable-avatar | 96.3 A | 100 | 100 | 100 | 75 | 100 | 100 |
| tier-editor | 96.3 A | 100 | 100 | 98 | 79 | 100 | 100 |
| tour | 96.4 A | 100 | 100 | 82 | 100 | 100 | 100 |
| notepad | 97 A | 100 | 96 | 100 | 88 | 100 | 100 |
| aging-table | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| editable-masonry | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| flow-player | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| matrix-board | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| mind-map-editor | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| pivot-table | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| speed-dial | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| emoji-picker | 97.5 A | 100 | 100 | 88 | 100 | 100 | 100 |
| inline-edit | 97.5 A | 100 | 100 | 100 | 83 | 100 | 100 |
| carousel | 97.7 A | 100 | 100 | 89 | 100 | 100 | 100 |
| navigation-menu | 97.7 A | 100 | 96 | 94 | 100 | 100 | 100 |
| color-area | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| icon-button | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| label | 97.9 A | 100 | 92 | 100 | 100 | 100 | 100 |
| link-button | 97.9 A | 100 | 95 | 96 | 100 | 100 | 100 |
| tab-nav | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| tree-select | 97.9 A | 100 | 96 | 95 | 100 | 100 | 100 |
| hover-card | 98 A | 100 | 92 | 100 | 100 | 100 | 100 |
| kbd | 98 A | 100 | 100 | 100 | 100 | 100 | 80 |
| mat-icon | 98 A | 100 | 100 | 100 | 100 | 100 | 80 |
| document-checklist | 98.1 A | 100 | 100 | 90 | 100 | 100 | 100 |
| barcode-scanner | 98.2 A | 100 | 100 | 91 | 100 | 100 | 100 |
| menu | 98.2 A | 100 | 96 | 100 | 100 | 100 | 93 |
| switch | 98.2 A | 100 | 98 | 94 | 100 | 100 | 100 |
| checkbox | 98.3 A | 100 | 98 | 94 | 100 | 100 | 100 |
| table | 98.3 A | 100 | 96 | 100 | 96 | 100 | 100 |
| tree | 98.3 A | 100 | 96 | 97 | 100 | 100 | 100 |
| context-menu | 98.5 A | 100 | 100 | 100 | 90 | 100 | 100 |
| page-editor | 98.5 A | 100 | 96 | 98 | 100 | 100 | 100 |
| description-list | 98.6 A | 100 | 95 | 100 | 100 | 100 | 100 |
| text-field | 98.6 A | 100 | 95 | 100 | 100 | 100 | 100 |
| overlay | 98.7 A | 100 | 98 | 96 | 100 | 100 | 100 |
| reorder-list | 98.7 A | 100 | 95 | 100 | 100 | 100 | 100 |
| beacon | 98.8 A | 100 | 100 | 94 | 100 | 100 | 100 |
| text-annotator | 98.8 A | 100 | 100 | 94 | 100 | 100 | 100 |
| bottom-nav | 98.9 A | 100 | 100 | 94 | 100 | 100 | 100 |
| command | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| dashboard | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| flow | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| list-item | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| steps | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| breadcrumb | 99 A | 100 | 96 | 100 | 100 | 100 | 100 |
| card | 99 A | 100 | 96 | 100 | 100 | 100 | 100 |
| delta | 99 A | 100 | 100 | 95 | 100 | 100 | 100 |
| color-select | 99.1 A | 100 | 96 | 100 | 100 | 100 | 100 |
| schema-tree | 99.1 A | 100 | 96 | 100 | 100 | 100 | 100 |
| app-shell | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| card-input | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| cascader | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| color-slider | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| cron-editor | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| image-cropper | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| image-uploader | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| in-view | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| mention-textarea | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| mermaid | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| modal | 99.2 A | 100 | 98 | 99 | 100 | 100 | 100 |
| promo-code-field | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| quick-time-menu | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| totp-code | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| popconfirm | 99.3 A | 100 | 98 | 99 | 100 | 100 | 100 |
| json-editor | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| json-viewer | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| money-input | 99.4 A | 100 | 100 | 97 | 100 | 100 | 100 |
| quantity-picker | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| sheet | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| theme-select | 99.4 A | 100 | 100 | 98 | 100 | 100 | 100 |
| toggletip | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| button | 99.5 A | 100 | 100 | 98 | 100 | 100 | 100 |
| details | 99.5 A | 100 | 98 | 100 | 100 | 100 | 100 |
| tooltip | 99.5 A | 100 | 98 | 100 | 100 | 100 | 100 |
| attachment | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| checkbox-group | 99.6 A | 100 | 99 | 100 | 100 | 100 | 100 |
| image | 99.6 A | 100 | 100 | 98 | 100 | 100 | 100 |
| json-form | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| pagination | 99.6 A | 100 | 100 | 98 | 100 | 100 | 100 |
| streaming-text | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| time-range-picker | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| citation | 99.7 A | 100 | 100 | 98 | 100 | 100 | 100 |
| pan-zoom | 99.7 A | 100 | 99 | 100 | 100 | 100 | 100 |
| radio | 99.7 A | 100 | 99 | 100 | 100 | 100 | 100 |
| record-merge | 99.7 A | 100 | 100 | 99 | 100 | 100 | 100 |
| slider | 99.7 A | 100 | 99 | 100 | 100 | 100 | 100 |
| autocomplete | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| button-group | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| phone-input | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| range-slider | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| time-slot-picker | 99.8 A | 100 | 100 | 99 | 100 | 100 | 100 |
| floating-panel | 99.9 A | 100 | 100 | 99 | 100 | 100 | 100 |
| google-map | 99.9 A | 100 | 100 | 100 | 100 | 100 | 100 |
| unit-input | 99.9 A | 100 | 100 | 100 | 100 | 100 | 100 |
| accordion | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| action-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| address-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| angle-slider | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| audio-player | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| audio-visualizer | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| avatar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| backdrop | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| badge | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| banner | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| bar-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| barcode | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| beam | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| border-beam | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| camera-capture | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| celebration | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| change-review | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chat-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chat-message | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chat-message-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chip-group | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| choice-matrix | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| citation-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| code-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| code-viewer | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| comment-thread | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| comparison-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| confirm-dialog | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| copy-button | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| countdown | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| date-fields | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| date-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| date-selector | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| date-strip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| date-time-picker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| device-frame | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| diff-viewer | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| distribution-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| duration-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| facet-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| feather-icons | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| fieldset | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| file-browser | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| file-preview | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| filter-builder | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| float-button | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| form | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| form-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| format-date | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| format-number | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| fx-converter | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| header | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| highlight | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| image-annotator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| image-compare | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| import-mapper | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| index-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| indicator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| input-matrix | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| key-value-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| keypad | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| loading-overlay | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| log-viewer | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| marker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| marquee | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| mask-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| master-detail | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| math | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| menubar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| meter | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| mind-map | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| month-picker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| native-select | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| navigation-progress | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| notification-center | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| number-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| order-book | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| org-chart | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| otp-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| overflow-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| payment-card | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| phosphor-icons | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| progress | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| qr-code | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| query-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| questionnaire | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| range-indicator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| rate | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| reaction-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| recurrence-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| relative-time | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| rich-text-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| save-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scheduler | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scorecard | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scroll-area | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scroll-progress | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| search-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| secret-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| select | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| selection-toolbar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| separator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| share-sheet | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| shortcut | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| shortcut-sheet | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| side-nav | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| signature-pad | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| skeleton | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| skip-link | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| spinner | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| split-button | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| split-panel | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| stat | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| state-timeline | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| status-light | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| status-panel | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| sticky | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| swipe-action | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| symbols | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| table-of-contents | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| tabs | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| tag-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| task-icons | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| terminal | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| text-effect | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| textarea | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| time-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| timeline | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| toast | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| todo-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| trace-waterfall | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| transcript | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| truncate | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| upload | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| video-grid | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| video-player | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| video-tile | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| view-options | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| virtual-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| visually-hidden | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| wheel-picker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| working-indicator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |

## Details (lowest 25)

### recent-search-field — 85.8 (B)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (38%): 23% shown; not: recent-limit, recent-label, value, aria-label, name, disabled
- **Composition knowledge · Named slots used in an example** (25%): 3/4 missing: c2-recent-search-field[search-icon], c2-recent-search-field[clear-icon], c2-recent-search-field[suffix-icon]

### sortable-tree — 87.4 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (75%): 45% shown; not: checkbox-selection, selection-propagation, disabled, expand-on-click, has-children, href
- **Composition knowledge · Named slots used in an example** (0%): 5/5 missing: c2-sortable-tree[empty], c2-tree-item[label], c2-tree-item[icon], c2-tree-item[actions], c2-tree-item[toggle-icon]

### chord-chart — 88.5 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/33 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: renderer, revision, series, x-field, label-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-chord-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### hold-button — 88.7 (B)

- **Usage examples · Attributes demonstrated in examples** (52%): 31% shown; not: selected, toggle, type, value, name, aria-label
- **Composition knowledge · Named slots used in an example** (20%): 4/5 missing: c2-hold-button[success-icon], c2-hold-button[error-icon], c2-hold-button[suffix-icon], c2-hold-button[running-icon]

### butterfly-chart — 88.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (49%): 29% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-butterfly-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### candlestick-chart — 88.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-candlestick-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### bubble-chart — 89.1 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/46 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (78%): 47% shown; not: y-scale, renderer, revision, series, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bubble-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### pyramid-chart — 89.4 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (60%): 36% shown; not: sort, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-pyramid-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### waterfall-chart — 89.4 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-waterfall-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### area-chart — 89.7 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/46 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (64%): 39% shown; not: grid, axes, y2-min, y2-max, zoom, cursor
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-area-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### radar-chart — 89.7 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (66%): 39% shown; not: min, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-radar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### scatter-chart — 89.7 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (66%): 39% shown; not: large, large-threshold, renderer, revision, series, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-scatter-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### radial-bar-chart — 89.8 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/43 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: max, start-angle, renderer, revision, series, x-field
- **Composition knowledge · Named slots used in an example** (86%): 1/7 missing: c2-radial-bar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### boxplot-chart — 89.9 (B)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: renderer, revision, series, x-field, x-type, legend-action
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-boxplot-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### gauge-chart — 90 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/45 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (72%): 43% shown; not: pointer, renderer, revision, series, x-field, x-type
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-gauge-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### pie-chart — 90 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (71%): 43% shown; not: start-angle, sort, renderer, revision, series, x-field
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-pie-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### progress-button — 90.1 (A)

- **Usage examples · Attributes demonstrated in examples** (33%): 20% shown; not: disabled, selected, toggle, type, value, name
- **Composition knowledge · Named slots used in an example** (40%): 3/5 missing: c2-progress-button[prefix-icon], c2-progress-button[suffix-icon], c2-progress-button[running-icon]

### mention-field — 90.2 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: readonly, disabled, error, minlength, pattern, type
- **Composition knowledge · Named slots used in an example** (20%): 4/5 missing: c2-mention-field[suffix-icon], c2-mention-field[clear-icon], c2-mention-field[help-icon], c2-mention-field[supporting-text]

### bar-chart — 90.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/47 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: bar-gap, grid, axes, y2-min, zoom, cursor
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-bar-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### condensing-page-header — 90.3 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (42%): 25% shown; not: parent-href, parent-label, more-actions-label
- **Composition knowledge · Named slots used in an example** (44%): 5/9 missing: c2-condensing-page-header[parent], c2-condensing-page-header[leading], c2-condensing-page-header[meta], c2-condensing-page-header[navigation], c2-condensing-page-header[toolbar]

### new-password-field — 90.5 (A)

- **API documentation · Attribute defaults stated** (91%): 2/22 missing: requirements-message, caps-lock-text
- **Usage examples · Attributes demonstrated in examples** (61%): 36% shown; not: autocomplete, strength-labels, requirements-message, name, required, maxlength
- **Composition knowledge · Named slots used in an example** (33%): 4/6 missing: c2-new-password-field[prefix-icon], c2-new-password-field[show-icon], c2-new-password-field[hide-icon], c2-new-password-field[supporting-text]

### depth-chart — 90.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/40 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (58%): 35% shown; not: mid, mirror, price-precision, size-precision, y-min, y-max
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-depth-chart[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### sparkline — 90.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attribute defaults stated** (98%): 1/44 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (56%): 33% shown; not: grid, axes, y-min, y-max, y2-min, y2-max
- **Composition knowledge · Named slots used in an example** (83%): 1/6 missing: c2-sparkline[tooltip]
- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-spinner

### gantt — 91.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Composition knowledge · Named slots used in an example** (33%): 2/3 missing: c2-gantt[list-header], c2-gantt[duration-header]

### flowsheet — 91.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (40%): 24% shown; not: readings-field, observations, times, group-display, subtotal-label, hide-grand-total
- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-spinner

