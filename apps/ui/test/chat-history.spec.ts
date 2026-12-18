import { expect, test } from '@playwright/test'

for (const path of ['./components/chat-message-list/', './components/chat-message-list/gallery/']) {
  test(`${path} browses 100,000 messages in both directions and reports the buffered range`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(path)
    const demo = page.locator('[data-chat-history]').first()
    await demo.scrollIntoViewIfNeeded()
    const log = demo.getByRole('log', { name: 'Field test archive' })
    const counter = demo.locator('[data-history-count]')
    await expect(log.getByText('#100,000', { exact: true })).toBeInViewport()
    for (const [action, expected] of [
      ['#50,000', '#50,000'],
      ['First', '#1'],
      ['Latest', '#100,000'],
    ]) {
      await demo.getByRole('button', { name: action, exact: true }).click()
      await expect(log.getByText(expected, { exact: true })).toBeInViewport()
      await expect(log).toHaveAttribute('aria-busy', 'false')
      await expect
        .poll(async () => {
          const count = await log.locator('c2-chat-message').count()
          return count > 0 && count < 40 && (await counter.textContent()) === `${count} rows mounted`
        })
        .toBe(true)
    }
    expect(errors).toEqual([])
  })

  test(`${path} jumps between custom layouts in the 100,000-message broker archive`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    if (path.includes('gallery')) await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    const demo = page.locator('[data-broker-history]')
    await demo.scrollIntoViewIfNeeded()
    const log = demo.getByRole('log', { name: 'Broker chatroom archive' })
    const row = (number: string) => log.locator('app-broker-history-message').filter({ has: page.getByText(new RegExp('#' + number + '$')) })
    await expect(row('100,000').locator('[data-type="trade"]')).toBeInViewport()
    await expect(row('99,999').locator('[data-type="LF"]')).toBeInViewport()
    for (const [action, number, layout] of [
      ['Chart', '50,000', 'c2-line-chart'],
      ['Table', '3', 'c2-table'],
      ['Quote', '75,005', 'c2-stat'],
      ['Latest', '100,000', '[data-type="trade"]'],
    ]) {
      await demo.getByRole('button', { name: action, exact: true }).click()
      await expect(row(number).locator(layout)).toBeInViewport()
      await expect
        .poll(async () => {
          const count = await log.locator('c2-chat-message').count()
          return count > 0 && count < 30 && (await demo.locator('[data-history-count]').textContent()) === `${count} rows mounted`
        })
        .toBe(true)
    }
    expect(errors).toEqual([])
  })
}
