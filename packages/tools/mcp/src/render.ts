/** Compact markdown renderers for tool results. */
import { groupCssProperties } from './lib/group-css.ts'
import { installCommand } from './installation.ts'
import { importPath, missingPeers, typeText, UMBRELLA, type InstalledInfo } from './installed.ts'
import type { ComponentEntry, CssProperty, ElementEntry, ElementGrammar, Example, GrammarMatch, Registry, ThemeEntry } from './registry-types.ts'

export const MAX_CHARS = 12_000
/**
 * `get_component`'s own limit: one component's API reference, worth a little more room than a list. The largest
 * attribute tables (the table family, 60+ attributes) fit it once everything else is shortened.
 */
export const COMPONENT_MAX_CHARS = 16_000

export function truncate(text: string, max = MAX_CHARS): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n\n… (truncated at ${max} characters; narrow the request with a filter, limit or offset)`
}

function table(headers: string[], rows: string[][]): string {
  const esc = (v: string) => v.replace(/\|/g, '\\|').replace(/\n/g, ' ')
  return [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(esc).join(' | ')} |`)].join('\n')
}

function code(value: string | undefined): string {
  return value === undefined || value === '' ? '—' : `\`${value}\``
}

export function renderComponentList(components: ComponentEntry[], installed: (pkg: string) => InstalledInfo | null): string {
  const rows = components.map((c) => [
    c.tagPattern ? `\`${c.tagPattern}\` (${c.icons?.length ?? 0} icons)` : c.elements.map((e) => `\`${e.tag}\``).join(', '),
    c.package,
    c.category,
    c.description || c.intro || '',
    installed(c.package)?.version ?? '—',
  ])
  return `${components.length} components\n\n${table(['Tag', 'Package', 'Category', 'Description', 'Installed'], rows)}\n\nNext: \`get_component\` for the API, \`get_examples\` for markup, \`get_theme\` before writing CSS.`
}

export type ComponentSection = 'attributes' | 'script' | 'slots' | 'events' | 'parts' | 'css' | 'composition' | 'presets'

export const COMPONENT_SECTIONS: ComponentSection[] = ['attributes', 'script', 'slots', 'events', 'parts', 'css', 'composition', 'presets']

export interface ComponentRenderOptions {
  include: Set<ComponentSection>
  installed: InstalledInfo | null
  /** Concrete tag / module when the request named an icon. */
  concrete?: { tag: string; modulePath: string; className: string }
  /** Sections that may be summarized (`css`, `parts`, and methods in the brief `script` view). */
  summarize?: Set<ComponentSection>
  /** Every description cut to its first sentence. */
  compact?: boolean
  /** Further cap descriptions when the complete default API is still too long. */
  descriptionLimit?: number
  /** Only the requested element in full; the package's other elements as one line each. */
  focus?: boolean
  /** Summaries reduced to counts, and methods to their names. */
  brief?: boolean
  /** Without the docs page's intro paragraph: the first thing dropped when the answer is too long. */
  noIntro?: boolean
  /** The registry's protocols, so a slot that accepts `protocol:field` can name the elements that take part. */
  protocols?: Registry['protocols']
  /** Full, versioned documentation instead of an installed-project tool answer. */
  documentation?: { version: string; body: string }
}

const COUNT_WORDS = (min: number, max: number | null): string => {
  if (max === null) return min === 0 ? 'any number' : min === 1 ? 'at least one' : `at least ${min}`
  if (min === max) return min === 1 ? 'exactly one' : `exactly ${min}`
  return min === 0 ? (max === 1 ? 'at most one' : `at most ${max}`) : `${min} to ${max}`
}

/** How many tags of a protocol a line names before it says "… n in all". */
const MATCH_SAMPLE = 3

/** `a`, `a or b`, `a, b or c`, each as code. */
const anyOf = (tags: string[]): string => {
  const quoted = tags.map((tag) => `\`${tag}\``)
  return quoted.length <= 2 ? quoted.join(' or ') : `${quoted.slice(0, -1).join(', ')} or ${quoted.at(-1)}`
}

/** The first tags of a long list, then how many there are. */
const sampleOf = (tags: string[]): string => {
  const sample = tags.slice(0, MATCH_SAMPLE).map((tag) => `\`${tag}\``)
  return tags.length > MATCH_SAMPLE ? `${sample.join(', ')}, … ${tags.length} in all` : sample.join(', ')
}

