/** The c2n MCP server: tools and resources over the bundled registry. */
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { importPath, installedPackage, projectRoot, umbrellaInstalled, umbrellaVersion, withInstalledApi, withInstalledComponents } from './installed.ts'
import { FEEDBACK_KINDS, buildIssueDraft, detectFramework, findDuplicates, renderFeedbackReport, type FeedbackEnvironment } from './feedback.ts'
import { generateCode, type CodeFormat } from './lib/generate-code.ts'
import { formatFindings, validateMarkup } from './lib/validate.ts'
import { loadRegistry, loadComponentMarkdown, resolveElement, suggest, type ResolvedElement } from './registry.ts'
import type { GuideTopic, Registry } from './registry-types.ts'
import {
  MAX_CHARS,
  elementApiNames,
  COMPONENT_MAX_CHARS,
  COMPONENT_SECTIONS,
  renderComponentFitted,
  renderComponentList,
  renderExampleIndex,
  renderExamples,
  renderPresets,
  renderTheme,
  truncate,
} from './render.ts'
import { searchBlocks, searchComponents, searchExamples } from './search.ts'
import { apiContract, contractFilters, contractSchema } from './contract.ts'
import { compositionGuide } from './composition.ts'
import { changesAnswer } from './changes.ts'
import { deferLog, logCall } from './call-log.ts'

const GUIDE_TOPICS = [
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
] as const
/** A need that `@c2n/data` answers, next to a component. */
const DATA_QUERY = /\b(?:csv|tsv|excel|xlsx|spreadsheet file|import(?:ing)?|api|rest|endpoint|backend|server|data ?source)\b/i
const readOnly = { readOnlyHint: true, openWorldHint: false } as const

function text(value: string, max?: number) {
  return { content: [{ type: 'text' as const, text: truncate(value, max) }] }
}

const JSON_MAX_CHARS = MAX_CHARS * 4

function json(value: unknown) {
  return { content: [{ type: 'text' as const, text: truncate(JSON.stringify(value, null, 2), JSON_MAX_CHARS) }] }
}

/**
 * `json()` for a result whose `items` may be long: drops trailing items until the document fits, rather than cutting
 * the text (which leaves JSON no client can parse), and says how many there were. An array in `rest` (validate_markup's
 * `elements`) is shortened the same way, the longer list first, and reported under `truncatedLists`.
 */
export function jsonList<T>(key: string, items: T[], rest: Record<string, unknown> = {}, max = JSON_MAX_CHARS) {
  const lists: Record<string, unknown[]> = { [key]: items }
  for (const [name, value] of Object.entries(rest)) if (Array.isArray(value)) lists[name] = value
  const kept: Record<string, unknown[]> = { ...lists }
  const render = () => {
    const cut = Object.keys(lists).filter((name) => name !== key && kept[name].length < lists[name].length)
    return JSON.stringify(
      {
        [key]: kept[key],
        ...rest,
        ...Object.fromEntries(
          Object.keys(lists)
            .filter((name) => name !== key)
            .map((name) => [name, kept[name]]),
        ),
        ...(kept[key].length < items.length ? { truncated: true, total: items.length, shown: kept[key].length } : {}),
        ...(cut.length
          ? { truncated: true, truncatedLists: Object.fromEntries(cut.map((name) => [name, { total: lists[name].length, shown: kept[name].length }])) }
          : {}),
      },
      null,
      2,
    )
  }
  let out = render()
  while (out.length > max) {
    // Shorten whichever list takes the most room.
    const [name] =
      Object.entries(kept)
        .filter(([, list]) => list.length)
        .map(([name, list]) => [name, JSON.stringify(list).length] as const)
        .sort((a, b) => b[1] - a[1])[0] ?? []
    if (!name) break
    kept[name] = kept[name].slice(0, Math.floor((kept[name].length * max * 0.9) / out.length))
    out = render()
  }
  return { content: [{ type: 'text' as const, text: out }] }
}

function notFound(registry: Registry, tag: string) {
  if (tag === '@c2n/data' || tag.startsWith('@c2n/data/')) {
    return {
      ...text('`@c2n/data` is a package of functions, not a component. Its reference is `get_workflow_guide` with the topic `connect-data`.'),
      isError: true,
    }
  }
  const candidates = [...Object.keys(registry.tagIndex), ...Object.keys(registry.components)]
  const hints = suggest(candidates, tag)
  return {
    ...text(
      `Unknown component "${tag}".${hints.length ? ` Did you mean ${hints.map((h) => `\`${h}\``).join(', ')}?` : ''} Use \`list_components\` or \`search_components\`.`,
    ),
    isError: true,
  }
}

