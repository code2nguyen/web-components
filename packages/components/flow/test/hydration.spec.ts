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
    cacheDir: `${root}node_modules/.vite-hydration-test-flow`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderFlow(): Promise<string> }
    markup = await server.renderFlow()
  } finally {
    await vite.close()
  }
})

test('a message sent before the flow is hydrated shows once it is, and the hydration succeeds', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/flow/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.sendThenHydrate(html), markup)
  await expect(page.locator('c2-flow .message-label')).toHaveText('early')
  await expect(page.locator('c2-flow .beam')).toHaveCount(1)
  // The recording was moved to its end before the hydration.
  await expect(page.locator('c2-flow .node[data-node-id="api"]')).toHaveAttribute('aria-label', /succeeded/i)
  // Out of view from the start, its endless animations rest once it is hydrated.
  await expect(page.locator('c2-flow .traffic--head')).toHaveCSS('animation-play-state', 'paused')
  expect(problems).toEqual([])
})
