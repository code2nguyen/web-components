import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

let markup = ''
let broken = ''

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
    cacheDir: `${root}node_modules/.vite-hydration-test-avatar`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderAvatars(): Promise<string>
      renderBroken(): Promise<string>
    }
    markup = await server.renderAvatars()
    broken = await server.renderBroken()
  } finally {
    await vite.close()
  }
})

test.beforeEach(async ({ page }) => {
  await page.goto('/packages/components/avatar/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
})

test('server-rendered avatars hydrate, and the editable ones have their buttons', async ({ page }) => {
  const problems: string[] = []
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
  page.on('pageerror', (error) => problems.push(error.message))
  expect(markup).toContain('shadowrootmode')
  await page.evaluate((html) => window.hydrate(html), markup)
  await expect(page.getByRole('img', { name: 'Grace Hopper' })).toHaveText('G')
  await expect(page.getByRole('button', { name: 'Upload Alan Turing avatar' })).toHaveText('AT')
  await page.getByRole('button', { name: 'Remove Ada Lovelace avatar' }).click()
  await expect(page.getByRole('button', { name: 'Upload Ada Lovelace avatar' })).toHaveText('A')
  expect(problems).toEqual([])
})

test('the avatar alone does not load the editable one', async ({ page }) => {
  expect(await page.evaluate(() => window.loadAvatar())).toEqual(['c2-avatar'])
})

test('a photo that failed before the avatar hydrated gives way to the initials', async ({ page }) => {
  // The picture is on the page, and has failed, before the element is defined.
  await page.evaluate(async (html) => {
    document.querySelector('main')!.setHTMLUnsafe(html)
    const image = document.querySelector('c2-avatar')!.shadowRoot!.querySelector('img')!
    await image.decode().catch(() => undefined)
  }, broken)
  await page.evaluate(() => window.loadAvatar())
  await expect(page.locator('c2-avatar [role="img"]')).toHaveText('G')
  await expect(page.locator('c2-avatar img')).toHaveCount(0)
})
