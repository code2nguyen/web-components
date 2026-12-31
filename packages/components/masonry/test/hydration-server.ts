// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders a masonry to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

const tiles = html`<c2-masonry-item item-id="a" label="Alpha" rows="5" cols="2">Alpha</c2-masonry-item
  ><c2-masonry-item item-id="b" label="Beta" rows="5" cols="2">Beta</c2-masonry-item>`

export async function renderMasonry(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/masonry')
  return collectResultSync(render(html`<c2-masonry>${tiles}</c2-masonry>`))
}

/** The server draws the tiles without controls: the client adds them after hydration. */
export async function renderEditableMasonry(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/editable-masonry')
  return collectResultSync(render(html`<c2-editable-masonry id="saved">${tiles}</c2-editable-masonry>`))
}
