import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderForm() {
  globalThis.customElements ??= customElements
  await import('../src/form')
  await import('@c2n/form-field')
  return collectResultSync(
    render(
      html`<c2-form necessity="optional">
        <form>
          <c2-form-field label="Email"><input name="email" aria-label="Email" value="sam@example.com" /></c2-form-field>
        </form>
      </c2-form>`,
    ),
  )
}
