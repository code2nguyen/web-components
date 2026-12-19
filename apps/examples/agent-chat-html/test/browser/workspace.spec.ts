import { test, expect, type Page } from '@playwright/test'

async function send(page: Page) {
  const input = page.getByRole('textbox', { name: 'Message to release assistant' })
  await input.fill('Prepare a release brief')
  await input.press('Enter')
}

test('streams a release brief and requires human approval before publication', async ({ page }, testInfo) => {
  await page.goto('./')
  await send(page)
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toBeEnabled()
  await expect(page.getByText('Awaiting approval', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Release brief · 1.4', exact: true })).toBeVisible()
  await expect(page.getByText('Read release context', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Used 3 sources', { exact: true })).toBeVisible()
  await page.locator('c2-citation-list summary').click()
  await expect(page.getByText('REL-21 · Checkout', { exact: true })).toBeVisible()
  await page.locator('c2-citation-list summary').click()
  await expect(page.getByText('The approved release brief was published', { exact: false })).toHaveCount(0)
  if (testInfo.project.name === 'chromium') await page.screenshot({ path: testInfo.outputPath('approval-light.png'), fullPage: true })
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(page.getByText('The approved release brief was published', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
})

test('decline keeps the artifact and reset clears the conversation', async ({ page }, testInfo) => {
  await page.goto('./?theme=dark')
  await page.setViewportSize({ width: 390, height: 844 })
  await send(page)
  await expect(page.getByRole('button', { name: 'Decline', exact: true })).toBeVisible()
  if (testInfo.project.name === 'chromium') await page.screenshot({ path: testInfo.outputPath('approval-dark.png'), fullPage: true })
  await page.getByRole('button', { name: 'Decline', exact: true }).click()
  await expect(page.getByText('Publication declined.', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Release brief · 1.4', exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'New conversation' }).click()
  await expect(page.getByText('What should we release?', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Release brief · 1.4', exact: true })).toHaveCount(0)
})

test('error recovery and cancellation preserve a single user message', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Simulate next error' }).click()
  await send(page)
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(page.getByText('Response stopped.', { exact: true })).toBeVisible()
  await expect(page.locator('c2-chat-message[align="right"]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0)
})
