// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the two buttons to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderButtons(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/speed-dial')
  return collectResultSync(
    render(
      html`<c2-float-button label="Compose" style="--c2-float-button--position: static"></c2-float-button
        ><c2-speed-dial label="Create"
          ><c2-float-button-action label="Upload file" value="upload">U</c2-float-button-action
          ><c2-float-button-action label="New note" value="note">N</c2-float-button-action></c2-speed-dial
        >`,
    ),
  )
}
