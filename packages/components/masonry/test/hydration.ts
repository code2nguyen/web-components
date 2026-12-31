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
  // Only the entry the markup needs, so a test can tell that the masonry alone does not load the editable one.
  await (markup.includes('<c2-editable-masonry') ? import('../src/editable-masonry') : import('../src/masonry'))
  for (const element of document.querySelectorAll('c2-masonry, c2-editable-masonry, c2-masonry-item'))
    await (element as Element & { updateComplete: Promise<unknown> }).updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
