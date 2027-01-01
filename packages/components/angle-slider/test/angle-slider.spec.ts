import { test, expect, accessible, props, watch } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type { AngleSlider } from '../src/angle-slider'

const slider = (page: Page) => page.locator('c2-angle-slider').first()
const handle = (page: Page) => page.getByRole('slider').first()
const events = async (page: Page) => JSON.parse((await slider(page).getAttribute('data-events')) ?? '[]') as unknown[]
const value = (page: Page) => slider(page).evaluate((element: AngleSlider) => element.value)

/** Presses the dial at `degrees` clockwise from the top, `reach` of the way from the centre to the edge. */
async function pointAt(page: Page, degrees: number, reach = 0.8) {
  const box = (await slider(page).locator('[part="dial"]').boundingBox())!
  const radians = (degrees * Math.PI) / 180
  const radius = (box.width / 2) * reach
  return { x: box.x + box.width / 2 + radius * Math.sin(radians), y: box.y + box.height / 2 - radius * Math.cos(radians) }
}

async function press(page: Page, degrees: number) {
  const point = await pointAt(page, degrees)
  await page.mouse.click(point.x, point.y)
}

test('an angle slider is a named slider at 0 degrees that shows its value in the middle', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider></c2-angle-slider>')
  await expect(handle(page)).toHaveAccessibleName('Angle')
  await expect(handle(page)).toHaveAttribute('aria-valuenow', '0')
  await expect(handle(page)).toHaveAttribute('aria-valuetext', '0 degrees')
  await expect(slider(page).locator('[part="value"]')).toHaveText('0°')
  await expect(slider(page).locator('[part="needle"]')).toHaveCount(1)
  await expect(slider(page).locator('[part="fill"]')).toHaveCount(0)
  await accessible(page)
})

test('a press on the dial points it there, and a drag follows the pointer with input events and one change', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider></c2-angle-slider>')
  await watch(slider(page), 'change')
  await press(page, 90)
  expect(await value(page)).toBe(90)
  await press(page, 180)
  expect(await value(page)).toBe(180)
  expect(await events(page)).toHaveLength(2)
  await expect(handle(page)).toBeFocused()

  await watch(slider(page), 'input')
  const start = await pointAt(page, 270)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  for (const degrees of [280, 300, 320]) {
    const point = await pointAt(page, degrees)
    await page.mouse.move(point.x, point.y)
  }
  expect(await value(page)).toBe(320)
  expect((await events(page)).length).toBeGreaterThanOrEqual(4)
  await watch(slider(page), 'change')
  await page.mouse.up()
  expect(await events(page)).toHaveLength(1)
})

test('the keys step, page and jump, and wrap round the circle', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider value="10" step="5"></c2-angle-slider>')
  await handle(page).focus()
  await page.keyboard.press('ArrowRight')
  expect(await value(page)).toBe(15)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown')
  expect(await value(page)).toBe(355)
  await page.keyboard.press('ArrowUp')
  expect(await value(page)).toBe(0)
  await page.keyboard.press('PageUp')
  expect(await value(page)).toBe(35)
  await page.keyboard.press('End')
  expect(await value(page)).toBe(355)
  await page.keyboard.press('Home')
  expect(await value(page)).toBe(0)
  // 360 is the same direction as 0.
  await props(slider(page), { value: 360 })
  expect(await value(page)).toBe(0)
  await props(slider(page), { value: -90 })
  expect(await value(page)).toBe(270)
})

test('End goes to the last step a full turn reaches, which is also what assistive technology hears as the maximum', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider step="7"></c2-angle-slider>')
  await expect(handle(page)).toHaveAttribute('aria-valuemax', '357')
  await handle(page).focus()
  await page.keyboard.press('End')
  expect(await value(page)).toBe(357)
  await page.keyboard.press('ArrowRight')
  expect(await value(page)).toBe(0)
})

test('an arc maps min to max along it, fills up to the handle, takes the nearer end in the gap and stops at its ends', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider mode="arc" min="10" max="30" step="0.5" label="Temperature"></c2-angle-slider>')
  await expect(handle(page)).toHaveAccessibleName('Temperature')
  await expect(slider(page).locator('[part="fill"]')).toHaveCount(1)
  await expect(slider(page).locator('[part="needle"]')).toHaveCount(0)
  expect(await value(page)).toBe(10)
  // The top is the middle of the 270° arc.
  await press(page, 0)
  expect(await value(page)).toBe(20)
  await press(page, 90)
  expect(await value(page)).toBe(26.5)
  // In the gap at the bottom: just right of the middle is nearer the end, just left of it nearer the start.
  await press(page, 170)
  expect(await value(page)).toBe(30)
  await press(page, 190)
  expect(await value(page)).toBe(10)
  await expect(slider(page).locator('[part="value"]')).toHaveText('10')

  await handle(page).focus()
  await page.keyboard.press('ArrowLeft')
  expect(await value(page)).toBe(10)
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  expect(await value(page)).toBe(30)
  await page.keyboard.press('PageDown')
  expect(await value(page)).toBe(28)
  await accessible(page)
})

