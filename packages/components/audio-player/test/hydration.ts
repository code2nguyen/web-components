// Client side of `hydration.spec.ts`: Lit's hydration support has to load before Lit itself, so the component is imported
// only once the test has put the server's markup in the page.
import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

import type { AudioPlayer } from '../src/audio-player'

declare global {
  interface Window {
    /** Puts the markup in the page and defines the element, which waits for `hydratePlayer` as one in an Astro island does. */
    loadPlayer(markup: string): Promise<void>
    hydratePlayer(): Promise<void>
  }
}

const player = () => document.querySelector<AudioPlayer>('c2-audio-player')!

window.loadPlayer = async (markup) => {
  document.querySelector('main')!.setHTMLUnsafe(markup)
  player().setAttribute('defer-hydration', '')
  await import('../src/audio-player')
}
window.hydratePlayer = async () => {
  player().removeAttribute('defer-hydration')
  await player().updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
