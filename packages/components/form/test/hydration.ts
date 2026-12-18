import '@lit-labs/ssr-client/lit-element-hydrate-support.js'

declare global {
  interface Window {
    hydrate(markup: string): Promise<void>
  }
}

window.hydrate = async (markup) => {
  document.querySelector('main')!.setHTMLUnsafe(markup)
  await import('../src/form')
  await document.querySelector('c2-form')!.updateComplete
  await import('@c2n/form-field')
  await document.querySelector('c2-form-field')!.updateComplete
}
document.documentElement.dataset.modulesReady = 'true'
