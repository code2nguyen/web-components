import { checkOverlayControls } from '../../../../tests/overlay-controls'
import type { Page } from '@playwright/test'
import { test, expect, watch, accessible } from '../../../../tests/component-fixture'

// Actions state their role and name through ElementInternals, which getByRole cannot see, so they are found by value.
const action = (page: Page, value: string) => page.locator(`c2-float-button-action[value="${value}"]`)
const events = async (page: Page) => JSON.parse((await page.locator('c2-speed-dial').getAttribute('data-events')) ?? '[]')
// The detail holds the action element, which does not serialise: record its value and which action it was.
const watchSelect = (page: Page) =>
  page.locator('c2-speed-dial').evaluate((element) => {
    const seen: unknown[] = []
    element.setAttribute('data-events', '[]')
    element.addEventListener('action-select', (event) => {
      const { value, action } = (event as CustomEvent<{ value: string; action: HTMLElement }>).detail
      seen.push({ value, label: action.getAttribute('label') })
      element.setAttribute('data-events', JSON.stringify(seen))
    })
  })
const trigger = (page: Page) => page.locator('c2-speed-dial').locator('button.button')

const dial = (attributes = '') => `<button>Before</button>
<c2-speed-dial label="Create" ${attributes}>
  <c2-float-button-action label="Upload file" value="upload">U</c2-float-button-action>
  <c2-float-button-action label="New note" value="note" disabled>N</c2-float-button-action>
  <c2-float-button-action label="Share link" value="link">L</c2-float-button-action>
</c2-speed-dial>
<button>After</button>`

test('a click opens the dial, a second click closes it, and toggle reports both', async ({ page, renderScenario }) => {
  await renderScenario(dial())
  await watch(page.locator('c2-speed-dial'), 'toggle')
  const button = page.getByRole('button', { name: 'Create' })
  await expect(button).toHaveAttribute('aria-haspopup', 'menu')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(action(page, 'upload')).toBeHidden()

  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
  await expect(action(page, 'upload')).toBeVisible()
  await expect(action(page, 'upload')).toHaveHostAria('role', 'menuitem')
  await expect(action(page, 'upload')).toHaveHostAria('aria-label', 'Upload file')
  await expect(page.getByRole('menu', { name: 'Create' })).toBeVisible()
  // A pointer open leaves focus on the button.
  await expect(button).toBeFocused()
  await accessible(page)

  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(action(page, 'upload')).toBeHidden()
  expect(await events(page)).toEqual([null, null])
})

test('the actions fan out above the button, nearest first, centred on its axis', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  const button = (await trigger(page).boundingBox())!
  const first = (await action(page, 'upload').boundingBox())!
  const last = (await action(page, 'link').boundingBox())!
  expect(first.y + first.height).toBeLessThan(button.y)
  expect(last.y).toBeLessThan(first.y)
  expect(Math.round(first.x + first.width / 2)).toBe(Math.round(button.x + button.width / 2))
})

test('direction="left" lays the actions out in a row to the left', async ({ page, renderScenario }) => {
  await renderScenario(dial('open direction="left"'))
  const button = (await trigger(page).boundingBox())!
  const first = (await action(page, 'upload').boundingBox())!
  const last = (await action(page, 'link').boundingBox())!
  expect(first.x + first.width).toBeLessThan(button.x)
  expect(last.x).toBeLessThan(first.x)
  expect(Math.round(first.y + first.height / 2)).toBe(Math.round(button.y + button.height / 2))
})

test('a horizontal dial shows a label chip only for the focused or hovered action', async ({ page, renderScenario }) => {
  await renderScenario(dial('direction="left"'))
  const chip = (value: string) => action(page, value).locator('.label')
  await page.getByRole('button', { name: 'Create' }).focus()
  await page.keyboard.press('Enter')
  await expect(action(page, 'upload')).toBeFocused()
  await expect(chip('upload')).toHaveCSS('opacity', '1')
  await expect(chip('link')).toHaveCSS('opacity', '0')
  await action(page, 'link').hover()
  await expect(chip('link')).toHaveCSS('opacity', '1')
})

test('a vertical dial shows every label chip, and clicking a chip activates its action', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  await watchSelect(page)
  await expect(action(page, 'link').locator('.label')).toHaveCSS('opacity', '1')
  await action(page, 'link').locator('.label').click()
  expect(await events(page)).toEqual([{ value: 'link', label: 'Share link' }])
})

test('clicking an action fires action-select, closes the dial and keeps focus on the button', async ({ page, renderScenario }) => {
  await renderScenario(dial())
  await watchSelect(page)
  await page.getByRole('button', { name: 'Create' }).click()
  await action(page, 'link').click()
  expect(await events(page)).toEqual([{ value: 'link', label: 'Share link' }])
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
  await expect(page.getByRole('button', { name: 'Create' })).toBeFocused()
})

