// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the components are
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
  }
}

window.hydrate = async (markup) => {
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/table')
  const table = document.querySelector('c2-table') as Element & { updateComplete: Promise<unknown>; validate(): Promise<unknown[]> }
  // A script of the page checks the table before the island is hydrated.
  await table.validate()
  table.removeAttribute('defer-hydration')
  await table.updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
