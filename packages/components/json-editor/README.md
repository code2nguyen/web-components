# JSON Editor

Supply an object schema to start in **Form**. The editor uses [JSON Form](/web-components/components/json-form/) for fields, grids and editable tables.
Switch to **Code** to edit the full document with [Code Editor](/web-components/components/code-editor/).
Without a schema, Code accepts any JSON value. CodeMirror is optional. A plain text area works without it.

## Import

```ts
import '@c2n/components/json-editor'
```

## Usage

```html
<div data-label="Default">
  <c2-json-editor
    schema='{"type":"object","required":["desk"],"properties":{"desk":{"type":"string"},"size":{"type":"integer","minimum":1}}}'
    value='{"desk":"Treasury","size":25}'
  ></c2-json-editor>
</div>
<div data-label="Code only">
  <c2-json-editor value='[{"id":1,"active":true},{"id":2,"active":false}]'></c2-json-editor>
</div>
```

## Reading edits

Read `value` for the latest parsed document and `text` for the exact draft. Set the `value` property to a JavaScript value. Assigning `value` back on `input`, as `v-model` or a controlled React field does, keeps the draft and the reset value. Assigning the saved document later makes it the reset value. Bind `text` instead when restoring raw drafts, including incomplete JSON and whitespace.
Numbers JavaScript cannot hold exactly, such as 64-bit ids, are kept in `text` and submitted as written. `value` rounds them, and Form is unavailable for such a document.
The HTML attribute accepts serialized JSON. Set `mode="code"` to start with source even when a schema is present.
The optional `ui-schema` controls the form layout. Switching views preserves additional properties and missing fields.

Listen for `input` on each edit, `change` on commit and `mode-change` when the user changes views.
Use `checkValidity()` before saving. Malformed JSON stays in Code, keeps the previous parsed value and blocks submission.
A parsed object with schema errors can be fixed in either view. Read `errors` for JSON pointers and validation rules.
Set `name` to submit the document with a native form. Use `readonly` for inspection or `disabled` to exclude it from submission.

The [gallery](/web-components/components/json-editor/gallery) shows a form, the code view, rows edited in a table and a read-only document.
