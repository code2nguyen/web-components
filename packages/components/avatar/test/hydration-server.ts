// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the two avatars to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderAvatars(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/editable-avatar')
  return collectResultSync(
    render(
      html`<c2-avatar name="Grace Hopper" status="online"></c2-avatar
        ><c2-editable-avatar
          name="Ada Lovelace"
          src="data:image/svg+xml,&lt;svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'&gt;&lt;/svg&gt;"
        ></c2-editable-avatar
        ><c2-editable-avatar name="Alan Turing" initial-count="2"></c2-editable-avatar>`,
    ),
  )
}

/** A photo that fails before the element listens for it. */
export async function renderBroken(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/editable-avatar')
  return collectResultSync(render(html`<c2-avatar name="Grace Hopper" src="data:image/png;base64,AAAA"></c2-avatar>`))
}
