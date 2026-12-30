# Form Builder

`c2-form-builder` ships in the single `@c2n/components` package.

```bash
npm install @c2n/components
```

```js
import '@c2n/components/form-builder'
```

```js
const builder = document.querySelector('c2-form-builder')
builder.schema = form.schema
builder.uiSchema = form.uiSchema
builder.addEventListener('change', (event) => save(event.detail)) // { schema, uiSchema }
publish.addEventListener('click', () => builder.reportProblems() && send())
```

A builder for people who design forms: field types on the left (press or drag one), the form on a page in the middle,
the settings of the selected field on the right; below 760px of its own width the sides open as sheets. It reads and
writes the JSON Schema and UI schema that `c2-json-form` shows to the people who answer, and previews with it. A field
can wait for an answer to a question above it. `problems` and `reportProblems()` tell what is left
to fix, `undo()` and `redo()` step through the edits, and the `header`, `actions` and `empty` slots take the app's
content. `fieldTypes`, `renderFieldControl` and `renderFieldSettings` add field types of the app's own.