/** `a`, `a or b`, `a, b or c`. */
const orList = (items: string[]): string => (items.length <= 2 ? items.join(' or ') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`)

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']

/** The alternatives in words. `article` puts "a" before a tag: "the id of a `c2-google-map`", but "put inside: `c2-tab`". */
function matchWords(match: GrammarMatch[], protocols: Registry['protocols'], article = false): string {
  // The six heading levels are one thing to a reader.
  const natives = match.flatMap((alternative) => ('native' in alternative ? [alternative.native] : []))
  const headings = HEADINGS.every((heading) => natives.includes(heading))
  const words: string[] = []
  for (const alternative of match) {
    if ('tag' in alternative) words.push(`${article ? 'a ' : ''}\`${alternative.tag}\``)
    else if ('native' in alternative) {
      if (!headings || !HEADINGS.includes(alternative.native)) words.push(`a native \`<${alternative.native}>\``)
      else if (alternative.native === 'h1') words.push('a native heading (`<h1>` to `<h6>`)')
    } else if ('category' in alternative) words.push(`any ${alternative.category} component`)
    else if ('any' in alternative) words.push(article ? 'another element' : 'any content')
    else {
      const list = sampleOf(protocols?.[alternative.protocol]?.consumers ?? [])
      words.push(`an element that takes part in the ${alternative.protocol} protocol${list ? ` (${list})` : ''}`)
    }
  }
  return orList(words)
}

/**
 * The grammar of one element as the lines of a Composition section: what to put inside it, where it belongs, the
 * attributes it reads off its content, the ids it resolves and the protocols it shares.
 */
export function renderGrammar(grammar: ElementGrammar, protocols?: Registry['protocols']): string[] {
  const out: string[] = []
  const slots = new Map<string, NonNullable<ElementGrammar['accepts']>>()
  for (const accept of grammar.accepts ?? []) slots.set(accept.slot, [...(slots.get(accept.slot) ?? []), accept])
  for (const [slot, lines] of slots) {
    const where = slot === 'default' ? 'default slot' : `\`${slot}\` slot`
    // A slot is closed as a whole: what any of its lines lists is all it takes.
    const only = lines.some((line) => line.closed) ? ', nothing else' : ''
    const uncounted = (line: (typeof lines)[number]) => line.min === 0 && line.max === null
    // Lines that only list what the slot takes read as one sentence; a count or a note keeps its own line.
    const plain = lines.filter((line) => uncounted(line) && !line.note)
    const counted = lines.filter((line) => !plain.includes(line))
    for (const line of counted.filter((entry) => !uncounted(entry))) {
      out.push(`- Put inside (${where}, ${COUNT_WORDS(line.min, line.max)}${only}): ${matchWords(line.match, protocols)}${line.note ? ` (${line.note})` : ''}`)
    }
    if (plain.length) {
      const match = plain.flatMap((line) => line.match)
      out.push(`- Put inside (${where}${only}): ${matchWords(match, protocols)}`)
    }
    for (const line of counted.filter(uncounted)) out.push(`- Put inside (${where}${only}): ${matchWords(line.match, protocols)} (${line.note})`)
  }
  for (const parent of grammar.parents ?? []) {
    const slot = parent.slot ? `, in its \`${parent.slot}\` slot` : ''
    const depth = parent.depth ? `, at most ${parent.depth} elements down` : ''
    out.push(`- Goes inside ${anyOf(parent.tags)}${slot}${depth}. Does nothing on its own.`)
  }
  for (const read of grammar.reads ?? []) {
    const where = read.on === 'descendant' ? 'any element inside it' : read.slot ? `the children of its \`${read.slot}\` slot` : 'its children'
    const limit = read.max === undefined ? '' : ` Set it on at most ${read.max === 1 ? 'one' : read.max}.`
    out.push(`- Reads the \`${read.attribute}\` attribute on ${where}: it means nothing elsewhere.${limit}`)
  }
  for (const avoid of grammar.avoids ?? []) {
    const slot = !avoid.slot ? '' : avoid.slot === 'default' ? ', without a `slot`' : `, in its \`${avoid.slot}\` slot`
    out.push(`- Avoid ${avoid.on === 'child' ? 'directly inside' : 'inside'}${slot}: ${matchWords(avoid.match, protocols)} (${avoid.reason})`)
  }
  for (const reference of grammar.references ?? []) {
    const requires = Object.entries(reference.requires ?? {}).map(([name, value]) => `\`${name}="${value}"\``)
    out.push(
      `- \`${reference.attribute}\` holds the \`id\` of ${matchWords(reference.match, protocols, true)}${requires.length ? `, which needs ${requires.join(' and ')}` : ''}.`,
    )
  }
  for (const name of grammar.provides ?? []) {
    // A slot that accepts the protocol has already named who takes part: the list is not printed twice.
    const named = grammar.accepts?.some((accept) => accept.match.some((alternative) => 'protocol' in alternative && alternative.protocol === name))
    const list = named ? '' : sampleOf(protocols?.[name]?.consumers ?? [])
    out.push(
      `- Provides the ${name} protocol${list ? ` to ${list} inside it` : ''}: an element that takes part gets its state from this one, so do not set it on both.`,
    )
  }
  for (const name of grammar.consumes ?? []) {
    const providers = protocols?.[name]?.providers ?? []
    out.push(`- Takes part in the ${name} protocol${providers.length ? `: inside ${anyOf(providers)} it takes its state from that element` : ''}.`)
  }
  return out
}

