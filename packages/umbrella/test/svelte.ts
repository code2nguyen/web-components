// One import types every c2-* tag in a Svelte template: `svelte-check` reads these same declarations.
import '@c2n/components/svelte'
import type { SvelteHTMLElements } from 'svelte/elements'

const rows = [{ id: 1 }]
export const table: SvelteHTMLElements['c2-table'] = {
  rows,
  'row-key': 'id',
  class: 'orders',
  'data-testid': 'orders',
  'onselection-change': (event) => event.detail.rows.length + event.currentTarget.rows.length,
}
export const serialized: SvelteHTMLElements['c2-table'] = { rows: JSON.stringify(rows) }
// A named object type accepts its JSON too; a named string union stays closed.
export const errors: SvelteHTMLElements['c2-form'] = { errors: JSON.stringify({ email: 'Taken' }) }
export const address: SvelteHTMLElements['c2-address-field'] = { value: JSON.stringify({ country: 'FR' }) }
// @ts-expect-error: not one of the alignments
export const align: SvelteHTMLElements['c2-table-column'] = { align: 'middle' }
export const field: SvelteHTMLElements['c2-text-field'] = { name: 'title', slot: 'control', oninput: (event) => event.currentTarget.value.trim() }

// @ts-expect-error: a misspelt property is rejected, so the declarations are really loaded
export const misspelt: SvelteHTMLElements['c2-button'] = { disabledd: true }
export const text: SvelteHTMLElements['c2-progress'] = { value: '40' }
// @ts-expect-error: not a number
export const word: SvelteHTMLElements['c2-progress'] = { value: 'forty' }
// `form` is a getter on the class and an id in markup.
export const submit: SvelteHTMLElements['c2-button'] = { type: 'submit', form: 'checkout' }
export const questions: SvelteHTMLElements['c2-questionnaire'] = { questions: '[]' }
export const sizes: SvelteHTMLElements['c2-table-pagination'] = { pageSizeOptions: '[10]' }
// @ts-expect-error: this property stores a string as it is, so the types do not offer the JSON form
export const source: SvelteHTMLElements['c2-table'] = { dataSource: '{}' }
// @ts-expect-error: the detail comes from the element's event map
export const detail: SvelteHTMLElements['c2-table'] = { 'onselection-change': (event) => event.detail.nope }
