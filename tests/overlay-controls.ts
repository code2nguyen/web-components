import { expect, type Locator } from '@playwright/test'

export async function checkOverlayControls(host: Locator) {
  await host.evaluate((element) => {
    const transitions: string[] = []
    element.addEventListener('toggle', (event) => {
      const { oldState, newState } = event as ToggleEvent
      transitions.push(`${oldState}>${newState}`)
      element.setAttribute('data-transitions', transitions.join(','))
    })
  })
  const toggle = (force?: boolean) =>
    host.evaluate((node, state) => {
      if (node.localName === 'c2-split-button') (node as HTMLElement & { toggleMenu(force?: boolean): void }).toggleMenu(state)
      else (node as HTMLElement & { toggle(force?: boolean): void }).toggle(state)
    }, force)
  await toggle(false)
  await toggle(true)
  await expect(host).toHaveAttribute('data-transitions', 'closed>open')
  await expect(host).toHaveJSProperty('open', true)
  await toggle(true)
  await toggle()
  await expect(host).toHaveAttribute('data-transitions', 'closed>open,open>closed')
  await expect(host).toHaveJSProperty('open', false)
}
