# @c2n/pagination

Pagination built with Lit: page navigation for a list, a table or search results, in two layouts, and a table footer.

```bash
npm install @c2n/components
```

```html
<script type="module">
  import '@c2n/components/pagination'
</script>

<!-- Numbered: previous/next around the page numbers -->
<c2-pagination total-items="240" page-size="10" page="4"></c2-pagination>

<!-- Simple: previous/next around a page status -->
<c2-pagination variant="simple" total-pages="12" page="3"></c2-pagination>
```

```js
document.querySelector('c2-pagination').addEventListener('page-change', (event) => {
  const { startIndex, endIndex } = event.detail
  render(rows.slice(startIndex, endIndex))
})
```

`c2-table-pagination` is the row under a table: the rows per page, the range of items on show and two arrows. It has its own import, because it brings `c2-select`.

```html
<script type="module">
  import '@c2n/components/pagination/table-pagination'
</script>

<c2-table-pagination total-items="100" page-size="10" page="3"></c2-table-pagination>
```

- **Variants**: `numbered` (default) and `simple`. `hide-nav-labels` keeps the chevrons and drops the visible "Previous"/"Next" text.
- **Table footer**: `c2-table-pagination` extends `c2-pagination`; `hide-page-size` and `hide-range` strip it down to its arrows, and the attributes about page numbers do nothing on it.
- **Range**: `total-items` + `page-size`, or `total-pages` when the item count is unknown. The element owns `page`, reflects it and clamps it, so listening to `page-change` is enough.
- **Numbers shown**: `boundary-count` (default `1`) pins numbers at each end, `sibling-count` (default `1`) surrounds the current page; the rest collapses into an ellipsis, and an ellipsis standing for a single page is replaced by that page, so the row keeps the same number of slots as the current page moves.
- **Ellipsis**: a button, not decoration — it jumps into the middle of the pages it hides (`1 … 9` jumps to 5) and shows the direction on hover and focus. `jump-label-template` names it.
- **One row**: the controls never wrap. Numbers that do not fit the host's width are shed (siblings first, then boundaries) and come back when the container grows; only the three groups of a `c2-table-pagination` may drop onto a second line. Because `boundary-count="1"` keeps the first and last page one click away, `show-first-last` is for `simple` and `c2-table-pagination` — or for `boundary-count="0"`.
- **Rows per page**: `c2-table-pagination` uses a `c2-select` (registered by its import) fed by `page-size-options`. Picking another size keeps the first item of the current page on screen and fires `page-size-change`.
- **Inside a `c2-table`**: slotted into the table's `footer` the pager becomes a controlled view — the table owns `page`, `page-size` and `total-items` and feeds them through the `@c2n/core` pager context, so nothing needs wiring up. Anywhere else it keeps managing its own state.
- **Events**: `page-change` (`page`, `previousPage`, `pageSize`, `pageCount`, `startIndex`, `endIndex`) and, from `c2-table-pagination`, `page-size-change` (`pageSize`, `previousPageSize`, `page`).
- **Text**: every label is an attribute — `previous-label`, `next-label`, `first-label`, `last-label` — plus `page-template` (`{page}`, `{pageCount}`), `page-label-template` (`{page}`) and `jump-label-template` (`{page}`, `{from}`, `{to}`, `{count}`); `c2-table-pagination` adds `page-size-label` and `range-template` (`{start}`, `{end}`, `{total}`).
- **Accessibility**: a `nav` landmark named "Pagination" (`aria-label` overrides), `aria-current="page"` on the current number, polite live regions for the status text, and focus handed to the opposite control when the one just pressed reaches an end.

`--c2-pagination__item--*` styles the page numbers (`__selected` the current one), `--c2-pagination__nav--*` the previous/next/first/last controls, `--c2-pagination__label--*` the status text and rows-per-page label, and `--c2-pagination--justify-content` places the row in the host's width. The rows-per-page select wears those same variables. The full list is in `custom-elements.json` and on the docs site.