test('finds actions a framework wraps in a display: contents element', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-speed-dial label="Create" open>
    <span style="display: contents"><c2-float-button-action label="Upload file" value="upload">U</c2-float-button-action></span>
  </c2-speed-dial>`)
  await expect(page.getByRole('button', { name: 'Create' })).toHaveAttribute('aria-expanded', 'true')
  await expect(action(page, 'upload')).toBeVisible()
  await expect(action(page, 'upload')).toHaveCSS('opacity', '1')
})

test('a disabled action never fires', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  await watchSelect(page)
  await action(page, 'note').click({ force: true })
  expect(await events(page)).toEqual([])
  await expect(action(page, 'note')).toHaveHostAria('aria-disabled', 'true')
})

test('preventDefault on action-select keeps the dial open', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  await page.locator('c2-speed-dial').evaluate((element) => element.addEventListener('action-select', (event) => event.preventDefault()))
  await action(page, 'upload').click()
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
})

test('keyboard: Enter opens on the first action, arrows skip disabled ones, Escape returns focus', async ({ page, renderScenario }) => {
  await renderScenario(dial())
  await watchSelect(page)
  await page.getByRole('button', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Create' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(action(page, 'upload')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(action(page, 'link')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(action(page, 'link')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(action(page, 'upload')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('button', { name: 'Create' })).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(action(page, 'upload')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Create' })).toBeFocused()
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')

  await page.keyboard.press('Space')
  await page.keyboard.press('End')
  await expect(action(page, 'link')).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await events(page)).toEqual([{ value: 'link', label: 'Share link' }])
  await expect(page.getByRole('button', { name: 'Create' })).toBeFocused()
})

test('Tab leaves the dial, skipping hidden and visible actions, and closes it', async ({ page, renderScenario }) => {
  await renderScenario(dial())
  await page.getByRole('button', { name: 'Create' }).click()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'After' })).toBeFocused()
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
})

test('a click outside closes the dial', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  await page.mouse.click(5, 5)
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
})

test('trigger="hover" opens while the mouse is over it and closes after it leaves', async ({ page, renderScenario }) => {
  await renderScenario(dial('trigger="hover"'))
  await trigger(page).hover()
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
  // Moving onto an action, across the gap, keeps it open.
  await action(page, 'link').hover()
  await expect(action(page, 'link')).toBeVisible()
  await page.mouse.move(5, 5)
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
})

test('a hover-opened dial stays open when the mouse then clicks the button', async ({ page, renderScenario }) => {
  await renderScenario(dial('trigger="hover"'))
  await trigger(page).hover()
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
  await trigger(page).click()
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
  // A second click closes it as usual.
  await trigger(page).click()
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  // iOS Safari follows a tap with emulated mouse events, reported as pointerType "mouse": the pointer "enters" the
  // tapped element and "leaves" it again. Chromium does not, so the test sends them the way WebKit does.
  const emulatedMouse = (page: Page, type: string) =>
    page.locator('c2-speed-dial').evaluate((element, type) => element.dispatchEvent(new PointerEvent(type, { pointerType: 'mouse' })), type)

  test('a tap opens a trigger="hover" dial and the emulated mouse events that follow do not close it', async ({ page, renderScenario }) => {
    await renderScenario(dial('trigger="hover"'))
    const host = page.locator('c2-speed-dial')
    await trigger(page).tap()
    await emulatedMouse(page, 'pointerenter')
    await expect(host).toHaveAttribute('open', '')
    await emulatedMouse(page, 'pointerleave')
    // Longer than the hover close delay.
    await page.waitForTimeout(400)
    await expect(host).toHaveAttribute('open', '')
    // A second tap closes it.
    await trigger(page).tap()
    await expect(host).not.toHaveAttribute('open')
  })
})

test('an open dial moved in the document still closes on a click outside', async ({ page, renderScenario }) => {
  await renderScenario(`${dial('open')}<section id="elsewhere"></section>`)
  await page.locator('c2-speed-dial').evaluate(async (element) => {
    document.querySelector('#elsewhere')!.append(element)
    await (element as HTMLElement & { updateComplete: Promise<boolean> }).updateComplete
  })
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
  await page.mouse.click(5, 5)
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
})

test('notices actions added inside a wrapper element later', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-speed-dial label="Create"><span id="wrapper" style="display: contents"></span></c2-speed-dial>`)
  await expect(page.getByRole('button', { name: 'Create' })).not.toHaveAttribute('aria-haspopup')
  await page.locator('#wrapper').evaluate((wrapper) => {
    wrapper.innerHTML = '<c2-float-button-action label="Upload file" value="upload">U</c2-float-button-action>'
  })
  await expect(page.getByRole('button', { name: 'Create' })).toHaveAttribute('aria-haspopup', 'menu')
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(action(page, 'upload')).toBeVisible()
})

