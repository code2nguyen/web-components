import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { expect, test } from '@playwright/test'

const root = fileURLToPath(new URL('../../../..', import.meta.url))

let markup = ''
let stored = ''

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
    cacheDir: `${root}node_modules/.vite-hydration-test-todo-list`,
  })
  try {
    const server = (await vite.ssrLoadModule(fileURLToPath(new URL('./hydration-server.ts', import.meta.url)))) as {
      renderLists(): Promise<string>
      renderStoredLists(): Promise<string>
    }
    markup = await server.renderLists()
    stored = await server.renderStoredLists()
  } finally {
    await vite.close()
  }
})

test('on a server-rendered page a dragged task stays where it is dropped, without an id of its own', async ({ page }) => {
  expect(markup).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/todo-list/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => window.hydrate(html), markup)

  const list = page.locator('c2-todo-list').first()
  const tasks = () => list.evaluate((element) => (element as HTMLElement & { tasks: { id: string; label: string }[] }).tasks)
  // The row of a task carries its id: what the list is told of a drag.
  const rows = await list.locator('[data-reorder-key]').evaluateAll((elements) => elements.map((element) => element.getAttribute('data-reorder-key')))
  expect((await tasks()).map((task) => task.id)).toEqual(rows)
  expect(rows[2]).toBe('eggs')
  // Nor do the lists of a page share an id.
  const ids = await page
    .locator('c2-todo-list')
    .evaluateAll((lists) => lists.flatMap((element) => (element as HTMLElement & { tasks: { id: string }[] }).tasks.map((task) => task.id)))
  expect(new Set(ids).size).toBe(6)

  const at = async (label: string) => (await list.locator('.task', { hasText: label }).boundingBox())!
  const [from, to] = [await at('Bread'), await at('Eggs')]
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + from.width / 2, to.y + to.height, { steps: 12 })
  await page.mouse.up()
  await expect.poll(async () => (await tasks()).map((task) => task.label)).toEqual(['Milk', 'Eggs', 'Bread'])
  expect(problems).toEqual([])
})

test('tasks given before the list is hydrated never share an id with a task the server drew', async ({ page }) => {
  await page.goto('/packages/components/todo-list/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  // The third task the server drew is `eggs`.
  const tasks = JSON.stringify([{ id: 'eggs', label: 'Eggs' }, { label: 'Write' }, { label: 'Call' }]).replaceAll('"', '&quot;')
  await page.evaluate((html) => window.hydrate(html), markup.replace(/tasks="[^"]*"/, `tasks="${tasks}"`))
  const ids = await page
    .locator('c2-todo-list')
    .first()
    .evaluate((element) => (element as HTMLElement & { tasks: { id: string }[] }).tasks.map((task) => task.id))
  expect(ids).toHaveLength(3)
  expect(new Set(ids).size).toBe(3)
})

test('both lists a server rendered hydrate, take what the browser stored, and the custom one opens its panel', async ({ page }) => {
  expect(stored).toContain('shadowrootmode')
  const problems: string[] = []
  page.on('console', (message) => {
    // The page has no favicon: a missing resource is not an error of the component.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) problems.push(message.text())
    if (/mismatch/i.test(message.text())) problems.push(message.text())
  })
  page.on('pageerror', (error) => problems.push(error.message))
  await page.goto('/packages/components/todo-list/test/hydration.html')
  await page.waitForFunction(() => document.documentElement.dataset.modulesReady === 'true')
  await page.evaluate((html) => {
    localStorage.setItem('c2-todo-list:plain', JSON.stringify({ filter: 'done' }))
    // As the list wrote it before it was split: the look first, the filter next to it.
    localStorage.setItem('c2-todo-list:custom', JSON.stringify({ look: { background: 6, progress: 'bar' }, filter: 'active' }))
    return window.hydrate(html)
  }, stored)

  const list = page.locator('c2-todo-list')
  await expect(list.locator('.task .label-text')).toHaveText(['Oat milk'])
  await expect(list.locator('.ring')).toBeVisible()

  const custom = page.locator('c2-custom-todo-list')
  await expect(custom.locator('.task .label-text')).toHaveText(['Bread', 'Eggs'])
  await expect(custom.locator('.container')).toHaveCSS('background-color', 'rgb(26, 26, 31)')
  await expect(custom.locator('c2-progress.bar')).toBeVisible()
  await custom.getByRole('button', { name: 'Customize look' }).click()
  await custom.getByRole('radio', { name: 'Paper' }).click()
  await expect(custom.locator('.container')).toHaveCSS('background-color', 'rgb(251, 248, 241)')
  await custom.getByRole('checkbox', { name: 'Eggs' }).click()
  await expect(custom.locator('.meta')).toHaveText('2 of 3 done')
  expect(problems).toEqual([])
})
