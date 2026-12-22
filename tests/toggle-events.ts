import type { Page } from '@playwright/test'
import { expect } from './component-fixture'

export function toggleEvents(tag: string) {
  return async ({ page, renderScenario }: { page: Page; renderScenario: (html: string) => Promise<void> }) => {
    await renderScenario(`<${tag} value="submitted">Choice</${tag}>`)
    const host = page.locator(tag)
    await host.evaluate((node) => {
      const field = node as HTMLElement & { checked: boolean }
      const seen: string[] = []
      for (const name of ['input', 'change']) {
        field.addEventListener(name, () => {
          seen.push(`${name}:${field.checked}`)
          field.dataset.seen = seen.join(',')
        })
      }
    })
    await host.locator('input').press('Space')
    await expect(host).toHaveAttribute('data-seen', 'input:true,change:true')
    await host.evaluate(async (node) => {
      const field = node as HTMLElement & { checked: boolean; updateComplete: Promise<boolean> }
      field.checked = false
      await field.updateComplete
    })
    await expect(host).toHaveAttribute('data-seen', 'input:true,change:true')
    if (tag === 'c2-switch') {
      await host.evaluate((node) => {
        const field = node as HTMLElement & { toggle(force: boolean): void }
        field.toggle(true)
        field.toggle(true)
      })
      await expect(host).toHaveAttribute('data-seen', 'input:true,change:true,input:true,change:true')
    }
  }
}