test("staggers the opening by each action's place in the dial, ignoring icon children", async ({ page, renderScenario }) => {
  await renderScenario(`<c2-speed-dial label="Help" open>
    <span slot="icon">?</span>
    <span slot="open-icon">×</span>
    <c2-float-button-action label="Chat" value="chat">C</c2-float-button-action>
    <c2-float-button-action label="Docs" value="docs">D</c2-float-button-action>
  </c2-speed-dial>`)
  const delay = (value: string) => action(page, value).evaluate((element) => getComputedStyle(element).transitionDelay.split(',')[0].trim())
  expect(await delay('chat')).toBe('0s')
  expect(await delay('docs')).toBe('0.03s')
})

// A curve that covers much of the way in one frame shows an action twice: at full size, then as a small faded copy.
for (const change of ['opening', 'closing']) {
  test(`${change} moves the actions a little on every frame, and fades them in step with their size`, async ({ page, renderScenario }) => {
    await renderScenario(dial(change === 'closing' ? 'open' : ''))
    const frames = await action(page, 'upload').evaluate(async (element) => {
      const host = element.closest('c2-speed-dial') as HTMLElement & { open: boolean; updateComplete: Promise<boolean> }
      host.open = !host.open
      await host.updateComplete
      const animations = element.getAnimations()
      animations.forEach((animation) => animation.pause())
      const read = (time: number) => {
        animations.forEach((animation) => (animation.currentTime = time))
        const style = getComputedStyle(element)
        return { opacity: Number(style.opacity), scale: new DOMMatrix(style.transform).a }
      }
      // 60 frames a second over the default 200ms.
      return Array.from({ length: 12 }, (_, frame) => read((frame * 1000) / 60))
    })
    const steps = frames.slice(1).map((frame, index) => Math.abs(frame.scale - frames[index].scale))
    expect(Math.max(...steps)).toBeGreaterThan(0)
    expect(Math.max(...steps)).toBeLessThan(0.04)
    const smallest = Math.min(...frames.map((frame) => frame.scale))
    for (const { opacity, scale } of frames) expect(Math.abs(opacity - (scale - smallest) / (1 - smallest))).toBeLessThan(0.1)
  })
}

test('the back arrow on the button of an open dial moves to the last action', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  await page.getByRole('button', { name: 'Create' }).focus()
  await page.keyboard.press('ArrowDown')
  await expect(action(page, 'link')).toBeFocused()
})

test('disabled closes the dial and ignores clicks', async ({ page, renderScenario }) => {
  await renderScenario(dial('open disabled'))
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
  await expect(trigger(page)).toBeDisabled()
})

test('the open-icon slot replaces the icon while open', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-speed-dial label="Help">
    <span slot="icon" id="closed-icon">?</span>
    <span slot="open-icon" id="open-icon">×</span>
    <c2-float-button-action label="Chat" value="chat">C</c2-float-button-action>
  </c2-speed-dial>`)
  // The icons fade through their wrappers in the shadow root, so ask whether each one is visible through its ancestors.
  const shown = (id: string) => page.locator(`#${id}`).evaluate((icon) => icon.checkVisibility({ opacityProperty: true }))
  expect(await shown('closed-icon')).toBe(true)
  expect(await shown('open-icon')).toBe(false)
  await page.getByRole('button', { name: 'Help' }).click()
  await expect.poll(() => shown('open-icon')).toBe(true)
  await expect.poll(() => shown('closed-icon')).toBe(false)
})

test('overlay controls emit one toggle per transition', async ({ page, renderScenario }) => {
  await renderScenario('<c2-speed-dial label="Add"><c2-float-button-action label="File"></c2-float-button-action></c2-speed-dial>')
  await checkOverlayControls(page.locator('c2-speed-dial'))
})

test('a dial without actions is a plain button', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-speed-dial label="Create"></c2-speed-dial>`)
  const button = page.getByRole('button', { name: 'Create' })
  await expect(button).not.toHaveAttribute('aria-haspopup')
  await expect(button).not.toHaveAttribute('aria-expanded')
  await button.click()
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
  await accessible(page)
})

test('a dial taken out of the page and put back still opens and closes', async ({ page, renderScenario }) => {
  await renderScenario(dial('open'))
  await page.locator('c2-speed-dial').evaluate((element) => {
    const parent = element.parentElement!
    element.remove()
    parent.append(element)
  })
  await expect(page.locator('c2-speed-dial')).toHaveAttribute('open', '')
  await page.mouse.click(5, 5)
  await expect(page.locator('c2-speed-dial')).not.toHaveAttribute('open')
  await trigger(page).click()
  await expect(action(page, 'upload')).toBeVisible()
})
