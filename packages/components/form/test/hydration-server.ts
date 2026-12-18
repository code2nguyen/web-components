import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderForm() {
  globalThis.customElements ??= customElements
  await import('../src/form')
  return collectResultSync(
    render(
      html`<c2-form
        ><form><input name="email" value="sam@example.com" /></form
      ></c2-form>`,
    ),
  )
}
