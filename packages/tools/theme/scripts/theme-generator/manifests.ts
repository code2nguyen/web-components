/**
 * Discovers every `@c2n/*` package that ships a `custom-elements.json` and flattens their CSS custom
 * properties into `CssVar` records parsed with the component variable grammar
 * `--<prefix>[__<part>[__<state>]]--<property>`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { workspacePackages } from '@c2n/config/workspace.js'

export interface CssVar {
  /** Full custom property name. */
  name: string
  /** npm package name, e.g. `@c2n/button`. */
  pkg: string
  /** Component prefix, e.g. `c2-button`. */
  prefix: string
  /** Part segments (`__` separated, states removed), e.g. `['container']`. */
  parts: string[]
  /** State segments, e.g. `['hover']`. */
  states: string[]
  /** Final CSS property name, e.g. `background-color`. */
  property: string
  /** Manifest `type.text`, e.g. `color`. Unreliable; classify by `property` first. */
  type?: string
  /** Default literal from the manifest; `undefined` when the component has no default. */
  default?: string
}

const STATES = new Set([
  'hover',
  'active',
  'focus',
  'selected',
  'disabled',
  'open',
  'error',
  'read-only',
  'unselected',
  'copied',
  'highlighted',
  'over',
  'online',
  'away',
  'busy',
  'offline',
  'expanded',
  'running',
  'checked',
  'invalid',
])

// `@c2n/components` merges the manifests of the packages it bundles, so reading it would map every variable twice.
const EXCLUDED_PACKAGES = new Set(['@c2n/design-board', '@c2n/components'])

const NAME_PATTERN = /^--(c2-[a-z0-9-]+?)(?:__(.+?))?--(-?[a-z-]+)$/

interface ManifestCssProperty {
  name?: string
  type?: { text?: string }
  default?: string
}

interface Manifest {
  modules?: { declarations?: { cssProperties?: ManifestCssProperty[] }[] }[]
}

export interface DiscoveredPackage {
  name: string
  dir: string
  manifestPath: string
}

export function discoverPackages(): DiscoveredPackage[] {
  const result: DiscoveredPackage[] = []
  for (const { name, dir } of workspacePackages()) {
    if (!name.startsWith('@c2n/')) continue
    const pkgJsonPath = join(dir, 'package.json')
    if (!existsSync(pkgJsonPath)) continue
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8')) as { name: string; customElements?: string }
    if (EXCLUDED_PACKAGES.has(pkg.name)) continue
    // Same default as the MCP registry and the contract scripts, so a package that forgot the field is still themed.
    const manifestPath = join(dir, pkg.customElements ?? 'custom-elements.json')
    if (!existsSync(manifestPath)) {
      if (pkg.customElements) console.warn(`[theme-generator] ${pkg.name}: ${pkg.customElements} missing, build the package first`)
      continue
    }
    result.push({ name: pkg.name, dir, manifestPath })
  }
  return result
}

interface DependencyFields {
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
}

/**
 * The `c2-*` tags a built module writes as markup (`<c2-list-item`), each mapped to the package that defines it.
 * Comments are dropped first: the build keeps JSDoc, whose usage examples show tags the module does not render.
 */
export function renderedPackages(source: string, tagOwners: ReadonlyMap<string, string>): Set<string> {
  const result = new Set<string>()
  // Only comments that start a line: a `/*` inside a string (`accept = "image/*"`) must not swallow the markup after it.
  const code = source.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, '').replace(/^[ \t]*\/\/.*$/gm, '')
  for (const [, tag] of code.matchAll(/<(c2-[a-z0-9-]+)[\s>/]/g)) {
    const owner = tagOwners.get(tag)
    if (owner) result.add(owner)
  }
  return result
}

function manifestTags(manifestPath: string): string[] {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { modules?: { declarations?: { tagName?: string }[] }[] }
  return (manifest.modules ?? []).flatMap((module) => (module.declarations ?? []).flatMap(({ tagName }) => (tagName ? [tagName] : [])))
}

function builtSources(dir: string): string[] {
  const dist = join(dir, 'dist')
  if (!existsSync(dist)) return []
  return (readdirSync(dist, { recursive: true }) as string[]).filter((file) => file.endsWith('.js')).map((file) => readFileSync(join(dist, file), 'utf8'))
}

/**
 * Component packages that may render inside each package at runtime: the ones its `package.json` names (in
 * `dependencies`, `peerDependencies` or `optionalDependencies`) plus the ones whose tags its built `dist/` writes as
 * markup, so a per-component theme file still covers a sibling that a package renders without declaring it.
 * `onUndeclared` hears about those, since the package then relies on the application to register the sibling.
 */
