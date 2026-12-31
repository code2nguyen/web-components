import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test, type Page } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

let markup = ''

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
    cacheDir: `${root}node_modules/.vite-hydration-test-pan-zoom`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderPage(): Promise<string> }
    markup = await server.renderPage()
  } finally {
    await vite.close()
  }
})

async function hydrated(page: Page) {
  expect(markup).toContain('shadowrootmode')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/pan-zoom/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)
  return errors
}

test('a server-rendered view draws its minimap and shows the extra controls', async ({ page }) => {
  const errors = await hydrated(page)
  await expect(page.getByRole('link', { name: 'Download' })).toBeVisible()
  // The copy of the drawing, not the plain rectangle.
  await expect(page.locator('c2-pan-zoom [part="minimap"] .art-svg')).toHaveCount(1)
  expect(errors).toEqual([])
})
