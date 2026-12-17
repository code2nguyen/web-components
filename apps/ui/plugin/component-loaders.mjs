import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ID = 'virtual:component-loaders'
const RESOLVED = `\0${ID}`
const SOURCE = fileURLToPath(new URL('../src/data/component-modules.ts', import.meta.url))

/** The module specifiers `component-modules.ts` imports for their side effects, relative ones resolved from its folder. */
export function componentModuleSpecifiers(text) {
  return [...text.matchAll(/^import '([^']+)'/gm)].map(([, specifier]) => (specifier.startsWith('.') ? resolve(dirname(SOURCE), specifier) : specifier))
}

/**
 * `virtual:component-loaders` exports `loaders`: one `() => import(…)` per side-effect import of
 * `src/data/component-modules.ts`, so a page can load the previews' modules independently. Importing that file whole is
 * one graph of hundreds of chunks, and a single chunk that fails to fetch (a dropped request on a phone, a deploy that
 * replaced the chunks) rejects all of it: no element on the page upgrades. One loader per import confines a failure to
 * the elements of that import, and lets the page retry it.
 */
export function componentLoaders() {
  return {
    name: 'c2n:component-loaders',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return undefined
      this.addWatchFile(SOURCE)
      const loaders = componentModuleSpecifiers(readFileSync(SOURCE, 'utf8')).map((specifier) => `  () => import(${JSON.stringify(specifier)}),`)
      return `export const loaders = [\n${loaders.join('\n')}\n]\n`
    },
  }
}
