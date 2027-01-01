// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the components are
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
  }
}

window.hydrate = async (markup) => {
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await Promise.all([import('../src/month-picker'), import('../../date-strip/src/date-strip'), import('../../date-selector/src/date-selector')])
  const elements = [...document.querySelector('main')!.children] as (Element & { updateComplete: Promise<unknown> })[]
  await Promise.all(elements.map((element) => element.updateComplete))
}
document.documentElement.dataset.modulesReady = 'true'
