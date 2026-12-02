# AI readiness — c2n 1.0.32

> Given a user requirement, can an AI independently find the correct c2n component, understand its API, generate valid code and use it correctly?

## AI readiness: 98/100 (A)

Component readiness 50% · discovery 20% · agent run 30%.

**Component readiness: 98.4/100 (A)** over 268 components · **Discovery: 93.9/100** (hit@1 92%, hit@3 95% over 93 requirements) · **Agent: 100/100** (28/28 tasks)

## Dimensions

| Dimension | Weight | Score | |
| --- | ---: | ---: | --- |
| Identity and purpose — Does the AI understand what the component does and when to use it? | 15% | 100 | `████████████████████` |
| API documentation — Are properties, types, defaults, slots, events and CSS variables documented? | 25% | 98.8 | `████████████████████` |
| Usage examples — Are there valid, realistic code examples covering the API? | 20% | 95.2 | `███████████████████░` |
| Composition knowledge — Does the AI understand compatible children, slots and related components? | 15% | 97.8 | `████████████████████` |
| Framework integration — Does it know how to import, configure and use the component in each framework? | 15% | 100 | `████████████████████` |
| Validation — Can generated usage be checked against the real API and compiled? | 10% | 99.8 | `████████████████████` |

Grades: A 265 · B 3 · C 0 · D 0 · F 0

## Where the points go

Library points lost per check (averaged over components). Fix the top rows first.

| Dimension | Check | Components | Points lost |
| --- | --- | ---: | ---: |
| Usage examples | Attributes demonstrated in examples | 92 | 0.46 |
| Composition knowledge | Named slots used in an example | 22 | 0.28 |
| Usage examples | Usage examples in the docs | 19 | 0.23 |
| API documentation | get_component answers in full in one response | 44 | 0.18 |
| Usage examples | Every element appears in an example | 18 | 0.16 |
| Usage examples | Gallery of styled variants | 7 | 0.12 |
| Composition knowledge | Other components it is shown with are named in its docs | 4 | 0.06 |
| API documentation | CSS variables whose name is not a CSS property are described | 2 | 0.04 |
| API documentation | Attribute defaults stated | 48 | 0.03 |
| API documentation | Slots described | 8 | 0.03 |
| Validation | Validator knows its properties (property bindings checkable) | 3 | 0.02 |
| API documentation | Attributes typed | 32 | 0.02 |

## Discovery misses

Requirements where `search_components` did not rank an expected component first.

| Requirement | Expected | Rank | Top 3 |
| --- | --- | ---: | --- |
| Two-factor authentication code entry | otp-input, totp-code | 2 | qr-code, otp-input, totp-code |
| Double-check with the user before they cancel their subscription | confirm-dialog, popconfirm, modal | 2 | banner, confirm-dialog, checkbox |
| Let shoppers order the results cheapest first or newest first | select, native-select, view-options | — | promo-code-field, flowsheet, pagination |
| A control to only show the items that are available right now | switch, checkbox, facet-list | 5 | description-list, split-button, context-menu |
| Highlight the mandatory inputs that were left blank when the user presses Save | form, form-field | — | notepad, command, save-bar |
| Tell the user what share of the export is done | progress | — | action-bar, image-annotator, pie-chart |
| Let accountants change values right in the rows of a list of bills | table, spreadsheet | 7 | list, tree, aging-table |

## Held-out requirements

