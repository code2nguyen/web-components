// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the toolbar to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** A toolbar whose answer is in the page already. */
export async function renderToolbar(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/selection-toolbar')
  return collectResultSync(
    render(
      html`<c2-selection-toolbar>
        <p>The quick brown fox.</p>
        <button slot="toolbar" data-prompt>Ask AI</button>
        <input slot="prompt" aria-label="Instruction" />
        <p slot="result">The answer</p>
      </c2-selection-toolbar>`,
    ),
  )
}
