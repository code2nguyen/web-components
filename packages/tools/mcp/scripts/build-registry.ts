/**
 * Builds `data/registry.json` for `@c2n/mcp` from the repository sources:
 *
 * - every `custom-elements.json` of `packages/components/*` and `packages/icons/*` that the root `build` builds:
 *   the packages there with a `build` script (tags, attributes, slots, events, CSS variables, composition)
 * - the docs pages `apps/ui/src/content/{components,icons}/*.mdx` (title, description, category,
 *   the UsageBlock rows) and `apps/ui/src/content/gallery/*.mdx` (styled variants). One page is one entry, so a
 *   package documented on several pages (`@c2n/chart`) yields one entry per page over its own elements.
 * - `apps/ui/src/data/component-presets.ts` and `component-previews.ts`
 * - `@c2n/theme` `dist/tokens.json` (tokens + variable → token mapping)
 * - the skill's reference guides (embedded so `npx @c2n/mcp` works offline)
 *
 * Run with `pnpm run build:registry` (Node 24 type stripping: erasable TypeScript only).
 * The output is an ignored build artifact included in the published package. No timestamp is written so local builds
 * remain deterministic.
 */
import { renderComponentMarkdown, stripAstroDirectives } from '../src/component-markdown.ts'
import { buildBlocks } from './blocks.ts'
import { REPO_SCOPES, SITE_SCOPES } from '../../../../scripts/generate-changelog.mjs'
import { flowList, introOf, parseFrontmatter, PLACEHOLDER_INTENT } from './frontmatter.ts'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { entryPeers, installCommand } from '../src/installation.ts'
import { publicProperties, scriptApi, type ManifestMember } from '../src/installed.ts'
import { parseCssVarName } from '../src/lib/css-var-name.ts'
import { exampleSlug, summarizeExample, themeExampleCss } from './gallery.ts'
import { contractDescription, mergeGrammar, oneSidedProtocols, protocolsOf, shownChildren } from './grammar.ts'
import { dedent, usageRows } from './usage.ts'
import type {
  ChangeItem,
  ChangeRelease,
  ChangeType,
  ComponentEntry,
  CssProperty,
  ElementEntry,
  ElementGrammar,
  Example,
  GuideTopic,
  Preset,
  Registry,
  ThemeEntry,
  ThemeToken,
} from '../src/registry-types.ts'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = resolve(packageRoot, '../../..')
const uiRoot = join(repoRoot, 'apps/ui/src')
const outFile = join(packageRoot, 'data/registry.json')
/** `@c2n/components`: every component package in one install, one entry per package (`@c2n/components/table`). */
const UMBRELLA = '@c2n/components'
// The published entry graph captures shared chunks and lazy feature imports across package boundaries.
const installations = JSON.parse(readFileSync(join(repoRoot, 'packages/umbrella/custom-elements.json'), 'utf8')).installations
if (!installations) throw new Error('Build @c2n/components before generating the MCP registry')
const umbrellaExports = new Set(
  Object.keys((JSON.parse(readFileSync(join(repoRoot, 'packages/umbrella/package.json'), 'utf8')) as { exports?: Record<string, unknown> }).exports ?? {}),
)
const umbrellaPackages = new Set([...umbrellaExports].filter((subpath) => /^\.\/[a-z0-9-]+$/.test(subpath)).map((subpath) => `@c2n/${subpath.slice(2)}`))
const DOCS_BASE = 'https://code2nguyen.github.io/web-components'
const CATEGORIES = ['Inputs', 'Buttons', 'Navigation', 'Layout', 'Data display', 'Table', 'Editors & viewers', 'Chart', 'Planning', 'Feedback', 'Chat', 'Icons']
const GUIDES: GuideTopic[] = [
  'workflow',
  'theming',
  'design',
  'variant-components',
  'frameworks',
  'reporting',
  'dashboard',
  'forms',
  'data-tables',
  'connect-data',
  'admin-panel',
]

interface Manifest {
  modules?: {
    path: string
    declarations?: {
      kind: string
      name: string
      description?: string
      tagName?: string
      customElement?: boolean
      attributes?: { name: string; fieldName?: string; type?: { text?: string }; default?: string; description?: string }[]
      slots?: { name?: string; description?: string }[]
      events?: { name: string; type?: { text?: string }; description?: string; behavior?: ElementEntry['events'][number]['behavior'] }[]
      cssParts?: { name: string; description?: string }[]
      cssProperties?: { name?: string; type?: { text?: string }; default?: string; description?: string }[]
      members?: ManifestMember[]
      internalComponents?: string[]
      slotComponents?: string[]
      grammar?: ElementGrammar
      superclass?: { name: string; module?: string; package?: string }
    }[]
  }[]
}

