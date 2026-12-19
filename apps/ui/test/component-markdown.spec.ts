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

test('the component header copies complete Markdown on demand and links to the plain reference', async ({ page, context }) => {
  const markdown = readMarkdown()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('components/table/')
  const button = page.locator('[data-component-markdown]')
  await expect(button).toBeVisible()
  const response = page.waitForResponse((response) => response.url().endsWith('/components/table/llms.txt') && response.ok())
  await button.click()
  await response
  await expect(page.getByRole('status').filter({ hasText: 'Markdown copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(markdown.documents.table)
  expect(markdown.documents.table.length).toBeGreaterThan(16_000)

  for (const [pagePath, documentPath] of [
    ['components/line-chart/api/', '/components/line-chart/llms.txt'],
    ['components/button/gallery/', '/components/button/llms.txt'],
    ['icons/feather-icons/', '/icons/feather-icons/llms.txt'],
  ]) {
    await page.goto(pagePath)
    await expect(page.locator('[data-component-markdown]')).toHaveAttribute('data-component-markdown', '/web-components' + documentPath)
    await expect(page.locator('c2-link-button').filter({ hasText: 'View Markdown' })).toHaveAttribute('href', '/web-components' + documentPath)
  }
})
