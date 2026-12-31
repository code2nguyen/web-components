import { expect } from '@playwright/test'
import { test as base } from '../../../../tests/fixture'

export const test = base.extend<{ custom: boolean; scenario: (name?: string) => Promise<void> }>({
  /** Whether a scenario is drawn by `c2-custom-todo-list` rather than `c2-todo-list`. */
  custom: [false, { option: true }],
  scenario: async ({ page, custom }, use) => {
    await use(async (name = 'default') => {
      await page.goto(`/packages/components/todo-list/test/scenarios.html?scenario=${encodeURIComponent(name)}${custom ? '&custom' : ''}`)
      await expect(page.locator('main')).toHaveAttribute('data-ready', 'true')
    })
  },
})
export { expect } from '@playwright/test'
