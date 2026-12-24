# @c2n/components

Every c2n web component, in the one package c2n publishes for them.

```bash
npm install @c2n/components
```

The components are built in this repository as separate workspace packages, but only this package is published: it bundles all of them. Each entry is a separate module and what entries share sits in common chunks, so an application that imports three components ships those three and what they use. The base install includes Lit, core, theme and shared helpers.

## Installing component peers

**Migration** — Shiki, Marked, Temml, ProseMirror, map and overlap libraries and their specialist declarations are now optional peers of the package. Install the peers for each entry you import. A static import needs them even during server rendering.

| Entry under `@c2n/components/`               | Install alongside the package                                                                                                                                                          |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `code-viewer`                                | `shiki`                                                                                                                                                                                |
| `markdown`                                   | `marked`. Add `shiki`, `temml` or `mermaid` for highlighted code, math or diagrams.                                                                                                    |
| `math`                                       | `temml`                                                                                                                                                                                |
| `notepad`, `page-editor`, `rich-text-editor` | `prosemirror-commands prosemirror-history prosemirror-inputrules prosemirror-keymap prosemirror-model prosemirror-state prosemirror-view`. Page editor highlighting also uses `shiki`. |
| `chart/map-chart`                            | `d3-geo topojson-client echarts` and, for TypeScript, `@types/geojson @types/topojson-specification`                                                                                   |
| `chart/overlap-chart`                        | `@upsetjs/venn.js echarts`                                                                                                                                                             |
| `google-map`                                 | `@types/google.maps` for TypeScript                                                                                                                                                    |

The published `custom-elements.json` includes an `installations` map keyed by public import path. Each entry lists peer version ranges for `required` (static imports), `lazy` (dynamic imports) and `types` (additional declaration dependencies). A chart can register without its lazy engine but needs it to draw. Bundlers may resolve lazy imports at build time. The root barrel and the `chart` barrel collect dependencies across their exports.

```js
import manifest from '@c2n/components/custom-elements.json' with { type: 'json' }
const peers = manifest.installations['@c2n/components/code-viewer']
console.log(Object.keys(peers.required)) // ['shiki']
```

## Entries

| Import                         | What it gives you                                                           |
| ------------------------------ | --------------------------------------------------------------------------- |
| `@c2n/components/<name>`       | The classes, types and registrations included in that entry                 |
| `@c2n/components`              | Every component, registered at once                                         |
| `@c2n/components/react`        | JSX types for every `c2-*` tag                                              |
| `@c2n/components/vue`          | Volar template types for every `c2-*` tag                                   |
| `@c2n/components/svelte`       | Svelte 5 template types for every `c2-*` tag                                |
| `@c2n/components/theme.css`    | The base theme (`base.css` and `tokens.css` separately, as in `@c2n/theme`) |
| `@c2n/components/subtree.css`  | Optional: a dark or light theme on one part of a page                       |
| `@c2n/components/tailwind.css` | Tailwind v4 utilities for the theme tokens, optional                        |

```ts
import '@c2n/components/theme.css'
import '@c2n/components/table'
import '@c2n/components/select'
import type { TableRow } from '@c2n/components/table'
```

Look up the tag's declaration in `@c2n/components/custom-elements.json`. Its `importPath` gives the public entry that registers it. The module's `path` identifies the source file. Some companions have separate entries. For example, `import '@c2n/components/upload'` registers `c2-upload`, while `c2-image-uploader` needs `import '@c2n/components/upload/image-uploader'`.

**Prefer the per-component entries in an application you ship.** Registering a custom element is a side effect, so no bundler can drop one that is never used: `import '@c2n/components'` puts every component in the bundle. The barrel suits prototypes, internal tools and a `<script type="module">` from a CDN.

## React, Vue and Svelte

In a strict TypeScript app, load declarations for the families you use. This avoids resolving unrelated editor and chart types. Use the family name for nested entries, for example `chart` for `chart/line-chart`. Type-only imports do not register elements.

```ts
import type {} from '@c2n/components/react/button' // or '@c2n/components/vue/button'
import '@c2n/components/button'
```

For all families together, the global declarations below need the type dependencies of all components. See the `types` list for the corresponding framework entry in the manifest. Svelte has only this global form; with `skipLibCheck: true`, the default of a new Svelte project, it works without those dependencies.

```ts
// src/c2-elements.d.ts
import '@c2n/components/react' // or '@c2n/components/vue', '@c2n/components/svelte'
```

