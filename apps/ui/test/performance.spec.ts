import { expect, test } from '@playwright/test'

test('the homepage loads below-fold showcase tiles as they approach the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Build UI with your coding agent.' })).toBeVisible()
  const pivot = page.locator('.showcase c2-pivot-table')
  expect(await pivot.evaluate((element) => element.matches(':defined'))).toBe(false)
  const pie = page.locator('.showcase c2-pie-chart')
  await pie.scrollIntoViewIfNeeded()
  await expect.poll(() => pie.evaluate((element) => element.matches(':state(ready)') && !!element.shadowRoot?.querySelector('canvas'))).toBe(true)
  await pivot.scrollIntoViewIfNeeded()
  await expect.poll(() => pivot.evaluate((element) => element.matches(':defined') && !!element.shadowRoot)).toBe(true)
})

test('the component directory loads newly visible preview canvases', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./components/')
  await expect(page.locator('.gallery__canvas.ready').first()).toBeVisible()
  const pivot = page.locator('.gallery__canvas c2-pivot-table').first()
  expect(await pivot.evaluate((element) => element.matches(':defined'))).toBe(false)
  await pivot.scrollIntoViewIfNeeded()
  await expect.poll(() => pivot.evaluate((element) => element.matches(':defined') && !!element.shadowRoot)).toBe(true)
  await expect(
    page
      .locator('.gallery__canvas')
      .filter({ has: page.locator('c2-pivot-table') })
      .first(),
  ).toHaveClass(/ready/)
})

test('docs search loads its index on the first keyboard shortcut and reuses it', async ({ page }) => {
  let requests = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/search-index.json')) requests++
  })
  await page.goto('./components/button/')
  await page.evaluate(async () => {
    await customElements.whenDefined('c2-shortcut')
    await (document.querySelector('c2-shortcut') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete
  })
  const shortcut = await page.evaluate(() => {
    const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform
    return /Mac|iPhone|iPad|iPod/i.test(platform) ? 'Meta+k' : 'Control+k'
  })
  await expect(page.locator('.search-palette')).toHaveCount(0)
  expect(requests).toBe(0)
  await page.keyboard.press(shortcut)
  const input = page.getByRole('combobox', { name: 'Search the documentation' })
  await expect(input).toBeFocused()
  await input.fill('pivot table')
  await expect(page.locator('c2-command-item').filter({ hasText: 'Pivot Table' }).first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(input).toBeHidden()
  await page.keyboard.press(shortcut)
  await expect(input).toBeFocused()
  expect(requests).toBe(1)
})

test('studio requests only its selected component manifest and opens on the first click', async ({ page }) => {
  const manifests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/studio-manifests/')) manifests.push(request.url())
  })
  await page.goto('./components/button/gallery/')
  await expect(page.locator('demo-component-configuration-panel')).toHaveCount(0)
  expect(manifests).toHaveLength(0)
  await page.locator('.mdx-code-block-setting-btn').first().click()
  const panel = page.locator('demo-component-configuration-panel')
  await expect(panel.locator('.inspector')).toBeVisible()
  expect(manifests.map((url) => new URL(url).pathname.split('/').pop())).toEqual(['c2-button.json'])
  await page.locator('.example.is-configuring .example__studio-exit').click()
  await page.locator('.mdx-code-block-setting-btn').nth(1).click()
  await expect(panel.locator('.inspector')).toBeVisible()
  expect(manifests).toHaveLength(1)
})

test('the homepage code editor is activated on demand', async ({ page }) => {
  await page.goto('./')
  const activate = page.getByRole('button', { name: 'Edit example' })
  await expect(activate).toBeVisible()
  await expect(page.locator('.showcase c2-code-editor')).toHaveCount(0)
  await activate.click()
  const editor = page.locator('.showcase c2-code-editor')
  await expect(editor).toBeVisible()
  await expect.poll(() => editor.evaluate((element) => !!element.shadowRoot)).toBe(true)
})
