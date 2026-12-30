// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders a c2-condensing-page-header to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderCondensingPageHeader(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/condensing-page-header')
  return collectResultSync(
    render(
      html`<c2-condensing-page-header large-title>
        <h1>October supplier run</h1>
        <span slot="title-suffix">Draft</span>
        <button slot="actions" primary>Approve batch</button>
      </c2-condensing-page-header>`,
    ),
  )
}