export function renderComponent(component: ComponentEntry, options: ComponentRenderOptions): string {
  const { include, installed, concrete, documentation } = options
  const out: string[] = []
  const primary = concrete ?? { tag: component.elements[0].tag, modulePath: component.elements[0].modulePath, className: component.elements[0].className }
  // A secondary element of a package (`c2-table-column` in `@c2n/table`) leads with its own API: the package
  // description is the main element's, and printed in full it pushed the requested tables past the length limit.
  const requested = component.elements.find((element) => element.tag === primary.tag)
  const peers = installed ? installed.elements?.get(primary.tag)?.peers : (requested ?? component.elements[0]).peers
  const npm = peers ? installCommand(peers) : component.install.npm
  const secondary = !!requested && requested !== component.elements[0]
  out.push(`# ${component.title} (${primary.tag})`)
  if (secondary) {
    // The installed manifest's description when there is one: the tables below come from it too.
    const description = installed?.declared?.get(requested.tag)?.description || requested.description
    if (description) out.push(description)
    const summary = firstSentence(component.description || component.intro || '')
    out.push(summary ? `\nPart of \`${component.package}\`: ${summary}` : `\nPart of \`${component.package}\`.`)
  } else {
    out.push(component.description || component.intro || '')
    // How it works and when to use it, from the docs page: the description says what it is in one line.
    if (hasIntro(component) && !documentation && !options.compact && !options.noIntro) out.push('', plainLinks(component.intro!))
    // What it is for, as requirements word it: how an agent tells it from a sibling (select or button group). Left out
    // once the answer must be shortened: the API it was asked for comes first, and search already showed the intent.
    if (component.intents?.length && !options.compact) out.push('', 'Use it to:', ...component.intents.map((intent) => `- ${intent}`))
  }
  out.push('')
  const status = documentation
    ? `(documentation for c2n ${documentation.version})`
    : installed?.via
      ? `(installed ${installed.version} through \`${UMBRELLA}\` ${installed.via.version}: import it from \`${component.install.umbrella ?? UMBRELLA}\`, not \`${component.package}\`)`
      : installed
        ? `(installed ${installed.version})`
        : `— not installed. \`${npm}\``
  out.push(`- Package: \`${component.install.umbrella ? UMBRELLA : component.package}\` ${status}`)
  const referenceLink =
    component.markdownUrl && !documentation ? ` · Markdown: ${component.markdownUrl}` : component.docsUrl ? ` · Docs: ${component.docsUrl}` : ''
  out.push(`- Status: ${component.status} · Category: ${component.category}${referenceLink}`)
  if (component.markdownUrl && !documentation) out.push(`- Resource: c2n://component-markdown/${component.id}`)
  if (documentation) out.push(`- Install: \`${npm}\``)
  if (peers) {
    const missing = installed ? missingPeers(peers.required) : []
    if (missing.length) out.push(`- Missing required peers: \`npm install ${missing.join(' ')}\``)
    if (Object.keys(peers.lazy).length) out.push(`- Loaded on demand: ${Object.keys(peers.lazy).map(code).join(', ')}. Install the engines your features use.`)
    if (Object.keys(peers.types).length) out.push(`- Additional TypeScript peers: ${Object.keys(peers.types).map(code).join(', ')}`)
  }
  const modulePath = importPath(primary.modulePath, component.package, installed)
  out.push(`- Register: \`import '${modulePath}'\` · Class: \`import { ${primary.className} } from '${modulePath}'\``)
  if (component.composition.slotted.length && !secondary)
    out.push(`- Children: put ${component.composition.slotted.map((t) => `\`${t}\``).join(', ')} inside it (see the Composition section and get_examples).`)
  if (component.tagPattern)
    out.push(`- Icon set: tags follow \`${component.tagPattern}\`, ${component.icons?.length} icons (use \`search_components\` with the icon name).`)
  if (documentation) {
    if (documentation.body) out.push('', documentation.body)
    out.push('\n## API reference\n', 'The following public API is generated from the component manifests.')
  }
  const elements = secondary ? [requested, ...component.elements.filter((element) => element !== requested)] : component.elements
  const { summarize, compact, focus, brief } = options
  const text = (value: string | undefined) => {
    const description = compact ? firstSentence(value ?? '') : (value ?? '')
    const limit = options.descriptionLimit
    return limit && description.length > limit ? `${description.slice(0, limit).replace(/\s+\S*$/, '')}…` : description
  }
  const lead = elements[0]
  for (const element of elements) {
    const api = installed?.elements?.get(element.tag) ?? element
    if (focus && element !== lead) {
      out.push(`\n## ${element.tag}\n`)
      out.push(`${[firstSentence(element.description), `Its API: \`get_component\` with \`tag: "${element.tag}"\`.`].filter(Boolean).join(' ')}`)
      continue
    }
    const heading = component.elements.length > 1 || component.tagPattern ? `\n## ${element.tag}\n` : ''
    out.push(heading)
    // A secondary element's description already leads the output.
    if (element.description && component.elements.length > 1 && !(secondary && element === requested))
      out.push(compact ? firstParagraph(element.description) : element.description)
    if (include.has('attributes') && api.attributes.length) {
      out.push('\n### Attributes\n')
      out.push(
        table(
          ['Name', 'Type', 'Default', 'Description'],
          api.attributes.map((a) => [code(a.name), code(typeText(a.type)), code(a.default), text(a.description)]),
        ),
      )
    }
    if (include.has('slots') && api.slots.length) {
      out.push('\n### Slots\n')
      out.push(
        table(
          ['Slot', 'Description'],
          api.slots.map((s) => [code(s.name || '(default)'), text(s.description)]),
        ),
      )
    }
    if (include.has('events') && api.events.length) {
      out.push('\n### Events\n')
      out.push(
        table(
          ['Event', 'Type', 'Description'],
          api.events.map((e) => [code(e.name), code(typeText(e.type)), text(e.description)]),
        ),
      )
    }
    const script = api.scriptApi ?? []
    const properties = script.filter((m) => m.kind === 'property')
    const methods = script.filter((m) => m.kind === 'method')
    if (include.has('script') && properties.length) {
      out.push('\n### Properties (set from script)\n')
      out.push('No attribute: assign them on the element (`el.renderCell = …`), or bind them as properties in a framework.\n')
      out.push(
        table(
          ['Property', 'Type', 'Description'],
          properties.map((p) => [code(p.name) + (p.readonly ? ' (read-only)' : ''), code(p.type), text(p.description)]),
        ),
      )
    }
    if (include.has('script') && methods.length && brief && summarize?.has('script')) {
      out.push(`\n### Methods\n\n${methods.map((m) => `\`${m.name}()\``).join(', ')}.`)
    } else if (include.has('script') && methods.length) {
      out.push('\n### Methods\n')
      out.push(
        table(
          ['Method', 'Signature', 'Description'],
          methods.map((m) => [code(`${m.name}()`), code(m.type), text(m.description)]),
        ),
      )
    }
    if (include.has('parts') && api.cssParts.length && summarize?.has('parts')) {
      out.push(
        brief
          ? `\n### CSS parts\n\n${api.cssParts.length} parts for \`::part()\`.`
          : `\n### CSS parts\n\n${api.cssParts.length} parts for \`::part()\`: ${api.cssParts.map((part) => `\`${part.name}\``).join(', ')}.`,
      )
    } else if (include.has('parts') && api.cssParts.length) {
      out.push('\n### CSS parts\n')
      out.push('Use with `::part(name)` when CSS custom properties do not cover the required change.\n')
      out.push(
        table(
          ['Part', 'Description'],
          api.cssParts.map((part) => [code(part.name), part.description ?? '']),
        ),
      )
    }
    if (include.has('css') && api.cssProperties.length && summarize?.has('css')) {
      const groups = groupCssProperties(api.cssProperties.map((p) => ('part' in p ? p : withParsedName(p))))
      if (brief) out.push(`\n### CSS variables\n\n${api.cssProperties.length} variables (\`--c2-…__<part>--<property>\`).`)
      else
        out.push(
          `\n### CSS variables\n\n${api.cssProperties.length} variables, by part: ${groups.map((group) => `${group.part || '(root)'} (${group.states.reduce((n, state) => n + state.properties.length, 0)})`).join(', ')}.`,
        )
    } else if (include.has('css') && api.cssProperties.length) {
      out.push('\n### CSS variables\n')
      out.push('Set them on the element, a class or any ancestor. `token` = the `--c2-theme--*` token the base theme maps the variable to.\n')
      out.push(renderCssGroups(api.cssProperties.map((p) => ('part' in p ? p : withParsedName(p)))))
    }
  }
  // The package's main element leads; a child element asked for by name gets its own grammar only.
  if (include.has('composition')) {
    const lines: string[] = []
    if (!secondary) {
      const { internal, slotted, usedBy } = component.composition
      const main = component.elements[0]
      if (internal.length) lines.push(`- Renders internally: ${internal.map((t) => `\`${t}\``).join(', ')} (their variables can be set on this element)`)
      // The grammar says what the bare list says and more (which slot, how many, what else): it replaces the list.
      if (slotted.length && !main.grammar?.accepts?.length) lines.push(`- Expects slotted: ${slotted.map((t) => `\`${t}\``).join(', ')}`)
      if (main.grammar) lines.push(...renderGrammar(main.grammar, options.protocols))
      // Where the package's other elements belong: what an agent needs to know about a child it did not ask for.
      for (const element of component.elements.slice(1)) {
        if (documentation) {
          const grammar = element.grammar ? renderGrammar(element.grammar, options.protocols) : []
          if (grammar.length) lines.push(`\n### ${element.tag}\n`, ...grammar)
        } else {
          for (const line of renderGrammar({ parents: element.grammar?.parents })) lines.push(line.replace(/^- Goes/, `- \`${element.tag}\` goes`))
        }
      }
      if (usedBy.length) lines.push(`- Used by: ${usedBy.map((t) => `\`${t}\``).join(', ')}`)
    } else if (requested?.grammar) lines.push(...renderGrammar(requested.grammar, options.protocols))
    if (lines.length) out.push('\n## Composition\n', ...lines)
  }
  // Presets are keyed by the main element's tag: none applies to a child element.
  if (include.has('presets') && component.presets?.items.length && !secondary) {
    out.push('\n## Presets\n')
    out.push(
      component.presets.items
        .map((p) => `- **${p.name}**${p.description ? ` — ${p.description}` : ''} (${Object.keys(p.css ?? {}).length} variables)`)
        .join('\n'),
    )
    out.push('\nUse `get_presets` for the values, `generate_variant` with `preset` to turn one into code.')
  }
  out.push(
    `\nExamples: \`get_examples\` with \`tag: "${primary.tag}"\` (${component.examples.length} available${component.hasGallery ? ', including gallery variants' : ''}).`,
  )
  return out.filter((l) => l !== undefined).join('\n')
}

