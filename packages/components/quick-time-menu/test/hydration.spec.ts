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
    cacheDir: `${root}node_modules/.vite-hydration-test-quick-time-menu`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderMenus(): Promise<string> }
    markup = await server.renderMenus()
  } finally {
    await vite.close()
  }
})

for (const [name, id] of [
  ['the trigger of the app', 'plain'],
  ['a trigger that Astro has wrapped', 'island'],
])
  test(`on a server-rendered page the menu opens under ${name}, and gives it the focus back`, async ({ page }) => {
    expect(markup).toContain('shadowrootmode')
    const problems: string[] = []
    page.on('console', (message) => {
      // The page has no favicon: a missing resource is not an error of the component.
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
      if (/mismatch/i.test(message.text())) problems.push(message.text())
    })
    page.on('pageerror', (error) => problems.push(error.message))
    await page.goto('/packages/components/quick-time-menu/test/hydration.html')
    await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
    await page.evaluate((html) => window.hydrate(html), markup)

    const host = page.locator(`#${id}`)
    const trigger = host.getByRole('button', { name: 'Last 24 hours' })
    await trigger.click()
    const menu = host.getByRole('menu')
    await expect(menu).toBeVisible()
    const place = async () => {
      const [button, list] = [(await trigger.boundingBox())!, (await host.locator('c2-overlay').boundingBox())!]
      return { left: Math.abs(Math.round(list.x - button.x)), under: list.y - (button.y + button.height) }
    }
    await expect.poll(async () => (await place()).left).toBe(0)
    const { under } = await place()
    expect(under).toBeGreaterThanOrEqual(0)
    expect(under).toBeLessThan(20)
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
    expect(problems).toEqual([])
  })

test('on a server-rendered page the first choice in an inline list is announced to a screen reader', async ({ page }) => {
  await page.goto('/packages/components/quick-time-menu/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)
  const host = page.locator('#inline')
  await expect(host.locator('[aria-live]')).toHaveText('')
  await host.getByRole('menuitemradio').first().click()
  // Lit used to write it into the comment that ends the part.
  await expect(host.locator('[aria-live]')).not.toHaveText('')
})
