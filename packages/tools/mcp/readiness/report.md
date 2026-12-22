# AI readiness — c2n 1.0.44

> Given a user requirement, can an AI independently find the correct c2n component, understand its API, generate valid code and use it correctly?

## AI readiness: 98.7/100 (A)

Component readiness 50% · discovery 20% · agent run 30%.

**Component readiness: 99.3/100 (A)** over 269 components · **Discovery: 95.1/100** (hit@1 94%, hit@3 96% over 95 requirements) · **Agent: 100/100** (28/28 tasks)

**Complete component Markdown:** 269/269 public docs pages, with a versioned API reference (reported separately from the headline score).

## Dimensions

| Dimension | Weight | Score | |
| --- | ---: | ---: | --- |
| Identity and purpose — Does the AI understand what the component does and when to use it? | 15% | 100 | `████████████████████` |
| API documentation — Are properties, types, defaults, slots, events and CSS variables documented? | 25% | 98.9 | `████████████████████` |
| Usage examples — Are there valid, realistic code examples covering the API? | 20% | 98.2 | `████████████████████` |
| Composition knowledge — Does the AI understand compatible children, slots and related components? | 15% | 99.8 | `████████████████████` |
| Framework integration — Does it know how to import, configure and use the component in each framework? | 15% | 100 | `████████████████████` |
| Validation — Can generated usage be checked against the real API and compiled? | 10% | 99.8 | `████████████████████` |

Grades: A 269 · B 0 · C 0 · D 0 · F 0

## Where the points go

Library points lost per check (averaged over components). Fix the top rows first.

| Dimension | Check | Components | Points lost |
| --- | --- | ---: | ---: |
| Usage examples | Attributes demonstrated in examples | 77 | 0.34 |
| API documentation | get_component answers in full in one response | 48 | 0.2 |
| API documentation | Attribute defaults stated | 49 | 0.03 |
| API documentation | Slots described | 8 | 0.03 |
| API documentation | Attributes typed | 33 | 0.02 |
| Validation | Validator knows its properties (property bindings checkable) | 3 | 0.02 |
| Composition knowledge | Named slots used in an example | 1 | 0.01 |
| Usage examples | Every element appears in an example | 3 | 0.01 |
| Composition knowledge | Other components it is shown with are named in its docs | 2 | 0.01 |
| API documentation | Attributes described | 2 | 0 |
| API documentation | Property-only API typed | 2 | 0 |
| API documentation | Event detail typed | 1 | 0 |

## Discovery misses

Requirements where `search_components` did not rank an expected component first.

| Requirement | Expected | Rank | Top 3 |
| --- | --- | ---: | --- |
| Two-factor authentication code entry | otp-input, totp-code | 2 | qr-code, otp-input, totp-code |
| Double-check with the user before they cancel their subscription | confirm-dialog, popconfirm, modal | 2 | banner, confirm-dialog, checkbox |
| Let shoppers order the results cheapest first or newest first | select, native-select, view-options | — | promo-code-field, flowsheet, pagination |
| A control to only show the items that are available right now | switch, checkbox, facet-list | 5 | description-list, split-button, context-menu |
| Tell the user what share of the export is done | progress | — | action-bar, image-annotator, pie-chart |
| Let accountants change values right in the rows of a list of bills | table, spreadsheet | 6 | list, tree, aging-table |

## Held-out requirements

