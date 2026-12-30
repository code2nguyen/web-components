import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

const ORIGINAL = ['one', 'two', 'three', '', '', 'old', '', '', 'four', 'five', ''].join('\n')
const MODIFIED = ORIGINAL.replace('old', 'new')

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
    cacheDir: `${root}node_modules/.vite-hydration-test-diff-viewer`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderDiff(original: string, modified: string): Promise<string>
    }
    markup = await server.renderDiff(ORIGINAL, MODIFIED)
  } finally {
    await vite.close()
  }
})

test('a server-rendered diff keeps every line when a fold opens', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/diff-viewer/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  const lines = page.locator('c2-diff-viewer tr.line [part="content"]')
  await expect(lines).toHaveText(['', '', 'old', 'new', '', ''])
  await page.getByRole('button', { name: /3 unchanged lines/ }).click()
  await expect(lines).toHaveText(['one', 'two', 'three', '', '', 'old', 'new', '', ''])
  await page.getByRole('button', { name: /2 unchanged lines/ }).click()
  await expect(lines).toHaveText(['one', 'two', 'three', '', '', 'old', 'new', '', '', 'four', 'five'])
  expect(errors).toEqual([])
})
