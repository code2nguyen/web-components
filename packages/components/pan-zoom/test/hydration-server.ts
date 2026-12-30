// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the component to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** A floor plan with a minimap of its own, and one more control. */
export async function renderPage(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/pan-zoom')
  return collectResultSync(
    render(
      html`<c2-pan-zoom controls minimap style="display: block; width: 600px; height: 400px">
        <svg width="1600" height="1000" viewBox="0 0 1600 1000"><rect width="800" height="1000" fill="#2563eb"></rect></svg>
        <a slot="controls" href="#download">Download</a>
      </c2-pan-zoom>`,
    ),
  )
}
