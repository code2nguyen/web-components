import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

/** One hold button of 400 ms, and the names of its events in the order they come. */
const render = async (page: Page, markup = '<c2-hold-button duration="400">Hold to delete</c2-hold-button>') => {
  await page.locator('main').evaluate(async (main, html) => {
    main.innerHTML = html
    const button = main.querySelector('c2-hold-button') as HTMLElement & { updateComplete: Promise<unknown> }
    const log: string[] = []
    Object.assign(window, { log })
    for (const type of ['hold-start', 'hold-cancel', 'click']) button.addEventListener(type, () => log.push(type))
    await button.updateComplete
  }, markup)
  return page.getByRole('button', { name: 'Hold to delete' })
}
const log = (page: Page) => page.evaluate(() => (window as unknown as { log: string[] }).log)

test('clicks once at the end of a hold of the pointer, and not again when it is let go', async ({ page, scenario }) => {
  await scenario()
  const button = await render(page)
  await button.hover()
  await page.mouse.down()
  expect(await log(page)).toEqual(['hold-start'])
  await expect.poll(() => log(page)).toEqual(['hold-start', 'click'])
  await page.mouse.up()
  await button.hover()
  expect(await log(page)).toEqual(['hold-start', 'click'])
})

test('drains without a click when it is let go too early, or the pointer leaves it', async ({ page, scenario }) => {
  await scenario()
  const button = await render(page, '<c2-hold-button duration="60000">Hold to delete</c2-hold-button>')
  const fill = page.locator('c2-hold-button .fill')
  await button.click()
  expect(await log(page)).toEqual(['hold-start', 'hold-cancel'])

  await button.hover()
  await page.mouse.down()
  await expect(fill).toHaveClass(/held/)
  await page.mouse.move(2, 2)
  await expect(fill).not.toHaveClass(/held/)
  await page.mouse.up()
  expect(await log(page)).toEqual(['hold-start', 'hold-cancel', 'hold-start', 'hold-cancel'])
  await expect.poll(() => fill.evaluate((element) => element.getBoundingClientRect().width)).toBe(0)
})

test('moving from the label to an icon does not end the hold', async ({ page, scenario }) => {
  await scenario()
  await render(page, '<c2-hold-button duration="500"><svg slot="prefix-icon" viewBox="0 0 24 24"></svg>Hold to delete</c2-hold-button>')
  await page.getByText('Hold to delete').hover()
  await page.mouse.down()
  const icon = (await page.locator('c2-hold-button svg').first().boundingBox())!
  await page.mouse.move(icon.x + icon.width / 2, icon.y + icon.height / 2, { steps: 4 })
  await expect.poll(() => log(page)).toEqual(['hold-start', 'click'])
  await page.mouse.up()
})

for (const key of ['Space', 'Enter'])
  test(`holds with ${key}, whose repeats and release do nothing more`, async ({ page, scenario }) => {
    await scenario()
    const button = await render(page)
    await button.focus()
    await page.keyboard.press(key)
    expect(await log(page)).toEqual(['hold-start', 'hold-cancel'])

    await page.keyboard.down(key)
    await page.keyboard.down(key)
    await expect.poll(() => log(page)).toEqual(['hold-start', 'hold-cancel', 'hold-start', 'click'])
    await page.keyboard.down(key)
    await page.keyboard.up(key)
    expect(await log(page)).toHaveLength(4)
    await expect(button).toBeFocused()
  })

test('Escape and losing the focus stop a hold, and Escape goes no further', async ({ page, scenario }) => {
  await scenario()
  const button = await render(page, '<c2-hold-button duration="60000">Hold to delete</c2-hold-button><button>Other</button>')
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    document.addEventListener('keydown', ({ key }) => seen.push(key))
  })
  await button.focus()
  await page.keyboard.down('Space')
  await page.keyboard.press('Escape')
  expect(await log(page)).toEqual(['hold-start', 'hold-cancel'])
  await page.keyboard.up('Space')
  // Without a hold it belongs to the page.
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen.filter((key) => key === 'Escape'))).toHaveLength(1)

  await page.keyboard.down('Space')
  await page.getByRole('button', { name: 'Other' }).focus()
  await page.keyboard.up('Space')
  expect(await log(page)).toEqual(['hold-start', 'hold-cancel', 'hold-start', 'hold-cancel'])
})

