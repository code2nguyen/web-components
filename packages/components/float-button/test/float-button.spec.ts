import { test, expect, accessible } from '../../../../tests/component-fixture'

test('a plain button fires click, has no menu semantics and writes nothing on the host', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-float-button label="Compose"></c2-float-button>`)
  const host = page.locator('c2-float-button')
  expect(await host.evaluate((element) => element.getAttributeNames())).toEqual(['label'])
  const button = page.getByRole('button', { name: 'Compose' })
  await expect(button).not.toHaveAttribute('aria-haspopup')
  await expect(button).not.toHaveAttribute('aria-expanded')
  await host.evaluate((element) => element.addEventListener('click', () => element.setAttribute('data-clicked', '')))
  await button.click()
  await expect(host).toHaveAttribute('data-clicked', '')
  await expect(host).not.toHaveAttribute('open')
  await accessible(page)
})

test('is fixed to the bottom-right corner of the viewport by default', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-float-button label="Compose"></c2-float-button>`)
  const viewport = page.viewportSize()!
  const box = (await page.locator('c2-float-button').boundingBox())!
  expect(Math.round(viewport.width - box.x - box.width)).toBe(24)
  expect(Math.round(viewport.height - box.y - box.height)).toBe(24)
  expect(Math.round(box.width)).toBe(56)
  expect(Math.round(box.height)).toBe(56)
})

test('falls back to a localised accessible name', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-float-button></c2-float-button>`)
  await expect(page.getByRole('button', { name: 'Actions' })).toBeVisible()
})

test('the icon hides through its part, and an extended button keeps no room for it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-float-button class="bare" label="Compose"></c2-float-button>`)
  await page.addStyleTag({ content: '.bare { --c2-float-button__label--display: inline }' })
  const icon = page.locator('c2-float-button [part="icon"]')
  const label = page.locator('c2-float-button [part="label"]')
  await expect(icon).toBeVisible()
  await expect(label).toBeVisible()
  const width = (await page.getByRole('button').boundingBox())!.width
  await page.addStyleTag({ content: '.bare::part(icon) { display: none }' })
  await expect(icon).toBeHidden()
  // The 24px icon and its 8px gap are gone: the label sits between the two paddings.
  await expect.poll(async () => (await page.getByRole('button').boundingBox())!.width).toBeCloseTo(width - 24 - 8, 1)
  await expect(page.getByRole('button')).toHaveAccessibleName('Compose')
})
