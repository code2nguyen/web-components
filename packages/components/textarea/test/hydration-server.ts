// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the mention field to the
// declarative shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderField(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/mention-textarea')
  const people = '[{ "value": "@maya", "label": "Maya Chen" }]'
  return collectResultSync(render(html`<c2-mention-textarea aria-label="Comment" suggestions=${people}></c2-mention-textarea>`))
}