Requirements written by an agent that never saw the components or the search (`readiness/heldout.json`), searched the same way: **78.3/100** (hit@1 68%, hit@3 88% over 97 requirements). Not part of the headline, and its misses are deliberately not listed: it measures whether a change to the search, the keywords or the intents generalizes, which it stops doing once anyone tunes against it. A gain on the discovery benchmark above with none here is overfitting.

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
| flowsheet | 96.1 A | 100 | 96 | 86 | 100 | 100 | 100 |
| group-table | 96.1 A | 100 | 96 | 86 | 100 | 100 | 100 |
| candlestick-chart | 96.2 A | 100 | 95 | 87 | 100 | 100 | 100 |
| scatter-chart | 96.3 A | 100 | 95 | 88 | 100 | 100 | 100 |
| tier-editor | 96.3 A | 100 | 100 | 98 | 79 | 100 | 100 |
| allocation-grid | 96.4 A | 100 | 96 | 88 | 100 | 100 | 100 |
| tour | 96.4 A | 100 | 100 | 82 | 100 | 100 | 100 |
| tree-table | 96.5 A | 100 | 96 | 88 | 100 | 100 | 100 |
| sparkline | 96.7 A | 100 | 95 | 90 | 100 | 100 | 100 |
| butterfly-chart | 96.8 A | 100 | 95 | 90 | 100 | 100 | 100 |
| pie-chart | 96.8 A | 100 | 95 | 90 | 100 | 100 | 100 |
| area-chart | 96.9 A | 100 | 95 | 91 | 100 | 100 | 100 |
| bar-chart | 96.9 A | 100 | 95 | 91 | 100 | 100 | 100 |
| bullet-chart | 97 A | 100 | 95 | 91 | 100 | 100 | 100 |
| overlap-chart | 97 A | 100 | 95 | 91 | 100 | 100 | 100 |
| depth-chart | 97.1 A | 100 | 95 | 92 | 100 | 100 | 100 |
| heatmap-chart | 97.2 A | 100 | 95 | 92 | 100 | 100 | 100 |
| radar-chart | 97.2 A | 100 | 95 | 92 | 100 | 100 | 100 |
| gauge-chart | 97.3 A | 100 | 95 | 93 | 100 | 100 | 100 |
| map-chart | 97.3 A | 100 | 95 | 92 | 100 | 100 | 100 |
| waterfall-chart | 97.3 A | 100 | 95 | 93 | 100 | 100 | 100 |
| emoji-picker | 97.5 A | 100 | 100 | 88 | 100 | 100 | 100 |
| inline-edit | 97.5 A | 100 | 100 | 100 | 83 | 100 | 100 |
| pyramid-chart | 97.5 A | 100 | 95 | 94 | 100 | 100 | 100 |
| histogram-chart | 97.6 A | 100 | 95 | 94 | 100 | 100 | 100 |
| treemap-chart | 97.6 A | 100 | 95 | 94 | 100 | 100 | 100 |
| carousel | 97.7 A | 100 | 100 | 89 | 100 | 100 | 100 |
| navigation-menu | 97.7 A | 100 | 96 | 94 | 100 | 100 | 100 |
| radial-bar-chart | 97.7 A | 100 | 95 | 95 | 100 | 100 | 100 |
| boxplot-chart | 97.8 A | 100 | 95 | 95 | 100 | 100 | 100 |
| line-chart | 97.8 A | 100 | 95 | 95 | 100 | 100 | 100 |
| color-area | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| flow | 97.9 A | 100 | 95 | 96 | 100 | 100 | 100 |
| icon-button | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| label | 97.9 A | 100 | 92 | 100 | 100 | 100 | 100 |
| link-button | 97.9 A | 100 | 95 | 96 | 100 | 100 | 100 |
| sunburst-chart | 97.9 A | 100 | 95 | 96 | 100 | 100 | 100 |
| tab-nav | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| tree-select | 97.9 A | 100 | 96 | 95 | 100 | 100 | 100 |
| chord-chart | 98 A | 100 | 95 | 96 | 100 | 100 | 100 |
| kbd | 98 A | 100 | 100 | 100 | 100 | 100 | 80 |
| mat-icon | 98 A | 100 | 100 | 100 | 100 | 100 | 80 |
| sankey-chart | 98 A | 100 | 95 | 96 | 100 | 100 | 100 |
| document-checklist | 98.1 A | 100 | 100 | 90 | 100 | 100 | 100 |
| barcode-scanner | 98.2 A | 100 | 100 | 91 | 100 | 100 | 100 |
| bubble-chart | 98.2 A | 100 | 95 | 97 | 100 | 100 | 100 |
| menu | 98.2 A | 100 | 96 | 100 | 100 | 100 | 93 |
| switch | 98.2 A | 100 | 98 | 94 | 100 | 100 | 100 |
| checkbox | 98.3 A | 100 | 98 | 94 | 100 | 100 | 100 |
| page-header | 98.4 A | 100 | 100 | 92 | 100 | 100 | 100 |
| spreadsheet | 98.4 A | 100 | 94 | 100 | 100 | 100 | 100 |
| context-menu | 98.5 A | 100 | 100 | 100 | 90 | 100 | 100 |
| hover-card | 98.5 A | 100 | 94 | 100 | 100 | 100 | 100 |
| page-editor | 98.5 A | 100 | 96 | 98 | 100 | 100 | 100 |
| description-list | 98.6 A | 100 | 95 | 100 | 100 | 100 | 100 |
| text-field | 98.6 A | 100 | 95 | 100 | 100 | 100 | 100 |
| reorder-list | 98.7 A | 100 | 95 | 100 | 100 | 100 | 100 |
| beacon | 98.8 A | 100 | 100 | 94 | 100 | 100 | 100 |
| month-planner | 98.8 A | 100 | 95 | 100 | 100 | 100 | 100 |
| quantity-picker | 98.8 A | 100 | 95 | 100 | 100 | 100 | 100 |
| text-annotator | 98.8 A | 100 | 100 | 94 | 100 | 100 | 100 |
| bottom-nav | 98.9 A | 100 | 100 | 94 | 100 | 100 | 100 |
| command | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| dashboard | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| gantt | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| kanban | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| list-item | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| notepad | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| steps | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| table | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| tree | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| breadcrumb | 99 A | 100 | 96 | 100 | 100 | 100 | 100 |
| card | 99 A | 100 | 96 | 100 | 100 | 100 | 100 |
| delta | 99 A | 100 | 100 | 95 | 100 | 100 | 100 |
| pagination | 99 A | 100 | 100 | 95 | 100 | 100 | 100 |
| color-select | 99.1 A | 100 | 96 | 100 | 100 | 100 | 100 |
| markdown | 99.1 A | 100 | 99 | 96 | 100 | 100 | 100 |
| schema-tree | 99.1 A | 100 | 96 | 100 | 100 | 100 | 100 |
| app-shell | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| card-input | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| cascader | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| color-slider | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| image-cropper | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| image-uploader | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| in-view | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| mermaid | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| modal | 99.2 A | 100 | 98 | 99 | 100 | 100 | 100 |
| overlay | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| pan-zoom | 99.2 A | 100 | 97 | 100 | 100 | 100 | 100 |
| promo-code-field | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| quick-time-menu | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| totp-code | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| json-editor | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| json-viewer | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| money-input | 99.4 A | 100 | 100 | 97 | 100 | 100 | 100 |
| sheet | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| theme-select | 99.4 A | 100 | 100 | 98 | 100 | 100 | 100 |
| button | 99.5 A | 100 | 100 | 98 | 100 | 100 | 100 |
| details | 99.5 A | 100 | 98 | 100 | 100 | 100 | 100 |
| scheduler | 99.5 A | 100 | 98 | 100 | 100 | 100 | 100 |
| search-field | 99.5 A | 100 | 100 | 98 | 100 | 100 | 100 |
| attachment | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| checkbox-group | 99.6 A | 100 | 99 | 100 | 100 | 100 | 100 |
| image | 99.6 A | 100 | 100 | 98 | 100 | 100 | 100 |
| json-form | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| streaming-text | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| time-range-picker | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| autocomplete | 99.7 A | 100 | 99 | 100 | 100 | 100 | 100 |
| citation | 99.7 A | 100 | 100 | 98 | 100 | 100 | 100 |
| form | 99.7 A | 100 | 100 | 98 | 100 | 100 | 100 |
| radio | 99.7 A | 100 | 99 | 100 | 100 | 100 | 100 |
| record-merge | 99.7 A | 100 | 100 | 99 | 100 | 100 | 100 |
| button-group | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| password-field | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| phone-input | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| popconfirm | 99.8 A | 100 | 100 | 99 | 100 | 100 | 100 |
| slider | 99.8 A | 100 | 99 | 100 | 100 | 100 | 100 |
| time-slot-picker | 99.8 A | 100 | 100 | 99 | 100 | 100 | 100 |
| floating-panel | 99.9 A | 100 | 100 | 99 | 100 | 100 | 100 |
| google-map | 99.9 A | 100 | 100 | 100 | 100 | 100 | 100 |
| unit-input | 99.9 A | 100 | 100 | 100 | 100 | 100 | 100 |
| accordion | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| action-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| address-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| aging-table | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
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
| masonry | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| master-detail | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| math | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| matrix-board | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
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
| pivot-table | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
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
| scorecard | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scroll-area | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scroll-progress | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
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
| toggletip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| tooltip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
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
| week-planner | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| wheel-picker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| working-indicator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |

