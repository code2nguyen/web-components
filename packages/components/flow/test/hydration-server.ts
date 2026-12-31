// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the flow to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

/** The editor with a graph, and an empty one, whose canvas takes the focus. */
export async function renderEditors(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/flow-editor')
  const nodes = JSON.stringify([
    { id: 'idea', label: 'Idea' },
    {
      id: 'draft',
      label: 'Draft',
      rows: [
        { id: 'title', label: 'title' },
        { id: 'body', label: 'body' },
      ],
    },
  ])
  const edges = JSON.stringify([{ source: 'idea', target: 'draft', label: 'yes' }])
  return collectResultSync(
    render(
      html`<c2-flow-editor aria-label="Notes" nodes=${nodes} edges=${edges} defer-hydration></c2-flow-editor>
        <c2-flow-editor aria-label="Nothing yet" defer-hydration></c2-flow-editor>`,
    ),
  )
}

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