export function componentDependencies(
  packages: DiscoveredPackage[],
  onUndeclared: (pkg: string, rendered: string[]) => void = () => {},
): Map<string, string[]> {
  const names = new Set(packages.map((pkg) => pkg.name))
  const tagOwners = new Map(packages.flatMap(({ name, manifestPath }) => manifestTags(manifestPath).map((tag) => [tag, name] as const)))
  const declared = new Map(
    packages.map(({ name, dir }) => {
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as DependencyFields
      const fields = { ...pkg.optionalDependencies, ...pkg.peerDependencies, ...pkg.dependencies }
      return [name, Object.keys(fields).filter((dependency) => names.has(dependency) && dependency !== name)]
    }),
  )
  const reachable = (pkg: string): Set<string> => {
    const seen = new Set<string>()
    const visit = (name: string) => {
      if (seen.has(name)) return
      seen.add(name)
      for (const dependency of declared.get(name) ?? []) visit(dependency)
    }
    visit(pkg)
    return seen
  }
  const result = new Map<string, string[]>()
  for (const { name, dir } of packages) {
    const rendered = new Set<string>()
    for (const source of builtSources(dir)) for (const owner of renderedPackages(source, tagOwners)) if (owner !== name) rendered.add(owner)
    const covered = reachable(name)
    const undeclared = [...rendered].filter((owner) => !covered.has(owner)).sort()
    if (undeclared.length > 0) onUndeclared(name, undeclared)
    result.set(name, [...new Set([...declared.get(name)!, ...undeclared])])
  }
  return result
}

export function parseVarName(name: string): Pick<CssVar, 'prefix' | 'parts' | 'states' | 'property'> | undefined {
  const match = NAME_PATTERN.exec(name)
  if (!match) return undefined
  const [, prefix, blocks = '', property] = match
  const parts: string[] = []
  const states: string[] = []
  for (const block of blocks.split('__').filter(Boolean)) {
    if (STATES.has(block)) states.push(block)
    else parts.push(block)
  }
  return { prefix, parts, states, property }
}

export function readCssVars(packages: DiscoveredPackage[]): { vars: CssVar[]; unparsed: string[] } {
  const vars: CssVar[] = []
  const unparsed: string[] = []
  const seen = new Map<string, CssVar>()
  for (const { name: pkg, manifestPath } of packages) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest
    for (const mod of manifest.modules ?? []) {
      for (const decl of mod.declarations ?? []) {
        for (const prop of decl.cssProperties ?? []) {
          if (!prop.name) continue
          const previous = seen.get(prop.name)
          if (previous) {
            if (previous.default !== prop.default) {
              console.warn(
                `[theme-generator] ${prop.name}: conflicting defaults "${previous.default}" (${previous.pkg}) vs "${prop.default}" (${pkg}); keeping the first`,
              )
            }
            continue
          }
          const parsed = parseVarName(prop.name)
          if (!parsed) {
            unparsed.push(prop.name)
            continue
          }
          const cssVar: CssVar = { name: prop.name, pkg, ...parsed, type: prop.type?.text, default: prop.default?.trim() }
          seen.set(prop.name, cssVar)
          vars.push(cssVar)
        }
      }
    }
  }
  return { vars, unparsed }
}

const DIRECT_FALLBACK = /var\(\s*(--c2-[\w-]+)\s*,\s*var\(\s*(--c2-[\w-]+)/g

/** Every `.js`/`.css` file under `dir`, recursively. */
function builtFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) files.push(...builtFiles(path))
    else if (path.endsWith('.js') || path.endsWith('.css')) files.push(path)
  }
  return files
}

/**
 * Collects the direct fallbacks a component's built stylesheet wires between its own variables: `css.cssVar(a, b)`
 * compiles to `var(--a, var(--b, <default>))`, recorded as `--a → {--b}`. Read from the package's `dist/`, where Vite
 * inlines the compiled SCSS, because the manifest documents each variable on its own and says nothing about the chain.
 */
export function collectFallbackChains(source: string, chains = new Map<string, Set<string>>()): Map<string, Set<string>> {
  for (const [, from, to] of source.matchAll(DIRECT_FALLBACK)) {
    const targets = chains.get(from) ?? new Set<string>()
    targets.add(to)
    chains.set(from, targets)
  }
  return chains
}

export function readFallbackChains(packages: DiscoveredPackage[]): Map<string, Set<string>> {
  const chains = new Map<string, Set<string>>()
  for (const { dir } of packages) for (const file of builtFiles(join(dir, 'dist'))) collectFallbackChains(readFileSync(file, 'utf8'), chains)
  return chains
}