test('on an arc the handle sits on the middle of the ring, from the start of the sweep to its end', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider mode="arc" min="0" max="100"></c2-angle-slider>')
  for (const [at, degrees] of [
    [0, -135],
    [50, 0],
    [75, 67.5],
    [100, 135],
  ]) {
    await props(slider(page), { value: at })
    const box = (await handle(page).boundingBox())!
    // The ring is 8px thick on a 160px dial, so its middle is 76px from the centre.
    const expected = await pointAt(page, degrees, 76 / 80)
    expect(Math.abs(box.x + box.width / 2 - expected.x), `across, at ${at}`).toBeLessThan(0.5)
    expect(Math.abs(box.y + box.height / 2 - expected.y), `down, at ${at}`).toBeLessThan(0.5)
  }
})

test('the sweep variable reshapes the arc and the values it maps to', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider mode="arc" min="0" max="100" style="--c2-angle-slider__arc--sweep: 180"></c2-angle-slider>')
  await press(page, 90)
  expect(await value(page)).toBe(100)
  await press(page, 315)
  expect(await value(page)).toBe(25)
})

test('formatValue names the value for the middle and for assistive technology; the default slot replaces the middle', async ({ page, renderScenario }) => {
  await renderScenario('<c2-angle-slider mode="arc" min="16" max="28" value="21"></c2-angle-slider><c2-angle-slider id="icon"><span>N</span></c2-angle-slider>')
  await slider(page).evaluate(async (element: AngleSlider) => {
    element.formatValue = (v) => `${v} °C`
    await element.updateComplete
  })
  await expect(slider(page).locator('[part="value"]')).toHaveText('21 °C')
  await expect(handle(page)).toHaveAttribute('aria-valuetext', '21 °C')
  // The middle draws the slotted content in place of the value.
  await expect(page.locator('#icon > span')).toBeVisible()
  expect(await page.locator('#icon [part="value"] slot').evaluate((slot: HTMLSlotElement) => slot.assignedElements().length)).toBe(1)
})

test('it is a form control: submits under its name, resets, and a disabled one neither moves nor submits', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-angle-slider name="heading" value="45"></c2-angle-slider></form>')
  const data = () => page.locator('form').evaluate((form: HTMLFormElement) => Object.fromEntries(new FormData(form)))
  expect(await data()).toEqual({ heading: '45' })
  await press(page, 90)
  expect(await data()).toEqual({ heading: '90' })
  await page.locator('form').evaluate((form: HTMLFormElement) => form.reset())
  expect(await value(page)).toBe(45)

  await slider(page).evaluate((element: AngleSlider) => element.toggleAttribute('disabled', true))
  await expect(handle(page)).toHaveAttribute('aria-disabled', 'true')
  await press(page, 180)
  expect(await value(page)).toBe(45)
  expect(await data()).toEqual({})
})

// WebKit cut off the half of the handle that hangs over the ring while the dial, or anything around it, had an opacity.
// Layout boxes do not show it, so this compares pixels: a strip just outside the dial, with the handle and without it.
test('a disabled dial, or one in a faded container, draws the whole handle where it hangs over the ring', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div style="padding: 24px"><c2-angle-slider disabled></c2-angle-slider></div><div style="padding: 24px; opacity: 0.5"><c2-angle-slider></c2-angle-slider></div>',
  )
  for (const dial of await page.locator('c2-angle-slider').all()) {
    const box = (await dial.locator('[part="dial"]').boundingBox())!
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const outside = {
      0: { x: middle.x - 4, y: box.y - 5, width: 8, height: 4 },
      90: { x: box.x + box.width + 1, y: middle.y - 4, width: 4, height: 8 },
      180: { x: middle.x - 4, y: box.y + box.height + 1, width: 8, height: 4 },
      270: { x: box.x - 5, y: middle.y - 4, width: 4, height: 8 },
    }
    for (const [degrees, clip] of Object.entries(outside)) {
      await props(dial, { value: Number(degrees) })
      const drawn = await page.screenshot({ clip })
      const thumb = dial.locator('[part="thumb"]')
      await thumb.evaluate((element) => (element.style.visibility = 'hidden'))
      const empty = await page.screenshot({ clip })
      await thumb.evaluate((element) => (element.style.visibility = ''))
      expect(drawn.equals(empty), `the handle shows past the ring at ${degrees} degrees`).toBe(false)
    }
  }
})

