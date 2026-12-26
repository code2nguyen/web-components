import { test, expect } from '@playwright/test'
import { accessible } from '../../../../../tests/component-fixture'

for (const theme of ['light', 'dark']) {
  test(`${theme} workspace is accessible during a keyboard-driven approval`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(theme === 'dark' ? { width: 390, height: 844 } : { width: 1280, height: 900 })
    await page.goto(`./?theme=${theme}`)
    const composer = page.getByRole('textbox', { name: 'Message to release assistant' })
    await expect(composer).toBeVisible()
    await accessible(page)
    await composer.fill('Prepare a release brief')
    await composer.press('Enter')
    const approve = page.getByRole('button', { name: 'Publish', exact: true })
    await expect(approve).toBeEnabled()
    await expect(page.getByRole('group', { name: 'Publish the release brief' })).toBeVisible()
    await accessible(page)
    await page.locator('.agent-file').getByRole('button').press('Enter')
    await page.locator('c2-citation-list summary').press('Enter')
    await expect(page.locator('c2-citation-list').getByText('REL-21 · Checkout', { exact: true })).toBeVisible()
    await accessible(page)
    await page.keyboard.press('Escape')
    await expect(page.locator('.agent-file')).toBeFocused()
    await page.getByRole('button', { name: 'Decline', exact: true }).press('Enter')
    await expect(page.getByText('The draft is still here if you change your mind.')).toBeVisible()
    await expect(composer).toBeFocused()
    await accessible(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
