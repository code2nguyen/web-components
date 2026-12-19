import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

let markup = ''
let rankedMarkup = ''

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
    cacheDir: `${root}node_modules/.vite-hydration-test-command`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderCommand(): Promise<string>
      renderRankedCommand(): Promise<string>
    }
    markup = await server.renderCommand()
    rankedMarkup = await server.renderRankedCommand()
  } finally {
    await vite.close()
  }
})

test('a group server-rendered with no heading shows the heading it is given after hydration', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/command/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  const group = page.locator('c2-command-group')
  await group.evaluate(async (element) => {
    const host = element as HTMLElement & { heading: string; updateComplete: Promise<unknown> }
    host.heading = 'Recent files'
    await host.updateComplete
  })
  await expect(group.locator('.heading')).toHaveText('Recent files')
  expect(errors).toEqual([])
})

test('hydrated named shadow roots retain source order and support fuzzy filtering and navigation', async ({ page }) => {
  expect(rankedMarkup).toContain('shadowrootmode')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/command/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), rankedMarkup)
  const host = page.locator('c2-command')
  const field = page.getByRole('combobox', { name: 'Search commands' })
  await expect(field).toHaveValue('set')
  await expect(page.getByText('Available commands')).toBeVisible()
  await expect(page.getByText('Keyboard hints')).toBeVisible()
  await expect(page.locator('c2-command-item:visible')).toHaveCount(2)
  const values = () => host.evaluate((element) => (element as HTMLElementTagNameMap['c2-command']).visibleItems.map((item) => item.value))
  expect(await values()).toEqual(['reset', 'set'])
  await field.press('ArrowDown')
  await expect.poll(() => host.evaluate((element) => (element as HTMLElementTagNameMap['c2-command']).activeItem?.value)).toBe('set')
  await field.fill('cafe')
  await expect(page.locator('c2-command-item[value="unrelated"]')).toBeVisible()
  expect(await values()).toEqual(['unrelated'])
  expect(errors).toEqual([])
})
