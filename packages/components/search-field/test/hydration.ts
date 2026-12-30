// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the component is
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
  // Not a literal: TypeScript would load the source next to the built declarations other tests use.
  const component: string = '../src/recent-search-field.ts'
  await import(/* @vite-ignore */ component)
  await Promise.all(
    [...document.querySelectorAll('c2-recent-search-field')].map((element) => (element as Element & { updateComplete: Promise<boolean> }).updateComplete),
  )
}
document.documentElement.dataset.modulesReady = 'true'
