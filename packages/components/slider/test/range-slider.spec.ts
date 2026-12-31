import { test, expect, props, watch, accessible, pointerClick } from '../../../../tests/component-fixture'

test('its built-in text follows the language of the page', async ({ page, renderScenario }) => {
  await renderScenario('<div lang="fr"><c2-range-slider aria-label="Prix" value-start="20" value-end="30"></c2-range-slider></div>')
  await expect(page.getByRole('slider', { name: 'Prix : Minimum' })).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Prix : Maximum' })).toBeVisible()
})

test('it exposes two sliders that cannot cross and publish input and change', async ({ page, renderScenario }) => {
  await renderScenario('<c2-range-slider aria-label="Price" min="0" max="100" step="10" value-start="20" value-end="30" show-value ticks></c2-range-slider>')
  const host = page.locator('c2-range-slider')
  const start = page.getByRole('slider', { name: 'Price, Minimum' })
  const end = page.getByRole('slider', { name: 'Price, Maximum' })
  await expect(start).toHaveValue('20')
  await expect(end).toHaveValue('30')
  await watch(host, 'change')
  await start.press('ArrowRight')
  await expect(host).toHaveJSProperty('valueStart', 30)
  await expect(host).toHaveAttribute('data-events', '[null]')
  await start.press('ArrowRight')
  await expect(host).toHaveJSProperty('valueStart', 30)
  await expect(start).toHaveValue('30')
  await end.press('Home')
  await expect(host).toHaveJSProperty('valueEnd', 30)
  await end.press('End')
  await expect(end).toHaveAttribute('aria-valuetext', '100')
  await expect(page.locator('c2-range-slider [part~="thumb-end"] [part="value"]')).toHaveText('100')
  await accessible(page)
})

test('it moves the nearer thumb on a track press', async ({ page, renderScenario }) => {
  await renderScenario('<c2-range-slider aria-label="Price" value-start="20" value-end="80" style="width: 400px"></c2-range-slider>')
  const host = page.locator('c2-range-slider')
  const track = page.locator('c2-range-slider [part="track"]')
  await watch(host, 'change')
  const box = (await track.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2)
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { valueEnd: number }).valueEnd)).toBeGreaterThan(85)
  await expect(host).toHaveJSProperty('valueStart', 20)
  await expect(host).toHaveAttribute('data-events', '[null]')
  await page.mouse.click(box.x + box.width * 0.05, box.y + box.height / 2)
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { valueStart: number }).valueStart)).toBeLessThan(10)
})