const SUMMARY_MAX = 200

/** A long element description's first paragraph, capped: its later paragraphs are usage notes. */
function firstParagraph(text: string): string {
  const first = text
    .trim()
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, ' ')
  return first.length > 400 ? `${first.slice(0, 400).replace(/\s+\S*$/, '')}…` : first
}

/**
 * The component's API in one response of at most `COMPONENT_MAX_CHARS`. When the full answer is longer, it is shortened step by
 * step (CSS variables and parts as summaries, then first-sentence descriptions, then the package's other elements as
 * one line each) and ends with what was left out and how to ask for it. Sections asked for by name are never
 * summarized.
 */
export function renderComponentFitted(component: ComponentEntry, options: ComponentRenderOptions & { requested?: Set<ComponentSection> }): string {
  const requested = options.requested ?? new Set<ComponentSection>()
  const summarizable = new Set<ComponentSection>((['css', 'parts', 'script'] as ComponentSection[]).filter((section) => !requested.has(section)))
  const levels: Partial<ComponentRenderOptions>[] = [
    {},
    // The intro is prose from the docs page, not API: it goes first, and the answer still counts as full.
    { noIntro: true },
    { summarize: summarizable, noIntro: true },
    { summarize: summarizable, compact: true },
    { summarize: summarizable, compact: true, focus: true },
    { summarize: summarizable, compact: true, focus: true, brief: true },
    ...(requested.size ? [] : [{ summarize: summarizable, compact: true, focus: true, brief: true, descriptionLimit: 80 }]),
  ]
  let text = ''
  for (const [index, level] of levels.entries()) {
    text = renderComponent(component, { ...options, ...level })
    const answer = index <= 1 ? text : `${text}\n\n${fittedNote(component, options, level)}`
    if (answer.length <= COMPONENT_MAX_CHARS) return answer
  }
  // Still too long: the note goes first, so the cut the server makes at the limit cannot take it away.
  return `${fittedNote(component, options, levels.at(-1)!)}\n\n${text}`
}