Requirements written by an agent that never saw the components or the search (`readiness/heldout.json`), searched the same way: **70.1/100** (hit@1 58%, hit@3 80% over 97 requirements). Not part of the headline, and its misses are deliberately not listed: it measures whether a change to the search, the keywords or the intents generalizes, which it stops doing once anyone tunes against it. A gain on the discovery benchmark above with none here is overfitting.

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
| feather-icons | 85 B | 100 | 67 | 67 | 100 | 100 | 100 |
| task-icons | 85.5 B | 100 | 100 | 28 | 100 | 100 | 100 |
| symbols | 89.2 B | 100 | 100 | 46 | 100 | 100 | 100 |
| shortcut | 90.7 A | 100 | 100 | 54 | 100 | 100 | 100 |
| image | 92.1 A | 100 | 100 | 98 | 50 | 100 | 100 |
| selection-toolbar | 92.6 A | 100 | 100 | 75 | 83 | 100 | 100 |
| phosphor-icons | 93.1 A | 100 | 91 | 77 | 100 | 100 | 100 |
| import-mapper | 93.3 A | 100 | 100 | 100 | 55 | 100 | 100 |
| mat-icon | 93.4 A | 100 | 100 | 77 | 100 | 100 | 80 |
| card-input | 93.6 A | 100 | 100 | 96 | 63 | 100 | 100 |
| context-menu | 93.6 A | 100 | 100 | 75 | 90 | 100 | 100 |
| pan-zoom | 93.6 A | 100 | 97 | 100 | 63 | 100 | 100 |
| tour | 93.6 A | 100 | 100 | 68 | 100 | 100 | 100 |
| beacon | 93.8 A | 100 | 100 | 69 | 100 | 100 | 100 |
| butterfly-chart | 94 A | 100 | 95 | 76 | 100 | 100 | 100 |
| tabs | 94 A | 100 | 100 | 100 | 60 | 100 | 100 |
| chord-chart | 94.3 A | 100 | 95 | 78 | 100 | 100 | 100 |
| sankey-chart | 94.3 A | 100 | 95 | 78 | 100 | 100 | 100 |
| working-indicator | 94.4 A | 100 | 100 | 100 | 63 | 100 | 100 |
| waterfall-chart | 94.5 A | 100 | 95 | 79 | 100 | 100 | 100 |
| candlestick-chart | 94.6 A | 100 | 95 | 79 | 100 | 100 | 100 |
| tier-editor | 94.7 A | 100 | 100 | 98 | 68 | 100 | 100 |
| boxplot-chart | 94.8 A | 100 | 95 | 80 | 100 | 100 | 100 |
| pyramid-chart | 94.8 A | 100 | 95 | 80 | 100 | 100 | 100 |
| treemap-chart | 94.8 A | 100 | 95 | 80 | 100 | 100 | 100 |
| document-checklist | 94.9 A | 100 | 100 | 74 | 100 | 100 | 100 |
| histogram-chart | 94.9 A | 100 | 95 | 81 | 100 | 100 | 100 |
| radial-bar-chart | 94.9 A | 100 | 95 | 81 | 100 | 100 | 100 |
| virtual-list | 94.9 A | 100 | 100 | 100 | 67 | 100 | 100 |
| code-viewer | 95 A | 100 | 100 | 100 | 67 | 100 | 100 |
| index-bar | 95.1 A | 100 | 100 | 75 | 100 | 100 | 100 |
| inline-edit | 95.2 A | 100 | 100 | 100 | 68 | 100 | 100 |
| sunburst-chart | 95.2 A | 100 | 95 | 82 | 100 | 100 | 100 |
| bubble-chart | 95.5 A | 100 | 95 | 83 | 100 | 100 | 100 |
| bullet-chart | 95.5 A | 100 | 95 | 83 | 100 | 100 | 100 |
| color-select | 95.5 A | 100 | 96 | 82 | 100 | 100 | 100 |
| dashboard | 95.7 A | 100 | 96 | 84 | 100 | 100 | 100 |
| map-chart | 95.8 A | 100 | 95 | 85 | 100 | 100 | 100 |
| search-field | 95.8 A | 100 | 100 | 98 | 75 | 100 | 100 |
| comparison-bar | 96.3 A | 100 | 100 | 100 | 75 | 100 | 100 |
| group-table | 96.3 A | 100 | 96 | 87 | 100 | 100 | 100 |
| payment-card | 96.3 A | 100 | 100 | 100 | 75 | 100 | 100 |
| scatter-chart | 96.3 A | 100 | 95 | 88 | 100 | 100 | 100 |
| text-field | 96.3 A | 100 | 95 | 88 | 100 | 100 | 100 |
| view-options | 96.3 A | 100 | 100 | 100 | 75 | 100 | 100 |
| menubar | 96.4 A | 100 | 100 | 82 | 100 | 100 | 100 |
| toast | 96.4 A | 100 | 100 | 82 | 100 | 100 | 100 |
| flowsheet | 96.5 A | 100 | 96 | 88 | 100 | 100 | 100 |
| visually-hidden | 96.5 A | 100 | 100 | 82 | 100 | 100 | 100 |
| menu | 96.6 A | 100 | 96 | 92 | 100 | 100 | 93 |
| masonry | 96.7 A | 100 | 100 | 83 | 100 | 100 | 100 |
| sparkline | 96.7 A | 100 | 95 | 90 | 100 | 100 | 100 |
| heatmap-chart | 96.8 A | 100 | 100 | 84 | 100 | 100 | 100 |
| pie-chart | 96.8 A | 100 | 95 | 90 | 100 | 100 | 100 |
| allocation-grid | 96.9 A | 100 | 96 | 90 | 100 | 100 | 100 |
| area-chart | 96.9 A | 100 | 95 | 91 | 100 | 100 | 100 |
| bar-chart | 96.9 A | 100 | 95 | 91 | 100 | 100 | 100 |
| tree-table | 96.9 A | 100 | 96 | 90 | 100 | 100 | 100 |
| overlap-chart | 97 A | 100 | 95 | 91 | 100 | 100 | 100 |
| depth-chart | 97.1 A | 100 | 95 | 92 | 100 | 100 | 100 |
| change-review | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| mind-map | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| radar-chart | 97.2 A | 100 | 95 | 92 | 100 | 100 | 100 |
| scroll-progress | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| share-sheet | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| skip-link | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| trace-waterfall | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| tree | 97.2 A | 100 | 96 | 99 | 90 | 100 | 100 |
| video-player | 97.2 A | 100 | 100 | 86 | 100 | 100 | 100 |
| gauge-chart | 97.3 A | 100 | 95 | 93 | 100 | 100 | 100 |
| overflow-list | 97.3 A | 100 | 100 | 86 | 100 | 100 | 100 |
| checkbox-group | 97.4 A | 100 | 99 | 99 | 86 | 100 | 100 |
| emoji-picker | 97.5 A | 100 | 100 | 88 | 100 | 100 | 100 |
| list-item | 97.5 A | 100 | 96 | 100 | 91 | 100 | 100 |
| quick-time-menu | 97.5 A | 100 | 100 | 88 | 100 | 100 | 100 |
| attachment | 97.7 A | 100 | 98 | 100 | 88 | 100 | 100 |
| carousel | 97.7 A | 100 | 100 | 89 | 100 | 100 | 100 |
| navigation-menu | 97.7 A | 100 | 96 | 94 | 100 | 100 | 100 |
| form | 97.8 A | 100 | 100 | 98 | 88 | 100 | 100 |
| line-chart | 97.8 A | 100 | 95 | 95 | 100 | 100 | 100 |
| color-area | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| flow | 97.9 A | 100 | 95 | 96 | 100 | 100 | 100 |
| icon-button | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| key-value-editor | 97.9 A | 100 | 100 | 100 | 86 | 100 | 100 |
| label | 97.9 A | 100 | 92 | 100 | 100 | 100 | 100 |
| link-button | 97.9 A | 100 | 95 | 96 | 100 | 100 | 100 |
| tab-nav | 97.9 A | 100 | 100 | 90 | 100 | 100 | 100 |
| kbd | 98 A | 100 | 100 | 100 | 100 | 100 | 80 |
| modal | 98.1 A | 100 | 98 | 93 | 100 | 100 | 100 |
| barcode-scanner | 98.2 A | 100 | 100 | 91 | 100 | 100 | 100 |
| switch | 98.2 A | 100 | 98 | 94 | 100 | 100 | 100 |
| autocomplete | 98.3 A | 100 | 99 | 100 | 91 | 100 | 100 |
| checkbox | 98.3 A | 100 | 98 | 94 | 100 | 100 | 100 |
| json-form | 98.3 A | 100 | 98 | 94 | 100 | 100 | 100 |
| page-header | 98.4 A | 100 | 100 | 92 | 100 | 100 | 100 |
| spreadsheet | 98.4 A | 100 | 94 | 100 | 100 | 100 | 100 |
| hover-card | 98.5 A | 100 | 94 | 100 | 100 | 100 | 100 |
| app-shell | 98.6 A | 100 | 100 | 96 | 96 | 100 | 100 |
| description-list | 98.6 A | 100 | 95 | 100 | 100 | 100 | 100 |
| questionnaire | 98.6 A | 100 | 100 | 100 | 91 | 100 | 100 |
| reorder-list | 98.7 A | 100 | 95 | 100 | 100 | 100 | 100 |
| quantity-picker | 98.8 A | 100 | 95 | 100 | 100 | 100 | 100 |
| text-annotator | 98.8 A | 100 | 100 | 94 | 100 | 100 | 100 |
| bottom-nav | 98.9 A | 100 | 100 | 94 | 100 | 100 | 100 |
| command | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| kanban | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| notepad | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| steps | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| table | 98.9 A | 100 | 96 | 100 | 100 | 100 | 100 |
| breadcrumb | 99 A | 100 | 96 | 100 | 100 | 100 | 100 |
| card | 99 A | 100 | 96 | 100 | 100 | 100 | 100 |
| delta | 99 A | 100 | 100 | 95 | 100 | 100 | 100 |
| pagination | 99 A | 100 | 100 | 95 | 100 | 100 | 100 |
| tree-select | 99 A | 100 | 100 | 95 | 100 | 100 | 100 |
| markdown | 99.1 A | 100 | 99 | 96 | 100 | 100 | 100 |
| schema-tree | 99.1 A | 100 | 96 | 100 | 100 | 100 | 100 |
| cascader | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| color-slider | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| image-cropper | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| image-uploader | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| in-view | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| mermaid | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| overlay | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| promo-code-field | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| totp-code | 99.2 A | 100 | 100 | 96 | 100 | 100 | 100 |
| json-viewer | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| money-input | 99.4 A | 100 | 100 | 97 | 100 | 100 | 100 |
| sheet | 99.4 A | 100 | 98 | 100 | 100 | 100 | 100 |
| theme-select | 99.4 A | 100 | 100 | 98 | 100 | 100 | 100 |
| button | 99.5 A | 100 | 100 | 98 | 100 | 100 | 100 |
| details | 99.5 A | 100 | 98 | 100 | 100 | 100 | 100 |
| scheduler | 99.5 A | 100 | 98 | 100 | 100 | 100 | 100 |
| streaming-text | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| time-range-picker | 99.6 A | 100 | 98 | 100 | 100 | 100 | 100 |
| citation | 99.7 A | 100 | 100 | 98 | 100 | 100 | 100 |
| page-editor | 99.7 A | 100 | 100 | 98 | 100 | 100 | 100 |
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
| chat-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chat-message | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chat-message-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| chip-group | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| choice-matrix | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| citation-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| code-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| comment-thread | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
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
| fieldset | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| file-browser | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| file-preview | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| filter-builder | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| float-button | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| form-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| format-date | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| format-number | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| fx-converter | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| gantt | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| header | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| highlight | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| image-annotator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| image-compare | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| indicator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| input-matrix | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| keypad | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| loading-overlay | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| log-viewer | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| marker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| marquee | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| mask-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| master-detail | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| math | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| matrix-board | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| meter | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| month-picker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| month-planner | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| native-select | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| navigation-progress | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| notification-center | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| number-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| order-book | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| org-chart | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| otp-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| pivot-table | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| progress | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| qr-code | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| query-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| range-indicator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| rate | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| reaction-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| recurrence-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| relative-time | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| rich-text-editor | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| save-bar | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scorecard | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| scroll-area | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| secret-field | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| select | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| separator | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| shortcut-sheet | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| side-nav | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| signature-pad | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| skeleton | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| spinner | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| split-button | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| split-panel | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| stat | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| state-timeline | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| status-light | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| status-panel | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| sticky | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| swipe-action | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| table-of-contents | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| tag-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| terminal | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| text-effect | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| textarea | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| time-input | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| timeline | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| todo-list | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| toggletip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| tooltip | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| transcript | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| truncate | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| upload | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| video-grid | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| video-tile | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| week-planner | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |
| wheel-picker | 100 A | 100 | 100 | 100 | 100 | 100 | 100 |

