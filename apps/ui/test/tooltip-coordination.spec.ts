import { test, expect, type Locator, type Page } from '@playwright/test'

const open = (tooltip: Locator) => tooltip.evaluate((element) => element.matches(':popover-open'))
async function moveTo(page: Page, target: Locator) {
  const box = (await target.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
}

test('tooltip gallery demonstrates coordinated and independent hover delays', async ({ page }) => {
  await page.goto('components/tooltip/gallery/')
  const coordinated = page.locator('figure.example[data-label="Coordinated hover"] .example__canvas')
  const independent = page.locator('figure.example[data-label="Independent delay"] .example__canvas')
  await coordinated.scrollIntoViewIfNeeded()
  await independent.scrollIntoViewIfNeeded()
  await expect(coordinated.locator('c2-tooltip')).toHaveCount(2)
  await expect(independent.locator('c2-tooltip')).toHaveCount(2)
  await expect(independent.locator('c2-tooltip').first()).toHaveJSProperty('skipDelay', 0)

  const now = new Date('2026-12-19T12:00:00Z')
  await page.clock.install({ time: now.getTime() - 1000 })
  await page.clock.pauseAt(now)
  const hints = coordinated.locator('c2-tooltip')
  await moveTo(page, coordinated.getByRole('button', { name: 'Save', exact: true }))
  await page.clock.runFor(699)
  expect(await open(hints.first())).toBe(false)
  await page.clock.runFor(1)
  await expect.poll(() => open(hints.first())).toBe(true)
  await moveTo(page, coordinated.getByRole('button', { name: 'Share', exact: true }))
  await expect.poll(() => open(hints.last())).toBe(true)
  await expect.poll(() => open(hints.first())).toBe(false)

  const separateHints = independent.locator('c2-tooltip')
  await moveTo(page, independent.getByRole('button', { name: 'Save' }))
  await page.clock.runFor(699)
  expect(await open(separateHints.first())).toBe(false)
  await page.clock.runFor(1)
  await expect.poll(() => open(separateHints.first())).toBe(true)
  await moveTo(page, independent.getByRole('button', { name: 'Share' }))
  await page.clock.runFor(699)
  expect(await open(separateHints.last())).toBe(false)
  await page.clock.runFor(1)
  await expect.poll(() => open(separateHints.last())).toBe(true)
})
