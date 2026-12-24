// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the shell to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** A shell whose navigation has a header, which the server cannot see, and no footer. */
export async function renderShell(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/app-shell')
  return collectResultSync(
    render(
      html`<c2-app-shell
        ><div slot="navigation-header">Acme EU</div>
        <a slot="navigation" href="#payouts">Payouts</a>Main</c2-app-shell
      >`,
    ),
  )
}