## Details (lowest 25)

### feather-icons — 85 (B)

- **API documentation · CSS variables whose name is not a CSS property are described** (0%): 1/1 missing: --c2-feather-icon--size
- **Usage examples · Gallery of styled variants** (0%): no gallery page

### task-icons — 85.5 (B)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Gallery of styled variants** (0%): no gallery page
- **Usage examples · Attributes demonstrated in examples** (0%): 0% shown; not: label

### symbols — 89.2 (B)

- **Usage examples · Gallery of styled variants** (0%): no gallery page
- **Usage examples · Attributes demonstrated in examples** (0%): 0% shown; not: label

### shortcut — 90.7 (A)

- **Usage examples · Usage examples in the docs** (30%): 1 usage example(s)
- **Usage examples · Gallery of styled variants** (0%): no gallery page
- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: disabled

### image — 92.1 (A)

- **Usage examples · Attributes demonstrated in examples** (91%): 55% shown; not: srcset, sizes, placeholder-src, referrerpolicy, crossorigin
- **Composition knowledge · Named slots used in an example** (33%): 2/3 missing: c2-image[fallback], c2-image[load-label]

### selection-toolbar — 92.6 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (56%): 33% shown; not: min-length, disabled, label, prompting
- **Composition knowledge · Named slots used in an example** (67%): 1/3 missing: c2-selection-toolbar[result]

