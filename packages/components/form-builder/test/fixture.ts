import { expect } from '@playwright/test'
import { test as base } from '../../../../tests/fixture'

export const test = base.extend<{ scenario: (name?: string) => Promise<void> }>({
  scenario: async ({ page }, use) => {
    await use(async (name = 'default') => {
      await page.goto(`/packages/components/form-builder/test/scenarios.html?scenario=${encodeURIComponent(name)}`)
      await expect(page.locator('main')).toHaveAttribute('data-ready', 'true')
    })
  },
})
// `toHaveHostAria` reads what the component states through ElementInternals, which `toHaveAttribute` cannot see.
export { expect } from '../../../../tests/component-fixture'
