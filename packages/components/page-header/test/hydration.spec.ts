import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { test } from '@playwright/test'
import { expect } from '../../../../tests/component-fixture'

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
    cacheDir: `${root}node_modules/.vite-hydration-test-page-header`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderCondensingPageHeader(): Promise<string>
    }
    markup = await server.renderCondensingPageHeader()
  } finally {
    await vite.close()
  }
})

test('hydrates without an error, and condenses as it scrolls', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/page-header/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(`${html}<div style="height: 2400px"></div>`), markup)
  const host = page.locator('c2-condensing-page-header')
  await expect(page.getByRole('heading', { name: 'October supplier run' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Approve batch' })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(host).toHaveState('condensed')
  await expect(host.locator('[part="condensed"]')).toBeInViewport()
  await expect(host.locator('[part="condensed"]')).toContainText('October supplier run')
  expect(errors).toEqual([])
})
