// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the list to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

const list = (heading: string, tasks: { id?: string; label: string; archived?: boolean }[]) =>
  html`<c2-todo-list heading=${heading} tasks=${JSON.stringify(tasks)}></c2-todo-list>`

/** Two lists with the same heading and tasks, which have no `id` but for one. */
export async function renderLists(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/todo-list')
  return collectResultSync(
    render([
      list('Groceries', [{ label: 'Bread' }, { label: 'Milk' }, { id: 'eggs', label: 'Eggs' }]),
      list('Groceries', [{ label: 'Bread' }, { label: 'Old', archived: true }, { label: 'Milk' }]),
    ]),
  )
}

const stored = '[{"id":"1","label":"Oat milk","icon":"milk","done":true},{"id":"2","label":"Bread","highlight":"yellow"},{"id":"3","label":"Eggs"}]'

/** A list and a custom one, each with a `storage-key`. */
export async function renderStoredLists(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/todo-list')
  await import('../src/custom-todo-list')
  return collectResultSync(
    render(
      html`<c2-todo-list heading="Groceries" storage-key="plain" tasks=${stored}></c2-todo-list
        ><c2-custom-todo-list heading="Groceries" storage-key="custom" tasks=${stored}></c2-custom-todo-list>`,
    ),
  )
}
