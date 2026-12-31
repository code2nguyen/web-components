import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

let markup = ''
let holdMarkup = ''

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
    cacheDir: `${root}node_modules/.vite-hydration-test-button`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderButton(): Promise<string>
      renderHoldButton(): Promise<string>
    }
    markup = await server.renderButton()
    holdMarkup = await server.renderHoldButton()
  } finally {
    await vite.close()
  }
})

test('a running button is inert until it hydrates, then takes the focus and still ignores clicks', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  // No listener stops a click yet: only the native state does.
  expect(markup).toMatch(/<button[^>]* disabled/)
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/button/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  const button = page.getByRole('button', { name: 'Exporting' })
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).not.toHaveAttribute('disabled')
  await page.locator('c2-button').evaluate((element) => element.addEventListener('click', () => element.setAttribute('data-clicked', '')))
  await button.focus()
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('c2-button')).not.toHaveAttribute('data-clicked')
  expect(problems).toEqual([])
})

test('a hold button is inert until it hydrates: a tap would reach the app without a hold', async ({ page }) => {
  expect(holdMarkup).toContain('shadowrootmode')
  expect(holdMarkup).toMatch(/<button[^>]* disabled/)
  await page.goto('/packages/components/button/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), holdMarkup)
  await expect(page.getByRole('button', { name: 'Hold to send' })).toBeEnabled()
})
