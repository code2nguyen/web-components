// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders a map and an editor to the
// declarative shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

const data = '{"id":"r","label":"Trip","children":[{"id":"a","label":"Alpha","children":[{"id":"a1","label":"One"}]},{"id":"b","label":"Bravo"}]}'

export async function renderMaps(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/mind-map')
  await import('../src/mind-map-editor')
  return collectResultSync(
    render(html`<c2-mind-map label="Read" data=${data}></c2-mind-map><c2-mind-map-editor label="Edit" data=${data}></c2-mind-map-editor>`),
  )
}
