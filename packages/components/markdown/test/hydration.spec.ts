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
    cacheDir: `${root}node_modules/.vite-hydration-test-markdown`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderMarkdown(): Promise<string> }
    markup = await server.renderMarkdown()
  } finally {
    await vite.close()
  }
})

test('a document and an answer a server rendered hydrate, then the answer goes on', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/markdown/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  await expect(page.locator('c2-markdown strong')).toHaveText('document')
  const answer = page.locator('c2-streaming-markdown')
  await expect(answer.locator('strong')).toHaveText('unfinished ans')
  await expect(answer.locator('.caret')).toHaveCount(1)
  await answer.evaluate((element: HTMLElement & { appendText(chunk: string): void; streaming: boolean }) => {
    element.appendText('wer**.')
    element.streaming = false
  })
  await expect(answer.locator('p')).toHaveText('An unfinished answer.')
  await expect(answer.locator('.caret')).toHaveCount(0)
  expect(problems).toEqual([])
})
