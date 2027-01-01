// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: see the one of the avatar.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderPlayer(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/audio-player')
  return collectResultSync(
    render(
      html`<c2-audio-player label="note" duration="12"
        ><span slot="avatar">AR</span>
        <p slot="transcript">See you at ten.</p></c2-audio-player
      >`,
    ),
  )
}
