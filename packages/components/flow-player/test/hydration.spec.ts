import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test } from '@playwright/test'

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
    cacheDir: `${root}node_modules/.vite-hydration-test-flow-player`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderPlayer(): Promise<string> }
    markup = await server.renderPlayer()
  } finally {
    await vite.close()
  }
})

test('a server-rendered player hydrates, even when the page changes first', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/flow-player/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.changeThenHydrate(html), markup)
  await expect(page.locator('c2-flow-player [part="count"]')).toHaveText('1 / 1')
  await page.locator('c2-flow-player').getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('c2-flow-player').getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  expect(problems).toEqual([])
})
