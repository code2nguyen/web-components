// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the component is
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'
import type { Flow } from '../src/flow'

declare global {
  interface Window {
    sendThenHydrate(markup: string): Promise<void>
    hydrateEditors(markup: string): Promise<void>
  }
}

window.sendThenHydrate = async (markup) => {
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  document.querySelector('main')!.setHTMLUnsafe(markup)
  document.querySelector('main')!.style.marginTop = '3000px'
  await import('../src/flow')
  const flow = document.querySelector<Flow>('c2-flow')!
  void flow.send({ source: 'web', target: 'api', label: 'early', duration: 60_000 })
  // The server drew the start of the recording: moving it first must not change what is hydrated.
  flow.seek(5000)
  // Long enough for the observer to report where the flow is.
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)))
  flow.removeAttribute('defer-hydration')
  await flow.updateComplete
}

window.hydrateEditors = async (markup) => {
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/flow-editor')
  for (const editor of document.querySelectorAll('c2-flow-editor')) {
    editor.removeAttribute('defer-hydration')
    await editor.updateComplete
  }
}
document.documentElement.dataset.modulesReady = 'true'