function fittedNote(component: ComponentEntry, options: ComponentRenderOptions, level: Partial<ComponentRenderOptions>): string {
  const tag = options.concrete?.tag ?? component.elements[0].tag
  const done: string[] = []
  // Only what the component has: a note about parts it does not have sends an agent after nothing.
  // Read from what was rendered: the installed API when there is one, else the registry.
  const has = (key: 'cssProperties' | 'cssParts') =>
    component.elements.some((element) => ((options.installed?.elements?.get(element.tag) ?? element)[key]?.length ?? 0) > 0)
  if (level.summarize?.has('css') && options.include.has('css') && has('cssProperties'))
    done.push(level.brief ? 'CSS variables counted' : 'CSS variables summarized by part')
  if (level.summarize?.has('parts') && options.include.has('parts') && has('cssParts'))
    done.push(level.brief ? 'CSS parts counted' : 'CSS parts listed by name')
  if ((level.compact || level.summarize) && hasIntro(component) && !options.concrete) done.push('the intro left out')
  if (level.compact)
    done.push(
      `${level.descriptionLimit ? 'descriptions shortened' : 'descriptions cut to their first sentence'}${component.intents?.length ? ', intents left out' : ''}`,
    )
  if (level.focus && component.elements.length > 1) done.push("the package's other elements listed by name")
  if (level.brief && options.include.has('script') && level.summarize?.has('script')) done.push('methods named')
  // A request that already named its sections is narrowed by element instead: repeating it would return the same.
  const narrowed = options.include.size < COMPONENT_SECTIONS.length
  const next =
    narrowed && component.elements.length > 1
      ? `ask for one element at a time (\`get_component\` with the \`tag\` of each element listed) or for \`format: "json"\``
      : narrowed
        ? `ask for \`format: "json"\``
        : `ask for one section at a time, e.g. \`get_component\` with \`tag: "${tag}"\` and \`include: ["css"]\``
  return `_Shortened to fit one response: ${done.join(', ')}. For the full text ${next}._`
}

