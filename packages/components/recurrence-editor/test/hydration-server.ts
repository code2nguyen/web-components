// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders a c2-cron-editor to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderCronEditor(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/cron-editor')
  return collectResultSync(render(html`<c2-cron-editor start="2026-11-11" value="30 9 * * 1-5"></c2-cron-editor>`))
}
