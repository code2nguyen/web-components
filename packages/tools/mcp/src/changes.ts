/**
 * What changed between two c2n versions: `get_changes` and `c2n-mcp changes`. The releases come from the generated
 * changelog (`apps/ui/src/data/changelog.json`), bundled in the registry, so an agent upgrading an app reads the
 * breaking changes with their migration notes, the fixes that may make a workaround unnecessary and the features worth
 * adopting, filtered to the components the app uses.
 */
import { resolveElement } from './registry.ts'
import type { ChangeItem, ChangeRelease, ChangeType, Registry } from './registry-types.ts'

/**
 * Scopes a component filter always keeps: what every component shares (the package, core, the theme, the shared
 * styles, the dependencies) and the other published packages an app uses beside the components (the data
 * connectors, the framework glue and adapters, the icon sets). The agent tooling (`mcp`, `skill`) is not: an upgrade reinstalls it whatever changed.
 */
const SHARED_SCOPES = new Set([
  'components',
  'core',
  'data',
  'theme',
  'umbrella',
  'element-helper',
  'lit-helper',
  'angular',
  'framework-types',
  'react',
  'vue',
  'icons',
  'feather-icons',
  'phosphor-icons',
  'symbols',
  'task-icons',
  'sass',
  'deps',
])

const SECTION_ORDER: { type: ChangeType; title: string }[] = [
  { type: 'breaking', title: 'Breaking changes' },
  { type: 'fix', title: 'Fixes' },
  { type: 'feat', title: 'Features' },
  { type: 'perf', title: 'Performance' },
  { type: 'improve', title: 'Improvements' },
]

function splitVersion(version: string): { core: number[]; pre: string[] } {
  const [core, ...rest] = version.replace(/^v/, '').split('-')
  const parts = core.split('.').map((part) => Number.parseInt(part, 10) || 0)
  while (parts.length < 3) parts.push(0)
  return { core: parts, pre: rest.length ? rest.join('-').split('.') : [] }
}

