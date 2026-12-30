import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ID = 'virtual:component-loaders'
const RESOLVED = `\0${ID}`
const SOURCE = fileURLToPath(new URL('../src/data/component-modules.ts', import.meta.url))
const PACKAGES = fileURLToPath(new URL('../../../packages/', import.meta.url))

/** The module specifiers `component-modules.ts` imports for their side effects, relative ones resolved from its folder. */
export function componentModuleSpecifiers(text) {
  return [...text.matchAll(/^import '([^']+)'/gm)].map(([, specifier]) => (specifier.startsWith('.') ? resolve(dirname(SOURCE), specifier) : specifier))
}

const runtimeTags = {
  'chat-message-list': ['c2-chat-message-list'],
  'context-menu': ['c2-context-menu'],
  flow: ['c2-flow'],
  'flow-editor': ['c2-flow-editor'],
  'log-viewer': ['c2-log-viewer'],
  'streaming-markdown': ['c2-streaming-markdown'],
  planner: ['c2-month-planner', 'c2-week-planner', 'c2-scheduler'],
  devtools: ['c2-file-browser', 'c2-terminal'],
  spreadsheet: ['c2-spreadsheet'],
  'streaming-text': ['c2-streaming-text'],
}

/** Map authored preview tags to independently retryable module imports. Component manifests also cover companion
 * elements such as c2-table-column whose own entry might not be exported. */
export function componentLoaders() {
  return {
    name: 'c2n:component-loaders',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load(id) {
      if (id !== RESOLVED) return undefined
      this.addWatchFile(SOURCE)
      const specifiers = componentModuleSpecifiers(readFileSync(SOURCE, 'utf8'))
      const exportsPath = resolve(PACKAGES, 'umbrella/package.json')
      this.addWatchFile(exportsPath)
      const { exports } = JSON.parse(readFileSync(exportsPath, 'utf8'))
      const tags = new Map()
      const add = (tag, specifier) => {
        const entries = tags.get(tag) ?? new Set()
        entries.add(specifier)
        tags.set(tag, entries)
      }
      for (const specifier of specifiers) {
        const component = specifier.match(/^@c2n\/components\/([^/]+)(?:\/([^/]+))?$/)
        if (component && !component[2]) {
          const pkg = component[1]
          const manifestPath = resolve(PACKAGES, `components/${pkg}/custom-elements.json`)
          this.addWatchFile(manifestPath)
          const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
          for (const module of manifest.modules) {
            for (const declaration of module.declarations ?? []) {
              if (!declaration.tagName) continue
              const tag = declaration.tagName
              const subpath = `./${pkg}/${tag.slice(3)}`
              const entry = exports[subpath] ? `@c2n/components/${subpath.slice(2)}` : specifier
              add(tag, pkg === 'google-map' ? resolve(dirname(SOURCE), 'google-maps-config.ts') : entry)
            }
          }
        } else if (component?.[2]) {
          // Some entries are separate examples (and may not have their own manifests).
          const tag = `c2-${component[2]}`
          if (!tags.has(tag)) add(tag, specifier)
        } else if (specifier.includes('-examples')) {
          const name = specifier.split('/').pop().replace('-examples', '')
          for (const tag of runtimeTags[name] ?? []) add(tag, specifier)
        } else {
          const icon = specifier.match(/^@c2n\/(feather-icons|phosphor-icons|symbols|task-icons)\/(?:icons|symbols)\/([^/]+)\.js$/)
          if (icon)
            add(
              `c2-${{ 'feather-icons': 'feather', 'phosphor-icons': 'phosphor', symbols: 'symbol', 'task-icons': 'task-icon' }[icon[1]]}-${icon[2]}`,
              specifier,
            )
          if (specifier === '@fontsource/material-icons') add('c2-mat-icon', specifier)
        }
      }
      const modules = [...new Set([...tags.values()].flatMap((entries) => [...entries]))]
      const functions = modules.map((specifier, index) => `const load${index} = () => import(${JSON.stringify(specifier)})`)
      return `${functions.join('\n')}\nexport const loaders = {\n${[...tags].map(([tag, entries]) => `  ${JSON.stringify(tag)}: [${[...entries].map((entry) => `load${modules.indexOf(entry)}`).join(', ')}]`).join(',\n')}\n}`
    },
  }
}
