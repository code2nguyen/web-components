// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the table to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** An editable table, waiting for its hydration as in an Astro island. */
export async function renderTable(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/table')
  const columns = [{ field: 'item', header: 'Item', editor: 'text', required: true }]
  const rows = [
    { id: '1', item: 'Desk' },
    { id: '2', item: 'Lamp' },
  ]
  return collectResultSync(
    render(
      html`<c2-table defer-hydration editable row-key="id" aria-label="Items" columns=${JSON.stringify(columns)} rows=${JSON.stringify(rows)}></c2-table>`,
    ),
  )
}