### phosphor-icons — 93.1 (A)

- **API documentation · CSS variables whose name is not a CSS property are described** (0%): 1/1 missing: --c2-phosphor-icon--size
- **Usage examples · Gallery of styled variants** (0%): no gallery page

### import-mapper — 93.3 (A)

- **Composition knowledge · Named slots used in an example** (40%): 3/5 missing: c2-import-mapper[empty], c2-import-mapper[loading], c2-import-mapper[error]

### mat-icon — 93.4 (A)

- **Usage examples · Gallery of styled variants** (0%): no gallery page
- **Validation · Validator knows its properties (property bindings checkable)** (0%): 1/1 missing: c2-mat-icon

### card-input — 93.6 (A)

- **Usage examples · Attributes demonstrated in examples** (83%): 50% shown; not: name, required, readonly
- **Composition knowledge · Named slots used in an example** (50%): 1/2 missing: c2-card-input[brand-visa]

### context-menu — 93.6 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (56%): 33% shown; not: disabled, long-press-duration
- **Composition knowledge · Other components it is shown with are named in its docs** (75%): 1/4 missing: c2-table-column

### pan-zoom — 93.6 (A)

- **API documentation · Attributes typed** (86%): 2/14 missing: max-zoom, zoom-step
- **API documentation · Attribute defaults stated** (86%): 2/14 missing: zoom, view
- **Composition knowledge · Named slots used in an example** (50%): 1/2 missing: c2-pan-zoom[minimap]

