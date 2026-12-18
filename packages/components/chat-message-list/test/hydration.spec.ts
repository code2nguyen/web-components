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
    cacheDir: `${root}node_modules/.vite-hydration-test-chat-message-list`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderChatMessageList(): Promise<string> }
    markup = await server.renderChatMessageList()
  } finally {
    await vite.close()
  }
})

test('hydration hides the empty slot when messages are already present', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  await page.goto('/packages/components/chat-message-list/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)
  const log = page.locator('c2-chat-message-list').first()
  const virtual = page.locator('c2-chat-message-list').last()
  await expect(virtual.getByText('Virtual message')).toBeVisible()
  await virtual.evaluate((element) => element.setAttribute('items', '[{"id":1,"text":"Edited message"}]'))
  await expect(virtual.getByText('Edited message')).toBeVisible()
  await expect(log.getByText('First message')).toBeVisible()
  await expect(log.getByText('No messages')).toBeHidden()
  await page.locator('c2-chat-message-list > p').evaluate((row) => row.remove())
  await expect(log.getByText('No messages')).toBeVisible()
})
