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
    cacheDir: `${root}node_modules/.vite-hydration-test-audio-player`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderPlayer(): Promise<string>
    }
    markup = await server.renderPlayer()
  } finally {
    await vite.close()
  }
})

test('a player from the server shows the photo and the transcript in its slots', async ({ page }) => {
  await page.goto('/packages/components/audio-player/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  const problems: string[] = []
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  page.on('pageerror', (error) => problems.push(error.message))
  await page.evaluate((html) => window.loadPlayer(html), markup)
  // The slots have told what they hold before the element hydrates, and do not tell again.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  await page.evaluate(() => window.hydratePlayer())
  await expect(page.getByText('AR')).toBeVisible()
  await page.getByRole('button', { name: 'Show transcript' }).click()
  await expect(page.getByText('See you at ten.')).toBeVisible()
  expect(problems).toEqual([])
})
