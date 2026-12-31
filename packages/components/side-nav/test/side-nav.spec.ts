import { test, expect, watch, wheelOver } from '../../../../tests/component-fixture'

const markup =
  '<c2-side-nav desktop-mode="over"><nav slot="side-nav-content" aria-label="Primary"><button>Drawer action</button></nav><button side-nav-toggle>Open navigation</button><p>Page content</p></c2-side-nav>'

test('consumer-owned drawer and page content remain directly styleable', async ({ page, renderScenario }) => {
  await renderScenario('<c2-side-nav><nav class="slot-probe" slot="side-nav-content">Navigation</nav><main class="slot-probe">Page</main></c2-side-nav>')
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(1, 2, 3)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(2).fill('rgb(1, 2, 3)'))
})
test('toggle opens the overlay, makes content inert, and Escape restores focus', async ({ page, renderScenario, tab }) => {
  await renderScenario(markup)
  const host = page.locator('c2-side-nav')
  await watch(host, 'opened-change')
  await tab()
  await page.getByRole('button', { name: 'Open navigation' }).press('Enter')
  await expect(host).toHaveJSProperty('opened', true)
  await expect(page.getByRole('button', { name: 'Drawer action' })).toBeFocused()
  await expect(page.locator('[part="content"]')).toHaveAttribute('inert', '')
  await page.keyboard.press('Escape')
  await expect(host).toHaveJSProperty('opened', false)
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused()
  await expect(host).toHaveAttribute('data-events', '[{"opened":true},{"opened":false}]')
})
test('a pointer opening focuses the drawer panel, not its first control', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(page.locator('c2-side-nav')).toHaveJSProperty('opened', true)
  await expect(page.locator('[part="drawer"]')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Drawer action' })).toBeFocused()
})
test('responsive mode collapses on phone and restores desktop preference', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await renderScenario('<c2-side-nav opened><nav slot="side-nav-content">Navigation</nav><p>Content</p></c2-side-nav>')
  await expect(page.locator('c2-side-nav')).toHaveJSProperty('opened', true)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('c2-side-nav')).toHaveJSProperty('opened', false)
  await page.setViewportSize({ width: 1400, height: 900 })
  await expect(page.locator('c2-side-nav')).toHaveJSProperty('opened', true)
})

// Inside a dialog the drawer is the innermost layer: Escape closes it, and only it. The enclosing dialog is a layer
// outside the drawer host, so it does not count as a nested layer that owns the key.
test('Escape in a drawer inside an open modal closes the drawer and leaves the modal open', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-modal label="Settings" open>${markup}</c2-modal>`)
  const host = page.locator('c2-side-nav')
  const modal = page.locator('c2-modal')
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(host).toHaveJSProperty('opened', true)
  await page.getByRole('button', { name: 'Drawer action' }).focus()

  await page.keyboard.press('Escape')
  await expect(host).toHaveJSProperty('opened', false)
  await expect(modal).toHaveJSProperty('open', true)
  expect(await modal.evaluate((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true)
})

test('the wheel over it moves the page while it has nothing to scroll', async ({ page, renderScenario }) => {
  await renderScenario('<c2-side-nav opened><nav slot="side-nav-content">Navigation</nav><main>Page</main></c2-side-nav>')
  expect(await wheelOver(page, page.locator('c2-side-nav .panel'))).toBeGreaterThan(0)
})
