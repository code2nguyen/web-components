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
    optimizeDeps: { noDiscovery: true, entries: [] },
    cacheDir: `${root}node_modules/.vite-hydration-test-month-picker`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderCalendars(): Promise<string> }
    markup = await server.renderCalendars()
  } finally {
    await vite.close()
  }
})

test('calendars of a page drawn in January mark one day in June, the visitor’s, and open on it', async ({ page }) => {
  expect(markup).toContain('data-clock="2026-01-20"')
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.clock.install({ time: new Date(2026, 5, 15, 10) })
  await page.goto('/packages/components/month-picker/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  const current = (id: string) => page.locator(`#${id} [aria-current]`)
  await expect(current('month')).toHaveAttribute('data-key', '2026-06')
  await expect(current('strip')).toHaveAttribute('data-date', '2026-06-15')
  await expect(current('days')).toHaveAttribute('data-date', '2026-06-15')
  await expect(page.locator('#days h2')).toHaveText('June 2026')
  await expect(page.locator('#strip .title')).toHaveText('June 2026')
  // A month that was chosen stays in view.
  await expect(page.locator('#chosen h2')).toHaveText('March 2026')
  await expect(current('chosen')).toHaveCount(0)
  expect(problems).toEqual([])
})
