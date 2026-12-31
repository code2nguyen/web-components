import { test, expect } from './fixture'
import AxeBuilder from '@axe-core/playwright'

test('keeps tall content inside its declared tile height and reachable', async ({ page, scenario }) => {
  await scenario('overflow')
  const tile = page.locator('c2-masonry-item')
  const content = tile.locator('[part="content"]')
  await expect(content).toBeVisible()
  const metrics = await content.evaluate((element) => ({ clientHeight: element.clientHeight, scrollHeight: element.scrollHeight }))
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight)
  await content.focus()
  await page.keyboard.press('End')
  await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  await page.locator('#content-button').click()
  await expect(page.locator('#content-activations')).toHaveText('1')
})

test('names its tiles in the nearest lang, with no accessibility violation', async ({ page, scenario }) => {
  await scenario('small')
  await page.locator('div.width-control').evaluate((element) => element.setAttribute('lang', 'fr'))
  await expect(page.getByRole('region', { name: 'Contenu de Tile 1', exact: true })).toBeVisible()
  const scan = await new AxeBuilder({ page }).analyze()
  expect(scan.violations).toEqual([])
})
