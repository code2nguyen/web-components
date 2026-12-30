import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test, type Page } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

let markup = ''
let editableMarkup = ''

test.beforeAll(async () => {
  // A cold Vite transforms the components and their Sass before the first render.
  test.setTimeout(120_000)
  const vite = await createServer({
    configFile: `${root}tests/vite.config.ts`,
    // No HMR socket: parallel workers would each try to bind Vite's default port.
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    logLevel: 'error',
    // Node loads the dependencies itself: no browser pre-bundling, and a cache of its own so the test server's
    // pre-bundled dependencies are never touched.
    optimizeDeps: { noDiscovery: true, entries: [] },
    cacheDir: `${root}node_modules/.vite-hydration-test-masonry`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderMasonry(): Promise<string>
      renderEditableMasonry(): Promise<string>
    }
    markup = await server.renderMasonry()
    editableMarkup = await server.renderEditableMasonry()
  } finally {
    await vite.close()
  }
})

/** Hydrates the server's markup and returns the errors the page reports. */
async function hydrate(page: Page, html: string): Promise<string[]> {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/masonry/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((markup) => window.hydrate(markup), html)
  return errors
}

test('a server-rendered masonry hydrates, then places its tiles, without loading the editable one', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  const errors = await hydrate(page, markup)
  await expect(page.locator('c2-masonry').locator('.tile')).toHaveCount(2)
  await expect(page.getByRole('region', { name: 'Beta content' })).toBeVisible()
  expect(await page.evaluate(() => ['c2-masonry', 'c2-editable-masonry'].filter((tag) => customElements.get(tag)))).toEqual(['c2-masonry'])
  expect(requests.filter((url) => /editable-masonry|masonry-edit/.test(url))).toEqual([])
  expect(errors).toEqual([])
})

test('a server-rendered editable masonry hydrates, then draws its controls and moves a tile', async ({ page }) => {
  expect(editableMarkup).not.toContain('move-handle"')
  const errors = await hydrate(page, editableMarkup)
  const handles = page.locator('c2-masonry-item [part="move-handle"]')
  await expect(handles).toHaveCount(2)
  await handles.first().focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect
    .poll(() =>
      page
        .locator('c2-editable-masonry')
        .locator('.tile')
        .evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-item-id'))),
    )
    .toEqual(['b', 'a'])
  expect(errors).toEqual([])
})
