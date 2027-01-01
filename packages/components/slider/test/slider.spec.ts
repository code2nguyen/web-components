import { test, expect, props, watch, accessible, pointerClick } from '../../../../tests/component-fixture'

test('keyboard steps publish input and change, and Home/End reach bounds', async ({ page, renderScenario }) => {
  await renderScenario('<c2-slider aria-label="Volume" min="10" max="30" step="5" value="15" show-value ticks></c2-slider>')
  const host = page.locator('c2-slider')
  const slider = page.getByRole('slider', { name: 'Volume' })
  await watch(host, 'change')
  await slider.press('ArrowRight')
  await expect(host).toHaveJSProperty('value', 20)
  await expect(slider).toHaveAttribute('aria-valuetext', '20')
  await expect(host).toHaveAttribute('data-events', '[null]')
  await slider.press('End')
  await expect(slider).toHaveValue('30')
  await slider.press('Home')
  await expect(slider).toHaveValue('10')
  await accessible(page)
})
test('disabled prevents keyboard changes and vertical semantics are exposed', async ({ page, renderScenario }) => {
  await renderScenario('<c2-slider aria-label="Volume" value="40" orientation="vertical"></c2-slider>')
  const slider = page.getByRole('slider')
  await expect(slider).toHaveAttribute('aria-orientation', 'vertical')
  await props(page.locator('c2-slider'), { disabled: true })
  await expect(slider).toBeDisabled()
  await pointerClick(slider)
  await expect(slider).toHaveValue('40')
})
test('out-of-range values keep the display and accessibility value in sync', async ({ page, renderScenario }) => {
  await renderScenario('<c2-slider aria-label="Volume" min="10" max="30" value="100" show-value></c2-slider>')
  const slider = page.getByRole('slider')
  await expect(slider).toHaveValue('30')
  await expect(slider).toHaveAttribute('aria-valuetext', '30')
  await expect(page.locator('c2-slider [part="value"]')).toHaveText('30')
})
test('participates in forms, restores its default and exposes custom validity', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-slider name="volume" aria-label="Volume" min="0" max="100" step="5" value="25"></c2-slider></form>')
  const host = page.locator('c2-slider')
  const slider = page.getByRole('slider')
  const form = page.locator('form')
  await slider.press('ArrowRight')
  await expect.poll(() => form.evaluate((element) => new FormData(element as HTMLFormElement).get('volume'))).toBe('30')
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  await expect(slider).toHaveValue('25')
  await host.evaluate((element) => (element as HTMLElement & { setCustomValidity(message: string): void }).setCustomValidity('Choose another volume'))
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(false)
  await host.evaluate((element) => (element as HTMLElement & { setCustomValidity(message: string): void }).setCustomValidity(''))
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { checkValidity(): boolean }).checkValidity())).toBe(true)
})
test('fieldset disabled state removes the slider from FormData', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset disabled><c2-slider name="volume" aria-label="Volume" value="40"></c2-slider></fieldset></form>')
  await expect(page.getByRole('slider')).toBeDisabled()
  await expect.poll(() => page.locator('form').evaluate((element) => new FormData(element as HTMLFormElement).has('volume'))).toBe(false)
})
test('markers are drawn on the track, filled before the value, with a part per kind', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-slider aria-label="Replay" min="0" max="100" value="50" markers='[{"value":20,"label":"Stop","kind":"stop"},{"value":80,"label":"Alarm","kind":"alarm"},{"value":140},{"value":60,"kind":"bad kind"}]'></c2-slider>`,
  )
  const markers = page.locator('c2-slider [part~="marker"]')
  await expect(markers).toHaveCount(3)
  await expect(markers.nth(0)).toHaveAttribute('part', 'marker marker-stop marker-filled')
  await expect(markers.nth(1)).toHaveAttribute('part', 'marker marker-alarm')
  // A kind that is not a part name adds no part; a marker outside min/max is not drawn.
  await expect(markers.nth(2)).toHaveAttribute('part', 'marker')
  await expect(page.locator('c2-slider [part="markers"]')).toHaveAttribute('aria-hidden', 'true')
  const x = await markers.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().x))
  expect(x[0]).toBeLessThan(x[2])
  expect(x[2]).toBeLessThan(x[1])
  await accessible(page)
})
test('a thumb resting on a marker reads its label, and seekMarker steps between markers', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-slider aria-label="Replay" min="0" max="100" step="5" value="10" markers='[{"value":20,"label":"Stop"},{"value":20,"label":"Door open"},{"value":75,"label":"Alarm"},{"value":5}]'></c2-slider>`,
  )
  const host = page.locator('c2-slider')
  const slider = page.getByRole('slider', { name: 'Replay' })
  await expect(slider).toHaveAttribute('aria-valuetext', '10')
  await slider.press('ArrowRight')
  await slider.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', '20, Stop, Door open')
  await watch(host, 'change')
  const seek = (direction: 1 | -1) =>
    host.evaluate(
      (element, direction) => (element as HTMLElement & { seekMarker(direction: number): { value: number } | undefined }).seekMarker(direction)?.value ?? null,
      direction,
    )
  expect(await seek(1)).toBe(75)
  await expect(slider).toHaveValue('75')
  await expect(slider).toHaveAttribute('aria-valuetext', '75, Alarm')
  expect(await seek(1)).toBeNull()
  expect(await seek(-1)).toBe(20)
  expect(await seek(-1)).toBe(5)
  await expect(slider).toHaveAttribute('aria-valuetext', '5')
  // Like setting `value`, seeking fires no event.
  await expect(host).toHaveAttribute('data-events', '[]')
  await expect(page.locator('c2-slider [part~="marker-filled"]')).toHaveCount(1)
})
test('renderMarker fills each marker with what the app draws', async ({ page, renderScenario }) => {
  await renderScenario('<c2-slider aria-label="Replay" value="50"></c2-slider>')
  await page.locator('c2-slider').evaluate((element) => {
    const slider = element as HTMLElement & { markers: unknown; renderMarker: unknown }
    slider.markers = [{ value: 10 }, { value: 50, label: 'Peak' }, { value: 90 }]
    slider.renderMarker = ({ index, filled }: { index: number; filled: boolean }) => `${index}${filled ? '*' : ''}`
  })
  await expect(page.locator('c2-slider [part~="marker"]')).toHaveText(['0*', '1*', '2'])
})
test('markers off the step grid snap to the value a thumb can hold', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-slider aria-label="Level" min="0" max="10" step="4" value="0" markers='[{"value":5,"label":"Mid"},{"value":10,"label":"Top","kind":"filled"}]'></c2-slider>`,
  )
  const host = page.locator('c2-slider')
  const slider = page.getByRole('slider')
  const seek = () => host.evaluate((element) => (element as HTMLElement & { seekMarker(): { label: string } | undefined }).seekMarker()?.label ?? null)
  expect(await seek()).toBe('Mid')
  await expect(slider).toHaveAttribute('aria-valuetext', '4, Mid')
  // The top of the grid is 8, not max: the last marker is reached there, and seeking past it stops.
  expect(await seek()).toBe('Top')
  await expect(slider).toHaveValue('8')
  await expect(slider).toHaveAttribute('aria-valuetext', '8, Top')
  expect(await seek()).toBeNull()
  // `filled` is the state part, never a kind; both markers are reached, so both are filled.
  await expect(page.locator('c2-slider [part~="marker"]').nth(1)).toHaveAttribute('part', 'marker marker-filled')
})
test('without markers no marker layer is rendered', async ({ page, renderScenario }) => {
  await renderScenario('<c2-slider aria-label="Volume" value="40" markers="not json"></c2-slider>')
  await expect(page.locator('c2-slider [part="markers"]')).toHaveCount(0)
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuetext', '40')
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send a real touch')

  test('scrolling the page over it changes nothing, a tap and a swipe along it do', async ({ page, renderScenario }) => {
    await renderScenario(
      '<div style="height: 300px"></div><c2-slider aria-label="Volume" value="20" style="display: block; width: 240px"></c2-slider><div style="height: 2000px"></div>',
    )
    const host = page.locator('c2-slider')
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
