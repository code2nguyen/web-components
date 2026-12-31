import { test, expect, accessible, watch, axInvalid } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'

type Picker = HTMLElement & { value: string[] }

const picker = (page: Page) => page.locator('c2-wheel-picker')
const value = (page: Page) => picker(page).evaluate((element: Picker) => element.value)
const events = async (page: Page) => JSON.parse((await picker(page).getAttribute('data-events'))!)

const HEIGHT = JSON.stringify([
  { label: 'Feet', suffix: 'ft', options: ['4', '5', '6', '7'] },
  { label: 'Inches', suffix: 'in', options: Array.from({ length: 12 }, (_, at) => String(at)) },
])

test('each wheel is a spin button with its value and suffix; a wheel without a value starts on its first row', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-wheel-picker label="Height" columns='${HEIGHT}' value="5"></c2-wheel-picker>`)
  await expect(picker(page)).toHaveHostAria('role', 'group')
  await expect(picker(page)).toHaveHostAria('aria-label', 'Height')
  await expect(page.getByRole('spinbutton', { name: 'Feet' })).toHaveAttribute('aria-valuetext', '5 ft')
  await expect(page.getByRole('spinbutton', { name: 'Inches' })).toHaveAttribute('aria-valuetext', '0 in')
  expect(await value(page)).toEqual(['5', '0'])
  await accessible(page)
})

test('the keys step rows, skip disabled ones, and fire input then change', async ({ page, renderScenario }) => {
  const options = JSON.stringify(['XS', 'S', { value: 'M', disabled: true }, 'L', 'XL', 'XXL', '3XL', '4XL'])
  await renderScenario(`<c2-wheel-picker label="Size" options='${options}' value="S"></c2-wheel-picker>`)
  await watch(picker(page), 'change')
  const wheel = page.getByRole('spinbutton', { name: 'Size' })
  await wheel.focus()
  await page.keyboard.press('ArrowDown')
  expect(await value(page)).toEqual(['L'])
  await page.keyboard.press('ArrowUp')
  expect(await value(page)).toEqual(['S'])
  await page.keyboard.press('PageDown')
  expect(await value(page)).toEqual(['3XL'])
  await page.keyboard.press('End')
  await expect(wheel).toHaveAttribute('aria-valuetext', '4XL')
  await page.keyboard.press('Home')
  expect(await events(page)).toEqual([{ value: ['L'] }, { value: ['S'] }, { value: ['3XL'] }, { value: ['4XL'] }, { value: ['XS'] }])
})

test('a key or a click made while the wheel still turns keeps its row; a wheel moved by hand meanwhile picks where it stops', async ({
  page,
  renderScenario,
}) => {
  await renderScenario(`<c2-wheel-picker label="Letter" options="a;b;c;d;e;f;g;h;i;j" value="c"></c2-wheel-picker>`)
  await watch(picker(page), 'change')
  // The end of the previous turn is reported right after the key or the click, before the wheel has moved for it.
  const track = picker(page).locator('.track')
  await track.evaluate((element: HTMLElement) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }))
    element.dispatchEvent(new Event('scrollend'))
  })
  expect(await value(page)).toEqual(['h'])
  const top = () => track.evaluate((element: HTMLElement) => Math.round(element.scrollTop / element.querySelector<HTMLElement>('.row')!.offsetHeight))
  await expect.poll(top).toBe(7)
  await track.evaluate((element: HTMLElement) => {
    element.querySelectorAll<HTMLElement>('.row')[5].click()
    element.dispatchEvent(new Event('scrollend'))
  })
  expect(await value(page)).toEqual(['f'])
  await expect.poll(top).toBe(5)
  expect(await events(page)).toEqual([{ value: ['h'] }, { value: ['f'] }])

  // Neither a press nor a sideways or zooming wheel moves the wheel by hand.
  await track.evaluate((element: HTMLElement) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    element.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    element.dispatchEvent(new WheelEvent('wheel', { deltaX: 10, bubbles: true }))
    element.dispatchEvent(new WheelEvent('wheel', { deltaY: 10, ctrlKey: true, bubbles: true }))
    element.dispatchEvent(new Event('scrollend'))
  })
  expect(await value(page)).toEqual(['g'])
  await expect.poll(top).toBe(6)

  // The mouse wheel takes over from the key: the row the wheel stops on is picked, not the one the key asked for.
  await track.evaluate((element: HTMLElement) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }))
    element.dispatchEvent(new WheelEvent('wheel', { deltaY: 10, bubbles: true }))
    element.scrollTo({ top: element.querySelector<HTMLElement>('.row')!.offsetHeight * 8, behavior: 'instant' })
  })
  await expect.poll(() => value(page)).toEqual(['i'])
  // So does a finger that was already on the wheel when the key was pressed.
  await track.evaluate((element: HTMLElement) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }))
    element.dispatchEvent(new Event('touchmove', { bubbles: true }))
    element.scrollTo({ top: element.querySelector<HTMLElement>('.row')!.offsetHeight * 3, behavior: 'instant' })
  })
  await expect.poll(() => value(page)).toEqual(['d'])
})

test('a wheel sent on by Space, stopped, or given other options while it turns shows the row of its value', async ({ page, renderScenario }) => {
  const letters = Array.from({ length: 31 }, (_, at) => `n${at}`)
  await renderScenario(`<c2-wheel-picker label="Number" options="${letters.join(';')}"></c2-wheel-picker>`)
  const track = picker(page).locator('.track')
  const shown = () =>
    picker(page).evaluate((element: Picker) => {
      const wheel = element.shadowRoot!.querySelector<HTMLElement>('.track')!
      const rows = wheel.querySelectorAll<HTMLElement>('.row')
      return rows[Math.round(wheel.scrollTop / rows[0].offsetHeight)].textContent!.trim()
    })
  // Space scrolls the wheel natively, from wherever the key left it: here to row 9.
  await track.evaluate((element: HTMLElement) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }))
    element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
    element.scrollTo({ top: element.querySelector<HTMLElement>('.row')!.offsetHeight * 9, behavior: 'instant' })
  })
  await expect.poll(() => value(page)).toEqual(['n9'])
  expect(await shown()).toBe('n9')

  // A script or a screen reader stops the wheel on another row: it turns on to the row of its value.
  await track.evaluate((element: HTMLElement) => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }))
    element.scrollTo({ top: element.querySelector<HTMLElement>('.row')!.offsetHeight * 20, behavior: 'instant' })
  })
  await expect.poll(shown).toBe('n14')
  expect(await value(page)).toEqual(['n14'])

  // The app answers the choice with a shorter list, which does not hold the row the wheel is turning to.
  await picker(page).evaluate((element: Picker & { options: string[] }) => {
    element.addEventListener('change', () => (element.options = ['x', 'y', 'z']), { once: true })
    element.shadowRoot!.querySelector('.track')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }))
  })
  await expect.poll(() => value(page)).toEqual(['x'])
  await expect.poll(shown).toBe('x')
  await track.evaluate((element: HTMLElement) => element.scrollTo({ top: element.querySelector<HTMLElement>('.row')!.offsetHeight * 2, behavior: 'instant' }))
  await expect.poll(() => value(page)).toEqual(['z'])
})

test('a choice the app refuses by restoring the value leaves the wheel on its row', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-wheel-picker label="Letter" options="a;b;c;d;e;f;g;h;i;j" value="c"></c2-wheel-picker>`)
  await watch(picker(page), 'change')
  const top = await picker(page).evaluate(async (element: Picker) => {
    element.addEventListener('change', () => (element.value = ['c']))
    const track = element.shadowRoot!.querySelector<HTMLElement>('.track')!
    track.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }))
    // Long enough for the wheel to have turned, had it not been stopped.
    await new Promise((resolve) => setTimeout(resolve, 800))
    return Math.round(track.scrollTop / track.querySelector<HTMLElement>('.row')!.offsetHeight)
  })
  expect(top).toBe(2)
  expect(await value(page)).toEqual(['c'])
  expect(await events(page)).toEqual([{ value: ['h'] }])
})