/** Whether `get_component` has an intro to print: the docs paragraph, when the one-line description does not stand in for it. */
function hasIntro(component: ComponentEntry): boolean {
  return !!component.description && !!component.intro
}

/** Markdown links to a page of the docs site (`../checkbox-group`, `/web-components/…`) as their text: the path means nothing here. */
function plainLinks(text: string): string {
  return text.replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1')
}

function firstSentence(text: string): string {
  const flat = text.trim().replace(/\s+/g, ' ')
  // A sentence ends at `.`, `!` or `?` before a space and a capital, but not after `e.g.` or `i.e.` (`etc.` often ends one).
  const end = /[.!?](?= [A-Z(`*]|$)/g
  for (let match = end.exec(flat); match; match = end.exec(flat)) {
    if (!/\b(?:e\.g|i\.e)\.$/i.test(flat.slice(0, match.index + 1))) return flat.slice(0, match.index + 1)
  }
  // No sentence break found: cap it, so the main element's description never fills the output.
  return flat.length > SUMMARY_MAX ? `${flat.slice(0, SUMMARY_MAX).replace(/\s+\S*$/, '')}…` : flat
}

function withParsedName(p: { name: string; type?: { text?: string } | string; default?: string; description?: string }): CssProperty {
  const match = /^--(c2-[a-z0-9-]+?)(?:__(.+?))?--(-?[a-z-]+)$/.exec(p.name)
  return {
    name: p.name,
    type: typeof p.type === 'string' ? p.type : (p.type?.text ?? ''),
    default: p.default,
    part: match?.[2]?.split('__')[0] ?? '',
    state: match?.[2]?.split('__').slice(1).join('/') || undefined,
    property: match?.[3] ?? p.name,
    description: p.description,
  }
}

export function renderCssGroups(properties: CssProperty[]): string {
  const out: string[] = []
  for (const group of groupCssProperties(properties)) {
    out.push(`#### ${group.part || 'root'}`)
    for (const { state, properties: props } of group.states) {
      if (state) out.push(`*${state}*`)
      out.push(
        props
          .map(
            (p) =>
              `- \`${p.name}\`${p.default ? ` = \`${p.default}\`` : ''}${p.type ? ` (${p.type})` : ''}${p.token ? ` → \`${p.token}\`` : ''}${p.description ? ` — ${p.description}` : ''}`,
          )
          .join('\n'),
      )
    }
  }
  return out.join('\n')
}

export function renderExamples(component: ComponentEntry, examples: Example[], total: number, offset: number): string {
  const out = [`# ${component.title} examples (${offset + 1}–${offset + examples.length} of ${total})`, '']
  for (const ex of examples) {
    out.push(
      `#### ${ex.label}${ex.kind === 'gallery' ? ` (gallery${ex.section ? ` · ${ex.section}` : ''}${ex.isDefault ? ' · default without component overrides' : ''})` : ex.kind === 'usage' ? ' (usage)' : ''}`,
    )
    if (ex.tags?.length) out.push(`Components: ${ex.tags.map((tag) => `\`${tag}\``).join(', ')}`)
    if (ex.description) out.push(`Demonstrates: ${ex.description}`)
    if (ex.useWhen) out.push(`Use when: ${ex.useWhen}`)
    if (ex.accessibility) out.push(`Accessibility: ${ex.accessibility}`)
    if (ex.screenshots) out.push(`Look: [light](${ex.screenshots.light}) · [dark](${ex.screenshots.dark}) · [live](${ex.galleryUrl})`)
    out.push('```html')
    out.push(ex.html.length > 4000 ? `${ex.html.slice(0, 4000)}\n<!-- … truncated -->` : ex.html)
    out.push('```')
    if (ex.css) {
      out.push('```css')
      out.push(ex.css)
      out.push('```')
    }
    out.push('')
  }
  if (offset + examples.length < total) out.push(`More: call again with \`offset: ${offset + examples.length}\`.`)
  return out.join('\n')
}

/**
 * One line per example, no code: what an agent reads to choose a look before fetching the one it wants. Gallery cards
 * are grouped by section, the order the docs site shows them in.
 */
export function renderExampleIndex(component: ComponentEntry, examples: Example[]): string {
  const tag = component.elements[0].tag
  const out = [
    `# ${component.title} looks (${examples.length})`,
    '',
    `Pick by intent, then fetch one with \`get_examples\` \`{ tag: "${tag}", label: "<slug>" }\`, or start a variant from it with \`generate_variant\` \`{ tag: "${tag}", example: "<slug>" }\`. Gallery CSS follows the \`--c2-theme--*\` tokens where a colour matches one; any literal left is the card's own accent, so swap it for the application's tokens.`,
  ]
  let group = ''
  for (const ex of examples) {
    const heading = ex.kind === 'gallery' ? (ex.section ?? 'Gallery') : ex.kind === 'usage' ? 'Usage (docs page)' : 'Preview'
    if (heading !== group) {
      out.push('', `## ${heading}`)
      group = heading
    }
    const details = [ex.description, ex.useWhen ? `Use when: ${ex.useWhen}` : '', ex.screenshots ? `[look](${ex.screenshots.light})` : '']
    out.push(`- **${ex.label}**${ex.slug ? ` \`${ex.slug}\`` : ''}${details.some(Boolean) ? ` — ${details.filter(Boolean).join(' ')}` : ''}`)
  }
  return out.join('\n')
}

export function renderPresets(component: ComponentEntry, names?: string): string {
  if (!component.presets) return `${component.title} has no curated presets. Use \`get_examples\` (gallery variants) instead.`
  const items = names ? component.presets.items.filter((p) => p.name.toLowerCase().includes(names.toLowerCase())) : component.presets.items
  const out = [`# ${component.title} presets`, '', 'Base markup:', '```html', component.presets.html, '```', '']
  for (const preset of items) {
    out.push(`## ${preset.name}${preset.description ? ` — ${preset.description}` : ''}`)
    const css = Object.entries(preset.css ?? {})
    if (css.length) out.push('```css', css.map(([k, v]) => `${k}: ${v};`).join('\n'), '```')
    if (preset.attributes && Object.keys(preset.attributes).length)
      out.push(
        `Attributes: ${Object.entries(preset.attributes)
          .map(([k, v]) => `\`${k}${v ? `="${v}"` : ''}\``)
          .join(', ')}`,
      )
    out.push('')
  }
  return out.join('\n')
}

export function renderTheme(theme: ThemeEntry, registry: Registry, component?: ComponentEntry, umbrella?: InstalledInfo | null): string {
  const out: string[] = []
  if (component) {
    out.push(`# Theme mapping for ${component.title}`, '')
    const rows: string[][] = []
    for (const element of component.elements) for (const p of element.cssProperties) if (p.token) rows.push([code(p.name), code(p.token), code(p.default)])
    out.push(
      rows.length ? table(['Component variable', 'Token', 'Default'], rows) : 'No variable of this component is mapped to a token; set its variables directly.',
    )
    out.push('', 'Variables without a token keep the component default; set them on a class for a variant.')
    return out.join('\n')
  }
  out.push('# @c2n/theme', '')
  out.push(
    `\`${theme.install.npm}\` then \`${theme.install.imports[0]}\` once at the app root (or \`${theme.install.imports[2]}\` alone and bridge your own tokens).`,
  )
  if (umbrella)
    out.push(
      '',
      `This project has \`${UMBRELLA}\` ${umbrella.version}, which includes the theme: \`import '${UMBRELLA}/theme.css'\` (or \`${UMBRELLA}/base.css\`, \`${UMBRELLA}/tokens.css\`) is the same stylesheet.`,
    )
  out.push('', `Dark mode: ${theme.darkMode}`, '')
  out.push('## Tokens', '')
  out.push(
    table(
      ['Token', 'Light', 'Dark', 'Used by', 'Description'],
      theme.tokens.map((t) => [code(t.name), t.light === null ? '*unset*' : code(t.light), t.dark ? code(t.dark) : 'same', String(t.usedBy), t.description]),
    ),
  )
  out.push(
    '',
    '## Map your own tokens',
    '',
    '```css',
    ':root {',
    '  --c2-theme--color-primary: var(--brand-600);',
    '  --c2-theme--color-surface: var(--surface);',
    '  --c2-theme--color-on-surface: var(--text);',
    '  --c2-theme--color-outline: var(--border);',
    '  --c2-theme--radius-md: var(--radius);',
    '  --c2-theme--font-family: var(--font-sans);',
    '}',
    '```',
  )
  out.push(
    '',
    `Component variables always win over the base theme; \`get_theme\` with a \`tag\` lists one component's mapping. ${Object.keys(registry.components).length} components covered.`,
  )
  return out.join('\n')
}

export function elementApiNames(element: ElementEntry): { css: string[]; attributes: string[] } {
  return { css: element.cssProperties.map((p) => p.name), attributes: element.attributes.map((a) => a.name) }
}