export function createServer(registry: Registry = loadRegistry()): McpServer {
  const server = new McpServer(
    { name: 'c2n', version: registry.c2nVersion },
    {
      instructions: [
        'c2n web components (Lit custom elements, tag prefix c2-, npm scope @c2n).',
        'In a project that uses them, build every control and widget from a c2-* element rather than a native element or a hand-rolled one (c2-button, not <button>; c2-text-field, c2-select, c2-modal, c2-table, …), even when the request does not mention c2n;',
        'use search_components by intent before settling on a generic field or a custom composition, and prefer a specialized component unless you can demonstrate a limitation in the installed version.',
        'Their APIs change between releases, so never write a c2-* tag, attribute, slot, event or --c2-* variable from memory:',
        'call get_component for every component before using it, and use only the names it returns.',
        'Start with list_components or search_components, then get_component for the API and get_examples for markup.',
        'Use the import lines get_component gives: a project that installed @c2n/components imports @c2n/components/<name>, not @c2n/<name>.',
        'For a machine-readable API use get_api_contract. Pass framework for binding syntax. Filter by kind or exact name, check source and follow nextOffset until null.',
        'Use get_composition with the tags you plan to combine for slot rules, references, shared state and a matching example.',
        'get_component also names the child elements a container expects (c2-dashboard holds c2-dash-card, c2-tabs holds c2-tab): build them in.',
        'Call get_theme before writing CSS: apps set ~35 --c2-theme--* tokens once; restyle a component only through the --c2-<component>__<part>--<property> variables get_component lists, set on a class or the element,',
        'never with border, padding, background, color or size rules on the c2-* host, and use only documented ::part() hooks when variables cannot express the change.',
        'For complete UI tasks, try search_examples with collection "blocks", then get_pattern with the block id and project framework for verified source instructions.',
        'For the look, browse the docs gallery before inventing CSS: get_examples with view "index" lists every card of a component (summary, screenshot), search_examples finds a look across components;',
        'adapt the chosen card to the application tokens (its remaining colour literals are accents to swap), and start a variant from it with generate_variant `example`.',
        'When a look repeats, call generate_variant (css | html | lit) instead of repeating inline styles.',
        'Before finishing, call validate_markup on the markup and CSS you wrote and fix what it reports.',
        'When you notice c2n itself could be better (a component bug, a missing feature or component, a workaround or hack you had to write, docs or an answer of this server that is wrong), mark any workaround with a `c2n-workaround: <reason>` comment (for a component bug, or documented behaviour that does not work, only after running the documented markup against the real element, in a test or the page, and seeing it fail: reading the built code is not a reproduction; a missing feature needs no run) and ask the developer whether to report it: once per problem, at the end of the task unless it blocks you. If they agree, draft it with report_issue; they review and submit it, you never do.',
        'get_workflow_guide explains the application workflow, theming, variant components, framework notes, how to confirm and report what c2n could improve, and recipes for dashboards, forms, data tables, connecting an API or a file, and admin panels.',
      ].join(' '),
    },
  )

  // With the components only the project's installed `@c2n/components` knows: read on each call, as installs change.
  const live = () => withInstalledComponents(registry)

  const INSTALLED_API_TOOLS = new Set(['validate_markup', 'report_issue', 'get_api_contract'])
  // `C2N_MCP_LOG=<file>` records every call while that file exists (the lab measures how a build found its components).
  const logFile = process.env.C2N_MCP_LOG
  if (logFile) {
    // The SDK calls a tool with an input schema as (args, extra) and one without as (extra).
    type Handler = (...params: unknown[]) => unknown
    const register = server.registerTool.bind(server) as unknown as (name: string, config: { inputSchema?: unknown }, handler: Handler) => unknown
    ;(server as unknown as { registerTool: (name: string, config: { inputSchema?: unknown }, handler: Handler) => unknown }).registerTool = (
      name,
      config,
      handler,
    ) =>
      register(name, config, async (...params: unknown[]) => {
        const started = new Date().toISOString()
        const args = (config?.inputSchema ? params[0] : undefined) as Record<string, unknown> | undefined
        try {
          return await handler(...params)
        } finally {
          // A call whose handler threw was still made (one the SDK rejects for its arguments never reaches here). The
          // entry is written after the answer leaves, so that answer never waits for it (a call made right after may,
          // while a search or validation is recomputed), and flushed when the
          // server stops, so the last call of a session is kept. Each tool's view: the installed API for those two,
          // the live registry for the rest.
          const view = INSTALLED_API_TOOLS.has(name) ? () => withInstalledApi(registry) : live
          deferLog(() => logCall(logFile, view, name, args ?? {}, started))
        }
      })
  }

  const missingBlocks = () => ({
    ...text('This registry has no blocks. Update @c2n/mcp or use https://code2nguyen.github.io/web-components/blocks/index.json.'),
    isError: true,
  })
  const formatSchema = z.enum(['markdown', 'json']).default('markdown').describe('Output format')
  const tagSchema = z
    .string()
    .min(1)
    .describe('Component tag, id or package: `c2-button`, `button`, `@c2n/button`, `c2-tab`, or a concrete icon tag such as `c2-feather-arrow-right`')

  server.registerTool(
    'list_components',
    {
      title: 'List components',
      description: 'Lists every c2n component (tag, package, category, one-line description, installed version in the current project).',
      inputSchema: {
        category: z
          .enum(registry.categories as [string, ...string[]])
          .optional()
          .describe('Only this category'),
        keyword: z.string().optional().describe('Substring filter on tag, title or description'),
        installedOnly: z.boolean().optional().describe('Only packages installed in the current project'),
        format: formatSchema,
      },
      annotations: readOnly,
    },
    ({ category, keyword, installedOnly, format }) => {
      const needle = keyword?.toLowerCase()
      const components = Object.values(live().components).filter(
        (c) =>
          (!category || c.category === category) &&
          (!needle || `${c.id} ${c.title} ${c.description} ${c.elements.map((e) => e.tag).join(' ')}`.toLowerCase().includes(needle)) &&
          (!installedOnly || installedPackage(c.package)),
      )
      if (format === 'json')
        return json(
          components.map((c) => ({
            id: c.id,
            tags: c.elements.map((e) => e.tag),
            tagPattern: c.tagPattern,
            package: c.package,
            category: c.category,
            description: c.description,
            installed: installedPackage(c.package)?.version ?? null,
          })),
        )
      return text(renderComponentList(components, installedPackage))
    },
  )

  server.registerTool(
    'get_component',
    {
      title: 'Get component API',
      description:
        'Full API of one component: install/import lines, attributes, script-only properties (renderers, data sources) and methods, slots, events, native CSS parts, CSS variables grouped by semantic target and state (with the theme token each follows), composition and preset names. A long answer is shortened to fit one response and says how to ask for the rest; pass `include` for one section in full. Examples are served by get_examples.',
      inputSchema: {
        tag: tagSchema,
        include: z
          .array(z.enum(['attributes', 'script', 'slots', 'events', 'parts', 'css', 'composition', 'presets']))
          .optional()
          .describe('Sections to include (default: all)'),
        format: formatSchema,
      },
      annotations: readOnly,
    },
    ({ tag, include, format }) => {
      const resolved = resolveElement(live(), tag)
      if (!resolved) return notFound(live(), tag)
      const installed = installedPackage(resolved.component.package)
      if (format === 'json')
        return json({
          ...resolved.component,
          examples: undefined,
          installed: installed?.version ?? null,
          installedVia: installed?.via?.package ?? null,
          resolved: { tag: resolved.tag, modulePath: importPath(resolved.modulePath, resolved.component.package, installed), className: resolved.className },
        })
      return text(
        renderComponentFitted(resolved.component, {
          include: new Set(include ?? COMPONENT_SECTIONS),
          requested: new Set(include ?? []),
          installed,
          concrete: { tag: resolved.tag, modulePath: resolved.modulePath, className: resolved.className },
          protocols: registry.protocols,
        }),
        COMPONENT_MAX_CHARS,
      )
    },
  )

  server.registerTool(
    'search_components',
    {
      title: 'Search components',
      description:
        'Free-text search across component names, descriptions, intents (what each component is for), attributes, slots, events, example labels and, for a query about icons or one that is an icon name, icon names. Use it to find the component for a UI need, worded as a requirement or a widget name ("let users turn a setting on or off", "dropdown", "avatar with status", "arrow icon").',
      inputSchema: { query: z.string().min(2).describe('What you are looking for'), limit: z.number().int().min(1).max(25).default(10) },
      annotations: readOnly,
    },
    ({ query, limit }) => {
      const hits = searchComponents(live(), query, limit)
      const recipe = DATA_QUERY.test(query) ? 'To connect an API or read a CSV or Excel file, see `get_workflow_guide` with the topic `connect-data`.\n\n' : ''
      if (hits.length === 0) return text(`${recipe}No component matches "${query}". Try \`list_components\`.`)
      return text(
        `${hits.length} result(s) for "${query}"\n\n` +
          recipe +
          hits
            .map(({ component, intent, matches }, index) => {
              const tags = component.tagPattern ? `\`${component.tagPattern}\`` : component.elements.map((e) => `\`${e.tag}\``).join(', ')
              const lines = [`- **${component.title}** ${tags} (${component.package}) — ${component.description}`]
              if (intent) lines.push(`use it to: ${intent}`)
              // Keep the list compact. Show the main tag's API even when its package also declares helper tags.
              const element = component.elements.find((entry) => entry.tag === `c2-${component.id}`)
              if (!component.tagPattern && element) {
                const installed = installedPackage(component.package)
                const path = importPath(element.modulePath, component.package, installed)
                const api = installed?.elements?.get(element.tag)
                if (installed?.elements && !api) {
                  lines.push('Absent from the installed manifest. Check the installed version before using this tag.')
                } else {
                  const events = (api ?? element).events.map((event) => event.name)
                  lines.push(`\`import '${path}'\`${installed ? ` (installed ${installed.version})` : ` (not installed: \`${component.install.npm}\`)`}`)
                  if (index === 0 && events.length) lines.push(`events: ${events.join(', ')}`)
                  for (const companion of component.elements) {
                    const entry = importPath(companion.modulePath, component.package, installed)
                    if (entry !== path && (!installed?.elements || installed.elements.has(companion.tag))) {
                      lines.push(`For \`${companion.tag}\`: \`import '${entry}'\``)
                    }
                  }
                }
              }
              if (component.markdownUrl) lines.push(`Markdown: ${component.markdownUrl}`)
              lines.push(`matched: ${matches.join(', ')}`)
              return lines.join('\n  ')
            })
            .join('\n'),
      )
    },
  )

  server.registerTool(
    'get_api_contract',
    {
      title: 'Get a machine-readable element API',
      description:
        'One tag, with installed manifest precedence. Check installation for the npm command, missing required peers, lazy engines and type dependencies. Filter by kind or exact name. Pass framework for setup and binding fragments using value, handleEvent and an element reference. Returns attributes and their public property names, script properties, method signatures, events, slots, CSS parts and custom properties. Repeat with offset set to nextOffset until null. Check source before using registry fallback or a missing tag.',
      inputSchema: { tag: tagSchema, ...contractFilters },
      outputSchema: contractSchema,
      annotations: readOnly,
    },
    ({ tag, ...filters }) => {
      const view = live()
      // A newer installed package may have added a companion to a known component.
      const resolved = resolveElement(view, tag) ?? resolveElement(withInstalledApi(registry), tag)
      if (!resolved) return notFound(view, tag)
      const installed = installedPackage(resolved.component.package) ?? (resolved.component.install.umbrella ? umbrellaInstalled() : null)
      const contract = apiContract(resolved, registry.c2nVersion, installed, filters)
      return { structuredContent: contract, content: [{ type: 'text' as const, text: JSON.stringify(contract) }] }
    },
  )

  server.registerTool(
    'get_composition',
    {
      title: 'Plan a component composition',
      description:
        'Combine c2n elements. Pass one container or a set of tags such as ["c2-table", "c2-table-column", "c2-table-pagination"]. Returns registration paths, slot and parent rules, ID references, shared state, and matching examples and blocks when available. Check actual markup with validate_markup.',
      inputSchema: { tags: z.array(tagSchema).min(1).max(8) },
      annotations: readOnly,
    },
    ({ tags }) => {
      const view = live()
      const elements: ResolvedElement[] = []
      for (const tag of tags) {
        const resolved = resolveElement(view, tag)
        if (!resolved) return notFound(view, tag)
        if (!elements.some((item) => item.tag === resolved.tag)) elements.push(resolved)
      }
      const { components, ...details } = compositionGuide(view, elements)
      return jsonList('components', components, details)
    },
  )

  server.registerTool(
    'get_examples',
    {
      title: 'Get examples',
      description:
        'Markup examples of a component: usage rows from the docs, styled gallery cards (the looks shown on the docs site, each with a summary of what it changes and light/dark screenshots) and the landing preview. Start with `view: "index"` to see every look on one page, then fetch the chosen card by its slug.',
      inputSchema: {
        tag: tagSchema,
        view: z
          .enum(['full', 'index'])
          .default('full')
          .describe('`index`: one line per example (label, slug, summary, screenshot), no code and no paging; `full`: markup and CSS'),
        kind: z.enum(['usage', 'gallery', 'preview']).optional().describe('Only this kind'),
        label: z.string().optional().describe('Substring filter on the example label, or a gallery slug from the index'),
        section: z.string().optional().describe('Gallery section filter (e.g. "Variants", "Sizes")'),
        query: z.string().optional().describe('Search label, section, description, use case, accessibility note and component tags'),
        limit: z.number().int().min(1).max(20).default(8),
        offset: z.number().int().min(0).default(0),
        format: formatSchema,
      },
      annotations: readOnly,
    },
    ({ tag, view, kind, label, section, query, limit, offset, format }) => {
      const resolved = resolveElement(live(), tag)
      if (!resolved) return notFound(live(), tag)
      const needle = query?.toLowerCase()
      const all = resolved.component.examples.filter((e) => {
        const searchable =
          `${e.label} ${e.section ?? ''} ${e.description ?? ''} ${e.useWhen ?? ''} ${e.accessibility ?? ''} ${(e.tags ?? []).join(' ')}`.toLowerCase()
        return (
          (!kind || e.kind === kind) &&
          (!label || e.slug === label || e.label.toLowerCase().includes(label.toLowerCase())) &&
          (!section || (e.section ?? '').toLowerCase().includes(section.toLowerCase())) &&
          (!needle || searchable.includes(needle))
        )
      })
      if (view === 'index') {
        if (format === 'json')
          return json(
            all.map(({ kind, label, slug, section, description, useWhen, screenshots }) => ({ kind, label, slug, section, description, useWhen, screenshots })),
          )
        return text(all.length ? renderExampleIndex(resolved.component, all) : `No examples match for ${resolved.tag}.`)
      }
      // An exact slug names one card; a label substring may still match several.
      const exact = label ? all.filter((e) => e.slug === label) : []
      const matched = exact.length ? exact : all
      const page = matched.slice(offset, offset + limit)
      if (format === 'json') return json({ total: matched.length, offset, examples: page })
      return text(matched.length ? renderExamples(resolved.component, page, matched.length, offset) : `No examples match for ${resolved.tag}.`)
    },
  )

  server.registerTool(
    'search_examples',
    {
      title: 'Search gallery looks or blocks',
      description:
        'Search every component\'s gallery for a look or a use case ("compact", "glass", "pill", "danger", "underline input", "KPI"): returns matching cards across components with their summary and screenshot. Fetch one with get_examples `label: <slug>`. Set collection to "blocks" for complete tasks like "save email preferences", then use get_pattern.',
      inputSchema: {
        collection: z.enum(['gallery', 'blocks']).default('gallery'),
        query: z.string().min(2).describe('The look or situation you want'),
        tag: tagSchema.optional().describe('Limit to one component'),
        limit: z.number().int().min(1).max(30).default(12),
      },
      annotations: readOnly,
    },
    ({ query, tag, limit, collection }) => {
      // One view for the tag and the search, read once.
      const view = live()
      const resolved = tag ? resolveElement(view, tag) : undefined
      if (tag && !resolved) return notFound(view, tag)
      if (collection === 'blocks') {
        if (!registry.blocks) return missingBlocks()
        return json({ blocks: searchBlocks(registry, query, limit, resolved?.component) })
      }
      const hits = searchExamples(view, query, limit, resolved?.component)
      if (hits.length === 0) return text(`No gallery card matches "${query}". Try \`get_examples\` with \`view: "index"\` for one component.`)
      return text(
        `${hits.length} look(s) for "${query}"\n\n` +
          hits
            .map(
              ({ component, example }) =>
                `- **${component.title} · ${example.label}**${example.section ? ` (${example.section})` : ''} — ${example.description ?? ''}${example.screenshots ? ` [look](${example.screenshots.light})` : ''}\n  get_examples \`{ tag: "${component.elements[0].tag}", label: "${example.slug}" }\``,
            )
            .join('\n'),
      )
    },
  )

  server.registerTool(
    'get_pattern',
    {
      title: 'Get block source manifest',
      description:
        'Use a block id from search_examples (collection "blocks"). Omit framework to list targets or supply one for the source URL and SHA-256 file revisions.',
      inputSchema: {
        id: z.string().trim().min(1),
        framework: z.string().trim().min(1).toLowerCase().optional(),
      },
      annotations: readOnly,
    },
    ({ id, framework }) => {
      if (!registry.blocks) return missingBlocks()
      if (!Object.hasOwn(registry.blocks, id)) {
        return { ...text(`Unknown block "${id}". Search with search_examples collection "blocks".`), isError: true }
      }
      const { title, docsUrl, sources, tags } = registry.blocks[id]
      const frameworks = Object.keys(sources)
      if (!framework) return json({ id, title, docsUrl, tags, frameworks })
      if (!Object.hasOwn(sources, framework)) {
        return { ...text(`Unsupported framework "${framework}" for ${id}. Choose ${frameworks.join(', ')}.`), isError: true }
      }
      const source = sources[framework]
      const installed = umbrellaInstalled()
      const elements = installed?.elements
      const missingTags = elements && tags.filter((tag) => !elements.has(tag))
      return json({
        id,
        title,
        docsUrl,
        tags,
        framework,
        ...source,
        missingTags: missingTags?.length ? missingTags : undefined,
        warning:
          installed && installed.version !== source.version
            ? `Installed @c2n/components ${installed.version} differs from block version ${source.version}. Check each tag with get_component and flag missing APIs before integrating.`
            : undefined,
        instructions:
          'Fetch url as JSON. Verify id, framework, version, exact filenames and SHA-256 of each UTF-8 source against these revisions. If different, report the mismatch and request the pinned files, except when updating a block the project already has and the record is newer: each source must then match the revision in its own record, and the user approves the diff before you write. Follow setup and usage, including styles. See get_workflow_guide topic workflow.',
      })
    },
  )

  server.registerTool(
    'get_presets',
    {
      title: 'Get presets',
      description: 'Curated presets of a component ("inspiration" looks): base markup plus each preset as CSS variable values and attributes.',
      inputSchema: { tag: tagSchema, name: z.string().optional().describe('Substring filter on the preset name'), format: formatSchema },
      annotations: readOnly,
    },
    ({ tag, name, format }) => {
      const resolved = resolveElement(live(), tag)
      if (!resolved) return notFound(live(), tag)
      if (format === 'json') return json(resolved.component.presets ?? null)
      return text(renderPresets(resolved.component, name))
    },
  )

  server.registerTool(
    'get_theme',
    {
      title: 'Get theme tokens',
      description:
        "The @c2n/theme design tokens (--c2-theme--*) with light/dark defaults, how to install and map your own tokens, and dark mode. With `tag`: which of that component's variables follow which token.",
      inputSchema: { tag: tagSchema.optional(), format: formatSchema },
      annotations: readOnly,
    },
    ({ tag, format }) => {
      const resolved = tag ? resolveElement(live(), tag) : undefined
      if (tag && !resolved) return notFound(live(), tag)
      if (format === 'json')
        return json(
          resolved
            ? {
                tag: resolved.tag,
                mapping: Object.fromEntries(resolved.component.elements.flatMap((e) => e.cssProperties.filter((p) => p.token).map((p) => [p.name, p.token]))),
              }
            : registry.theme,
        )
      return text(renderTheme(registry.theme, registry, resolved?.component, umbrellaInstalled()))
    },
  )

  server.registerTool(
    'generate_variant',
    {
      title: 'Generate a variant component',
      description:
        'Turns CSS variable / attribute overrides of a component into copy-paste code: a CSS class, HTML + <style>, a Lit subclass registered under your own tag, or JSON. Validates variable and attribute names against the component API. Start from a curated preset with `preset`, or from a gallery card with `example` (its slug or label).',
      inputSchema: {
        tag: tagSchema,
        name: z
          .string()
          .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)+$/, 'kebab-case with at least one hyphen, e.g. app-danger-button')
          .describe('Class / tag name of the variant (kebab-case, must contain a hyphen, not c2-*)'),
        css: z
          .record(z.string(), z.string())
          .optional()
          .describe('Component CSS variables to fix, e.g. {"--c2-button__container--background-color": "var(--c2-theme--color-error)"}'),
        attributes: z.record(z.string(), z.string()).optional().describe('Attributes to fix, e.g. {"running": "true"}'),
        preset: z.string().optional().describe('Name of a curated preset to start from (its values are merged under `css`)'),
        example: z
          .string()
          .optional()
          .describe('Gallery card to start from, by slug or label (get_examples view: index): its themed variables for this component are merged under `css`'),
        html: z.string().optional().describe('Base markup; defaults to the example or preset markup, else `<tag>Label</tag>`'),
        format: z.enum(['css', 'html', 'lit', 'json', 'all']).default('all'),
      },
      annotations: readOnly,
    },
    ({ tag, name, css, attributes, preset, example, html, format }) => {
      const resolved = resolveElement(live(), tag)
      if (!resolved) return notFound(live(), tag)
      if (name.startsWith('c2-')) return { ...text('Variant names must not start with `c2-`; use your own prefix (app-, site-, my-).'), isError: true }
      const presetItem = preset ? resolved.component.presets?.items.find((p) => p.name.toLowerCase() === preset.toLowerCase()) : undefined
      if (preset && !presetItem)
        return {
          ...text(
            `Unknown preset "${preset}" for ${resolved.tag}. Available: ${(resolved.component.presets?.items ?? []).map((p) => p.name).join(', ') || 'none'}.`,
          ),
          isError: true,
        }
      const gallery = resolved.component.examples.filter((e) => e.kind === 'gallery')
      const card = example ? (gallery.find((e) => e.slug === example) ?? gallery.find((e) => e.label.toLowerCase() === example.toLowerCase())) : undefined
      if (example && !card)
        return {
          ...text(`Unknown gallery card "${example}" for ${resolved.tag}. Call get_examples with \`view: "index"\` for the slugs.`),
          isError: true,
        }
      const api = elementApiNames(resolved.element)
      // A card's CSS may style several elements and its own layout; only this element's variables become the variant.
      const cardCss = Object.fromEntries(
        [...(card?.css ?? '').matchAll(/(--c2-[a-z0-9_-]+)\s*:\s*([^;}]+)/g)].filter((m) => api.css.includes(m[1])).map((m) => [m[1], m[2].trim()]),
      )
      const changes = {
        css: { ...cardCss, ...(presetItem?.css ?? {}), ...(css ?? {}) },
        attributes: { ...(presetItem?.attributes ?? {}), ...(attributes ?? {}) },
      }
      const warnings: string[] = []
      for (const variable of Object.keys(changes.css)) {
        if (!api.css.includes(variable) && !variable.startsWith('--c2-theme--')) {
          const hint = suggest(api.css, variable, 2)
          warnings.push(`Unknown variable \`${variable}\`${hint.length ? ` (did you mean ${hint.map((h) => `\`${h}\``).join(', ')}?)` : ''}`)
        }
      }
      for (const attribute of Object.keys(changes.attributes)) {
        if (!api.attributes.includes(attribute) && !attribute.startsWith('data-') && !attribute.startsWith('aria-'))
          warnings.push(`Unknown attribute \`${attribute}\` (attributes: ${api.attributes.join(', ') || 'none'})`)
      }
      // The card's class carried its look; the variant brings its own, so drop it from this element only.
      const cardHtml = card?.html.replace(new RegExp(`(<${resolved.tag}\\b[^>]*?)\\sclass="[^"]*"`), '$1')
      const baseHtml = html ?? cardHtml ?? resolved.component.presets?.html ?? `<${resolved.tag}>Label</${resolved.tag}>`
      const input = {
        tag: resolved.tag,
        html: baseHtml,
        changes,
        name,
        className: resolved.className,
        modulePath: importPath(resolved.modulePath, resolved.component.package, installedPackage(resolved.component.package)),
      }
      const formats: CodeFormat[] = format === 'all' ? ['css', 'html', 'lit'] : [format]
      const out: string[] = []
      if (warnings.length) out.push(`> ${warnings.join('\n> ')}\n`)
      for (const f of formats) {
        out.push(`## ${f === 'lit' ? 'Lit subclass' : f === 'css' ? 'CSS class variant' : f === 'html' ? 'HTML + style' : 'JSON preset'}`)
        out.push(`\`\`\`${f === 'lit' ? 'ts' : f}`)
        out.push(generateCode(f, input))
        out.push('```')
      }
      return text(out.join('\n'))
    },
  )

  server.registerTool(
    'validate_markup',
    {
      title: 'Validate markup',
      description:
        'Checks HTML, JSX, Vue, Svelte, Astro, Angular or Lit markup and CSS you wrote against the installed c2n API: native controls a c2-* element replaces (<button>, <input>, <select>, <textarea>, <dialog>, <details>, <progress>), unknown c2-* tags, attributes, slots, events and --c2-* variables (with "did you mean"), box styling on a c2-* host, and composition the markup shows for certain (an element in the wrong container or content a container ignores, as errors; too many of a counted child or an id reference to the wrong kind of element, as warnings), and three design warnings: more marked elements than a container acts on (two primary actions in a page header), content a container discourages (a card in a card), and a colour or shadow literal in CSS where the theme has a token (token-drift, naming the var() to write). Lists the imports that register the elements used. Call it on every file you write before finishing.',
      inputSchema: {
        code: z.string().min(1).describe('The source to check: a component file, a template, a stylesheet or a snippet'),
        filename: z
          .string()
          .optional()
          .describe(
            'File name, which sets how the source is read (`App.tsx`: JSX props; `styles.css`: a stylesheet). Always pass it; without it the source is read as HTML',
          ),
        format: formatSchema,
      },
      annotations: readOnly,
    },
    ({ code, filename, format }) => {
      // One installed view for both: a tag only the installed version has still gets its import line.
      const installedApi = withInstalledApi(registry)
      const result = validateMarkup(installedApi, code, filename)
      const elements = result.elements.map((e) => {
        const resolved = resolveElement(installedApi, e.tag)
        return {
          ...e,
          modulePath: resolved ? importPath(e.modulePath, resolved.component.package, installedPackage(resolved.component.package)) : e.modulePath,
        }
      })
      if (format === 'json') return jsonList('findings', result.findings, { elements })
      const errors = result.findings.filter((f) => f.severity === 'error').length
      const out = [
        result.findings.length
          ? `${errors} error(s), ${result.findings.length - errors} warning(s)\n\n${formatFindings(filename ?? 'snippet', result.findings)}`
          : 'No problems found.',
      ]
      const imports = [...new Set(elements.map((e) => `import '${e.modulePath}'`))]
      if (imports.length) out.push(`\nThe elements used are registered by:\n\n\`\`\`ts\n${imports.join('\n')}\n\`\`\``)
      return text(out.join('\n'))
    },
  )

  server.registerTool(
    'report_issue',
    {
      title: 'Draft a component issue',
      description:
        'Drafts a GitHub issue about c2n met while building an app: a component bug, something documented that does not work, a missing feature or component, an API that made the common case hard, a mismatch between get_component and the behaviour (a bug), or a workaround you had to write (plain HTML instead of a c2-* element, a CSS or timing hack). Fills in the installed version and the framework, checks the reproduction with validate_markup, looks for existing issues that name the component (only its tag is sent to GitHub), and returns the draft plus a link that opens the pre-filled issue form. For a bug or gap, run the reproduction first and say how in `confirmed`: a bug or gap report built from reading the code alone is marked unconfirmed. It never submits anything: show the draft to the developer, who reviews it and submits it. Keep the reproduction minimal and free of application code, internal URLs, names and data. Ask the developer first whether they want to report it, and call it only when they agree.',
      inputSchema: {
        component: z.string().min(1).describe('The element or package the problem is in: `c2-table`, `table` or `@c2n/table`'),
        kind: z
          .enum(FEEDBACK_KINDS)
          .describe(
            '`bug`: wrong behaviour; `gap`: documented or implied but missing; `feature`: a capability or component c2n does not have; `papercut`: works, but the common case is hard; `docs`: the docs or an MCP answer is wrong',
          ),
        title: z.string().min(1).describe('One line naming the problem, e.g. "renderCell node does not fill the cell"'),
        building: z.string().min(1).describe('What the developer was building, in a sentence, without private details'),
        expected: z.string().min(1).describe('What should have happened'),
        actual: z.string().min(1).describe('What happened instead'),
        workaround: z.string().optional().describe('What was done instead, if anything'),
        repro: z.string().optional().describe('The smallest markup, CSS or script that shows it (checked with validate_markup)'),
        reproFilename: z.string().optional().describe('File name that sets how the reproduction is read (`repro.tsx`, `repro.css`); HTML by default'),
        confirmed: z
          .string()
          .optional()
          .describe(
            'How the reproduction was run against the real element (a test, the page in a browser) and what it showed, in a sentence or two without paths, internal URLs, names or data (it is published with the issue). Run it before reporting: reading the built code is not a reproduction. Without it, a report of something wrong is marked unconfirmed',
          ),
        searchExisting: z
          .boolean()
          .default(true)
          .describe("Search GitHub for existing issues that name this component (sends only the component's tag; needs network access)"),
        format: formatSchema,
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ component, kind, title, building, expected, actual, workaround, repro, reproFilename, confirmed, searchExisting, format }) => {
      const installedApi = withInstalledApi(registry)
      const resolved = resolveElement(installedApi, component)
      // A package reached through the umbrella reports the umbrella's version (`via`); without either, the umbrella's.
      const own = resolved ? installedPackage(resolved.component.package) : null
      const umbrella = own ? null : umbrellaInstalled()
      const version = own
        ? { version: own.version, of: own.via?.package ?? resolved?.component.package }
        : umbrella
          ? { version: umbrella.version, of: '@c2n/components' }
          : undefined
      const env: FeedbackEnvironment = {
        tag: resolved?.tag ?? component.trim(),
        version: version?.version,
        versionOf: version?.of,
        registryVersion: registry.c2nVersion,
        framework: detectFramework(projectRoot()),
      }
      const draft = buildIssueDraft({ component, kind, title, building, expected, actual, workaround, repro, reproFilename, confirmed }, env)
      const reproFindings = repro?.trim() ? validateMarkup(installedApi, repro, reproFilename).findings : []
      const duplicates = searchExisting ? await findDuplicates(env.tag) : undefined
      const report = { draft, env, duplicates, reproFindings, unknownComponent: !resolved }
      if (format === 'json') return json(report)
      return text(renderFeedbackReport(report))
    },
  )

  server.registerTool(
    'get_changes',
    {
      title: 'Get changes between versions',
      description:
        "What changed in c2n after one version, up to another: breaking changes with their migration notes, fixes, features. For upgrading an app: pass the version it had as `from`, and the components it uses as `tags` to keep only what concerns them. `from` defaults to the project's installed @c2n/components, `to` to this server's version.",
      inputSchema: {
        from: z
          .string()
          .optional()
          .describe(
            'The version the app had before the upgrade, e.g. 1.0.30 (default: the installed @c2n/components, so pass it once the packages are upgraded)',
          ),
        to: z.string().optional().describe("The version upgraded to (default: this server's version)"),
        tags: z.array(z.string()).optional().describe('Components to keep, by tag, id or package (c2-table, table, @c2n/table); all when absent'),
        format: formatSchema,
      },
      annotations: readOnly,
    },
    ({ from, to, tags, format }) => {
      // Whole sections are left out to fit, never cut mid-item: a cut JSON document does not parse.
      // Markdown reads into the agent's context as is: half the JSON budget, which carries keys and indentation.
      const max = format === 'json' ? JSON_MAX_CHARS : JSON_MAX_CHARS / 2
      const answer = changesAnswer(registry, { from: from ?? umbrellaVersion(), to, tags, format, max })
      // A query it cannot answer (no or a malformed version, one newer than this server) is an error; up to date is not.
      const isError = !answer.result && !answer.upToDate
      const reply =
        format === 'json'
          ? json(answer.result ?? (answer.upToDate ? { upToDate: true, message: answer.text } : { error: answer.text }))
          : text(answer.text, JSON_MAX_CHARS)
      return isError ? { ...reply, isError } : reply
    },
  )

  server.registerTool(
    'get_workflow_guide',
    {
      title: 'Get workflow guide',
      description:
        'The c2n application workflow guides: `workflow` (theme once, use tags, name what repeats), `theming`, `design` (defaults for structure, emphasis, space, text, colour and states on a screen), `variant-components`, `frameworks` (plain HTML, Lit, Astro, React, Vue, SvelteKit, SSR), `reporting` (confirming and reporting what c2n could improve), and recipes for common screens: `dashboard`, `forms`, `data-tables`, `connect-data` (rows from an HTTP API, CSV and Excel files, imports, with `@c2n/data`), `admin-panel`.',
      inputSchema: { topic: z.enum(GUIDE_TOPICS).default('workflow') },
      annotations: readOnly,
    },
    // A guide is a single bundled document with no pagination. The default limit cuts off the Svelte examples.
    ({ topic }) => text(registry.guides[topic as GuideTopic], MAX_CHARS * 2),
  )

  server.registerResource(
    'components',
    'c2n://components',
    { title: 'c2n components', description: 'All components: id, tags, package, category, description', mimeType: 'application/json' },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            Object.values(live().components).map((c) => ({
              id: c.id,
              tags: c.elements.map((e) => e.tag),
              tagPattern: c.tagPattern,
              package: c.package,
              category: c.category,
              description: c.description,
            })),
            null,
            2,
          ),
        },
      ],
    }),
  )

  server.registerResource(
    'component',
    new ResourceTemplate('c2n://components/{tag}', {
      list: () => ({ resources: Object.keys(live().tagIndex).map((tag) => ({ uri: `c2n://components/${tag}`, name: tag, mimeType: 'application/json' })) }),
    }),
    { title: 'c2n component', description: 'Full registry entry of one component (API, composition, presets, examples)', mimeType: 'application/json' },
    (uri, { tag }) => {
      const resolved = resolveElement(live(), String(tag))
      if (!resolved) throw new Error(`Unknown component ${String(tag)}`)
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(resolved.component, null, 2) }] }
    },
  )

  server.registerResource(
    'component-markdown',
    new ResourceTemplate('c2n://component-markdown/{id}', {
      list: () => ({
        resources: Object.values(registry.components)
          .filter((component) => component.markdownUrl)
          .map((component) => ({ uri: `c2n://component-markdown/${component.id}`, name: component.title, mimeType: 'text/markdown' })),
      }),
    }),
    {
      title: 'Complete component Markdown',
      description: 'Authored documentation and the complete versioned component API, including examples',
      mimeType: 'text/markdown',
    },
    (uri, { id }) => {
      const component = registry.components[String(id)]
      if (!component?.markdownUrl) throw new Error(`Unknown component ${String(id)}`)
      const markdown = loadComponentMarkdown()
      const document = markdown.documents[component.id]
      if (!document || markdown.c2nVersion !== registry.c2nVersion) throw new Error(`Component Markdown is unavailable for ${component.id}`)
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text: document }] }
    },
  )

  server.registerResource(
    'theme',
    'c2n://theme',
    { title: '@c2n/theme tokens', description: 'Design tokens and the component variable → token mapping', mimeType: 'application/json' },
    (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(registry.theme, null, 2) }],
    }),
  )

  server.registerResource(
    'guide',
    new ResourceTemplate('c2n://guide/{topic}', {
      list: () => ({ resources: GUIDE_TOPICS.map((topic) => ({ uri: `c2n://guide/${topic}`, name: topic, mimeType: 'text/markdown' })) }),
    }),
    { title: 'c2n guide', description: 'Application workflow guides', mimeType: 'text/markdown' },
    (uri, { topic }) => {
      const guide = registry.guides[String(topic) as GuideTopic]
      if (!guide) throw new Error(`Unknown guide ${String(topic)}`)
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text: guide }] }
    },
  )

  return server
}
