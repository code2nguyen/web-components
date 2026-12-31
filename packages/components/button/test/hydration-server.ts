// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the button to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderButton(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/button')
  return collectResultSync(render(html`<c2-button running>Exporting</c2-button>`))
}

export async function renderHoldButton(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/hold-button')
  return collectResultSync(render(html`<c2-hold-button>Hold to send</c2-hold-button>`))
}
