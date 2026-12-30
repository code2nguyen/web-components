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
  // The browser has assigned the slots, and told nobody, long before the component's code is there.
  await new Promise((resolve) => requestAnimationFrame(resolve))
  await import('../src/todo-list')
  await import('../src/custom-todo-list')
  const elements = [...document.querySelectorAll<HTMLElement & { updateComplete: Promise<boolean> }>('c2-todo-list, c2-custom-todo-list')]
  await Promise.all(elements.map((element) => element.updateComplete))
}
document.documentElement.dataset.modulesReady = 'true'
