import { accessible, leavesAfterPress } from '../../../../tests/component-fixture'
import type { Rate } from '../src/rate'
import { test, expect } from './fixture'

test('its default name follows the language of the page', async ({ page, scenario }) => {
  await scenario('lang')
  await expect(page.locator('c2-rate [aria-label="Note"]')).toBeAttached()
})

test('the value a screen reader says follows the nearest lang', async ({ page, scenario }) => {
  await scenario('lang')
  const slider = page.locator('c2-rate [role="slider"]')
  await expect(slider).toHaveAttribute('aria-valuetext', '2 sur 5')
  await page.locator('c2-rate').evaluate((element: Rate) => Object.assign(element, { allowHalf: true, value: 2.5 }))
  await expect(slider).toHaveAttribute('aria-valuetext', '2,5 sur 5')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'en'))
  await expect(slider).toHaveAttribute('aria-valuetext', '2.5 out of 5')
})

test('still renders under a lang that is not a language tag', async ({ page, scenario }) => {
  await scenario('lang')
  const host = page.locator('c2-rate')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'fr_FR'))
  await host.evaluate((element: Rate) => Object.assign(element, { allowHalf: true, value: 3.5 }))
  await expect(host.locator('[role="slider"]')).toHaveAttribute('aria-valuetext', '3.5 out of 5')
})

test('the required message follows the nearest lang', async ({ page, scenario }) => {
  await scenario('lang')
  const host = page.locator('c2-rate')
  await host.evaluate((element: Rate) => Object.assign(element, { required: true, value: 0 }))
  await expect(host).toHaveJSProperty('validationMessage', 'Veuillez choisir une note.')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'en'))
  await expect(host).toHaveJSProperty('validationMessage', 'Please choose a rating.')
  await host.evaluate((element: Rate) => element.setCustomValidity('Not available'))
  await expect(host).toHaveJSProperty('validationMessage', 'Not available')
})

test('an empty translation of the required message shows the English one', async ({ page, scenario }) => {
  await scenario('lang')
  const host = page.locator('c2-rate')
  await page.locator('div[lang]').evaluate((element) => element.setAttribute('lang', 'de'))
  await host.evaluate((element: Rate) => Object.assign(element, { required: true, value: 0 }))
  await expect(host).toHaveJSProperty('validationMessage', 'Please choose a rating.')
})

test('selects a whole-star rating with the pointer', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-rate')
  const slider = page.getByRole('slider', { name: 'Product rating' })

  await host.locator('.item').nth(3).click()

  await expect(host).toHaveJSProperty('value', 4)
  await expect(host).toHaveAttribute('value', '4')
  await expect(host).toHaveAttribute('data-change', '4')
  await expect(slider).toHaveAttribute('aria-valuetext', '4 out of 5')
})

test('selects half-star values from either side of an icon', async ({ page, scenario }) => {
  await scenario('half')
  const host = page.locator('c2-rate')
  const fourthStar = host.locator('.item').nth(3)

  await fourthStar.click({ position: { x: 2, y: 12 } })
  await expect(host).toHaveJSProperty('value', 3.5)

  const bounds = await fourthStar.boundingBox()
  await fourthStar.click({ position: { x: Math.max(1, (bounds?.width ?? 24) - 2), y: 12 } })
  await expect(host).toHaveJSProperty('value', 4)
})

test('supports Arrow, Home and End keys', async ({ page, scenario }) => {
  await scenario('half')
  const host = page.locator('c2-rate')
  const slider = page.getByRole('slider', { name: 'Product rating' })

  await slider.focus()
  await slider.press('ArrowRight')
  await expect(host).toHaveJSProperty('value', 2.5)
  await slider.press('Home')
  await expect(host).toHaveJSProperty('value', 0)
  await slider.press('End')
  await expect(host).toHaveJSProperty('value', 5)
})

test('can clear the current rating by selecting it again', async ({ page, scenario }) => {
  await scenario('clearable')
  const host = page.locator('c2-rate')

  await host.locator('.item').nth(1).click()
  await expect(host).toHaveJSProperty('value', 0)
})

test('submits its value and participates in required validation', async ({ page, scenario }) => {
  await scenario('form')
  const host = page.locator('c2-rate')

  await expect.poll(() => host.evaluate((element: Rate) => element.validity.valueMissing)).toBe(true)
  await host.locator('.item').nth(4).click()
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).get('score'))).toBe('5')
  await expect.poll(() => host.evaluate((element: Rate) => element.validity.valid)).toBe(true)
})

test('readonly and disabled ratings do not change', async ({ page, scenario }) => {
  await scenario('readonly')
  let host = page.locator('c2-rate')
  await expect(page.getByRole('slider')).toHaveAttribute('tabindex', '-1')
  await host.locator('.item').nth(4).click()
  await expect(host).toHaveJSProperty('value', 2)

  await scenario('disabled')
  host = page.locator('c2-rate')
  await expect(page.getByRole('slider')).toHaveAttribute('aria-disabled', 'true')
  await host.locator('.item').nth(4).click()
  await expect(host).toHaveJSProperty('value', 2)
})

test('has no detectable accessibility violations', async ({ page, scenario }) => {
  await scenario('half')
  await accessible(page)
})

test('the empty stars hide through their part: the filled ones stay and each box keeps its hit target', async ({ page, scenario }) => {
  await scenario()
  const host = page.locator('c2-rate')
  await host.locator('.item').nth(2).click()
  await expect(host).toHaveJSProperty('value', 3)
  await expect(host.locator('[part="item"]')).toHaveCount(5)
  await expect(host.locator('[part="star"]').nth(4)).toBeVisible()
  await expect(host.locator('[part="star-filled"]').nth(0)).toBeVisible()
  const width = (await host.boundingBox())!.width

  await page.addStyleTag({ content: `c2-rate::part(star) { display: none }` })
  for (const index of [0, 4]) await expect(host.locator('[part="star"]').nth(index)).toBeHidden()
  await expect(host.locator('[part="star-filled"]').nth(2)).toBeVisible()
  // The boxes are the control: the rating keeps its size and a hidden star still takes a click.
  expect((await host.boundingBox())!.width).toBeCloseTo(width, 1)
  await host.locator('.item').nth(4).click()
  await expect(host).toHaveJSProperty('value', 5)
  await expect(host.locator('[part="star-filled"]').nth(4)).toBeVisible()
})

test('Tab and Shift+Tab leave the stars after a click on one', async ({ page, scenario, tab }) => {
  await scenario()
  await leavesAfterPress(page.locator('c2-rate').getByRole('slider'), page.locator('c2-rate [part="item"]').nth(3), tab)
})

test('a field that shows an error gives the empty stars an outline, not the colour of a full rating', async ({ page }) => {
  await page.goto('/packages/components/rate/test/scenarios.html')
  await page.locator('main').evaluate((main) => (main.innerHTML = '<c2-rate aria-label="Rating"></c2-rate>'))
  const star = page.locator('c2-rate .star--empty').first()
  const color = await star.evaluate((element) => getComputedStyle(element).color)
  await page.locator('c2-rate').evaluate((rate) => {
    const { field } = rate as unknown as { field: { value?: object } }
    Object.defineProperty(field, 'invalid', { configurable: true, get: () => true })
    ;(rate as HTMLElement & { requestUpdate(): void }).requestUpdate()
  })
  await expect(star).not.toHaveCSS('stroke', 'none')
  await expect(star).toHaveCSS('color', color)
})
