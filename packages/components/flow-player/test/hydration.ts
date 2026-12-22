// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the components are
// imported only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'
import type { FlowPlayer } from '../src/flow-player'

declare global {
  interface Window {
    changeThenHydrate(markup: string): Promise<void>
  }
}

window.changeThenHydrate = async (markup) => {
  const main = document.querySelector('main')!
  // `setHTMLUnsafe` parses declarative shadow roots, as the page's own HTML parser does.
  main.setHTMLUnsafe(markup)
  await import('@c2n/flow')
  await import('../src/flow-player')
  // Another part of the page changes while the player still waits to be hydrated.
  main.append(document.createElement('p'))
  await new Promise((resolve) => setTimeout(resolve, 50))
  const player = document.querySelector<FlowPlayer>('c2-flow-player')!
  player.removeAttribute('defer-hydration')
  await player.updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