interface PackageJson {
  name: string
  main?: string
  exports?: Record<string, unknown>
  customElements?: string
  scripts?: Record<string, string>
  c2n?: { status?: string }
}

interface DocPage {
  id: string
  section: 'components' | 'icons'
  frontmatter: Record<string, string>
  body: string
}

// ---------------------------------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------------------------------

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T
}

function listDirs(dir: string): string[] {
  return existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => join(dir, d.name))
    : []
}

/** Where a docs page sits in the package's own declaration order, by the element its `tag` frontmatter names. */
function pageOrder(doc: DocPage, elements: ElementEntry[]): number {
  const index = elements.findIndex((element) => element.tag === (doc.frontmatter.tag ?? `c2-${doc.id}`))
  return index < 0 ? elements.length : index
}

/**
 * The elements one docs page of a multi-page package documents: its `tag` first, then whatever its `apiTags`
 * frontmatter lists. Mirrors `apps/ui/src/pages/components/[componentId]/api.astro`, which builds the same set.
 */
function pageElements(doc: DocPage, elements: ElementEntry[], problems: string[]): ElementEntry[] {
  const primary = doc.frontmatter.tag ?? `c2-${doc.id}`
  const listed = [...(doc.frontmatter.apiTags ?? '').matchAll(/c2-[a-z0-9-]+/g)].map((match) => match[0])
  const wanted = [primary, ...listed.filter((tag) => tag !== primary)]
  const found = wanted.map((tag) => elements.find((element) => element.tag === tag))
  found.forEach((element, index) => {
    if (!element) problems.push(`docs page ${doc.section}/${doc.id}.mdx: ${wanted[index]} is not in the package manifest`)
  })
  return found.filter((element): element is ElementEntry => !!element)
}

function parseFenceMeta(meta: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const m of meta.matchAll(/([^=,;\s]+)=([^,;]+)/g)) result[m[1]] = m[2].trim()
  return result
}

interface Fence {
  lang: string
  meta: Record<string, string>
  body: string
  /** Nearest `## Heading` above the fence. */
  section?: string
}

function readFences(body: string): Fence[] {
  const fences: Fence[] = []
  const lines = body.split('\n')
  let section: string | undefined
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const heading = /^##\s+(.+)$/.exec(line)
    if (heading) section = heading[1].trim()
    const open = /^```([a-z]+)\s+(.*)$/.exec(line)
    if (!open) continue
    const bodyLines: string[] = []
    let j = i + 1
    while (j < lines.length && lines[j] !== '```') bodyLines.push(lines[j++])
    fences.push({ lang: open[1], meta: parseFenceMeta(open[2]), body: bodyLines.join('\n').trim(), section })
    i = j
  }
  return fences
}

function splitStyle(fence: string): { css?: string; html: string } {
  const html = stripAstroDirectives(fence)
  const style = /<style>([\s\S]*?)<\/style>/.exec(html)
  if (!style) return { html: html.trim() }
  return { css: dedent(style[1]), html: html.replace(style[0], '').trim() }
}

/**
 * The module an application imports to register the element. A package `@c2n/components` bundles is reached through
 * its entry (`@c2n/tabs` + `src/tab.ts` → `@c2n/components/tabs`, which registers the container with it), since only
 * the umbrella is published. A package documented one page per element (`perElement`, the charts) is imported one
 * element at a time, through the element's own entry (`@c2n/chart` + `src/line-chart.ts` →
 * `@c2n/components/chart/line-chart`). An icon set is reached through its own subpath (`@c2n/feather-icons` +
 * `src/icons/x.ts` → `@c2n/feather-icons/icons/x.js`).
 */
