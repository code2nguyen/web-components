import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'parse5'

const packages = fileURLToPath(new URL('../../../packages/', import.meta.url))
const themeDir = resolve(packages, 'tools/theme/dist/components')
const themePrefix = 'virtual:c2n-theme/'
const installId = 'virtual:c2n-theme-install'
const marker = '<meta name="c2n-docs-theme" content="">'

function readThemes() {
  const mappings = new Map()
  const sheets = new Map()
  const dependencies = new Map()
  for (const file of readdirSync(themeDir)) {
    if (!file.endsWith('.css')) continue
    const name = file.slice(0, -4)
    sheets.set(
      name,
      readFileSync(resolve(themeDir, file), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .trim(),
    )
    const manifestPath = resolve(packages, 'components', name, 'custom-elements.json')
    if (!existsSync(manifestPath)) continue // Icon sets have tiny, shared mappings imported by Main.
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const pkg = JSON.parse(readFileSync(resolve(packages, 'components', name, 'package.json'), 'utf8'))
    dependencies.set(
      name,
      Object.keys(pkg.dependencies ?? {})
        .filter((key) => key.startsWith('@c2n/'))
        .map((key) => key.slice(5)),
    )
    for (const module of manifest.modules) {
      for (const declaration of module.declarations ?? []) {
        if (declaration.tagName) mappings.set(declaration.tagName, name)
      }
    }
  }
  return { mappings, sheets, dependencies }
}

/** Each generated CSS mapping follows the registration module that needs it. A virtual JS module installs
 * it synchronously for dynamically loaded previews. Importing CSS directly into every component would make
 * Astro hoist the entire library's styles into every page through the content collections. */
export function componentTheme() {
  const { mappings, sheets } = readThemes()
  return {
    name: 'c2n:component-theme',
    applyToEnvironment: (environment) => environment.name === 'client',
    enforce: 'pre',
    resolveId(id) {
      if (id === installId || id.startsWith(themePrefix)) return `\0${id}`
    },
    load(id) {
      if (id === `\0${installId}`)
        return `
        const installed = new Set([...document.querySelectorAll('[data-component-themes]')].flatMap(element => element.dataset.componentThemes.split(' ')));
        export function install(name, css) {
          if (installed.has(name)) return;
          installed.add(name);
          const style = document.createElement('style');
          style.textContent = css;
          document.head.append(style);
        }
      `
      if (!id.startsWith(`\0${themePrefix}`)) return
      const name = id.slice(themePrefix.length + 1)
      return `import { install } from ${JSON.stringify(installId)};\ninstall(${JSON.stringify(name)}, ${JSON.stringify(sheets.get(name))});`
    },
    transform(code, id) {
      if (!id.includes('/packages/umbrella/dist/') || !id.endsWith('.js')) return
      const themes = new Set()
      // References include companion tags used in the component's shadow DOM as well as definitions.
      for (const [, tag] of code.matchAll(/["'](c2-[\w-]+)["']/g)) {
        const name = mappings.get(tag)
        if (name) themes.add(name)
      }
      if (themes.size) return `${[...themes].map((name) => `import ${JSON.stringify(themePrefix + name)};\n`).join('')}${code}`
    },
  }
}

/** Link the theme for the actual SSR markup before first paint. The package dependency closure covers
 * internal shadow elements, while inactive preview templates intentionally contribute no CSS. */
export function pageThemes() {
  let base
  return {
    name: 'c2n:page-themes',
    hooks: {
      'astro:config:done': ({ config }) => {
        base = config.base.replace(/\/$/, '')
      },
      'astro:build:done': async ({ dir }) => {
        const { mappings, sheets, dependencies } = readThemes()
        const root = fileURLToPath(dir)
        const assets = resolve(root, '_astro')
        await mkdir(assets, { recursive: true })
        const emitted = new Set()
        const files = await readdir(root, { recursive: true, withFileTypes: true })
        for (const file of files) {
          if (!file.isFile() || !file.name.endsWith('.html')) continue
          const path = resolve(file.parentPath, file.name)
          const html = await readFile(path, 'utf8')
          if (!html.includes(marker)) continue
          const names = new Set()
          const include = (name) => {
            if (!sheets.has(name) || names.has(name)) return
            names.add(name)
            dependencies.get(name)?.forEach(include)
          }
          const visit = (node) => {
            if (node.tagName === 'template' && node.attrs.some(({ name }) => name === 'data-preview-deferred')) return
            const name = mappings.get(node.tagName)
            if (name) include(name)
            node.childNodes?.forEach(visit)
            node.content?.childNodes?.forEach(visit)
          }
          visit(parse(html))
          const sorted = [...names].sort()
          const css = sorted.map((name) => sheets.get(name)).join('\n')
          const hash = createHash('sha256').update(css).digest('hex').slice(0, 16)
          const asset = `component-theme.${hash}.css`
          if (!emitted.has(asset)) {
            await writeFile(resolve(assets, asset), css)
            emitted.add(asset)
          }
          await writeFile(path, html.replace(marker, `<link rel="stylesheet" href="${base}/_astro/${asset}" data-component-themes="${sorted.join(' ')}">`))
        }
      },
    },
  }
}
