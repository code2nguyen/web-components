import { expect, test } from '@playwright/test'

test('lightweight homepage examples become live automatically on desktop', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Build UI with your coding agent.' })).toBeVisible()
  for (const tag of ['c2-steps', 'c2-bar-list', 'c2-distribution-bar', 'c2-meter', 'c2-comparison-bar', 'c2-description-list', 'c2-timeline']) {
    const demo = page.locator(`.showcase ${tag}`)
    await page
      .locator('.showcase__tile')
      .filter({ has: page.locator(tag) })
      .scrollIntoViewIfNeeded()
    await expect.poll(() => demo.evaluate((element) => element.matches(':defined') && !!element.shadowRoot)).toBe(true)
  }
  const chip = page.locator('.showcase__filters c2-chip').filter({ hasText: 'Build' })
  await chip.getByRole('button', { name: 'Build' }).click()
  await expect(chip).toHaveJSProperty('selected', true)
  const navigation = page.locator('.showcase__navigation')
  await expect(navigation.getByRole('link', { name: 'Gallery' })).toHaveAttribute('href', '/web-components/components/button/gallery/')
  await expect
    .poll(() =>
      navigation
        .locator('c2-kbd')
        .first()
        .evaluate((element) => element.matches(':defined') && !!element.shadowRoot),
    )
    .toBe(true)
  const duplicates = await page.locator('.showcase__tile').evaluateAll((tiles) => {
    const seen = new Set<string>()
    const repeated = new Set<string>()
    for (const tile of tiles) {
      const tags = new Set([...tile.querySelectorAll('*')].map((element) => element.localName).filter((tag) => tag.startsWith('c2-')))
      for (const tag of tags) {
        if (seen.has(tag)) repeated.add(tag)
        seen.add(tag)
      }
    }
    return [...repeated]
  })
  expect(duplicates).toEqual([])
  await expect(page.locator('.showcase [data-activate-preview]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit example' })).toHaveCount(0)
  expect(requests.some((url) => /\/_astro\/(?:charts|editor)[_.-]/.test(url))).toBe(false)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c2-bar-list__label--color').trim())).not.toBe('')
})

test('the component directory loads newly visible preview canvases', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./components/')
  await expect(page.locator('.gallery__canvas.ready').first()).toBeVisible()
  const card = page.locator('.gallery__card').filter({ has: page.getByRole('link', { name: /^Pivot table$/i }) })
  const pivot = card.locator('c2-pivot-table')
  await expect(pivot).toHaveCount(0)
  await card.scrollIntoViewIfNeeded()
  await expect.poll(() => pivot.evaluate((element) => element.matches(':defined') && !!element.shadowRoot)).toBe(true)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c2-pivot-table--color').trim())).not.toBe('')
  await expect(
    page
      .locator('.gallery__canvas')
      .filter({ has: page.locator('c2-pivot-table') })
      .first(),
  ).toHaveClass(/ready/)
})

test('one responsive navigation tree preserves its filter when moving into the mobile drawer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./components/button/')
  const nav = page.locator('.sidebar__nav')
  await expect(nav).toHaveCount(1)
  const filter = nav.getByRole('searchbox', { name: 'Filter components' })
  await filter.fill('pivot table')
  await expect(nav.getByRole('link', { name: /^Pivot table$/i })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Browse this section' }).click()
  await expect(page.locator('.docs-shell__drawer .sidebar__nav')).toBeVisible()
  await expect(filter).toHaveValue('pivot table')
  await nav.getByRole('button', { name: 'Close navigation' }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(page.locator('.docs__sidebar .sidebar__nav')).toBeVisible()
  await expect(filter).toHaveValue('pivot table')
})

test('mobile navigation upgrades the tree when the drawer first opens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./components/button/', { waitUntil: 'networkidle' })
  const tree = page.locator('.sidebar__tree')
  expect(await tree.evaluate((element) => element.matches(':defined'))).toBe(false)
  await page.getByRole('button', { name: 'Browse this section' }).click()
  await expect.poll(() => tree.evaluate((element) => element.matches(':defined') && !!element.shadowRoot)).toBe(true)
  await page.getByRole('searchbox', { name: 'Filter components' }).fill('pivot table')
  await expect(page.locator('.sidebar__nav').getByRole('link', { name: /^Pivot table$/i })).toBeVisible()
})

test('hover intent prefetches just the selected documentation view', async ({ page }) => {
  await page.goto('./components/button/')
  const gallery = page.getByRole('link', { name: /Gallery/ }).first()
  const href = await gallery.getAttribute('href')
  const prefetched = page.waitForRequest((request) => new URL(request.url()).pathname === href)
  await gallery.hover()
  await prefetched
  await gallery.click()
  await expect(page).toHaveURL(/\/components\/button\/gallery\/$/)
})

test('the repeated header links retain their light-DOM fallback without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 1440, height: 900 } })
  try {
    const page = await context.newPage()
    await page.goto('./')
    const link = page.locator('.site-header__nav a[slot="fallback"]').filter({ hasText: 'Components' })
    await expect(link).toBeVisible()
    await link.click()
    await expect(page).toHaveURL(/\/components\/$/)
  } finally {
    await context.close()
  }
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

test('the mobile homepage upgrades a below-fold showcase tile when scrolled into view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  const barList = page.locator('.showcase c2-bar-list')
  expect(await barList.evaluate((element) => element.matches(':defined'))).toBe(false)
  const checkbox = page.getByRole('checkbox', { name: 'Send me updates' })
  await expect(checkbox).toBeChecked()
  await checkbox.click()
  await expect(checkbox).not.toBeChecked()
  await page
    .locator('.showcase__tile')
    .filter({ has: page.locator('c2-bar-list') })
    .scrollIntoViewIfNeeded()
  await expect.poll(() => barList.evaluate((element) => element.matches(':defined') && !!element.shadowRoot)).toBe(true)
})
