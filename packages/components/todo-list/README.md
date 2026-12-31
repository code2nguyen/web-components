# @c2n/todo-list

Two elements, both in the single `@c2n/components` package:

- `c2-todo-list` is a to-do list with the feel of a paper one;
- `c2-custom-todo-list` extends it with a panel in which the viewer restyles the list. Import it only where viewers do.

`<c2-todo-list>` is a to-do list with the feel of a paper one. Tasks are plain text, checked off with a hand-drawn
tick (or cross) and a pen stroke through the text; a task you drop gets a red ✗. Progress shows as a ring beside the
heading, a bar, or a large hero ring. Click a task to add a note, drag a row to reorder it, swipe it left to archive
or delete it and right to check it (the swipe and the reordering come from `@c2n/components/reorder-list`), or use its ⋯ menu
(also a right-click, and the keys N, I, X, E and Delete), which also sets the task's highlight and text colour from a
swatch submenu. Click a task's icon to change it. Archived tasks collect at the bottom and every removal can be undone.

Tasks can carry an optional icon from `@c2n/task-icons`, a highlighter background and a pen colour for their text.
With `storage-key` the selected filter tab is remembered in `localStorage`, and with `persist-tasks` the tasks too.

```bash
npm install @c2n/components
```

```html
<c2-todo-list
  heading="Groceries"
  storage-key="groceries"
  tasks='[{"label":"Oat milk","note":"2 L barista","icon":"milk"},{"label":"Comté","highlight":"orange"},{"label":"Bread","done":true}]'
></c2-todo-list>
```

```js
import '@c2n/components/todo-list' // c2-todo-list

const list = document.querySelector('c2-todo-list')
list.addEventListener('tasks-change', (event) => save(event.detail.tasks))
```

A task is `{ id?, label, note?, done?, dropped?, archived?, icon?, highlight?, ink?, due?, urgent? }`; only `label`
is required. Typing “Oat milk - 2 L barista” in the add field creates a task with a note. Add `readonly` for a list
that can be read but not changed. `task-toggle`, `task-add`, `task-remove`, `task-archive`, `task-restore`,
`task-change` and `task-reorder` report each change;
`tasks-change` carries the whole new list.

With `heading-editable` the heading is renamed in place (a `c2-inline-edit`; `editHeading()` opens it from script)
and `heading-change` reports the new heading. Controls in the `actions` slot sit at the end of the header.

Every visual detail is a CSS custom property (`--c2-todo-list__accent--color`, `--c2-todo-list__pen-blue--color`,
`--c2-todo-list__highlight-yellow--color`, …); see the API page of the documentation for the full list.

## A list the viewer restyles

```js
import '@c2n/components/todo-list/custom-todo-list'
```

```html
<c2-custom-todo-list heading="Groceries" storage-key="groceries" tasks='[{"label":"Oat milk"}]'></c2-custom-todo-list>
```

`c2-custom-todo-list` takes everything `c2-todo-list` does. A palette button in its header opens a panel over the tasks,
kept in the window, that styles the whole list: the background (whose text colour follows from it), a colour palette
(Classic, Soft, Earth or Ocean: its accent, highlighters and pens), the list's icon, the done mark, the density and the
progress style. `backgrounds` and `palettes` replace the choices, `actions-placement="end"` puts the `actions` slot after
the palette button. The choices are the `look` property, `look-change` reports them, and `storage-key` remembers them
next to the filter tab. They win over the CSS variables until the viewer presses **Reset** (or `resetLook()` is called).
