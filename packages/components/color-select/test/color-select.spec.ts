import { accessible, test, expect } from '../../../../tests/component-fixture'

test('opening the picker shows the current color and commits HEX edits', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-select color="#ff0000"></c2-color-select>')
  await page.locator('button.presentation').click()
  const hex = page.locator('c2-text-field.text-input input')
  await expect(hex).toHaveValue('#ff0000')
  await hex.fill('#00ff00')
  await hex.press('Tab')
  await expect(page.locator('c2-color-select')).toHaveAttribute('color', 'rgb(0, 255, 0)')
  await page.keyboard.press('Escape')
  await expect(hex).not.toBeVisible()
})
test('invalid color edits preserve the last valid color', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-select color="#ff0000"></c2-color-select>')
  await page.locator('button.presentation').click()
  await page.locator('c2-text-field.text-input input').fill('not-a-color')
  await page.locator('c2-text-field.text-input input').press('Tab')
  await expect(page.locator('c2-color-select')).toHaveJSProperty('color', '#ff0000')
})

test('an adjustment only publishes the combined color, without leaking slider events', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-select color="#ff0000"></c2-color-select>')
  const host = page.locator('c2-color-select')
  await host.evaluate((node) => {
    const field = node as HTMLElement
    for (const name of ['input', 'change'])
      field.addEventListener(name, (event) => {
        field.dataset.seen = (field.dataset.seen ?? '') + name + JSON.stringify((event as CustomEvent).detail)
      })
  })
  await page.locator('button.presentation').click()
  await page.locator('c2-color-slider input').first().press('ArrowRight')
  await expect(host).toHaveAttribute('data-seen', 'change{"h":1,"s":1,"v":1,"a":1}')
})

test('in a form it sends its colour, goes back to the first one on reset, and is left out while disabled', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset><c2-color-select name="header" color="#2563eb"></c2-color-select></fieldset></form>')
  const host = page.locator('c2-color-select')
  const sent = () => page.locator('form').evaluate((form: HTMLFormElement) => new FormData(form).get('header'))
  await expect.poll(sent).toBe('#2563eb')
  await host.locator('button.presentation').click()
  await page.getByRole('textbox', { name: 'Hex' }).fill('#00ff00')
  await page.keyboard.press('Tab')
  await expect.poll(sent).toBe('rgb(0, 255, 0)')
  await page.locator('form').evaluate((form: HTMLFormElement) => form.reset())
  await expect.poll(sent).toBe('#2563eb')
  await page.locator('fieldset').evaluate((fieldset: HTMLFieldSetElement) => (fieldset.disabled = true))
  await expect(host.locator('button.presentation')).toBeDisabled()
  await expect.poll(sent).toBe(null)
  // The picker of a control that can no longer be used does not stay over the page.
  await expect(page.getByRole('textbox', { name: 'Hex' })).toHaveCount(0)
  await page.locator('fieldset').evaluate((fieldset: HTMLFieldSetElement) => (fieldset.disabled = false))
  await expect.poll(sent).toBe('#2563eb')
  await expect(host).toHaveJSProperty('disabled', false)
})

test('the swatch, the picker and its controls have names, and the swatch says its colour', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-select aria-label="Header" color="#2563eb"></c2-color-select>')
  const swatch = page.getByRole('button', { name: 'Header' })
  await expect(swatch).toHaveAccessibleDescription('#2563eb')
  await swatch.click()
  await expect(page.getByRole('dialog', { name: 'Header' })).toBeVisible()
  for (const name of ['Hue', 'Opacity']) await expect(page.getByRole('slider', { name })).toHaveCount(1)
  for (const name of ['Hex', 'Opacity']) await expect(page.getByRole('textbox', { name })).toBeVisible()
  await accessible(page)
})

test('HSL shows and takes hue, saturation and lightness', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-select color="#2563eb"></c2-color-select>')
  const host = page.locator('c2-color-select')
  await host.locator('button.presentation').click()
  await host.locator('c2-select').click()
  await host.locator('c2-list-item', { hasText: 'HSL' }).click()
  const [hue, saturation, lightness] = ['Hue', 'Saturation', 'Lightness'].map((name) => page.getByRole('textbox', { name, exact: true }))
  await expect(hue).toHaveValue('221')
  await expect(saturation).toHaveValue('83')
  await expect(lightness).toHaveValue('53')
  await lightness.fill('100')
  await page.keyboard.press('Tab')
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { color: string }).color)).toBe('rgb(255, 255, 255)')
  await lightness.fill('50')
  await page.keyboard.press('Tab')
  await saturation.fill('100')
  await page.keyboard.press('Tab')
  await expect(hue).toHaveValue('221')
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { color: string }).color)).toBe('rgb(0, 80, 255)')
})

test('a small swatch can be pressed a little beside it', async ({ page, renderScenario }) => {
  await renderScenario('<div style="padding: 40px"><c2-color-select color="#2563eb"></c2-color-select></div>')
  const box = (await page.locator('c2-color-select button.presentation').boundingBox())!
  await page.mouse.click(Math.round(box.x + box.width) + 2, Math.round(box.y + box.height / 2))
  await expect(page.getByRole('textbox', { name: 'Hex' })).toBeVisible()
})

test('value is the colour, as in every form control', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-color-select name="a" value="#16a34a"></c2-color-select></form>')
  const host = page.locator('c2-color-select')
  const now = () => host.evaluate((element) => [(element as HTMLElement & { value: string }).value, (element as HTMLElement & { color: string }).color])
  expect(await now()).toEqual(['#16a34a', '#16a34a'])
  await host.evaluate((element) => ((element as HTMLElement & { value: string }).value = '#2563eb'))
  expect(await now()).toEqual(['#2563eb', '#2563eb'])
  await expect(host.locator('.presentation-hue')).toHaveCSS('background-color', 'rgb(37, 99, 235)')
  await page.locator('form').evaluate((form: HTMLFormElement) => form.reset())
  expect(await now()).toEqual(['#16a34a', '#16a34a'])
})

test('swatches side by side each open their own picker', async ({ page, renderScenario }) => {
  await renderScenario(
    `<div style="display: flex; gap: 8px; padding: 20px"><c2-color-select aria-label="A" color="#2563eb"></c2-color-select><c2-color-select aria-label="B" color="#16a34a"></c2-color-select></div>`,
  )
  const box = (await page.getByRole('button', { name: 'A' }).boundingBox())!
  await page.mouse.click(Math.round(box.x + box.width) - 1, Math.round(box.y + box.height / 2))
  await expect(page.getByRole('dialog', { name: 'A' })).toBeVisible()
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 700 } })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium emulates a screen whose pointer is a finger here')

  test('every part of the colour fits its field', async ({ page, renderScenario }) => {
    await renderScenario('<c2-color-select color="#ebebeb"></c2-color-select>')
    const host = page.locator('c2-color-select')
    await host.locator('button.presentation').click()
    for (const format of ['HEX', 'RGB', 'HSL']) {
      await host.locator('c2-select').click()
      await host.locator('c2-list-item', { hasText: format }).click()
      await expect(host.locator('c2-text-field')).toHaveCount(format === 'HEX' ? 2 : 4)
      const cut = () =>
        host
          .locator('c2-text-field input')
          .evaluateAll((inputs) => (inputs as HTMLInputElement[]).filter((input) => input.scrollWidth > input.clientWidth).length)
      await expect.poll(cut).toBe(0)
    }
  })
})