test('it sorts programmatic values and submits both ends', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-range-slider name="price" aria-label="Price" value-start="40" value-end="60"></c2-range-slider></form>')
  const host = page.locator('c2-range-slider')
  const form = page.locator('form')
  const entries = () => form.evaluate((element) => new FormData(element as HTMLFormElement).getAll('price'))
  await expect.poll(entries).toEqual(['40', '60'])
  await props(host, { valueStart: 90 })
  await expect(host).toHaveJSProperty('valueStart', 60)
  await expect(host).toHaveJSProperty('valueEnd', 90)
  await expect.poll(entries).toEqual(['60', '90'])
  await form.evaluate((element) => (element as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('valueStart', 40)
  await expect(host).toHaveJSProperty('valueEnd', 60)
})

test('it drags either thumb, including where both meet', async ({ page, renderScenario }) => {
  await renderScenario('<c2-range-slider aria-label="Price" value-start="90" value-end="90" style="width: 400px"></c2-range-slider>')
  const host = page.locator('c2-range-slider')
  const drag = async (part: string, dx: number) => {
    const box = (await page.locator(`c2-range-slider [part~="${part}"]`).boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, { steps: 5 })
    await page.mouse.up()
  }
  await drag('thumb-start', -120)
  await expect.poll(() => host.evaluate((element) => (element as HTMLElement & { valueStart: number }).valueStart)).toBeLessThan(70)
  await expect(host).toHaveJSProperty('valueEnd', 90)
  await drag('thumb-end', -300)
  await expect
    .poll(() =>
      host.evaluate((element) => {
        const slider = element as HTMLElement & { valueEnd: number; valueStart: number }
        return slider.valueEnd - slider.valueStart
      }),
    )
    .toBe(0)
})

test('the markers inside the interval are filled, and an end resting on one reads its label', async ({ page, renderScenario }) => {
  await renderScenario('<c2-range-slider aria-label="Window" value-start="30" value-end="70"></c2-range-slider>')
  const host = page.locator('c2-range-slider')
  await host.evaluate((element) => {
    const slider = element as HTMLElement & { markers: unknown; renderMarker: unknown }
    slider.markers = [{ value: 10 }, { value: 50, label: 'Peak' }, { value: 90 }]
    slider.renderMarker = ({ index, filled }: { index: number; filled: boolean }) => `${index}${filled ? '*' : ''}`
  })
  await expect(page.locator('c2-range-slider [part~="marker"]')).toHaveText(['0', '1*', '2'])
  const start = page.getByRole('slider', { name: 'Window, Minimum' })
  await expect(start).toHaveAttribute('aria-valuetext', '30')
  await props(host, { valueStart: 50 })
  await expect(start).toHaveAttribute('aria-valuetext', '50, Peak')
  expect(await host.evaluate((element) => (element as HTMLElement & { seekMarker(): unknown }).seekMarker() ?? null)).toBeNull()
})

test('both ends take part in the form: a disabled fieldset, a restored state and a new name', async ({ page, renderScenario }) => {
  await renderScenario('<form><fieldset><c2-range-slider name="price" aria-label="Price" value-start="40" value-end="60"></c2-range-slider></fieldset></form>')
  const host = page.locator('c2-range-slider')
  const entries = (name = 'price') => page.locator('form').evaluate((element, key) => new FormData(element as HTMLFormElement).getAll(key), name)
  await expect.poll(() => entries()).toEqual(['40', '60'])
  await page.locator('fieldset').evaluate((element) => ((element as HTMLFieldSetElement).disabled = true))
  await expect(page.getByRole('slider').first()).toBeDisabled()
  await expect(page.getByRole('slider').last()).toBeDisabled()
  await expect.poll(() => entries()).toEqual([])
  await page.locator('fieldset').evaluate((element) => ((element as HTMLFieldSetElement).disabled = false))
  // What the browser hands back after a reload is the FormData the element stored.
  await host.evaluate((element) => {
    const state = new FormData()
    state.append('price', '10')
    state.append('price', '20')
    ;(element as HTMLElement & { formStateRestoreCallback(state: FormData): void }).formStateRestoreCallback(state)
  })
  await expect.poll(() => entries()).toEqual(['10', '20'])
  await props(host, { name: 'budget' })
  await expect.poll(() => entries('budget')).toEqual(['10', '20'])
})

test('it keeps its ends and its reset values when it is moved in the page', async ({ page, renderScenario }) => {
  await renderScenario('<form><c2-range-slider name="price" aria-label="Price" value-start="40" value-end="60"></c2-range-slider></form>')
  const host = page.locator('c2-range-slider')
  await page.getByRole('slider').first().press('ArrowRight')
  await host.evaluate((element) => {
    const form = element.parentElement!
    element.remove()
    form.append(element)
  })
  await expect(host).toHaveJSProperty('valueStart', 41)
  await page.getByRole('slider').last().press('ArrowLeft')
  await expect(host).toHaveJSProperty('valueEnd', 59)
  await page.locator('form').evaluate((element) => (element as HTMLFormElement).reset())
  await expect(host).toHaveJSProperty('valueStart', 40)
  await expect(host).toHaveJSProperty('valueEnd', 60)
})

test('hovering one thumb shows only its value', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-range-slider aria-label="Price" value-start="20" value-end="80" show-value style="width: 400px; margin-top: 40px"></c2-range-slider>',
  )
  const bubbles = page.locator('c2-range-slider [part="value"]')
  const box = (await page.locator('c2-range-slider [part~="thumb-start"]').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(bubbles.first()).toHaveCSS('opacity', '1')
  await expect(bubbles.last()).toHaveCSS('opacity', '0')
})

test('it stands upright, with the start at the bottom', async ({ page, renderScenario }) => {
  await renderScenario('<c2-range-slider aria-label="Level" orientation="vertical" value-start="30" value-end="70"></c2-range-slider>')
  const box = (part: string) => page.locator(`c2-range-slider [part~="${part}"]`).boundingBox()
  const [track, start, end, fill] = [(await box('track'))!, (await box('thumb-start'))!, (await box('thumb-end'))!, (await box('fill'))!]
  expect(track.height).toBeGreaterThan(track.width)
  expect(start.y).toBeGreaterThan(end.y)
  // The fill runs between the centres of the thumbs.
  expect(Math.abs(fill.y - (end.y + end.height / 2))).toBeLessThan(1)
  expect(Math.abs(fill.y + fill.height - (start.y + start.height / 2))).toBeLessThan(1)
})
