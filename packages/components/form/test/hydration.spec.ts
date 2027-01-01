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
    // No HMR socket (parallel workers would each try to bind Vite's default port) and no file watcher on the whole repository.
    server: { middlewareMode: true, hmr: false, ws: false, watch: { ignored: ['**'] } },
    appType: 'custom',
    logLevel: 'error',
    // Node loads the dependencies itself: no browser pre-bundling, and a cache of its own so the test server's
    // pre-bundled dependencies are never touched.
    optimizeDeps: { noDiscovery: true, entries: [] },
    cacheDir: `${root}node_modules/.vite-hydration-test-form`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderForm(): Promise<string> }
    markup = await server.renderForm()
  } finally {
    await vite.close()
  }
})

test('a hydrated form intercepts submission even when its slot was assigned before upgrade', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  await page.goto('/packages/components/form/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)
  // The field only sees the form's necessity default on the client, after the initial render.
  await expect(page.locator('c2-form-field').getByText('Optional')).toBeVisible()
  const result = await page.locator('c2-form').evaluate((host) => {
    const form = host.querySelector('form')!
    let email = ''
    host.addEventListener('valid-submit', (event) => (email = (event as CustomEvent).detail.values.email))
    const prevented = !form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
    return { prevented, email }
  })
  expect(result).toEqual({ prevented: true, email: 'sam@example.com' })
})

test('an errors attribute shows only the message that no field can have while fields load after the form', async ({ page }) => {
  await page.goto('/packages/components/form/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  const errors = JSON.stringify({ email: 'Already registered.', plan: 'No seats left.' }).replaceAll('"', '&quot;')
  await page.evaluate(
    (html) => window.hydrate(html),
    markup.replace('<c2-form ', `<c2-form errors="${errors}" `).replace('<c2-form>', `<c2-form errors="${errors}">`),
  )
  await expect(page.locator('c2-form [part="summary-link"]')).toHaveText(['No seats left.'])
  // The field that came after the form shows its own.
  await expect(page.locator('c2-form-field').getByText('Already registered.').first()).toBeVisible()
})

test('an errors attribute of a page still being parsed is not taken for a message for no field', async ({ page }) => {
  await page.goto('/packages/components/form/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate(
    async (html) => {
      let state: DocumentReadyState = 'loading'
      Object.defineProperty(document, 'readyState', { configurable: true, get: () => state })
      await window.hydrate(html)
      await new Promise((resolve) => setTimeout(resolve, 50))
      document.documentElement.dataset.early = String(!!document.querySelector('c2-form')!.shadowRoot!.querySelector('.summary'))
      state = 'interactive'
      document.dispatchEvent(new Event('DOMContentLoaded'))
    },
    markup.replace(/<c2-form(?=[ >])/, `<c2-form errors="{&quot;plan&quot;:&quot;No seats left.&quot;}"`),
  )
  await expect(page.locator('c2-form [part="summary-link"]')).toHaveText(['No seats left.'])
  await expect(page.locator('html')).toHaveAttribute('data-early', 'false')
})
