# Search Field

`c2-search-field` is a search box: a debounced `search` event while typing, Enter to search at once, a clear button (and Escape) and a keyboard shortcut with its hint. It ships in the single `@c2n/components` package.

```bash
npm install @c2n/components
```

```js
import '@c2n/components/search-field'
```

```html
<c2-search-field placeholder="Search issues" shortcut="mod+k"></c2-search-field>
```

```js
document.querySelector('c2-search-field').addEventListener('search', (event) => {
  // event.detail: { value, trigger: 'input' | 'submit' | 'clear' }
})
```

- Attributes: `value`, `placeholder`, `aria-label`, `name`, `disabled`, `loading`, `debounce` (ms, default 300), `shortcut` (`mod+k`, `/`, `/, mod+k`), `escape` (`clear`, `none`).
- Methods: `focus()`, `blur()`, `select()`, `clear()`.
- Slots: `search-icon`, `clear-icon`, `suffix-icon`.
- Events: `search` (`detail: { value, trigger }`, does not bubble), `clear`, and `input` / `change` re-dispatched from the inner input.
- States: `:state(focus-within)`, `:state(loading)`, `:state(disabled)`.
- Theming: `--c2-search-field--*` for the box, plus `__hover`, `__focus`, `__placeholder`, `__disabled`, `__icon`, `__clear-icon`, `__spinner` and `__shortcut`.

## `c2-recent-search-field`

A search field that offers the recent searches under it while it has focus. It has its own import, so a plain search field loads neither the list nor `c2-overlay`.

```js
import '@c2n/components/search-field/recent-search-field'
```

```html
<c2-recent-search-field placeholder="Search issues" history-key="issues"></c2-recent-search-field>
```

It has everything `c2-search-field` has, and:

- Attributes: `recent` (semicolon-separated), `history-key` (records the searches in `localStorage`), `recent-limit` (default 5), `recent-label`.
- Method: `clearRecent()`.
- Slot: `recent-icon`.
- Events: `recent-change` (`detail: { recent }`, does not bubble), and `search` with the trigger `recent`.
- State: `:state(expanded)`.
- Theming: `--c2-search-field__panel`, `__header`, `__option` and `__highlight`.