function modulePathFor(pkg: PackageJson, modulePath: string, perElement: boolean): string {
  const rel = modulePath.replace(/^src\//, '').replace(/\.ts$/, '')
  if (umbrellaPackages.has(pkg.name)) {
    const name = pkg.name.slice('@c2n/'.length)
    return perElement && umbrellaExports.has(`./${name}/${rel}`) ? `${UMBRELLA}/${name}/${rel}` : `${UMBRELLA}/${name}`
  }
  const exportsMap = pkg.exports ?? {}
  const mainTarget = typeof exportsMap['.'] === 'object' && exportsMap['.'] ? (exportsMap['.'] as { default?: string }).default : pkg.main
  if (mainTarget && mainTarget.replace(/^\.\//, '').replace(/\.js$/, '') === `dist/${rel}`) return pkg.name
  for (const key of Object.keys(exportsMap)) {
    if (key === '.' || key.endsWith('.json')) continue
    const pattern = new RegExp('^' + key.replace(/^\.\//, '').replace(/\./g, '\\.').replace(/\*/g, '(.+)') + '$')
    if (pattern.test(`${rel}.js`)) return `${pkg.name}/${rel}.js`
  }
  return pkg.name
}

// ---------------------------------------------------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------------------------------------------------

// Every published package shares the root package.json's version (scripts/release.mjs).
const c2nVersion = readJson<{ version: string }>(join(repoRoot, 'package.json')).version

const docPages: DocPage[] = []
for (const [dir, section] of [
  ['components', 'components'],
  ['icons', 'icons'],
] as const) {
  const base = join(uiRoot, 'content', dir)
  if (!existsSync(base)) continue
  for (const file of readdirSync(base)
    .filter((f) => f.endsWith('.mdx'))
    .sort()) {
    const { frontmatter, body } = parseFrontmatter(readFileSync(join(base, file), 'utf8'))
    docPages.push({ id: basename(file, '.mdx'), section, frontmatter, body })
  }
}
const galleryDir = join(uiRoot, 'content/gallery')
const galleryPages = new Map<string, DocPage>()
for (const file of existsSync(galleryDir) ? readdirSync(galleryDir).filter((f) => f.endsWith('.mdx')) : []) {
  const { frontmatter, body } = parseFrontmatter(readFileSync(join(galleryDir, file), 'utf8'))
  galleryPages.set(basename(file, '.mdx'), { id: basename(file, '.mdx'), section: 'components', frontmatter, body })
}

const { componentPresets, describeComponentPreset } = (await import(pathToFileURL(join(uiRoot, 'data/component-presets.ts')).href)) as {
  componentPresets: Record<string, { html: string; presets: Preset[] }>
  describeComponentPreset: (preset: Preset) => string
}
const { componentPreviews } = (await import(pathToFileURL(join(uiRoot, 'data/component-previews.ts')).href)) as { componentPreviews: Record<string, string> }

const themeTokensFile = join(repoRoot, 'packages/tools/theme/dist/tokens.json')
const themeData = existsSync(themeTokensFile)
  ? readJson<{ tokens: Omit<ThemeToken, 'usedBy'>[]; mapping: Record<string, string> }>(themeTokensFile)
  : (console.warn('[build-registry] packages/tools/theme/dist/tokens.json missing (build @c2n/theme first); theme mapping left empty'),
    { tokens: [], mapping: {} })

// The releases, newest first, without what an app being upgraded does not use: the docs-site section, a breaking
// change scoped to the site only (which the changelog files under breaking changes), and this repository's tooling.
const ignoredScopes = new Set([...SITE_SCOPES, ...REPO_SCOPES])
const changelog = readJson<{ releases: { version: string; date: string; sections: { type: string; items: ChangeItem[] }[] }[] }>(
  join(uiRoot, 'data/changelog.json'),
)
const changes: ChangeRelease[] = changelog.releases.map((release) => ({
  version: release.version,
  date: release.date,
  sections: release.sections
    .filter((section): section is { type: ChangeType; items: ChangeItem[] } => section.type !== 'site')
    .map(({ type, items }) => ({ type, items: items.filter((item) => !(item.scopes.length && item.scopes.every((scope) => ignoredScopes.has(scope)))) }))
    .filter((section) => section.items.length > 0),
}))

const guides = Object.fromEntries(
  GUIDES.map((topic) => [topic, readFileSync(join(repoRoot, 'packages/tools/skill/skills/c2n-components/references', `${topic}.md`), 'utf8')]),
) as Record<GuideTopic, string>

// ---------------------------------------------------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------------------------------------------------

const components: Record<string, ComponentEntry> = {}
const galleryColors = { themed: 0, literal: 0 }
const tagIndex: Record<string, string> = {}
const packageIndex: Record<string, string> = {}
const problems: string[] = []

const packageDirs = [...listDirs(join(repoRoot, 'packages/components')), ...listDirs(join(repoRoot, 'packages/icons'))]

for (const dir of packageDirs.sort()) {
  const pkgJsonFile = join(dir, 'package.json')
  if (!existsSync(pkgJsonFile)) continue
  const pkg = readJson<PackageJson>(pkgJsonFile)
  // The root `build` runs `build` in every package of these directories: one without is not built, so it is not in the
  // registry either; nor is a work-in-progress package (`"c2n": { "status": "wip" }`), built or not.
  if (!pkg.scripts?.build || pkg.c2n?.status === 'wip') continue
  const manifestFile = join(dir, pkg.customElements ?? 'custom-elements.json')
  if (!existsSync(manifestFile)) {
    problems.push(`${pkg.name}: no custom-elements.json (build the package)`)
    continue
  }
  const manifest = readJson<Manifest>(manifestFile)
  const shortName = pkg.name.replace(/^@c2n\//, '')
  // Usually one docs page per package. A package may split its elements over several pages — `@c2n/chart`
  // documents each of its five chart tags on its own — and each page then becomes its own entry.
  const docs = docPages.filter((d) => (d.frontmatter.package ?? `@c2n/${d.id}`) === pkg.name)

  const elements: ElementEntry[] = []
  // Per element, with what its superclasses in the package compose (`c2-group-table` takes `c2-table`'s columns), so a
  // page of a multi-page package lists only what its own elements compose.
  const declarations = new Map((manifest.modules ?? []).flatMap((mod) => (mod.declarations ?? []).map((decl) => [decl.name, decl] as const)))
  const composition = (tag: string, kind: 'internalComponents' | 'slotComponents'): string[] => {
    const found: string[] = []
    let decl = [...declarations.values()].find((candidate) => candidate.tagName === tag)
    for (let depth = 0; decl && depth < 10; depth++) {
      found.push(...(decl[kind] ?? []))
      decl = decl.superclass && !decl.superclass.package ? declarations.get(decl.superclass.name) : undefined
    }
    return found
  }
  // The grammar likewise: an element's own, then what its superclasses in the package declare.
  const grammarChain = (name: string): (ElementGrammar | undefined)[] => {
    const chain: (ElementGrammar | undefined)[] = []
    let decl = declarations.get(name)
    for (let depth = 0; decl && depth < 10; depth++) {
      chain.push(decl.grammar)
      decl = decl.superclass && !decl.superclass.package ? declarations.get(decl.superclass.name) : undefined
    }
    return chain
  }
  for (const mod of manifest.modules ?? []) {
    for (const decl of mod.declarations ?? []) {
      if (!decl.tagName) continue
      const cssProperties: CssProperty[] = []
      for (const prop of decl.cssProperties ?? []) {
        if (!prop.name) continue
        const parsed = parseCssVarName(prop.name)
        cssProperties.push({
          name: prop.name,
          type: prop.type?.text ?? '',
          default: prop.default?.trim() || undefined,
          part: parsed?.parts.join('/') ?? '',
          state: parsed?.states.join('/') || undefined,
          property: parsed?.property ?? prop.name,
          token: themeData.mapping[prop.name],
          description: prop.description?.trim() || undefined,
        })
      }
      const properties = publicProperties(decl.members)
      const modulePath = modulePathFor(pkg, mod.path, docs.length > 1)
      elements.push({
        tag: decl.tagName,
        className: decl.name,
        modulePath,
        ...(umbrellaPackages.has(pkg.name) && { peers: entryPeers.parse(installations[modulePath]) }),
        description: decl.description?.trim() ?? '',
        attributes: (decl.attributes ?? []).map((a) => ({
          name: a.name,
          fieldName: a.fieldName && properties.includes(a.fieldName) ? a.fieldName : undefined,
          type: a.type?.text ?? '',
          default: a.default,
          description: a.description?.trim() || undefined,
        })),
        slots: (decl.slots ?? []).map((s) => ({ name: s.name ?? '', description: s.description?.trim() || undefined })),
        events: (decl.events ?? [])
          .filter((e) => typeof e.name === 'string' && e.name !== 'undefined' && /^[a-z][a-z0-9-]*$/.test(e.name))
          .map((e) => ({ name: e.name, type: e.type?.text, description: e.description?.trim() || undefined, behavior: e.behavior })),
        cssParts: (decl.cssParts ?? []).map((part) => ({ name: part.name, description: part.description?.trim() || undefined })),
        cssProperties,
        properties,
        scriptApi: scriptApi(decl.members, decl.attributes),
        grammar: mergeGrammar(grammarChain(decl.name)),
      })
    }
  }
  if (elements.length === 0) {
    problems.push(`${pkg.name}: manifest has no custom element`)
    continue
  }

  // Icon sets: hundreds of identical elements collapse into one entry with a tag pattern.
  let tagPattern: string | undefined
  let icons: string[] | undefined
  if (elements.length > 20) {
    // The longest prefix every tag shares, cut back to a `-`: `c2-feather-`, `c2-symbol-` (whose names can be
    // several words, so trimming the first tag's last word is not enough).
    const shared = elements.reduce((acc, e) => {
      let i = 0
      while (i < acc.length && acc[i] === e.tag[i]) i++
      return acc.slice(0, i)
    }, elements[0].tag)
    const prefix = shared.slice(0, shared.lastIndexOf('-') + 1)
    if (prefix.length > 'c2-'.length) {
      icons = elements.map((e) => e.tag.slice(prefix.length)).sort()
      tagPattern = `${prefix}{name}`
      const sample = elements.find((e) => e.tag === `${prefix}${icons[0]}`) ?? elements[0]
      elements.splice(0, elements.length, {
        ...sample,
        tag: tagPattern,
        // The sample's own text ("Feather `activity` icon.") describes one icon, not the pattern.
        description: `One element per name of the set (${icons.length}): write a name in place of {name}, as in <${prefix}${icons[0]}>. Every element of the set has the same attributes, parts and CSS variables.`,
        className: sample.className.replace(
          new RegExp(
            icons[0]
              .split('-')
              .map((p) => p[0].toUpperCase() + p.slice(1))
              .join(''),
          ),
          '{Name}',
        ),
        modulePath: sample.modulePath.replace(icons[0], '{name}'),
      })
    }
  }

  // The page that represents the package — its `@c2n/chart` lookup, and any element several pages share — is the
  // one documenting the manifest's first element, so the package's declaration order decides, not the filename's.
  const orderedDocs = docs.length > 1 ? [...docs].sort((a, b) => pageOrder(a, elements) - pageOrder(b, elements)) : docs

  for (const doc of orderedDocs.length > 0 ? orderedDocs : [undefined]) {
    const id = doc?.id ?? shortName
    // A page of a multi-page package documents only its own elements, which is what its `apiTags` frontmatter
    // lists; a package documented on one page keeps every element it ships.
    const docElements = doc && docs.length > 1 ? pageElements(doc, elements, problems) : elements
    if (docElements.length === 0) continue

    const examples: Example[] = []
    if (doc) {
      for (const fence of readFences(doc.body)) {
        if (fence.meta.tag === 'UsageBlock') {
          const { css, html } = splitStyle(fence.body)
          for (const row of usageRows(html)) examples.push({ kind: 'usage', label: row.label, html: row.html, css })
        }
        // An icon page has no UsageBlock: its live examples are the usage.
        else if (doc.section === 'icons' && fence.meta.tag === 'MdxCodeBlock') {
          const { css, html } = splitStyle(fence.body)
          const count = examples.filter((example) => example.kind === 'usage').length
          examples.push({ kind: 'usage', label: fence.meta.label ?? (count ? `Example ${count + 1}` : 'Icons'), html, css })
        }
      }
    }
    const gallery = galleryPages.get(id)
    if (gallery) {
      const slugs = new Set<string>()
      for (const fence of readFences(gallery.body)) {
        if (fence.meta.tag !== 'MdxCodeBlock') continue
        const { css: authoredCss, html } = splitStyle(fence.body)
        const label = fence.meta.label ?? 'Example'
        const slug = exampleSlug(fence.section, label, slugs)
        // Default `neutrals: 'all'`, unlike `theme-examples.ts`: a copied card follows the receiving app's theme, greys
        // included, while the docs keep the greys that were tuned by hand.
        const themed = authoredCss ? themeExampleCss(authoredCss, themeData.tokens) : undefined
        if (themed) galleryColors.themed += themed.themed
        if (themed) galleryColors.literal += themed.literal
        const summary = summarizeExample(html, authoredCss)
        examples.push({
          kind: 'gallery',
          label,
          slug,
          section: fence.section,
          description: fence.meta.description ?? summary,
          summary,
          useWhen: fence.meta.useWhen,
          accessibility: fence.meta.accessibility,
          // Setting a component variable makes a card a variant; reading a theme token (`var(--c2-theme--…)`) does not.
          isDefault: label.toLowerCase() === 'default' && !/--c2-[a-z0-9_-]+\s*:/.test(authoredCss ?? ''),
          tags: [...new Set([...html.matchAll(/<(c2-[a-z0-9-]+)/g)].map((match) => match[1]))],
          // Written by `apps/ui/scripts/gallery-shots.mjs` during the Pages deploy, at exactly these paths.
          screenshots: { light: `${DOCS_BASE}/gallery-shots/${id}/${slug}.light.png`, dark: `${DOCS_BASE}/gallery-shots/${id}/${slug}.dark.png` },
          galleryUrl: `${DOCS_BASE}/components/${id}/gallery`,
          html,
          css: themed?.css,
        })
      }
    }
    if (componentPreviews[id]) examples.push({ kind: 'preview', label: 'Preview', html: stripAstroDirectives(componentPreviews[id]) })

    const presetGroup = componentPresets[docElements[0].tag]
    const category = doc?.section === 'icons' ? 'Icons' : (doc?.frontmatter.category ?? 'Layout')
    // `list_components` filters through `z.enum(registry.categories)`: a category missing here would be unfilterable.
    if (!CATEGORIES.includes(category))
      throw new Error(`${id}: category '${category}' is not in CATEGORIES (keep it in step with apps/ui/src/schemas/index.ts)`)
    const intro = doc ? introOf(doc.body) : undefined
    const firstTag = docElements[0].tag
    const entry: ComponentEntry = {
      id,
      package: pkg.name,
      title: doc?.frontmatter.title ?? shortName,
      description: doc?.frontmatter.description ?? '',
      keywords: flowList(doc?.frontmatter.keywords ?? ''),
      // The generator's `TODO:` placeholders are not intents: searched, they would match every requirement's "what".
      intents: flowList(doc?.frontmatter.intents ?? '').filter((intent) => !PLACEHOLDER_INTENT.test(intent)),
      intro,
      category,
      status: doc ? 'stable' : 'undocumented',
      docsUrl: `${DOCS_BASE}/${doc?.section === 'icons' ? 'icons' : 'components'}/${id}`,
      ...(doc ? { markdownUrl: `${DOCS_BASE}/${doc.section}/${id}/llms.txt` } : {}),
      elements: docElements,
      tagPattern,
      icons,
      composition: {
        internal: [...new Set(docElements.flatMap((element) => composition(element.tag, 'internalComponents')))].sort(),
        slotted: [...new Set(docElements.flatMap((element) => shownChildren(composition(element.tag, 'slotComponents'), element.grammar)))].sort(),
        usedBy: [],
      },
      install: {
        npm: docElements[0].peers ? installCommand(docElements[0].peers) : `npm install ${pkg.name} @c2n/theme`,
        // A package whose elements are documented one page at a time is also imported one element at a time.
        import: tagPattern || docs.length > 1 || umbrellaPackages.has(pkg.name) ? `import '${docElements[0].modulePath}'` : `import '${pkg.name}'`,
        importClass: `import { ${docElements[0].className} } from '${docElements[0].modulePath}'`,
        umbrella: umbrellaPackages.has(pkg.name) ? `${UMBRELLA}/${pkg.name.slice('@c2n/'.length)}` : undefined,
      },
      presets: presetGroup
        ? // A preset may set attributes only (`appearance="segmented"`); `css` is always an object in the registry.
          {
            html: presetGroup.html,
            items: presetGroup.presets.map((preset) => ({ ...preset, css: preset.css ?? {}, description: describeComponentPreset(preset) })),
          }
        : undefined,
      examples,
      hasGallery: !!gallery,
    }
    components[id] = entry
    packageIndex[pkg.name] ??= id
    // The page's own element always resolves to that page; an element shared by several pages (`c2-chart-series`)
    // falls to the first that documents it.
    if (!firstTag.includes('{')) tagIndex[firstTag] = id
    for (const element of docElements) if (!element.tag.includes('{')) tagIndex[element.tag] ??= id
    if (firstTag && !tagIndex[firstTag] && !tagPattern) tagIndex[firstTag] = id
  }
}

// Inverse composition graph.
for (const entry of Object.values(components)) {
  for (const tag of [...entry.composition.internal, ...entry.composition.slotted]) {
    const target = components[tagIndex[tag] ?? '']
    if (target && !target.composition.usedBy.includes(entry.elements[0].tag)) target.composition.usedBy.push(entry.elements[0].tag)
  }
}

// Drift guards.
for (const doc of docPages) {
  const pkgName = doc.frontmatter.package ?? `@c2n/${doc.id}`
  if (!packageIndex[pkgName]) problems.push(`docs page ${doc.section}/${doc.id}.mdx: no built package ${pkgName}`)
}
for (const tag of Object.keys(componentPresets)) if (!tagIndex[tag]) problems.push(`component-presets.ts: unknown tag ${tag}`)

// ---------------------------------------------------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------------------------------------------------

const usedBy = new Map<string, number>()
for (const token of Object.values(themeData.mapping)) usedBy.set(token, (usedBy.get(token) ?? 0) + 1)
const theme: ThemeEntry = {
  package: '@c2n/theme',
  // The theme ships inside @c2n/components, which re-exports its stylesheets.
  install: {
    npm: 'npm install @c2n/components',
    imports: ["import '@c2n/components/theme.css'", "import '@c2n/components/tokens.css'", "import '@c2n/components/base.css'"],
  },
  tokens: themeData.tokens.map((t) => ({ ...t, usedBy: usedBy.get(t.name) ?? 0 })),
  mapping: themeData.mapping,
  darkMode:
    "Dark values apply under [data-theme='dark'] or .c2-dark, and under prefers-color-scheme: dark when no data-theme is set. Set it on <html>. For a dark or light part of a page, also import '@c2n/components/subtree.css' after the theme: without it the components in that part keep the root's colours. Tokens the app sets on :root do not reach inside that part: set them there too.",
}

// A protocol the core defines has a module whose doc comment says what the contract is for.
const protocols = protocolsOf(Object.values(components), (name) => {
  const file = join(repoRoot, 'packages/core/src/contexts', `${name}.ts`)
  return existsSync(file) ? { module: `@c2n/core/contexts/${name}.js`, description: contractDescription(readFileSync(file, 'utf8')) } : undefined
})

problems.push(...oneSidedProtocols(protocols))

const registry: Registry = {
  blocks: await buildBlocks(uiRoot, DOCS_BASE),
  schemaVersion: 1,
  c2nVersion,
  categories: CATEGORIES,
  components: Object.fromEntries(Object.entries(components).sort(([a], [b]) => a.localeCompare(b))),
  tagIndex: Object.fromEntries(Object.entries(tagIndex).sort(([a], [b]) => a.localeCompare(b))),
  packageIndex: Object.fromEntries(Object.entries(packageIndex).sort(([a], [b]) => a.localeCompare(b))),
  theme,
  guides,
  protocols,
  changes,
}

if (problems.length) {
  console.error(`[build-registry] ${problems.length} problem(s):\n  ${problems.join('\n  ')}`)
  process.exitCode = 1
} else {
  mkdirSync(dirname(outFile), { recursive: true })
  const docs = new Map(docPages.map((doc) => [doc.id, doc.body]))
  const documents = Object.fromEntries(
    Object.values(registry.components)
      .filter((component) => component.markdownUrl)
      .map((component) => [component.id, renderComponentMarkdown(registry, component, docs.get(component.id) ?? '')]),
  )
  writeFileSync(outFile, JSON.stringify(registry, null, 2) + '\n')
  writeFileSync(join(dirname(outFile), 'component-markdown.json'), JSON.stringify({ c2nVersion, documents }) + '\n')

  const total = Object.keys(components).length
  const examplesCount = Object.values(components).reduce((n, c) => n + c.examples.length, 0)
  console.log(
    `[build-registry] ${total} components, ${Object.keys(tagIndex).length} tags, ${examplesCount} examples, ${theme.tokens.length} tokens, gallery colours ${galleryColors.themed} themed / ${galleryColors.literal} literal → ${outFile}`,
  )
}
