// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the flow to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderFlow(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/flow')
  const nodes = JSON.stringify([
    { id: 'web', label: 'Web' },
    { id: 'api', label: 'API' },
  ])
  const edges = JSON.stringify([{ source: 'web', target: 'api', label: '1.2k/s', rate: 5 }])
  const recording = JSON.stringify([{ source: 'web', target: 'api', label: 'GET' }])
  return collectResultSync(
    render(
      html`<c2-flow
        aria-label="Shop"
        style="--c2-flow__rank--gap: 160px"
        nodes=${nodes}
        edges=${edges}
        recording=${recording}
        playback-rate="2"
        defer-hydration
      ></c2-flow>`,
    ),
  )
}
