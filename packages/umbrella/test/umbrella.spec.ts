import { readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { createRequire } from 'node:module'
import { test, expect } from '../../../tests/component-fixture'

const require = createRequire(import.meta.url)
const manifest = JSON.parse(readFileSync(require.resolve('@c2n/components/custom-elements.json'), 'utf8')) as {
  modules?: { declarations?: { tagName?: string; importPath?: string }[] }[]
}

// Every tag the merged manifest documents. The expectation comes from the manifests of the bundled packages rather
// than from the generated barrel, so a package the barrel forgets to import fails here.
const tags = (manifest.modules ?? []).flatMap((module) => (module.declarations ?? []).flatMap((declaration) => declaration.tagName ?? []))

test('each tag names a published registration entry, including split companions', () => {
  const imports = new Map<string, string | undefined>()
  for (const module of manifest.modules ?? []) {
    for (const { tagName, importPath } of module.declarations ?? []) {
      if (!tagName) continue
      expect(importPath, tagName).toMatch(/^@c2n\/components\//)
      expect(() => require.resolve(importPath!), tagName).not.toThrow()
      imports.set(tagName, importPath)
    }
  }
  expect(imports.get('c2-select')).toBe('@c2n/components/select')
  // A package's main module named after the package keeps the package entry.
  expect(imports.get('c2-json-form')).toBe('@c2n/components/json-form')
  expect(imports.get('c2-radio')).toBe('@c2n/components/radio')
  expect(imports.get('c2-image-uploader')).toBe('@c2n/components/upload/image-uploader')
  expect(imports.get('c2-aging-table')).toBe('@c2n/components/pivot-table/aging-table')
  expect(imports.get('c2-shortcut-sheet')).toBe('@c2n/components/shortcut/shortcut-sheet')
})

// Each entry an importPath names, loaded alone in a fresh page, registers every tag that names it: an entry that only
// declares a class its parent barrel registers would leave the element inert in an app that follows the manifest.
const tagsByEntry = new Map<string, string[]>()
for (const declaration of manifest.modules?.flatMap((module) => module.declarations ?? []) ?? []) {
  if (!declaration.tagName || !declaration.importPath) continue
  tagsByEntry.set(declaration.importPath, [...(tagsByEntry.get(declaration.importPath) ?? []), declaration.tagName])
}

test('the manifest entry alone registers each tag that names it', async ({ page }) => {
  test.setTimeout(240_000)
  expect(tagsByEntry.size).toBeGreaterThan(50)
  const unregistered: string[] = []
  for (const [importPath, entryTags] of tagsByEntry) {
    await page.goto('/tests/health.html')
    const entry = relative(process.cwd(), require.resolve(importPath)).replaceAll('\\', '/')
    const missing = await page.evaluate(
      async ({ entry, entryTags }) => {
        await import(`/${entry}`)
        return entryTags.filter((tag) => !customElements.get(tag))
      },
      { entry, entryTags },
    )
    unregistered.push(...missing.map((tag) => `${tag} (${importPath})`))
  }
  expect(unregistered).toEqual([])
})

test('the barrel registers every element of every package it bundles', async ({ page, renderScenario }) => {
  expect(tags.length).toBeGreaterThan(50)
  await renderScenario('')
  const missing = await page.evaluate((names) => names.filter((name) => !customElements.get(name)), tags)
  expect(missing).toEqual([])
})

test('elements loaded through the barrel upgrade and render', async ({ page, renderScenario }) => {
  await renderScenario(`
    <c2-button>Save</c2-button>
    <c2-checkbox aria-label="Accept"></c2-checkbox>
    <c2-select aria-label="Region">
      <c2-list-item value="eu">Europe</c2-list-item>
    </c2-select>
  `)
  await expect(page.getByRole('button', { name: 'Save' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Accept' })).toBeVisible()
  expect(await page.evaluate(() => [...document.querySelectorAll('main > *')].every((element) => element.shadowRoot !== null))).toBe(true)
})
