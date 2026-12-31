// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the component is imported
// only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

import type { OrderBook } from '../src/order-book'

declare global {
  interface Window {
    /** Puts the markup in the page and defines the element, which waits for `hydrateBook` as one in an Astro island does. */
    loadBook(markup: string): Promise<void>
    hydrateBook(): Promise<void>
  }
}

const book = () => document.querySelector<OrderBook>('c2-order-book')!

window.loadBook = async (markup) => {
  document.querySelector('main')!.setHTMLUnsafe(markup)
  book().setAttribute('defer-hydration', '')
  await import('../src/order-book')
}
window.hydrateBook = async () => {
  book().removeAttribute('defer-hydration')
  await book().updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
