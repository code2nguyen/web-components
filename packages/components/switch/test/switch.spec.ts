import { test, expect, props, watch, accessible, pointerClick, slotPresenceMatrix } from '../../../../tests/component-fixture'

test('description presence follows assignment, insertion, removal and reassignment', async ({ page, renderScenario }) => {
  const description = page.locator('c2-switch').locator('[part="description"]')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-switch label="Updates"><span slot="description" data-slot-presence-probe>Weekly</span></c2-switch>',
    host: 'c2-switch',
    slot: 'description',
    assertPresent: async (present) => (present ? expect(description).toBeVisible() : expect(description).toBeHidden()),
  })
})

test('thumb size follows the track height unless explicitly overridden', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-switch label="Notifications" style="--c2-switch__track--height: 32px"></c2-switch><c2-switch label="Compact" style="--c2-switch__track--height: 32px; --c2-switch__thumb--size: 12px"></c2-switch>',
  )
  const switches = page.locator('c2-switch')

  await expect(switches.nth(0).locator('[part="track"]')).toHaveCSS('height', '32px')
  await expect(switches.nth(0).locator('[part="thumb"]')).toHaveCSS('width', '28px')
  await expect(switches.nth(0).locator('[part="thumb"]')).toHaveCSS('height', '28px')
  await expect(switches.nth(1).locator('[part="thumb"]')).toHaveCSS('width', '12px')
  await expect(switches.nth(1).locator('[part="thumb"]')).toHaveCSS('height', '12px')
})

test('label activation and Space update checked and emit one change', async ({ page, renderScenario }) => {
  await renderScenario('<c2-switch label="Notifications"><span slot="description">Receive updates</span></c2-switch>')
  const host = page.locator('c2-switch')
  const input = page.getByRole('switch')
  await watch(host, 'change')
  await page.getByText('Notifications', { exact: true }).click()
  await expect(input).toBeChecked()
  await input.press('Space')
  await expect(host).toHaveJSProperty('checked', false)
  await expect(host).toHaveAttribute('data-events', '[null,null]')
  await accessible(page)
})
test('host.click() and a native label toggle it once, like a click on the control', async ({ page, renderScenario }) => {
  await renderScenario('<label for="c">Outside label</label><c2-switch id="c" label="Option"></c2-switch><c2-switch id="d" disabled label="Off"></c2-switch>')
  const host = page.locator('#c')
  await watch(host, 'change')
  await host.evaluate((el) => (el as HTMLElement).click())
  await expect(host).toHaveJSProperty('checked', true)
  await page.getByText('Outside label').click()
  await expect(host).toHaveJSProperty('checked', false)
  await expect(host).toHaveAttribute('data-events', '[null,null]')
  await page.locator('#d').evaluate((el) => (el as HTMLElement).click())
  await expect(page.locator('#d')).toHaveJSProperty('checked', false)
})

test('disabled prevents toggling and external checked updates restore native state', async ({ page, renderScenario }) => {
  await renderScenario('<c2-switch label="Notifications" disabled></c2-switch>')
  const host = page.locator('c2-switch')
  await pointerClick(page.getByRole('switch'))
  await expect(host).toHaveJSProperty('checked', false)
  await props(host, { disabled: false, checked: true })
  await expect(page.getByRole('switch')).toBeChecked()
  await props(host, { checked: false })
  await expect(page.getByRole('switch')).not.toBeChecked()
})
test('participates in forms, validates required and resets checked state', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-switch name="alerts" value="enabled" checked required label="Alerts"></c2-switch></form>')
  const host = page.locator('c2-switch')
  const input = page.getByRole('switch')
  const form = page.locator('form')
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).get('alerts'))).toBe('enabled')
  await input.uncheck()
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).has('alerts'))).toBe(false)
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  await expect(input).toBeChecked()
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
})
test('fieldset disabled state prevents submission and interaction', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset disabled><c2-switch name="alerts" checked label="Alerts"></c2-switch></fieldset></form>')
  await expect(page.getByRole('switch')).toBeDisabled()
  await expect.poll(() => page.locator('form').evaluate((element) => new FormData(element as HTMLFormElement).has('alerts'))).toBe(false)
})
for (const direction of ['ltr', 'rtl']) {
  test(`dragging the thumb chooses the release side in ${direction}`, async ({ page, renderScenario }) => {
    await renderScenario(`<c2-switch dir="${direction}" label="Notifications"></c2-switch>`)
    const input = page.getByRole('switch')
    const box = await input.boundingBox()
    if (!box) throw new Error('Missing switch bounds')
    await watch(page.locator('c2-switch'), 'change')
    const start = direction === 'ltr' ? box.x + 5 : box.x + box.width - 5
    const end = direction === 'ltr' ? box.x + box.width - 2 : box.x + 2
    await page.mouse.move(start, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(end, box.y + box.height / 2, { steps: 6 })
    await page.mouse.up()
    await expect(input).toBeChecked()
    await expect(page.locator('c2-switch')).toHaveAttribute('data-events', '[null]')
  })
}

test('the required message follows the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-switch required>Wi-Fi</c2-switch></div>')
  const host = page.locator('c2-switch')
  await expect(host).toHaveJSProperty('validationMessage', 'Veuillez activer cet interrupteur.')
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'vi'))
  await expect(host).toHaveJSProperty('validationMessage', 'Vui lòng bật công tắc này.')
  await page.locator('div[lang]').evaluate((el) => el.setAttribute('lang', 'de'))
  await expect(host).toHaveJSProperty('validationMessage', 'Please turn on this switch.')
})

test('a switch that is off stands out from the page at 3 to 1', async ({ page, renderScenario }) => {
  await renderScenario('<c2-switch>Low stock</c2-switch>')
  const track = page.locator('c2-switch .c2-switch-track')
  const contrast = () =>
    track.evaluate((element) => {
      const [red, green, blue] = getComputedStyle(element)
        .backgroundColor.match(/\d+/g)!
        .map((channel) => {
          const value = Number(channel) / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        })
      return 1.05 / (0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05)
    })
  await expect.poll(contrast).toBeGreaterThan(3)
  await page.locator('c2-switch').hover()
  await expect.poll(contrast).toBeGreaterThan(3.5)
})
