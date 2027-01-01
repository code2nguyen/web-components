# Inputs pages: work in progress

Delete this folder before the pull request. It holds what is needed to go on: the designers' reports (`I-A.md` to `I-E.md`), the brief for who builds a page (`IBRIEF.md`; its pictures and tools were in a scratch folder that may be gone), and the component flaws found on the way (`I-FLAWS.md`).

## Done (32 of 84)

- A: text-field, textarea, label, form-field, fieldset, native-select, search-field, recent-search-field, promo-code-field
- B: checkbox, checkbox-group, radio, switch, chip, rate, scorecard, choice-matrix
- C: number-input, quantity-picker, money-input, unit-input, fx-converter, tier-editor, keypad
- D: date-input, date-fields, date-selector, date-strip, date-time-picker, month-picker, time-input, time-range-picker

## Stopped in the middle, not reviewed (one commit, `wip`)

Some of these pages may be finished, others half written or importing a runtime that is not complete.

- A: password-field begun. Not begun: new-password-field, secret-field, otp-input, totp-code, mask-input, inline-edit, input-matrix (`SecretExamplesRuntime.astro`)
- B: select begun. Not begun: tree-select, autocomplete, cascader, facet-list, view-options, theme-select, tag-input, emoji-picker (`ListExamplesRuntime.astro`)
- C: slider, range-slider, angle-slider, wheel-picker begun. Not begun: color-area, color-select, color-slider (`SettingExamplesRuntime.astro`)
- D: time-slot-picker begun. Not begun: quick-time-menu, duration-input, recurrence-editor, cron-editor, address-field, phone-input, card-input (`ContactExamplesRuntime.astro`)
- E: form, form-builder, json-form, questionnaire, filter-builder, query-input, key-value-editor begun (`FormExamplesRuntime.astro`). Not begun: import-mapper, record-merge, document-checklist, rich-text-editor, mention-field, mention-textarea, shortcut, shortcut-sheet, upload, image-uploader, camera-capture, barcode-scanner, signature-pad

Two json-form tests (`responsive-grid.spec.ts`, `rows.spec.ts`) read cards of its old gallery; what was saved of them is in `json-form-old-cards/`, if the folder is there, else in the history of the gallery file.

## Then

1. Test the `ClockController` fix (`packages/core/src/controllers/clock.ts`; month picker, date strip, date selector): written, type-checked at most, its new test `month-picker/test/hydration.spec.ts` has not been seen passing.
2. Full build (`pnpm run build`, `build:tools`, `ui:build`), gallery checks, the whole Chromium suite, code and security review, the designers on every page, pictures to the owner, and ask before the pull request.
