import { expect, test, type Page } from '@playwright/test'

// The Notification settings block, copied into this app and changed: these check it in its sheet, with the app's storage.
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Email notifications' })
// The panel is slotted into the sheet, so it is inside the element but not inside the dialog of its shadow root.
const sheet = (page: Page) => page.locator('c2-sheet').filter({ hasText: 'Email notifications' })
const setting = (page: Page, name: string) => sheet(page).getByRole('switch', { name })
const open = (page: Page) => page.getByRole('button', { name: 'Email notifications' }).click()

test('a saved choice survives a reload', async ({ page }) => {
  await page.goto('./')
  await open(page)
  await expect(setting(page, 'New conversations')).toBeChecked()
  await expect(setting(page, 'Daily summary')).not.toBeChecked()

  await setting(page, 'Daily summary').click()
  await expect(sheet(page).locator('.note')).toHaveText('Saved')
  await expect(sheet(page).getByRole('status')).toHaveText('Daily summary: saved.')

  await page.reload()
  await open(page)
  await expect(setting(page, 'Daily summary')).toBeChecked()
})

test('a failed save keeps the choice for a retry, also when the sheet is closed and opened again', async ({ page }) => {
  await page.goto('./')
  // Private windows and full disks refuse to store.
  await page.evaluate(() => {
    const store = Storage.prototype.setItem
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = store
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    }
  })
  await open(page)
  await setting(page, 'Customer replies').click()
  await expect(sheet(page).locator('.problem')).toBeVisible()
  await expect(setting(page, 'Customer replies')).not.toBeChecked()

  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await open(page)
  await expect(setting(page, 'Customer replies')).not.toBeChecked()

  await sheet(page).getByRole('button', { name: 'Try again: Customer replies' }).click()
  await expect(sheet(page).locator('.note')).toHaveText('Saved')
  await page.reload()
  await open(page)
  await expect(setting(page, 'Customer replies')).not.toBeChecked()
})

test('by keyboard, a change is saved and Escape goes back to the bell', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Email notifications' }).press('Enter')
  await expect(dialog(page)).toBeVisible()
  await setting(page, 'New conversations').press('Space')
  await expect(setting(page, 'New conversations')).not.toBeChecked()

  await expect(sheet(page).getByRole('status')).toHaveText('New conversations: saved.')
  await expect(setting(page, 'New conversations')).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Email notifications' })).toBeFocused()
})
