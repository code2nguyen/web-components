// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the menu to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/**
 * Two menus with the app's own trigger, in the middle of the page: as it is, and in the element Astro wraps around an
 * island. Under them, where it moves neither, an inline list.
 */
export async function renderMenus(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/quick-time-menu')
  return collectResultSync(
    render(
      html`<div style="padding: 260px 0 600px 200px">
          <c2-quick-time-menu id="plain" locale="en-US"><button slot="trigger">Last 24 hours</button></c2-quick-time-menu>
          <c2-quick-time-menu id="island" locale="en-US"
            ><astro-island slot="trigger" style="display: contents"><button>Last 24 hours</button></astro-island></c2-quick-time-menu
          >
        </div>
        <c2-quick-time-menu id="inline" inline locale="en-US"></c2-quick-time-menu>`,
    ),
  )
}
