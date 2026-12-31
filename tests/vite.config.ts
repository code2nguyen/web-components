import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))

// Resolve sibling component imports to source so tests never depend on stale dist files.
const components = ['packages/components', 'packages/icons'].flatMap((directory) =>
  readdirSync(resolve(root, directory), { withFileTypes: true })
    // A directory left with only build output after a branch switch has no package.json; it is not a package.
    .filter((entry) => entry.isDirectory() && existsSync(resolve(root, directory, entry.name, 'package.json')))
    .flatMap((entry) => {
      const packageRoot = resolve(root, directory, entry.name)
      const manifest = JSON.parse(readFileSync(resolve(packageRoot, 'package.json'), 'utf8')) as {
        name: string
        exports?: Record<string, string | { default?: string }>
      }
      return Object.entries(manifest.exports ?? {}).flatMap(([subpath, entry]) => {
        const target = typeof entry === 'string' ? entry : entry.default
        if (!target?.startsWith('./dist/') || !target.endsWith('.js')) return []
        if (subpath.includes('*') && target.includes('*')) {
          const find = `${manifest.name}${subpath.slice(1)}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\*', '(.+)')
          const replacement = resolve(packageRoot, target.replace('./dist/', './src/').replace('*', '$1').replace(/\.js$/, '.ts'))
          return [{ find: new RegExp(`^${find}$`), replacement }]
        }
        const source = resolve(packageRoot, target.replace('./dist/', './src/').replace(/\.js$/, '.ts'))
        if (!existsSync(source)) return []
        const name = manifest.name + (subpath === '.' ? '' : subpath.slice(1))
        return [{ find: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), replacement: source }]
      })
    }),
)

export default defineConfig({
  root,
  publicDir: false,
  appType: 'mpa',
  resolve: {
    alias: [...components, { find: /^@c2n\/core\/(.+)\.js$/, replacement: `${resolve(root, 'packages/core/src')}/$1.ts` }],
    dedupe: ['lit', 'lit-html', 'lit-element'],
  },
  optimizeDeps: {
    // `@c2n/data` has no test page: its sources are listed, or the first test that reads an .xlsx file makes Vite find
    // `read-excel-file` and reload every open page, which fails whatever test is running.
    entries: ['packages/components/*/test/*.html', 'packages/icons/*/test/*.html', 'tests/style-contracts/*.html', 'packages/data/src/*.ts'],
    // Same reason: the built umbrella, which `packages/umbrella/test` loads, imports it and no component source does. Its page
    // cannot be an entry, because the whole scan fails when the umbrella is not built.
    include: ['lit/html.js'],
  },
  // What the builds leave (in the apps above all) can use up the file watchers of a machine, as each hydration test starts
  // a server of its own. The built umbrella stays watched: its own suite loads it.
  server: {
    host: '127.0.0.1',
    port: Number(process.env.C2N_TEST_PORT) || 4175,
    strictPort: true,
    watch: { ignored: ['**/apps/**', '**/lab/**', '**/packages/components/*/dist/**', '**/packages/icons/*/dist/**', '**/types/**', '**/.turbo/**'] },
  },
})
