// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders the builder to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only.
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

const schema = JSON.stringify({
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Name' },
    plan: { type: 'string', title: 'Plan', enum: ['Free', 'Pro'] },
    seats: { type: 'integer', title: 'Seats' },
  },
})
const uiSchema = JSON.stringify({
  type: 'VerticalLayout',
  elements: [
    { type: 'Control', scope: 'name' },
    { type: 'Control', scope: 'plan' },
    { type: 'Control', scope: 'seats', rule: { effect: 'SHOW', condition: { scope: 'plan', schema: { const: 'Pro' } } } },
  ],
})

export async function renderBuilder(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/form-builder')
  const page = () => collectResultSync(render(html`<c2-form-builder style="width: 360px" schema=${schema} ui-schema=${uiSchema}></c2-form-builder>`))
  // The server has answered other requests before this one.
  page()
  page()
  return page()
}
