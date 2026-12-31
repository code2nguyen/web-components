// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: see the one of the avatar.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderBook(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/order-book')
  return collectResultSync(
    render(
      html`<c2-order-book
        layout="split"
        base="HBR"
        quote="EUR"
        bids="[[24.17,1240.412],[24.16,3521.18],[24.15,2822.94]]"
        asks="[[24.19,1190.94],[24.2,2751.66],[24.21,4123.05]]"
        size-precision="4"
      ></c2-order-book>`,
    ),
  )
}
