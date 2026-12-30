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
    cacheDir: `${root}node_modules/.vite-hydration-test-form-builder`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderBuilder(): Promise<string> }
    markup = await server.renderBuilder()
  } finally {
    await vite.close()
  }
})

test('hydrates what the server drew, on a phone too, and finds its fields afterwards', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/form-builder/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  await expect(page.getByRole('button', { name: 'Add a field' })).toBeVisible()
  const seats = page.getByRole('button', { name: 'Seats, Number' })
  await expect(seats).toHaveAccessibleDescription('Only if Plan is Pro')
  // The arrow keys keep the focus on the grip of the field they move.
  await page.getByRole('button', { name: 'Move Seats' }).press('ArrowUp')
  await expect(page.getByRole('button', { name: 'Move Seats' })).toBeFocused()
  await page.getByRole('button', { name: 'Move Seats' }).press('ArrowUp')
  await expect(page.locator('c2-form-builder .fields > .field').first()).toContainText('Seats')
  expect(problems).toEqual([])
})