test('a press of a screen reader fills the button by itself, and a second one stops it', async ({ page, scenario }) => {
  await scenario()
  const button = await render(page)
  // What an assistive technology does: the button's own activation, with no pointer nor key.
  const press = () =>
    button.evaluate((element: HTMLElement) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true })))
  await press()
  expect(await log(page)).toEqual(['hold-start'])
  await press()
  expect(await log(page)).toEqual(['hold-start', 'hold-cancel'])
  await press()
  await expect.poll(() => log(page)).toEqual(['hold-start', 'hold-cancel', 'hold-start', 'click'])
})

test('click() acts at once', async ({ page, scenario }) => {
  await scenario()
  await render(page)
  await page.locator('c2-hold-button').evaluate((element: HTMLElement) => element.click())
  expect(await log(page)).toEqual(['click'])
})

test('submits its form at the end of the hold only', async ({ page, scenario }) => {
  await scenario()
  const button = await render(page, '<form><c2-hold-button duration="300" type="submit" name="act" value="delete">Hold to delete</c2-hold-button></form>')
  await page.locator('form').evaluate((form: HTMLFormElement) => {
    const sent: string[] = []
    Object.assign(window, { sent })
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      sent.push(String(new FormData(form).get('act')))
    })
  })
  const sent = () => page.evaluate(() => (window as unknown as { sent: string[] }).sent)
  await button.click()
  expect(await sent()).toEqual([])
  await button.click({ delay: 600 })
  expect(await sent()).toEqual(['delete'])
})

test('a button that is disabled, starts running or is removed during the hold does not act', async ({ page, scenario }) => {
  await scenario()
  for (const stop of ['disabled', 'running', 'removed']) {
    const button = await render(page)
    await button.hover()
    await page.mouse.down()
    await page.locator('c2-hold-button').evaluate(async (element, how) => {
      if (how === 'removed') element.remove()
      else element.setAttribute(how, '')
      // Longer than the hold.
      await new Promise((resolve) => setTimeout(resolve, 600))
    }, stop)
    await page.mouse.up()
    expect(await log(page), stop).toEqual(['hold-start', 'hold-cancel'])
  }
})

test('has no accessibility violation, and fills as a line when asked', async ({ page, scenario }) => {
  await scenario()
  await render(page, '<c2-hold-button duration="60000" style="--c2-button__progress--height: 3px">Hold to delete</c2-hold-button>')
  expect(await page.locator('c2-hold-button .fill').evaluate((element) => (element as HTMLElement).offsetHeight)).toBe(3)
  const { violations } = await new AxeBuilder({ page }).include('main').analyze()
  expect(violations).toEqual([])
})

test('Enter in a text field of its form neither presses it nor sends the form', async ({ page, scenario }) => {
  await scenario()
  await page.evaluate(async (url) => void (await import(/* @vite-ignore */ url)), '/packages/components/text-field/src/text-field.ts')
  await render(
    page,
    '<form><c2-text-field name="amount" aria-label="Amount"></c2-text-field><c2-hold-button duration="300" type="submit">Hold to delete</c2-hold-button></form>',
  )
  await page.locator('form').evaluate((form) =>
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      ;(window as unknown as { log: string[] }).log.push('submit')
    }),
  )
  await page.getByRole('textbox', { name: 'Amount' }).press('Enter')
  // The field submits in a task after the key.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(await log(page)).toEqual([])
})

test('a finger that slides off stops the hold, where the page takes the gesture for itself too', async ({ page, scenario, browserName }) => {
  test.skip(browserName !== 'chromium', 'Real touch input goes through DevTools, which only Chromium has')
  await scenario()
  const button = await render(page, '<div style="touch-action: none; padding: 60px"><c2-hold-button duration="600">Hold to delete</c2-hold-button></div>')
  const box = (await button.boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2, y: box.y + y }] })
  await touch('touchStart', 10)
  await expect.poll(() => log(page)).toEqual(['hold-start'])
  for (let y = 20; y <= 90; y += 10) await touch('touchMove', y)
  await expect.poll(() => log(page)).toEqual(['hold-start', 'hold-cancel'])
  await touch('touchEnd')
  expect(await log(page)).toEqual(['hold-start', 'hold-cancel'])
})

// Safari only knows the prefixed property: without it, a long touch selects the label instead of holding the button.
// Only WebKit can fail here: the other engines read `-webkit-user-select` as another name of `user-select`.
test('its label cannot be selected', async ({ page, scenario }) => {
  await scenario()
  const button = await render(page)
  expect(await button.evaluate((element) => getComputedStyle(element).webkitUserSelect)).toBe('none')
})
