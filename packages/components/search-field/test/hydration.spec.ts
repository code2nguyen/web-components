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
    cacheDir: `${root}node_modules/.vite-hydration-test-recent-search-field`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderMarkup(): Promise<string> }
    markup = await server.renderMarkup()
  } finally {
    await vite.close()
  }
})

test('a recent search field a server rendered hydrates, then offers the stored history', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/search-field/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate(() => localStorage.setItem('c2n-search-history:hydration', '["label:bug","assignee:me","label:docs"]'))
  await page.evaluate((html) => window.hydrate(html), markup)

  // The server drew the authored seed; the history this browser stored takes its place once hydrated.
  await page.getByRole('combobox', { name: 'Search' }).click()
  await expect(page.getByRole('option')).toHaveText(['label:bug', 'assignee:me', 'label:docs'])
  await page.getByRole('option', { name: 'assignee:me' }).click()
  await expect(page.getByRole('combobox', { name: 'Search' })).toHaveValue('assignee:me')
  expect(problems).toEqual([])
})
