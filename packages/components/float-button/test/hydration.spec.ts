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
    cacheDir: `${root}node_modules/.vite-hydration-test-float-button`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderButtons(): Promise<string> }
    markup = await server.renderButtons()
  } finally {
    await vite.close()
  }
})

test.beforeEach(async ({ page }) => {
  await page.goto('/packages/components/float-button/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
})

test('a server-rendered button and speed dial hydrate, and the dial finds its actions', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  page.on('pageerror', (error) => problems.push(error.message))
  expect(markup).toContain('shadowrootmode')
  await page.evaluate((html) => window.hydrate(html), markup)
  await expect(page.getByRole('button', { name: 'Compose' })).toBeVisible()
  const create = page.getByRole('button', { name: 'Create' })
  await expect(create).toHaveAttribute('aria-haspopup', 'menu')
  await expect(create).toHaveAttribute('aria-expanded', 'false')
  await create.click()
  await expect(create).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('c2-float-button-action[value="note"]')).toBeVisible()
  expect(problems).toEqual([])
})

test('the float button alone loads neither the speed dial nor its actions', async ({ page }) => {
  expect(await page.evaluate(() => window.loadFloatButton())).toEqual(['c2-float-button'])
})
