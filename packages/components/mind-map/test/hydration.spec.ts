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
    cacheDir: `${root}node_modules/.vite-hydration-test-mind-map`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderMaps(): Promise<string> }
    markup = await server.renderMaps()
  } finally {
    await vite.close()
  }
})

test('a map and an editor a server rendered hydrate, are laid out, and the editor edits', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/mind-map/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  for (const tag of ['c2-mind-map', 'c2-mind-map-editor']) {
    await expect(page.locator(`${tag} [role="treeitem"]`)).toHaveCount(4)
    await expect(page.locator(`${tag} .board`)).not.toHaveClass(/outline/)
    await expect(page.locator(`${tag} path.connector`)).toHaveCount(3)
  }
  const editor = page.locator('c2-mind-map-editor')
  await editor.getByRole('treeitem', { name: 'Bravo' }).dblclick()
  await page.keyboard.type('Beach')
  await page.keyboard.press('Enter')
  await expect(editor.getByRole('treeitem', { name: 'Beach' })).toBeFocused()
  expect(problems).toEqual([])
})