## Details (lowest 25)

### flowsheet — 96.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (40%): 24% shown; not: readings-field, observations, group-display, expanded-groups, groups-collapsed, empty-group-label

### group-table — 96.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (41%): 25% shown; not: expanded-groups, empty-group-label, aria-labelledby, columns, sort, multi-sort

### candlestick-chart — 96.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (46%): 28% shown; not: open-field, close-field, low-field, high-field, renderer, revision

### scatter-chart — 96.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/36 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (48%): 29% shown; not: large, large-threshold, renderer, revision, series, label-field

### tier-editor — 96.3 (A)

- **API documentation · Attribute defaults stated** (95%): 1/22 missing: tiers
- **Usage examples · Attributes demonstrated in examples** (91%): 55% shown; not: entries, name, key-placeholder, value-placeholder, duplicate-message, pattern-message
- **Composition knowledge · Named slots used in an example** (71%): 2/7 missing: c2-tier-editor[show-icon], c2-tier-editor[hide-icon]

### allocation-grid — 96.4 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (48%): 29% shown; not: group-display, expanded-groups, groups-collapsed, empty-group-label, aria-labelledby, columns

### tour — 96.4 (A)

- **Usage examples · Attributes demonstrated in examples** (24%): 14% shown; not: open, current, storage-key, autostart, skip-limit, skip-delay

