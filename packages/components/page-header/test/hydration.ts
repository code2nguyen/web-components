// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the element is
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

import type { CondensingPageHeader } from '../src/condensing-page-header'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
  }
}

window.hydrate = async (markup) => {
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/condensing-page-header')
  await document.querySelector<CondensingPageHeader>('c2-condensing-page-header')!.updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
