// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the element is
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

import type { CronEditor } from '../src/cron-editor'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
  }
}

window.hydrate = async (markup) => {
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/cron-editor')
  await document.querySelector<CronEditor>('c2-cron-editor')!.updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
