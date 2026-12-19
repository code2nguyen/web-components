/** Full documentation exports share the MCP registry's unabridged API renderer. */
import { COMPONENT_SECTIONS, renderComponent } from './render.ts'
import { resolveElement } from './registry.ts'
import type { ComponentEntry, Registry } from './registry-types.ts'

/** Hydration directives belong to the docs examples, not to the HTML an application copies. */
export function stripAstroDirectives(html: string): string {
  return html.replace(/\s+client:[a-z]+(?:="[^"]*")?/g, '')
}

/**
 * The authored MDX uses Markdown prose, fenced code and standalone Astro example islands.
 * Preserve the authored text and code while removing site-only imports, fence metadata and
 * the island invocation itself. Framework-specific code in ordinary CodeBlock fences is kept.
 */
export function authoredMarkdown(body: string, docsUrl: string): string {
  const output: string[] = []
  let fence: { marker: string; portableHtml: boolean } | undefined
  let importing = false
  let comment = false
  const lines = body.split(/\r?\n/)
  for (const line of lines) {
    if (fence) {
      const closing = line.trim()
      if (closing.startsWith(fence.marker) && [...closing].every((char) => char === fence!.marker[0])) {
        output.push(line)
        fence = undefined
      } else {
        output.push(fence.portableHtml ? stripAstroDirectives(line) : line)
      }
      continue
    }
    const opening = /^(\s{0,3})(`{3,}|~{3,})([^\s`~]*)(.*)$/.exec(line)
    if (opening) {
      const [, indent, marker, language, meta] = opening
      fence = { marker, portableHtml: language === 'html' && /\btag=(?:UsageBlock|MdxCodeBlock)\b/.test(meta) }
      output.push(indent + marker + language)
      continue
    }
    if (importing || /^\s*import\s/.test(line)) {
      importing = !/(?:\bfrom\s+|^\s*import\s+)['"][^'"]+['"]\s*;?\s*$/.test(line)
      continue
    }
    if (comment || /^\s*\{\/\*/.test(line)) {
      comment = !line.includes('*/}')
      continue
    }
    // Standalone Astro islands and the icon page's ApiTable are represented by Markdown examples and API below.
    if (/^\s*<[A-Z][\w.]*\b.*(?:\/\s*>|><\/[A-Z][\w.]*>)\s*$/.test(line)) continue
    if (/^#\s+/.test(line)) continue
    const prose = line.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    output.push(
      prose.replace(/\]\((\/web-components\/[^)\s]+|\.\.?\/[^)\s]+)\)/g, (_, href: string) => `](${new URL(href, `${docsUrl.replace(/\/$/, '')}/`).href})`),
    )
  }
  return output.join('\n').trim()
}

function codeFence(language: string, value: string): string {
  const marker = '`'.repeat(Math.max(3, ...[...value.matchAll(/`+/g)].map((match) => match[0].length + 1)))
  return `${marker}${language}\n${value}\n${marker}`
}

/** One versioned reference per docs page, with authored code, the complete manifest API and a gallery starting point. */
export function renderComponentMarkdown(registry: Registry, component: ComponentEntry, body: string): string {
  const concrete = component.tagPattern ? resolveElement(registry, component.id) : undefined
  const reference = renderComponent(component, {
    include: new Set(COMPONENT_SECTIONS),
    installed: null,
    concrete,
    protocols: registry.protocols,
    documentation: { version: registry.c2nVersion, body: authoredMarkdown(body, component.docsUrl) },
  })
  const sections = [reference.trim()]
  if (component.hasGallery) {
    const example = component.examples.find((item) => item.kind === 'gallery' && item.isDefault)
    const gallery = [`## Gallery\n\n[View all styled examples](${component.docsUrl}/gallery/).`]
    if (example) {
      gallery.push('', `### ${example.label}`, '', codeFence('html', example.html))
      if (example.css) gallery.push('', codeFence('css', example.css))
    }
    sections.push(gallery.join('\n'))
  }
  if (component.icons?.length) sections.push(`## Available icon names\n\n${component.icons.map((name) => `\`${name}\``).join(', ')}`)
  return sections.join('\n\n') + '\n'
}

/** Check the manifest surface against the generated API section, independently of the authored prose. */
export function missingMarkdownApi(component: ComponentEntry, document: string): string[] {
  const section = document.lastIndexOf('\n## API reference\n')
  if (section < 0) return ['API reference']
  const api = document.slice(section)
  const names = new Set(
    component.elements.flatMap((element) => [
      ...element.attributes.map(({ name }) => name),
      ...element.slots.map(({ name }) => name || '(default)'),
      ...element.events.map(({ name }) => name),
      ...element.cssParts.map(({ name }) => name),
      ...element.cssProperties.map(({ name }) => name),
      ...(element.scriptApi ?? []).map(({ kind, name }) => (kind === 'method' ? `${name}()` : name)),
    ]),
  )
  return [...names].filter((name) => !api.includes(`\`${name}\``))
}