test('takes its text from the nearest lang', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-angle-slider value="30"></c2-angle-slider><c2-angle-slider mode="arc"></c2-angle-slider></div>')
  await expect(handle(page)).toHaveAttribute('aria-valuetext', '30 degrés')
  await expect(page.getByRole('slider').nth(1)).toHaveAccessibleName('Valeur')
})

test('in forced colours the dial paints itself in system colours', async ({ page, renderScenario }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await renderScenario('<c2-angle-slider mode="arc" value="180"></c2-angle-slider>')
  // WebKit has no forced colours mode: it matches the emulated media query but has no forced-color-adjust, and never
  // forces colours, so the dial keeps its own paint there and there is nothing to check.
  const forcedColours = await page.evaluate(() => matchMedia('(forced-colors: active)').matches && CSS.supports('forced-color-adjust', 'none'))
  test.skip(!forcedColours, 'this engine has no forced colours mode')
  const fill = await slider(page)
    .locator('[part="fill"]')
    .evaluate((element) => getComputedStyle(element).backgroundImage)
  expect(fill).toContain('conic-gradient')
  expect(
    await slider(page)
      .locator('[part="dial"]')
      .evaluate((element) => getComputedStyle(element).forcedColorAdjust),
  ).toBe('none')
})

test('removing its own disabled inside a disabled fieldset keeps it disabled', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset disabled><c2-angle-slider name="heading" disabled></c2-angle-slider></fieldset></form>')
  await slider(page).evaluate((element: AngleSlider) => element.removeAttribute('disabled'))
  await expect(handle(page)).toHaveAttribute('aria-disabled', 'true')
})

// The platform counts a `disabled` attribute as disabled whatever its value, and reports it through
// `formDisabledCallback`; the property converter reads `disabled="false"` as false, and that is what holds.
test('disabled="false" outside a disabled fieldset leaves the slider operable', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-angle-slider name="angle" disabled="false"></c2-angle-slider></form>')
  await expect(handle(page)).not.toHaveAttribute('aria-disabled')
  await handle(page).focus()
  await page.keyboard.press('ArrowRight')
  expect(await value(page)).toBeGreaterThan(0)
  await expect.poll(() => page.locator('form').evaluate((form) => new FormData(form as HTMLFormElement).has('angle'))).toBe(true)
})

test('an own disabled removed inside a disabled fieldset stays disabled until the fieldset is enabled', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset disabled><c2-angle-slider name="angle" disabled></c2-angle-slider></fieldset></form>')
  await slider(page).evaluate((element) => element.removeAttribute('disabled'))
  await expect(handle(page)).toHaveAttribute('aria-disabled', 'true')
  await handle(page).focus()
  await page.keyboard.press('ArrowRight')
  expect(await value(page)).toBe(0)

  await page.locator('fieldset').evaluate((fieldset) => ((fieldset as HTMLFieldSetElement).disabled = false))
  await expect(handle(page)).not.toHaveAttribute('aria-disabled')
  await handle(page).focus()
  await page.keyboard.press('ArrowRight')
  expect(await value(page)).toBeGreaterThan(0)
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send a real touch')

  test('scrolling the page over it changes nothing, a tap and a swipe along it do', async ({ page, renderScenario }) => {
    await renderScenario('<div style="height: 200px"></div><c2-angle-slider value="0"></c2-angle-slider><div style="height: 2000px"></div>')
    const host = page.locator('c2-angle-slider')
    const client = await page.context().newCDPSession(page)
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const swipe = async (x: number, y: number, dx: number, dy: number) => {
      await send('touchStart', [{ x, y }])
      for (let step = 1; step <= 8 && (dx || dy); step++) await send('touchMove', [{ x: x + (dx * step) / 8, y: y + (dy * step) / 8 }])
      // At rest before it is lifted, so the page does not go on scrolling.
      for (let rest = 0; rest < 3 && (dx || dy); rest++) {
        await page.waitForTimeout(40)
        await send('touchMove', [{ x: x + dx, y: y + dy }])
      }
      await send('touchEnd', [])
    }
    const now = () => host.evaluate((element) => JSON.stringify((element as HTMLElement & { value: number }).value))
    const before = await now()
    const box = (await host.boundingBox())!
    const [x, y] = [Math.round(box.x + box.width * 0.75), Math.round(box.y + box.height / 2)]
    await swipe(x, y, 0, -160)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50)
    expect(await now()).toBe(before)
    await page.evaluate(() => scrollTo(0, 0))
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    await swipe(x, y, 0, 0)
    await expect.poll(now).not.toBe(before)
    const tapped = await now()
    await swipe(x, y, -60, 0)
    await expect.poll(now).not.toBe(tapped)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
})
