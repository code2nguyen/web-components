import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { ComponentMarkdown } from '../../../packages/tools/mcp/src/registry'
import type { Registry } from '../../../packages/tools/mcp/src/registry-types'

const readRegistry = () => JSON.parse(readFileSync(new URL('../../../packages/tools/mcp/data/registry.json', import.meta.url), 'utf8')) as Registry
const readMarkdown = () =>
  JSON.parse(readFileSync(new URL('../../../packages/tools/mcp/data/component-markdown.json', import.meta.url), 'utf8')) as ComponentMarkdown

test('every component and icon page is linked from llms.txt and serves its exact generated Markdown', async ({ request }) => {
  test.setTimeout(60_000)
  const registry = readRegistry()
  const markdown = readMarkdown()
  const index = await request.get('llms.txt')
  expect(index.ok()).toBe(true)
  const text = await index.text()
  const entries = Object.values(registry.components).filter((entry) => entry.status === 'stable')
  const links = [...text.matchAll(/\[Markdown\]\(([^)]+)\)/g)]
    .map((match) => match[1])
    .filter((url) => url.endsWith('/llms.txt'))
    .sort()
  expect(links).toEqual(entries.map((entry) => entry.markdownUrl).sort())
  for (let offset = 0; offset < entries.length; offset += 20) {
    await Promise.all(
      entries.slice(offset, offset + 20).map(async (entry) => {
        const path = new URL(entry.markdownUrl!).pathname
        const response = await request.get(path)
        expect(response.ok(), path).toBe(true)
        expect(response.headers()['content-type'], path).toContain('text/plain')
        expect(await response.text(), path).toBe(markdown.documents[entry.id])
      }),
    )
  }
})

test('component and icon pages omit Markdown actions', async ({ page }) => {
  for (const path of ['components/table/', 'components/line-chart/api/', 'components/button/gallery/', 'icons/feather-icons/']) {
    await page.goto(path)
    await expect(page.locator('article.docs__content')).toBeVisible()
    await expect(page.getByText(/^(Copy|View) Markdown$/)).toHaveCount(0)
  }
})