### tree-table — 96.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **Usage examples · Attributes demonstrated in examples** (49%): 30% shown; not: aria-labelledby, columns, multi-sort, sort-cycle, resizable, stripe

### sparkline — 96.7 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/39 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (57%): 34% shown; not: grid, axes, y-min, y-max, zoom, revision

### butterfly-chart — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/32 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/32 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: renderer, revision, series, x-field, x-type, legend-action

### pie-chart — 96.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/38 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/38 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: start-angle, sort, renderer, revision, series, x-field

### area-chart — 96.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/41 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/41 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (60%): 36% shown; not: points, grid, axes, y-min, y-max, zoom

### bar-chart — 96.9 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/42 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (61%): 37% shown; not: grid, axes, y-min, y-max, zoom, cursor

### bullet-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/50 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/50 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (87%): 52% shown; not: max-field, color-field, precision, renderer, revision, series

### overlap-chart — 97 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (63%): 38% shown; not: sets-field, size-field, selected, selected-set, renderer, revision

### depth-chart — 97.1 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/36 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (65%): 39% shown; not: mid, mirror, price-precision, size-precision, y-min, y-max

### heatmap-chart — 97.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/52 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/52 missing: aria-label
- **Usage examples · Every element appears in an example** (67%): 1/3 missing: c2-chart-legend

### radar-chart — 97.2 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/36 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/36 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (67%): 40% shown; not: min, start-angle, renderer, revision, series, x-field

### gauge-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/42 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/42 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: start-angle, end-angle, progress, renderer, revision, series

### map-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/60 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/60 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-legend
- **Usage examples · Attributes demonstrated in examples** (92%): 55% shown; not: region-key, projection, domain, max-zoom, renderer, revision

### waterfall-chart — 97.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/35 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (69%): 41% shown; not: renderer, revision, series, x-field, x-type, legend-action

### emoji-picker — 97.5 (A)

- **Usage examples · Attributes demonstrated in examples** (48%): 29% shown; not: emojis, max-recents, storage-key, query, label

### inline-edit — 97.5 (A)

- **Composition knowledge · Other components it is shown with are named in its docs** (50%): 1/2 missing: c2-list-item

### pyramid-chart — 97.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: renderer, revision, series, x-field, x-type, legend-action

### histogram-chart — 97.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (98%): 1/48 missing: aria-label
- **API documentation · Attribute defaults stated** (98%): 1/48 missing: aria-label
- **Usage examples · Attributes demonstrated in examples** (74%): 45% shown; not: bar-width, bar-gap, axes, y-min, y-max, zoom

