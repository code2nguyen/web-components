// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the components are
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

import type { Avatar } from '../src/avatar'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
    /** Loads the avatar's own entry, with nothing else on the page. */
    loadAvatar(): Promise<string[]>
  }
}

window.hydrate = async (markup) => {
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/editable-avatar')
  await Promise.all([...document.querySelectorAll<Avatar>('c2-avatar, c2-editable-avatar')].map((avatar) => avatar.updateComplete))
}
window.loadAvatar = async () => {
  await import('../src/avatar')
  return ['c2-avatar', 'c2-editable-avatar'].filter((tag) => customElements.get(tag))
}
document.documentElement.dataset.modulesReady = 'true'
