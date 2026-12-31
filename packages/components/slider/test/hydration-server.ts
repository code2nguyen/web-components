// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the range slider to the
// declarative shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderMarkup(): Promise<string> {
  globalThis.customElements ??= customElements
  // Not a literal: TypeScript would load the source next to the built declarations other tests use.
  const component: string = '../src/range-slider.ts'
  await import(/* @vite-ignore */ component)
  return collectResultSync(render(html`<c2-range-slider name="price" aria-label="Price" value-start="20" value-end="80" show-value></c2-range-slider>`))
}
