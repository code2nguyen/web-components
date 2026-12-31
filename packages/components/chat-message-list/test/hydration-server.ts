// Server side of `hydration.spec.ts`, loaded in Node through Vite's SSR loader: renders a c2-chat-message-list to the declarative
// shadow DOM a server (Astro's Lit integration) sends. Like that integration, it shims `customElements` only: the whole
// DOM shim on `globalThis` would also reach the Vite process this runs in (Sass then takes Node for a browser).
import { customElements } from '@lit-labs/ssr-dom-shim'
import { render } from '@lit-labs/ssr'
import { collectResultSync } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'

export async function renderChatMessageList(): Promise<string> {
  globalThis.customElements ??= customElements
  await import('../src/chat-message-list')
  await import('../src/chat-history')
  return collectResultSync(
    render(
      html`<c2-chat-message-list
          ><span slot="empty">No messages</span>
          <p>First message</p></c2-chat-message-list
        ><c2-chat-history items='[{"id":1,"text":"Virtual message"}]' style="height: 200px"></c2-chat-history>`,
    ),
  )
}
