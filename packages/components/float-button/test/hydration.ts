// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the components are
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

import type { FloatButton } from '../src/float-button'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
    /** Loads the float button's own entry, with nothing else on the page. */
    loadFloatButton(): Promise<string[]>
  }
}

window.hydrate = async (markup) => {
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/speed-dial')
  await Promise.all([...document.querySelectorAll<FloatButton>('c2-float-button, c2-speed-dial')].map((button) => button.updateComplete))
}
window.loadFloatButton = async () => {
  await import('../src/float-button')
  return ['c2-float-button', 'c2-speed-dial', 'c2-float-button-action'].filter((tag) => customElements.get(tag))
}
document.documentElement.dataset.modulesReady = 'true'
