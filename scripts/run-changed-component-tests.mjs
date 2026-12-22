import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDirectory = dirname(fileURLToPath(import.meta.url))
const repositoryRoot = resolve(scriptDirectory, '..')
const packageRoots = ['packages/components']
const componentPackagePattern = /^(packages\/components)\/([^/]+)(?:\/|$)/
const explicitTestPattern = /^(?:(packages\/components)\/[^/]+|packages\/umbrella|packages\/data)\/test(?:\/|$)/
// `@c2n/components` loads every component at once, so a change to any of them (a tag defined twice, a module that
// throws while it is evaluated) can break its barrel without breaking the component's own suite.
const umbrellaTestDirectory = 'packages/umbrella/test'
// `@c2n/data` is no component: its suite runs when it changes, or when a core module it loads does.
const dataPackage = 'packages/data'
const dataTestDirectory = `${dataPackage}/test`
const umbrellaImpactPattern = /^(?:packages\/components|packages\/umbrella)\//

// Inputs every suite reads (the test harness, the Playwright and Vite setup, the Sass and TypeScript toolchain):
// a change to one of them runs everything.
const globalImpactPatterns = [
  /^tests\//,
  /^playwright\.config\.ts$/,
  /^\.oxlintrc\.json$/,
  /^tsconfig(?:\.[^/]+)?\.json$/,
  /^\.github\/workflows\/component-tests\.yml$/,
  /^scripts\/run-changed-component-tests\.mjs$/,
  // Install settings (which install scripts run, pre/post scripts) that can change node_modules without the lockfile.
  /^pnpm-workspace\.yaml$/,
  /^packages\/tools\/(?:config|sass)\//,
]
// The root manifest and the lockfile only reach the suites through the installed dependencies; `rootManifestImpact`
// tells a dependency change from the bookkeeping a new component adds (new lockfile entries, a new core export).
const rootManifestPattern = /^(?:package\.json|pnpm-lock\.yaml|packages\/core\/package\.json)$/
const corePattern = /^packages\/core\//
const coreSourcePattern = /^packages\/core\/src\/(.+)\.ts$/
const iconPackagePattern = /^packages\/icons\/([^/]+)(?:\/|$)/
const scannedExtensions = /\.(?:ts|tsx|js|mjs|html|scss|css)$/
const skippedDirectories = new Set(['node_modules', 'dist', 'types', '.turbo'])
const specifierPattern = /@c2n\/([a-z0-9-]+)((?:\/[\w.-]+)*)/g
const relativeImportPattern = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g

function normalizePath(path) {
  const normalized = path.replaceAll('\\', '/')
  return normalized.startsWith('/') ? relative(repositoryRoot, normalized).replaceAll('\\', '/') : normalized.replace(/^\.\//, '')
}

export function findComponentTestDirectories(root = repositoryRoot) {
  return packageRoots
    .flatMap((packageRoot) => {
      const absoluteRoot = resolve(root, packageRoot)
      if (!existsSync(absoluteRoot)) return []
      return readdirSync(absoluteRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && existsSync(resolve(absoluteRoot, entry.name, 'test')))
        .map((entry) => `${packageRoot}/${entry.name}/test`)
    })
    .concat([umbrellaTestDirectory, dataTestDirectory].filter((directory) => existsSync(resolve(root, directory))))
    .sort()
}

function walk(directory, visit) {
  if (!existsSync(directory)) return
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skippedDirectories.has(entry.name)) walk(join(directory, entry.name), visit)
    } else if (scannedExtensions.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      visit(join(directory, entry.name))
    }
  }
}

function packageName(directory) {
  try {
    return JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).name
  } catch {
    return undefined
  }
}

/**
 * What each package imports, for selecting the suites a change reaches:
 * - `packages`: every component, open and icon package with its npm name and the `@c2n/*` specifiers its sources,
 *   tests and harness use (generated `.d.ts` files left out), and `@c2n/data`;
 * - `iconPackages`: icon directory → npm name;
 * - `coreImports`: each `packages/core/src` file → the core files it imports.
 */