test('a wheel that lists a value twice stays on the copy that was clicked', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-wheel-picker label="Letter" options="a;b;a;b;a;b" value="b"></c2-wheel-picker>`)
  const track = picker(page).locator('.track')
  await track
    .locator('.row')
    .nth(4)
    .evaluate((row: HTMLElement) => row.click())
  expect(await value(page)).toEqual(['a'])
  await expect
    .poll(() => track.evaluate((element: HTMLElement) => element.scrollTop / element.querySelector<HTMLElement>('.row')!.offsetHeight))
    .toBeCloseTo(4, 1)
})

test('with reduced motion, a key pressed right after the value is set leaves the wheel free for the next scroll', async ({ page, renderScenario }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(`<c2-wheel-picker label="Letter" options="a;b;c;d;e;f;g;h;i;j"></c2-wheel-picker>`)
  const track = picker(page).locator('.track')
  await picker(page).evaluate(async (element: Picker & { updateComplete: Promise<unknown> }) => {
    element.value = ['c']
    await element.updateComplete
    element.shadowRoot!.querySelector('.track')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }))
    // The end of that turn is reported within a few frames.
    await new Promise((resolve) => setTimeout(resolve, 200))
  })
  expect(await value(page)).toEqual(['d'])
  await track.evaluate((element: HTMLElement) => element.scrollTo({ top: element.querySelector<HTMLElement>('.row')!.offsetHeight * 6 }))
  await expect.poll(() => value(page)).toEqual(['g'])
})

test('scrolling a wheel picks the row it settles on; clicking a row picks it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-wheel-picker columns='${HEIGHT}'></c2-wheel-picker>`)
  await watch(picker(page), 'change')
  const inches = picker(page).locator('.track').nth(1)
  const row = await inches
    .locator('.row')
    .first()
    .evaluate((element: HTMLElement) => element.offsetHeight)
  await inches.evaluate((track: HTMLElement, top) => track.scrollTo({ top, behavior: 'instant' as ScrollBehavior }), row * 7)
  await expect.poll(() => value(page)).toEqual(['4', '7'])
  await picker(page).locator('.track').first().locator('.row', { hasText: '6' }).click()
  await expect.poll(() => value(page)).toEqual(['6', '7'])
  expect((await events(page)).at(-1)).toEqual({ value: ['6', '7'] })
})