### tour — 93.6 (A)

- **Usage examples · Usage examples in the docs** (60%): 2 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (24%): 14% shown; not: open, current, storage-key, autostart, skip-limit, skip-delay

### beacon — 93.8 (A)

- **Usage examples · Usage examples in the docs** (30%): 1 usage example(s)
- **Usage examples · Attributes demonstrated in examples** (74%): 44% shown; not: open, current, autostart, skip-limit, skip-delay

### butterfly-chart — 94 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/32 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/32 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (48%): 29% shown; not: renderer, revision, series, x-field, x-type, legend-action

### tabs — 94 (A)

- **Composition knowledge · Other components it is shown with are named in its docs** (0%): 1/1 missing: c2-code-viewer

### chord-chart — 94.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/31 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/31 missing: aria-label
- **Usage examples · Every element appears in an example** (33%): 2/3 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (72%): 43% shown; not: renderer, revision, series, x-field, label-field, x-type

### sankey-chart — 94.3 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/33 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/33 missing: aria-label
- **Usage examples · Every element appears in an example** (33%): 2/3 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (73%): 44% shown; not: renderer, revision, series, x-field, label-field, x-type

### working-indicator — 94.4 (A)

- **Composition knowledge · Named slots used in an example** (50%): 2/4 missing: c2-working-indicator[done-icon], c2-working-indicator[error-icon]

### waterfall-chart — 94.5 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/35 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/35 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (59%): 35% shown; not: renderer, revision, series, x-field, x-type, legend-action

### candlestick-chart — 94.6 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Every element appears in an example** (75%): 1/4 missing: c2-chart-series
- **Usage examples · Attributes demonstrated in examples** (37%): 22% shown; not: open-field, close-field, low-field, high-field, renderer, revision

### tier-editor — 94.7 (A)

- **API documentation · Attribute defaults stated** (95%): 1/22 missing: tiers
- **Usage examples · Attributes demonstrated in examples** (91%): 55% shown; not: entries, name, key-placeholder, value-placeholder, duplicate-message, pattern-message
- **Composition knowledge · Named slots used in an example** (57%): 3/7 missing: c2-tier-editor[empty], c2-tier-editor[show-icon], c2-tier-editor[hide-icon]

### boxplot-chart — 94.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/39 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (66%): 39% shown; not: renderer, revision, series, x-field, x-type, legend

### pyramid-chart — 94.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/37 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/37 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (65%): 39% shown; not: renderer, revision, series, x-field, x-type, legend-action

### treemap-chart — 94.8 (A)

- **API documentation · get_component answers in full in one response** (50%): shortened to fit: descriptions or CSS tables left out
- **API documentation · Attributes typed** (97%): 1/39 missing: aria-label
- **API documentation · Attribute defaults stated** (97%): 1/39 missing: aria-label
- **Usage examples · Every element appears in an example** (50%): 2/4 missing: c2-chart-legend, c2-chart-tooltip
- **Usage examples · Attributes demonstrated in examples** (66%): 39% shown; not: children-field, renderer, revision, series, x-field, x-type