export function buildImportGraph(root = repositoryRoot) {
  const packages = []
  const iconPackages = {}
  for (const packageRoot of [...packageRoots, 'packages/icons']) {
    const absoluteRoot = resolve(root, packageRoot)
    if (!existsSync(absoluteRoot)) continue
    for (const entry of readdirSync(absoluteRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const directory = join(absoluteRoot, entry.name)
      const specifiers = new Set()
      walk(directory, (file) => {
        for (const match of readFileSync(file, 'utf8').matchAll(specifierPattern)) specifiers.add(`@c2n/${match[1]}${match[2]}`)
      })
      const name = packageName(directory)
      packages.push({ directory: `${packageRoot}/${entry.name}`, name, specifiers: [...specifiers] })
      if (packageRoot === 'packages/icons') iconPackages[entry.name] = name
    }
  }
  const dataDirectory = resolve(root, dataPackage)
  if (existsSync(dataDirectory)) {
    const specifiers = new Set()
    walk(dataDirectory, (file) => {
      for (const match of readFileSync(file, 'utf8').matchAll(specifierPattern)) specifiers.add(`@c2n/${match[1]}${match[2]}`)
    })
    packages.push({ directory: dataPackage, name: packageName(dataDirectory), specifiers: [...specifiers] })
  }
  const coreImports = {}
  const coreRoot = resolve(root, 'packages/core/src')
  walk(coreRoot, (file) => {
    const from = relative(coreRoot, file).replaceAll('\\', '/')
    const imports = []
    for (const match of readFileSync(file, 'utf8').matchAll(relativeImportPattern)) {
      imports.push(
        join(dirname(from), match[1])
          .replaceAll('\\', '/')
          .replace(/\.(?:js|ts)$/, ''),
      )
    }
    coreImports[from.replace(/\.ts$/, '')] = imports
  })
  return { packages, iconPackages, coreImports }
}

/** The core modules (`dom-helper`, `contexts/field`) a change to `module` reaches through core's own imports. */
function coreDependents(module, coreImports) {
  const reached = new Set([module])
  let grew = true
  while (grew) {
    grew = false
    for (const [file, imports] of Object.entries(coreImports)) {
      if (!reached.has(file) && imports.some((imported) => reached.has(imported))) {
        reached.add(file)
        grew = true
      }
    }
  }
  return reached
}

/**
 * The parts of a `pnpm-lock.yaml` that `rootManifestImpact` compares, read line by line so the script needs no YAML
 * dependency (CI plans the suites before installing anything): every top-level section as raw text, and every entry of
 * `packages` and `snapshots` (two-space indented keys) as raw text under `<section>:<key>`, and the version each importer
 * (workspace package) resolves each of its dependencies to, under `<importer>:<dependencies|devDependencies|…>:<name>`.
 */
export function parseLockfile(text) {
  if (!/^lockfileVersion:/m.test(text)) throw new Error('not a pnpm lockfile')
  const sections = new Map()
  const entries = new Map()
  const resolved = new Map()
  let section
  let entry
  let importer
  for (const line of text.split('\n')) {
    const top = /^([A-Za-z]\w*):/.exec(line)
    if (top) {
      section = top[1]
      entry = undefined
      sections.set(section, line)
      continue
    }
    if (section === undefined) continue
    sections.set(section, `${sections.get(section)}\n${line}`)
    if (section === 'importers') {
      // `  <importer>:` / `    dependencies:` / `      <name>:` / `        version: <resolved>`.
      const importerKey = /^ {2}(\S.*?):$/.exec(line)
      const typeKey = /^ {4}(\w+):$/.exec(line)
      const dependencyKey = /^ {6}(\S.*?):$/.exec(line)
      const version = /^ {8}version: (.+)$/.exec(line)
      if (importerKey) importer = { name: importerKey[1] }
      else if (typeKey && importer) importer.type = typeKey[1]
      else if (dependencyKey && importer) importer.dependency = dependencyKey[1]
      else if (version && importer?.dependency) resolved.set(`${importer.name}:${importer.type}:${importer.dependency}`, version[1])
      continue
    }
    if (section !== 'packages' && section !== 'snapshots') continue
    // `  name@1.0.0:` opens an entry with an indented body; `  name@1.0.0: {}` is a whole one with none.
    const key = /^ {2}(\S.*?):( \{\})?$/.exec(line)
    if (key) {
      entry = `${section}:${key[1]}`
      entries.set(entry, key[2] ?? '')
    } else if (entry !== undefined) entries.set(entry, `${entries.get(entry)}\n${line}`)
  }
  for (const [key, value] of sections) sections.set(key, value.trimEnd())
  for (const [key, value] of entries) entries.set(key, value.trimEnd())
  return { sections, entries, resolved }
}

/**
 * Whether a change to the root `package.json`, `pnpm-lock.yaml` or core's `package.json` can reach the suites.
 * The root manifest always counts (a new component no longer touches it); the lockfile counts when an installed package
 * (an entry of its `packages` or `snapshots`) changed or went away, or a dependency a workspace package already had now
 * resolves to another version or is gone (an upgrade can add the new version beside the old one). A new component only
 * adds packages, importers and dependencies, which leaves the others alone; core's manifest counts unless it only
 * gained exports.
 */
export function rootManifestImpact(file, before, after) {
  if (before === undefined || after === undefined) return true
  let old, current
  try {
    const parse = file.endsWith('.yaml') ? parseLockfile : JSON.parse
    old = parse(before)
    current = parse(after)
  } catch {
    return true
  }
  if (!old || !current) return true
  if (file === 'package.json') return JSON.stringify(old) !== JSON.stringify(current)
  if (file === 'packages/core/package.json') {
    // A new module adds an export; the suites only see changed or removed ones.
    const exports = current.exports ?? {}
    const changed = Object.entries(old.exports ?? {}).some(([key, value]) => JSON.stringify(exports[key]) !== JSON.stringify(value))
    delete old.exports
    delete current.exports
    return changed || JSON.stringify(old) !== JSON.stringify(current)
  }
  for (const key of ['lockfileVersion', 'settings', 'overrides']) if (old.sections.get(key) !== current.sections.get(key)) return true
  if ([...old.resolved].some(([key, version]) => current.resolved.get(key) !== version)) return true
  return [...old.entries].some(([key, entry]) => current.entries.get(key) !== entry)
}

export function hasGlobalTestImpact(changedFiles, options = {}) {
  return changedFiles.some((file) => {
    const path = normalizePath(file)
    if (globalImpactPatterns.some((pattern) => pattern.test(path))) return true
    if (rootManifestPattern.test(path)) return options.manifestImpact?.[path] ?? true
    // Without an import graph, core and the icon sets are assumed to reach every suite.
    if (!options.graph && (corePattern.test(path) || iconPackagePattern.test(path))) return true
    // Core's own metadata and build config, rather than one of its modules.
    return options.graph !== undefined && corePattern.test(path) && !coreSourcePattern.test(path)
  })
}

/**
 * The suites a change reaches. A component change runs that component's suite and the `@c2n/components` suite (not
 * the components built on it, which would turn a Button change into some forty suites). With `options.graph`, a core
 * module or an icon set runs every package that loads it, directly or through another package (the test server
 * resolves sibling packages to source); a core module also counts for the core modules that import it. Without a
 * graph, either runs everything.
 */
export function selectComponentTestDirectories(changedFiles, availableDirectories = findComponentTestDirectories(), options = {}) {
  if (hasGlobalTestImpact(changedFiles, options)) return [...availableDirectories]

  const available = new Set(availableDirectories)
  const graph = options.graph
  const reached = new Set()
  const changedIcons = new Set()
  const coreModules = new Set()
  const selected = new Set()
  for (const changedFile of changedFiles) {
    const path = normalizePath(changedFile)
    if (umbrellaImpactPattern.test(path) && available.has(umbrellaTestDirectory)) selected.add(umbrellaTestDirectory)
    if (path.startsWith(`${dataPackage}/`) && available.has(dataTestDirectory)) selected.add(dataTestDirectory)
    const component = path.match(componentPackagePattern)
    if (component) {
      reached.add(`${component[1]}/${component[2]}`)
      continue
    }
    const icon = path.match(iconPackagePattern)
    if (icon && graph?.iconPackages[icon[1]]) {
      changedIcons.add(graph.iconPackages[icon[1]])
      continue
    }
    const core = path.match(coreSourcePattern)
    if (core && graph && !/\.test$/.test(core[1])) for (const module of coreDependents(core[1], graph.coreImports)) coreModules.add(module)
  }

  if (graph && (changedIcons.size || coreModules.size)) {
    const loads = (entry, names) =>
      entry.specifiers.some((specifier) => {
        const core = specifier.match(/^@c2n\/core\/(.+?)(?:\.js)?$/)
        if (core) return coreModules.has(core[1])
        const name = specifier.match(/^@c2n\/[a-z0-9-]+/)[0]
        return names.has(name)
      })
    // Packages that load a changed module, then the packages that load those, until nothing new is reached.
    const names = new Set(changedIcons)
    let grew = true
    while (grew) {
      grew = false
      for (const entry of graph.packages) {
        if (!entry.name || names.has(entry.name) || !loads(entry, names)) continue
        names.add(entry.name)
        reached.add(entry.directory)
        grew = true
      }
    }
  }

  for (const directory of reached) {
    if (available.has(`${directory}/test`)) selected.add(`${directory}/test`)
  }
  if (reached.size && available.has(umbrellaTestDirectory)) selected.add(umbrellaTestDirectory)
  return [...selected].sort()
}

function gitFiles(args) {
  const output = execFileSync('git', args, { cwd: repositoryRoot, encoding: 'utf8' })
  return output.split('\0').filter(Boolean)
}

function gitText(args) {
  return execFileSync('git', args, { cwd: repositoryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
}

function localDefaultBase() {
  try {
    const branch = gitText(['symbolic-ref', '--short', 'HEAD'])
    const defaultBranch = gitText(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
    return defaultBranch === `origin/${branch}` ? '' : defaultBranch
  } catch {
    return ''
  }
}

function changedFiles(base) {
  const files = new Set()
  if (base) {
    for (const file of gitFiles(['diff', '--name-only', '--no-renames', '-z', '--diff-filter=ACMRD', `${base}...HEAD`])) files.add(file)
  }
  for (const file of gitFiles(['diff', '--name-only', '--no-renames', '-z', '--diff-filter=ACMRD', 'HEAD'])) files.add(file)
  for (const file of gitFiles(['ls-files', '--others', '--exclude-standard', '-z'])) files.add(file)
  return [...files]
}

/** The file at `ref`, or undefined where it does not exist. */
function gitShow(ref, file) {
  try {
    return execFileSync('git', ['show', `${ref}:${file}`], { cwd: repositoryRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 << 20 })
  } catch {
    return undefined
  }
}

/** For each changed root manifest, whether the change can reach the suites (compared with the merge base). */
function manifestImpacts(base, files) {
  const impacts = {}
  const changed = files.map(normalizePath).filter((file) => rootManifestPattern.test(file))
  if (!changed.length) return impacts
  let mergeBase
  try {
    mergeBase = base ? gitText(['merge-base', base, 'HEAD']) : 'HEAD'
  } catch {
    return impacts
  }
  for (const file of changed) {
    const current = existsSync(resolve(repositoryRoot, file)) ? readFileSync(resolve(repositoryRoot, file), 'utf8') : undefined
    impacts[file] = rootManifestImpact(file, gitShow(mergeBase, file), current)
  }
  return impacts
}

/**
 * How CI spreads the suites over shards, per browser. Firefox and WebKit run the same suites about twice as slowly as
 * Chromium (a full run: 11–14 min per shard against 5–8 min over four shards each), so they get smaller shards and more
 * of them. Up to 8 suites (most component PRs) stay in one shard per browser. The maxima keep a full run within the 20
 * jobs a free GitHub plan runs at once: 16 test jobs, 3 diagnostic jobs and `checks` make 20, so jobs of the other
 * pull request workflows still running wait a few minutes, which costs less than four more minutes per Firefox shard.
 */
export const SHARDING = {
  chromium: { suitesPerShard: 15, maxShards: 4 },
  firefox: { suitesPerShard: 8, maxShards: 6 },
  webkit: { suitesPerShard: 8, maxShards: 6 },
}

export function shardCount(suites, browser = 'chromium') {
  if (!Object.hasOwn(SHARDING, browser)) throw new Error(`No sharding for browser "${browser}": use ${Object.keys(SHARDING).join(', ')}`)
  const { suitesPerShard, maxShards } = SHARDING[browser]
  return Math.max(1, Math.min(maxShards, Math.ceil(suites / suitesPerShard)))
}

/** The CI test matrix: one `{ browser, shard, total }` entry per job. */
export function shardMatrix(suites) {
  return Object.keys(SHARDING).flatMap((browser) => {
    const total = shardCount(suites, browser)
    return Array.from({ length: total }, (_, index) => ({ browser, shard: index + 1, total }))
  })
}

function parseArguments(args) {
  let base = process.env.COMPONENT_TEST_BASE || ''
  let baseWasProvided = Boolean(base)
  let plan = false
  let all = false
  let cached = false
  const playwrightArguments = []
  for (let index = 0; index < args.length; index++) {
    const argument = args[index]
    if (argument === '--base') {
      base = args[++index] || ''
      baseWasProvided = true
    } else if (argument.startsWith('--base=')) {
      base = argument.slice('--base='.length)
      baseWasProvided = true
    } else if (argument === '--plan') {
      plan = true
    } else if (argument === '--all') {
      all = true
    } else if (argument === '--cached') {
      cached = true
    } else {
      playwrightArguments.push(argument)
    }
  }
  if (!baseWasProvided) base = localDefaultBase()
  return { base, plan, all, cached, playwrightArguments }
}

function runPlaywright(testDirectories, playwrightArguments, cached) {
  const cli = cached ? [resolve(repositoryRoot, 'scripts/test-browser.mjs')] : [resolve(repositoryRoot, 'node_modules/@playwright/test/cli.js'), 'test']
  const result = spawnSync(process.execPath, [...cli, ...testDirectories, ...playwrightArguments], {
    cwd: repositoryRoot,
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  return result.status ?? 1
}

function main() {
  const { base, plan, all, cached, playwrightArguments } = parseArguments(process.argv.slice(2))
  const explicitTarget = playwrightArguments.some((argument) => explicitTestPattern.test(normalizePath(argument)))
  if (explicitTarget && !plan) return runPlaywright([], playwrightArguments, cached)

  const files = all || /^0+$/.test(base) ? ['playwright.config.ts'] : changedFiles(base)
  const allDirectories = findComponentTestDirectories()
  // Reading every package's sources only pays off when a core module or an icon set changed.
  const needsGraph = files.some((file) => coreSourcePattern.test(normalizePath(file)) || iconPackagePattern.test(normalizePath(file)))
  const options = { graph: needsGraph ? buildImportGraph() : { packages: [], iconPackages: {}, coreImports: {} }, manifestImpact: manifestImpacts(base, files) }
  const directories = selectComponentTestDirectories(files, allDirectories, options)
  const everything = hasGlobalTestImpact(files, options)

  if (plan) {
    // `--plan` prints what CI should run: the suites and the browser and shard of every test job.
    console.log(JSON.stringify({ everything, directories, matrix: shardMatrix(directories.length) }))
    return 0
  }

  if (directories.length === 0) {
    console.log('No changed component package has a Playwright suite; skipping component tests.')
    return 0
  }

  if (everything) {
    console.log(`Shared test input changed; running all ${directories.length} component suites.`)
  } else {
    console.log(`Running the suites the change reaches:\n${directories.map((directory) => `  - ${directory}`).join('\n')}`)
  }
  return runPlaywright(directories, playwrightArguments, cached)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
