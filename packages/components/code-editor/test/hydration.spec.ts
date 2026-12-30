import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test, type Page } from '@playwright/test'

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
    cacheDir: `${root}node_modules/.vite-hydration-test-code-editor`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as { renderPage(): Promise<string> }
    markup = await server.renderPage()
  } finally {
    await vite.close()
  }
})

async function hydrated(page: Page) {
  expect(markup).toContain('shadowrootmode')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/packages/components/code-editor/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)
  return errors
}

test('a server-rendered editor keeps its own colours, font and spacing once CodeMirror has loaded', async ({ page }) => {
  const errors = await hydrated(page)
  const content = page.locator('c2-code-editor .cm-content')
  await expect(content).toBeVisible()
  await expect(content).toHaveCSS('padding-top', '10px')
  await expect(page.locator('c2-code-editor .cm-line').first()).toHaveCSS('padding-left', '12px')
  await expect(page.locator('c2-code-editor .cm-scroller')).toHaveCSS('font-family', 'Courier')
  await expect(page.locator('c2-code-editor .cm-scroller')).toHaveCSS('line-height', '26px')
  await content.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('deb')
  // Every suggestion reads on the dark page, not only the chosen one.
  const list = page.locator('c2-code-editor .cm-tooltip-autocomplete')
  await expect(list).toBeVisible()
  expect(await list.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain('rgb(24, 24, 27)')
  await expect(list).toHaveCSS('color', 'rgb(244, 244, 245)')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+f')
  // The keyboard's place shows in the panel even when the app marks the editor's own focus some other way.
  await page.locator('c2-code-editor').evaluate((element: HTMLElement) => element.style.setProperty('--c2-code-editor__focus--outline', 'none'))
  await expect(page.locator('c2-code-editor .cm-textfield').first()).toBeFocused()
  await expect(page.locator('c2-code-editor .cm-textfield').first()).toHaveCSS('outline-style', 'solid')
  const panels = page.locator('c2-code-editor .cm-panels')
  expect(await panels.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain('rgb(24, 24, 27)')
  // Never see-through: an editor on a card of the app has no background of its own.
  await page.locator('c2-code-editor').evaluate((element: HTMLElement) => element.style.setProperty('--c2-code-editor--background', 'transparent'))
  await expect(panels).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+Alt+g')
  await expect(page.locator('c2-code-editor .cm-dialog-close')).toHaveCSS('color', 'rgb(244, 244, 245)')
  expect(errors).toEqual([])
})