/** Semantic version order: a pre-release sorts before its release, and its identifiers compare one by one. */
export function compareVersions(a: string, b: string): number {
  const left = splitVersion(a)
  const right = splitVersion(b)
  for (let at = 0; at < 3; at++) if (left.core[at] !== right.core[at]) return left.core[at] - right.core[at]
  if (!left.pre.length || !right.pre.length) return right.pre.length - left.pre.length
  for (let at = 0; at < Math.max(left.pre.length, right.pre.length); at++) {
    const [x, y] = [left.pre[at], right.pre[at]]
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1
    if (x === y) continue
    const [nx, ny] = [/^\d+$/.test(x), /^\d+$/.test(y)]
    if (nx && ny) return Number(x) - Number(y)
    if (nx !== ny) return nx ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

export function isVersion(value: string): boolean {
  return /^v?\d+(\.\d+){0,2}(-[\w.]+)?$/.test(value)
}

/**
 * The changelog scopes of the components named by tag (`c2-table`), component id (`table`) or package
 * (`@c2n/table`): the package directory names commit scopes use. A name this version does not know (a component it
 * removed or renamed, such as `c2-chatbot`) still keeps the scope its name gives, and is returned apart.
 */
export function scopesFor(registry: Registry, names: string[]): { scopes: Set<string>; unknown: string[] } {
  const scopes = new Set<string>()
  const unknown: string[] = []
  for (const raw of names) {
    const name = raw.trim().toLowerCase()
    if (!name) continue
    // Through the same lookup as `get_component`, icon tags (`c2-feather-arrow-right`) included; an icon this version
    // dropped still belongs to its set.
    const component =
      resolveElement(registry, name)?.component ??
      Object.values(registry.components).find((entry) => entry.tagPattern && name.startsWith(entry.tagPattern.replace('{name}', '')))
    // A package directory name (`chart`, `components`) is a scope of its own, not an unknown component.
    const packageScope = name.replace(/^@c2n\//, '')
    if (!component && (SHARED_SCOPES.has(packageScope) || Object.values(registry.components).some((entry) => entry.package === `@c2n/${packageScope}`))) {
      scopes.add(packageScope)
      continue
    }
    if (!component) {
      unknown.push(name)
      const guess = /^@c2n\/([a-z0-9-]+)$/.exec(name)?.[1] ?? /^c2-([a-z0-9-]+)$/.exec(name)?.[1] ?? /^[a-z0-9-]+$/.exec(name)?.[0]
      if (guess) scopes.add(guess)
      continue
    }
    scopes.add(component.package.slice('@c2n/'.length))
    scopes.add(component.id)
  }
  return { scopes, unknown }
}

export interface ChangesQuery {
  /** The version the app has: changes after it are listed. */
  from: string
  /** The version upgraded to (default: the newest release the registry knows). */
  to?: string
  /** Changelog scopes to keep; every item when absent. Shared scopes (`core`, `components`, `theme`) always stay. */
  scopes?: Set<string>
  /**
   * Keep every breaking change whatever its scope. They are few, and a scope does not bound them: a migration note
   * often names other components (`c2-tab[selected]` in a change scoped to `steps`), and a renamed component's tag is
   * no longer in the registry.
   */
  allBreaking?: boolean
}

export interface ChangesResult {
  from: string
  to: string
  releases: ChangeRelease[]
}

// An item with no scope ("Address code review findings") names no component, so a filtered answer leaves it out.
function keeps(item: ChangeItem, scopes: Set<string> | undefined): boolean {
  if (!scopes) return true
  return item.scopes.some((scope) => scopes.has(scope) || SHARED_SCOPES.has(scope))
}

/** The releases after `from` up to and including `to`, newest first, each holding only the items the filter keeps. */
export function selectChanges(changes: ChangeRelease[], query: ChangesQuery): ChangesResult {
  const to = query.to ?? changes[0]?.version ?? query.from
  const releases = changes
    .filter((release) => compareVersions(release.version, query.from) > 0 && compareVersions(release.version, to) <= 0)
    .map((release) => ({
      ...release,
      sections: release.sections
        .map((section) => ({
          ...section,
          items: section.items.filter((item) => (query.allBreaking && section.type === 'breaking') || keeps(item, query.scopes)),
        }))
        .filter((section) => section.items.length > 0),
    }))
    .filter((release) => release.sections.length > 0)
  return { from: query.from, to, releases }
}

/** `<` outside a code span (of any number of backticks) escaped, so a Markdown renderer shows `@c2n/<name>` instead of reading `<name>` as HTML. */
function escapeHtml(text: string): string {
  return text.replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)|</g, (match, ticks?: string) => (ticks ? match : '\\<'))
}

function renderItem(item: ChangeItem, version: string, plain: boolean): string {
  const escape = plain ? (text: string) => text : escapeHtml
  const scope = item.scopes.length ? `**${item.scopes.join(', ')}:** ` : ''
  const line = `- ${version} ${scope}${escape(item.text)}`
  // Every line of the note stays inside the item: a note may be a list of its own.
  return item.note ? `${line}\n  Migration: ${escape(item.note).split('\n').join('\n    ')}` : line
}

/** Breaking changes first (with their migration notes), then fixes, features and the rest; newest release first. */
/** `plain`: for a terminal, so `<` is not escaped for a Markdown renderer. */
export function renderChanges(result: ChangesResult, filtered?: string[], plain = false): string {
  const { from, to, releases } = result
  const lines = [`# c2n changes after ${from}, up to ${to}`]
  if (filtered)
    lines.push(
      `Only changes to ${[...filtered, 'what every component shares (core, theme, the package, the data connectors, the framework glue, the icons)'].join(', ')}; and every breaking change, whatever it concerns, since a migration may touch components its scope does not name.`,
    )
  if (compareVersions(to, from) <= 0) return [...lines, '', `${to} is not newer than ${from}: nothing to list.`].join('\n')
  if (releases.length === 0) return [...lines, '', 'No change in these versions concerns them.'].join('\n')
  for (const { type, title } of SECTION_ORDER) {
    const items = releases.flatMap((release) =>
      release.sections.filter((section) => section.type === type).flatMap((section) => section.items.map((item) => renderItem(item, release.version, plain))),
    )
    if (items.length) lines.push('', `## ${title} (${items.length})`, '', ...items)
  }
  lines.push(
    '',
    'Each line starts with the version that made the change. Breaking changes need a code change in the app; a fix may make a `c2n-workaround` unnecessary; a feature may replace app code. Confirm any name with `get_component` before using it.',
  )
  return lines.join('\n')
}

/** Least useful first: what an answer too long for its budget leaves out. Breaking changes stay. */
const DROP_ORDER: ChangeType[] = ['improve', 'perf', 'feat', 'fix']

/** A section left out to fit the budget, in the releases up to and including `through` (the oldest go first). */
export interface OmittedChanges {
  type: ChangeType
  through: string
}

function withoutOmitted(result: ChangesResult, omitted: OmittedChanges[]): ChangesResult {
  const left = (type: ChangeType, version: string) => omitted.some((cut) => cut.type === type && compareVersions(version, cut.through) <= 0)
  return {
    ...result,
    releases: result.releases
      .map((release) => ({ ...release, sections: release.sections.filter((section) => !left(section.type, release.version)) }))
      .filter((release) => release.sections.length > 0),
  }
}

export interface ChangesAnswer {
  text: string
  /** The selected releases, when the query was valid. */
  result?: ChangesResult & { unknownTags: string[]; omitted?: OmittedChanges[] }
  /** Nothing to list because the app is already on the newest version this package knows: not an error. */
  upToDate?: boolean
}

/**
 * The tool's and the CLI's answer: the text, and the selected releases when the query is valid. With `max`, sections
 * are left out until the answer in `format` fits: improvements first and fixes last, each from the oldest release
 * on, breaking changes never; the answer says what.
 */
export function changesAnswer(registry: Registry, query: { from?: string; to?: string; tags?: string[]; max?: number; format?: string }): ChangesAnswer {
  const tags = query.tags?.map((tag) => tag.trim().toLowerCase()).filter(Boolean)
  const { from } = query
  const to = query.to ?? registry.c2nVersion
  // Only names that are safe to paste in a shell go in a suggested command; a tag, id or package has no other character.
  const safeTags = tags?.filter((tag) => /^[@a-z0-9][a-z0-9@/._-]*$/.test(tag))
  const tagsOption = safeTags?.length ? ` --tags ${safeTags.join(',')}` : ''
  if (!from) return { text: 'No `from` version, and no installed @c2n/components to read it from: pass the version the app had.' }
  for (const version of [from, to]) if (!isVersion(version)) return { text: `${version} is not a version (expected one like 1.0.30).` }
  if (!query.to && compareVersions(from, registry.c2nVersion) >= 0)
    return {
      upToDate: true,
      text: `@c2n/mcp ${registry.c2nVersion} knows no release after ${from}. For newer ones, ask the latest: \`npx -y @c2n/mcp@latest changes --from ${from}${tagsOption}\`. After an upgrade, pass the version the app had before it as \`from\`.`,
    }
  if (compareVersions(to, registry.c2nVersion) > 0)
    return {
      text: `@c2n/mcp ${registry.c2nVersion} knows the releases up to ${registry.c2nVersion}, not ${to}. Ask the newer one: \`npx -y @c2n/mcp@${to} changes --from ${from}${tagsOption}\`.`,
    }
  const filter = tags?.length ? scopesFor(registry, tags) : undefined
  const full = selectChanges(registry.changes ?? [], { from, to, scopes: filter?.scopes, allBreaking: true })
  const unknownTags = filter?.unknown ?? []
  const render = (result: ChangesResult, omitted: OmittedChanges[]) => {
    let answer = renderChanges(result, filter ? tags!.filter((tag) => !unknownTags.includes(tag)) : undefined, query.format === 'text')
    if (unknownTags.length)
      answer += `\n\nUnknown to ${registry.c2nVersion}, perhaps removed or renamed: ${unknownTags.join(', ')}. Their changes are kept by name; every breaking change is listed, renames included.`
    if (omitted.length) {
      const parts = SECTION_ORDER.flatMap(({ type, title }) =>
        omitted.filter((cut) => cut.type === type).map((cut) => `${title.toLowerCase()} up to ${cut.through}`),
      )
      answer += `\n\nLeft out to fit this answer: ${parts.join(', ')}. Pass \`tags\` to narrow it, or run \`npx -y @c2n/mcp@${to} changes --from ${from}${tagsOption}\` for every change.`
    }
    return answer
  }
  const omitted: OmittedChanges[] = []
  let result = full
  let text = render(result, omitted)
  const size = () => (query.format === 'json' ? JSON.stringify({ ...result, unknownTags, omitted }, null, 2).length : text.length)
  // Oldest release first within a section, a section at a time.
  for (const type of DROP_ORDER) {
    const versions = full.releases.filter((release) => release.sections.some((section) => section.type === type)).map((release) => release.version)
    for (const version of versions.reverse()) {
      if (!query.max || size() <= query.max) break
      const cut = omitted.find((entry) => entry.type === type)
      if (cut) cut.through = version
      else omitted.push({ type, through: version })
      result = withoutOmitted(full, omitted)
      text = render(result, omitted)
    }
  }
  return { text, result: { ...result, unknownTags, ...(omitted.length && { omitted }) } }
}