test('setting the value turns the wheels without events; the form receives the values; a reset restores them', async ({ page, renderScenario }) => {
  await renderScenario(`<form><c2-wheel-picker name="height" columns='${HEIGHT}' value="5;10"></c2-wheel-picker></form>`)
  await watch(picker(page), 'change')
  const form = page.locator('form')
  expect(await form.evaluate((element: HTMLFormElement) => new FormData(element).get('height'))).toBe('5;10')
  await picker(page).evaluate((element: Picker) => (element.value = ['7', '2']))
  await expect(page.getByRole('spinbutton', { name: 'Feet' })).toHaveAttribute('aria-valuetext', '7 ft')
  await expect
    .poll(() =>
      picker(page)
        .locator('.track')
        .first()
        .evaluate((track: HTMLElement) => Math.round(track.scrollTop / track.querySelector<HTMLElement>('.row')!.offsetHeight)),
    )
    .toBe(3)
  await page.waitForTimeout(300)
  expect(await events(page)).toEqual([])
  await form.evaluate((element: HTMLFormElement) => element.reset())
  expect(await value(page)).toEqual(['5', '10'])
})

test('a disabled picker is out of the tab order; text follows the language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-wheel-picker disabled columns='[{"options":["1","2"]},{"options":["a","b"]}]'></c2-wheel-picker></div>`)
  await expect(page.getByRole('spinbutton', { name: 'Roue 1 sur 2' })).toHaveAttribute('tabindex', '-1')
  await expect(picker(page)).toHaveHostAria('aria-label', 'Choisir une valeur')
})

