// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the component to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** An editor in a dark page, with a font and a line height of its own. */
export async function renderPage(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/code-editor')
  return collectResultSync(
    render(
      html`<c2-code-editor
        autocomplete
        language="javascript"
        label="Source"
        value="const debounceTime = 200
"
        style="color-scheme: dark; --c2-code-editor--background: #18181b; --c2-code-editor--color: #f4f4f5; --c2-code-editor--line-height: 2; --c2-code-editor--font-family: Courier"
      ></c2-code-editor>`,
    ),
  )
}
