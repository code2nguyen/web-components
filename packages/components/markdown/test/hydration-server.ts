// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders a document and an unfinished
// answer to the declarative shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims
// `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderMarkdown(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/markdown')
  await import('../src/streaming-markdown')
  return collectResultSync(
    render(html`<c2-markdown value="A **document**."></c2-markdown><c2-streaming-markdown streaming value="An **unfinished ans"></c2-streaming-markdown>`),
  )
}
