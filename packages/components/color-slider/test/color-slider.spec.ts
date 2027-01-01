import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'

test('keyboard updates hue and emits input', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-slider aria-label="Hue" value="120"></c2-color-slider>')
  const host = page.locator('c2-color-slider')
  await watch(host, 'input')
  await page.getByRole('slider').press('ArrowRight')
  await expect(host).toHaveJSProperty('value', 121)
  await expect(host).toHaveAttribute('data-events', '[null]')
  await accessible(page)
})
test('a nonzero minimum starts the visual handle at the left edge', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-slider min="100" max="200" value="100" aria-label="Hue"></c2-color-slider>')
  const handle = page.locator('.color-handle')
  await expect.poll(() => handle.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBe(0)
  await props(page.locator('c2-color-slider'), { value: 200 })
  await expect.poll(() => handle.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeGreaterThan(0)
})

test('public border-left and corner radius variables reach the gradient', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-slider aria-label="Hue"></c2-color-slider>')
  const host = page.locator('c2-color-slider')
  const gradient = page.locator('.gradient')
  await host.evaluate((element) => {
    element.style.setProperty('--c2-color-slider--border-left', '5px solid rgb(231, 17, 73)')
    element.style.setProperty('--c2-color-slider--border-top-left-radius', '21px')
  })
  await expect(gradient).toHaveCSS('border-left-width', '5px')
  await expect(gradient).toHaveCSS('border-left-color', 'rgb(231, 17, 73)')
  await expect(gradient).toHaveCSS('border-top-left-radius', '21px')
})

test('the commit follows input and assignments are silent', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-slider value="120"></c2-color-slider>')
  const host = page.locator('c2-color-slider')
  await host.evaluate((node) => {
    const field = node as HTMLElement & { value: number }
    for (const name of ['input', 'change'])
      field.addEventListener(name, () => {
        field.dataset.seen = (field.dataset.seen ?? '') + name + field.value
      })
  })
  await page.getByRole('slider').press('ArrowRight')
  await expect(host).toHaveAttribute('data-seen', 'input121change121')
  await props(host, { value: 90 })
  await expect(host).toHaveAttribute('data-seen', 'input121change121')
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium lets a test send a real touch')

  test('scrolling the page over it changes nothing, a tap and a swipe along it do', async ({ page, renderScenario }) => {
    await renderScenario(
      '<div style="height: 300px"></div><c2-color-slider aria-label="Hue" value="60" style="--c2-color-slider--width: 240px; width: 240px"></c2-color-slider><div style="height: 2000px"></div>',
    )
    const host = page.locator('c2-color-slider')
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

test('the handle shows where the keyboard is', async ({ page, renderScenario }) => {
  await renderScenario('<c2-color-slider aria-label="Hue" value="60"></c2-color-slider>')
  const handle = page.locator('c2-color-slider .color-handle')
  await expect(handle).toHaveCSS('outline-style', 'none')
  await page.getByRole('slider').focus()
  await page.keyboard.press('ArrowRight')
  await expect(handle).toHaveCSS('outline-style', 'solid')
})
