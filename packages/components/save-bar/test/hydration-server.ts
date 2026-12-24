// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the bar to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderBar(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/save-bar')
  return collectResultSync(render(html`<c2-save-bar open><span slot="message">1 unsaved change</span></c2-save-bar>`))
}