test('a picker rendered hidden turns to its value once shown; it writes no value attribute; Page Down stops before a disabled end', async ({
  page,
  renderScenario,
}) => {
  const options = JSON.stringify(['a', 'b', 'c', 'd', 'e', 'f', 'g', { value: 'h', disabled: true }])
  await renderScenario(`<div id="box" hidden><c2-wheel-picker label="Letter" value="f" options='${options}'></c2-wheel-picker></div>`)
  await page.locator('#box').evaluate((box: HTMLElement) => (box.hidden = false))
  await expect
    .poll(() =>
      picker(page)
        .locator('.track')
        .evaluate((track: HTMLElement) => Math.round(track.scrollTop / track.querySelector<HTMLElement>('.row')!.offsetHeight)),
    )
    .toBe(5)
  expect(await picker(page).getAttribute('value')).toBe('f')
  await page.getByRole('spinbutton', { name: 'Letter' }).focus()
  await page.keyboard.press('PageDown')
  expect(await value(page)).toEqual(['g'])
})

test('a picker without a value writes none on its host', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-wheel-picker options="S;M;L"></c2-wheel-picker>`)
  expect(await value(page)).toEqual(['S'])
  expect(await picker(page).getAttribute('value')).toBeNull()
})

test('a custom validity message is not announced as invalid before a field shows it', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en"><c2-wheel-picker label="Height" columns='${HEIGHT}'></c2-wheel-picker></form>`)
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void }) => element.setCustomValidity('Too short'))
  expect(await picker(page).evaluate((element: Picker & { checkValidity(): boolean }) => element.checkValidity())).toBe(false)
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false)
  expect(await axInvalid(page, 'group', 'Height')).not.toBe('true')
})

test('a custom validity message is announced once reported', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en"><c2-wheel-picker label="Height" columns='${HEIGHT}'></c2-wheel-picker></form>`)
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void; reportValidity(): boolean }) => {
    element.setCustomValidity('Too short')
    element.reportValidity()
  })
  await expect.poll(() => axInvalid(page, 'group', 'Height')).toBe('true')
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void }) => element.setCustomValidity(''))
  await expect.poll(() => axInvalid(page, 'group', 'Height')).not.toBe('true')
})

test("a page's silent form.checkValidity() leaves a custom validity message unannounced", async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en"><c2-wheel-picker label="Height" columns='${HEIGHT}'></c2-wheel-picker><button>Save</button></form>`)
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void }) => element.setCustomValidity('Too short'))
  await page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
  expect(await axInvalid(page, 'group', 'Height')).not.toBe('true')
})

test('a failed submit announces a custom validity message', async ({ page, renderScenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'reads the accessibility tree over CDP')
  await renderScenario(`<form lang="en"><c2-wheel-picker label="Height" columns='${HEIGHT}'></c2-wheel-picker><button>Save</button></form>`)
  await picker(page).evaluate((element: Picker & { setCustomValidity(message: string): void }) => element.setCustomValidity('Too short'))
  await page.getByRole('button', { name: 'Save' }).click()
  await expect.poll(() => axInvalid(page, 'group', 'Height')).toBe('true')
})

test('reportValidity() right after insertion, before the first render, draws the error before it returns', async ({ page, renderScenario }) => {
  await renderScenario('<form></form>')
  const result = await page.locator('form').evaluate((form: HTMLFormElement) => {
    const element = document.createElement('c2-wheel-picker') as HTMLElement & { setCustomValidity(message: string): void; reportValidity(): boolean }
    element.setCustomValidity('Pick a later time')
    form.append(element)
    const valid = element.reportValidity()
    return { valid, drawn: !!element.shadowRoot?.querySelector('[aria-invalid="true"]') }
  })
  expect(result).toEqual({ valid: false, drawn: true })
})