These declare every tag, with props and events typed from the element classes. The rules each framework needs followed (register the elements before the first render, kebab-case attribute names in server-rendered React, the `isCustomElement` option in Vue) are in the [Frameworks guide](https://code2nguyen.github.io/web-components/guides/frameworks).

## Listening for changes

Listen on the component itself. Read the updated state in the handler. For example, a switch's `value` is the string submitted with a form, while `checked` tells you whether it is on.

```js
const toggle = document.querySelector('c2-switch')
toggle.addEventListener('change', () => saveSetting(toggle.checked))
```

- Use `input` for edits and `change` for commits. A discrete choice can emit both in order on one interaction. Listen to just one if they would trigger the same work.
- The color area and color select publish continuous `change` events. Read their HSV channels from `event.detail.h`, `.s` and `.v`. The color select also includes `.a`.
- Check each component's named events, such as `selection-change`, for timing and payload. Some report proposed changes or changes from code.
- Setting `toggle.checked` directly is silent. Calling `toggle.toggle()` fires `input` and `change` when the state changes.

## Observing data state

Components that accept `dataSource` expose a read-only `dataState`. Read it after `updateComplete` for the initial value. Listen on the host for `data-state-change` to see later transitions. It does not bubble. Replacing rows without changing the state does not emit another event.

```ts
const list = document.querySelector('c2-virtual-list')!
list.addEventListener('data-state-change', ({ detail }) => {
  console.log(detail.previous, detail.state)
})
await list.updateComplete
console.log(list.dataState)
```

| State     | Meaning                                                             |
| --------- | ------------------------------------------------------------------- |
| `loading` | The primary request is pending or the control is marked as loading. |
| `empty`   | No data is available. This includes a search with no matches.       |
| `error`   | The request failed or the component has an error to display.        |
| `ready`   | The component has usable data or can render without a dataset.      |

Use the `loading`, `empty` and `error` slots to customize messages. An error takes precedence over loading, and loading takes precedence over empty results. A table can keep existing rows visible during a refresh. A virtual list reports incremental pagination separately through its load-more controls. For charts, `chart-ready` still signals that the drawing engine has initialized.

## Controlling data requests

All components that accept `dataSource` expose three methods. They return `void`. Observe `dataState` or listen for `data-state-change` to follow the result.

| Method         | When to use it                                                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refresh()`    | Request fresh data for the current view, even after cancellation. Charts replace their subscription. Autocomplete runs the current input immediately. |
| `retry()`      | Repeat a failed load. It leaves a healthy source alone.                                                                                               |
| `cancelLoad()` | Stop pending work and ignore late replies. Charts also stop the live subscription.                                                                    |

Forward `signal` to `fetch` so cancellation stops the network request. Autocomplete receives it as the second argument to `dataSource(query, signal)`. Other sources receive it on the request object.

```ts
const table = document.querySelector('c2-table')!
table.pageSize = 25
table.dataSource = {
  async getRows({ start, count, signal }) {
    const response = await fetch(`/api/orders?start=${start}&count=${count}`, { signal })
    if (!response.ok) throw new Error('Could not load orders')
    return response.json() // { rows, total }
  },
}
```

Tables and import previews number pages from **1**. Request offsets start at **0**. Read `pageCount`, call `goToPage(page)` for clamped navigation, and call `setPageSize(size)` to keep the first visible row in view. Navigation emits `page-change` with `page`, `previousPage`, `pageSize`, `pageCount`, `start`, `count` and `totalRows` in its detail. Assigning `page` directly is silent. Virtual lists and chat histories request windows as they scroll.

**Migration** — Replace `mapper.reload()` with `mapper.refresh()` and add one to stored import preview page numbers. Code constructing row or item requests for tables, virtual lists or import mappers must include an `AbortSignal`.

## Reading and changing selection

Tables and their variants, lists, virtual lists, trees, file browsers, selects and tree selects expose `value` as an array of string keys, even in single selection mode. Assign a new array to restore application state silently. To notify listeners, use `selectAll()` in multiple mode or `clearSelection()`. Listen directly on the control for `selection-change` and read `event.detail.value`. Select and tree select also emit `input` and `change`.

```ts
const list = document.querySelector('c2-list')!
list.value = ['fr']
list.addEventListener('selection-change', (event) => console.log(event.detail.value))
if (list.isSelected('fr')) list.clearSelection()
```

`isSelected(key)` checks the stored selection. Tables also accept a row object to check eligibility. For a remote table, read `event.detail.scope` to distinguish all matching rows from the loaded keys. Virtual lists and trees select enabled loaded entries. A file browser selects the visible entries in its folder. A tree select applies its `leaf-only` and `value-display` rules.

**Migration** — Replace `treeSelect.clear()` with `treeSelect.clearSelection()`.

## Controlling overlays

Read `open` to check visibility. Use `show()`, `close()` or `toggle(force?)` to change it. Passing `true` opens the overlay and `false` closes it. Repeating the current state leaves it alone. Listen directly on the host for the non-bubbling `toggle` event and read `oldState` and `newState` (`"open"` or `"closed"`).

```ts
const dialog = document.querySelector('c2-confirm-dialog')!
dialog.addEventListener('toggle', (event) => console.log(event.newState))
const confirmed = await dialog.show()
```

Use `show()` when you need the confirmation result. Closing with `toggle(false)` answers `false`. A modal or sheet still accepts `close(returnValue)`. A context menu exposes a read-only `open` property. Use `show(x, y, target?)` for a specific location or `toggle(true)` for the host's lower left corner. A split button uses `toggleMenu(force?)` because its `toggle` property controls the main button's pressed behavior.

**Migration** — Replace `hide()` with `close()` on `c2-menu`, `c2-menubar-menu`, `c2-context-menu`, `c2-split-button`, `c2-float-button`, `c2-view-options` and `c2-shortcut-sheet`. Use `--close` for the shortcut sheet command and `open` for the tooltip's former `showing` property.

The same controls also work on `c2-overlay`, `c2-floating-panel`, `c2-share-sheet`, `c2-hover-card`, `c2-popconfirm` and `c2-toggletip`.

## Custom form validation

Controls that implement `checkValidity()` and `reportValidity()` also accept application errors through `setCustomValidity(message)`. For example, after a server rejects a phone number, clear the error when the user edits it.

```js
const phone = document.querySelector('c2-phone-input')
phone.setCustomValidity('This number is already registered.')
phone.reportValidity()
phone.addEventListener('input', () => phone.setCustomValidity(''), { once: true })
```

Clearing the message restores built-in validation. A form reset restores values, so clear the application error explicitly if it no longer applies. On composite controls such as `c2-json-form`, the message applies to the whole control and leaves field-level errors intact.

## Migrating length limits and image loading

| Component              | Replace               | Use                   | Unchanged binding         |
| ---------------------- | --------------------- | --------------------- | ------------------------- |
| `c2-keypad`            | `max-length="12"`     | `maxlength="12"`      | `element.maxLength`       |
| `c2-selection-toolbar` | `min-length="5"`      | `minlength="5"`       | `element.minLength`       |
| `c2-image-annotator`   | `element.crossorigin` | `element.crossOrigin` | `crossorigin="anonymous"` |

These are breaking changes. Update templates, property assignments and any attribute selectors that use the old names.

## Migrating read-only controls

Use `element.readOnly = true` in JavaScript and TypeScript. Replace property bindings such as `.readonly` in Lit or `[readonly]` in Angular with `.readOnly` or `[readOnly]`. The lowercase JavaScript property has been removed. Assigning to it can silently create an unrelated field.

HTML stays the same, for example `<c2-select readonly></c2-select>`. Remove the attribute to allow editing. In Svelte 5, write `readOnly={locked}` instead of `readonly={locked}`: without the lowercase property, Svelte writes `readonly="false"`, and the control stays editable but some keep their read-only look. The same spelling applies to `setAttribute('readonly', '')` and `removeAttribute('readonly')`.

This change affects `c2-autocomplete`, `c2-card-input`, `c2-cascader`, `c2-comment-thread`, `c2-document-checklist`, `c2-image-annotator`, `c2-json-editor`, `c2-json-form`, `c2-phone-input`, `c2-rate`, `c2-reaction-bar`, `c2-select`, `c2-signature-pad`, `c2-spreadsheet`, `c2-todo-list` and `c2-tree-select`.

## Not included

- **Icon sets.** `@c2n/feather-icons`, `@c2n/phosphor-icons` and `@c2n/symbols` are one element per icon (Phosphor alone is 1,512), so they stay their own install.
- **Optional engines.** `c2-*-chart` renders with `uplot` or `echarts`, `c2-code-editor` with CodeMirror and `c2-mermaid` (with the diagrams in `c2-markdown`) with `mermaid`. They are optional peer dependencies: install the ones you use.

## Maintaining this package

The component packages (`packages/components/*`) are private workspaces. Everything here except this README, `scripts/` and the hand-written fields of `package.json` (name, description, scripts, …) is generated:

- `pnpm exec turbo run build --filter=@c2n/framework-types` (every component and the theme first) writes the bundle inputs under `src/` (one entry per component package, the barrel, the React, Vue and Svelte declarations), the four stylesheets, and the `exports`, `files`, `customElements`, `dependencies`, `peerDependencies` and `devDependencies` of `package.json`. A new component package joins the next time it runs; CI fails when the committed output is stale.
- `pnpm run build:umbrella` (the component packages and `@c2n/framework-types` through Turborepo, then `scripts/bundle.ts`) builds `dist/` from `src/` with Vite, inlining the workspace packages, copies their declarations under `dist/types/` with `@c2n/<name>` specifiers rewritten to relative paths, and merges their manifests into `custom-elements.json`. It fails when the bundle imports a package `package.json` does not list. `prepack` runs `scripts/bundle.ts` alone, so `pnpm pack` and `pnpm publish` always ship a fresh bundle of the built components.

`pnpm --dir packages/umbrella run type-check` compiles the bundled declarations with `skipLibCheck` off, which is what reports two packages exporting the same name from the barrel, and type-checks the React, Vue and Svelte fixtures in `test/`. `test/umbrella.spec.ts` imports the barrel in a browser and checks that every tag in the merged manifest is registered.
