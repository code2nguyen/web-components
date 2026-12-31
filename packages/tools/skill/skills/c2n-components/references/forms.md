# Recipe: forms

Sign-up, settings, checkout, a record editor: anything that collects input and submits it. Follow the usual workflow (`SKILL.md`, or `get_workflow_guide` `workflow`); this recipe names the components to look up and how they fit together. Call `get_component` for each one before writing it.

## Components

| Need                                | Component                                                                                                                                                                                       |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The form                            | `c2-form` around a native `<form>`: validation timing, an error summary, server errors, dirty tracking, async submit                                                                            |
| Label, hint, error, counter         | `c2-form-field` around each control                                                                                                                                                             |
| A group of controls under a legend  | `c2-fieldset`                                                                                                                                                                                   |
| Rows the user adds ("Add another")  | `c2-form-list`, its row in a `<template>`                                                                                                                                                       |
| Text, numbers, dates                | `c2-text-field`, `c2-textarea`, `c2-number-input`, `c2-date-input`, `c2-date-time-picker`, `c2-time-input`                                                                                      |
| Choices                             | `c2-select` (with `c2-list-item` options), `c2-autocomplete`, `c2-radio-group`, `c2-checkbox-group`, `c2-switch`, `c2-tag-input`                                                                |
| Specialised fields                  | `c2-password-field` (sign-in), `c2-new-password-field` (sign-up, reset), `c2-phone-input`, `c2-money-input`, `c2-address-field`, `c2-otp-input`, `c2-upload` (`search_components` for the rest) |
| Unsaved changes on a settings page  | `c2-save-bar`                                                                                                                                                                                   |
| Several steps                       | `c2-steps` across the top, one `c2-form` per step or one form with the steps' fields shown in turn; `c2-questionnaire` for choice-only flows                                                    |
| A form generated from a JSON Schema | `c2-json-form`                                                                                                                                                                                  |
| The outcome                         | `c2-toast` for a saved message, `c2-banner` or `c2-status-panel` for a failure that needs more than a line                                                                                      |

## Build it

1. Put one native `<form>` in `c2-form`, and each control in a `c2-form-field`. Give each control a `name`: `FormData`, server errors and the error summary all find a control by it.
2. Use the controls' own constraints (`required`, `min`, `pattern`, … as `get_component` lists them) instead of a validation library. `c2-form` shows every error on a submit attempt and focuses the summary or the one invalid control; set `validate-on` only when errors should show earlier.
3. Handle `valid-submit`, not `submit`: the page does not navigate, and `detail.waitUntil(promise)` keeps the form busy while the app saves. Show the server's field errors with the form's `errors` (keyed by control `name`) or a rejected `waitUntil`; `toFormErrors` from `@c2n/data/rest.js` turns a validation answer into them (`references/connect-data.md`, `get_workflow_guide` `connect-data`).
4. Lay out with the form's own grid (`--c2-form--columns`, and `--c2-form-field--grid-column: 1 / -1` for a full-width field), and put the buttons, `c2-button` with `type="submit"`, in a row of their own.
5. On a settings page that saves as a whole, show a `c2-save-bar` while the form is dirty (`c2-form`'s `dirty-change`), and save or reset on its `save` and `discard` events.
6. In a framework, bind values with the framework notes in `references/frameworks.md` (`get_workflow_guide` `frameworks`): each control is form-associated, so it also works with no binding at all through `FormData`.

## Schema fields and raw JSON

Place schema properties inside `c2-json-form` with `c2-json-field`. Import `@c2n/components/json-form` for both tags. For example, a depot field can sit next to a separate editor for a raw labels object.

```html
<c2-json-form schema='{"type":"object","properties":{"depot":{"type":"string"}}}'>
  <c2-json-field scope="depot"></c2-json-field>
</c2-json-form>
<c2-code-editor name="labels" language="json" aria-label="Labels"></c2-code-editor>
```

Import `@c2n/components/code-editor` for the editor. Syntax highlighting does not validate JSON. On save, parse the editor's `value` with `JSON.parse` inside a `try/catch`. Reject malformed JSON, `null`, arrays and non-object values before persisting labels. Keep the draft and show the error beside the editor. Validate again on the server.

For unsaved drafts, `c2-save-bar warn-on-leave` covers page unload while open. Guard in-app navigation and local view switches before unmounting the form, or keep the draft above the view.

## Layout

- One column by default (`--c2-form--columns`). Two columns only for short fields that belong together (first and last name, city and postcode); a field that takes a sentence spans the row.
- Cap the form's width with a wrapper of your own, so a text field is not as wide as the window. A field's width hints at its answer: a postcode field is short.
- Group related fields in a `c2-fieldset` with a legend, with more space between groups than between fields. A long form becomes sections with headings, or `c2-steps`, before it becomes two columns.
- Ask in the order the user thinks, and only for what is needed. Mark the few optional fields as optional in their label, not every required one.
- Help that everyone needs goes in the field's hint, always visible; not in a tooltip, and not in the placeholder.
- The button row comes last, aligned with the fields: the submit button first, then Cancel. One submit action; a destructive action ("Delete account") lives in its own section, away from Save.
- After a failed submit the user sees the error summary and each error under its field, with what they typed still there.

For the decisions that are the same on every screen (emphasis, space, colour, states, wording), see `references/design.md` (`get_workflow_guide` `design`).

## Start from

`search_examples` with the form's purpose ("sign up", "settings", "address"), and `get_examples` with `view: "index"` for `c2-form` and `c2-form-field`. A complete one: the Basic Form example app (plain HTML), at `https://code2nguyen.github.io/web-components/examples/basic-form-html`.
