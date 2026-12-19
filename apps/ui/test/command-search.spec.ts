import { test, expect } from '@playwright/test'
import type { Command } from '@c2n/components/command'

test('the command gallery demonstrates fuzzy ranking and custom scoring', async ({ page }) => {
  await page.goto('components/command/gallery/')
  const fuzzy = page.locator('c2-command').filter({ hasText: 'Set up a profile' })
  const custom = page.locator('c2-command[data-command-example="custom-score"]')
  const visibleValues = (element: Element) => (element as Command).visibleItems?.map((item) => item.value)

  await expect(fuzzy.getByRole('combobox')).toHaveValue('set')
  await expect.poll(() => fuzzy.evaluate(visibleValues)).toEqual(['set', 'settings', 'open', 'reset'])
  await fuzzy.getByRole('combobox').fill('os')
  await expect.poll(() => fuzzy.evaluate(visibleValues)).toContain('open')
  await expect(custom.getByRole('combobox')).toHaveValue('report')
  await expect.poll(() => custom.evaluate(visibleValues)).toEqual(['report-quarterly', 'report-monthly', 'report-annual'])
  await custom.getByRole('combobox').fill('annual')
  await expect.poll(() => custom.evaluate(visibleValues)).toEqual(['report-annual'])
})
