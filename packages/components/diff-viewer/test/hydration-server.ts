// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the viewer to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** A diff whose lines around the change are empty: the rows of the fold above them move down when it opens. */
export async function renderDiff(original: string, modified: string): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/diff-viewer')
  return collectResultSync(render(html`<c2-diff-viewer context="2" original=${original} modified=${modified}></c2-diff-viewer>`))
}
