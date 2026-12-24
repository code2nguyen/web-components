import { grammarMatcher } from './lib/validate-grammar.ts'
import { importPath, installedPackage, umbrellaInstalled } from './installed.ts'
import type { ResolvedElement } from './registry.ts'
import type { Example, Registry } from './registry-types.ts'
import { renderGrammar } from './render.ts'

// Look across pages: a usage row on a third component can demonstrate the whole combination.
function sharedExample(registry: Registry, tags: string[], pages: Set<string>) {
  let best: { page: string; example: Example; rank: number } | undefined
  for (const page of Object.values(registry.components)) {
    for (const example of page.examples) {
      if (!tags.every((tag) => example.html.includes('<' + tag))) continue
      const present = new Set([...example.html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(c2-[a-z0-9-]+)(?=[\s/>])/g)].map((match) => match[1]))
      if (!tags.every((tag) => present.has(tag))) continue
      // Prefer a requested page, then a usage example, then the shortest markup.
      const rank = (pages.has(page.id) ? 0 : 2) + (example.kind === 'usage' ? 0 : 1)
      if (!best || rank < best.rank || (rank === best.rank && example.html.length < best.example.html.length)) best = { page: page.id, example, rank }
    }
  }
  if (!best) return undefined
  const { kind, label, slug, html, accessibility } = best.example
  return { get_examples: { tag: best.page, kind, label: slug ?? label }, accessibility, html: html.length <= 2400 ? html : undefined }
}

export function compositionGuide(registry: Registry, elements: ResolvedElement[]) {
  const tags = elements.map((item) => item.tag)
  const components = elements.map(({ tag, element, component, modulePath }) => {
    const installed = installedPackage(component.package) ?? umbrellaInstalled()
    const api = installed?.elements?.get(tag)
    const rules = renderGrammar(element.grammar ?? {}, registry.protocols)
    if (!element.grammar?.accepts?.length && element === component.elements[0] && component.composition.slotted.length)
      rules.push('Slotted children: ' + component.composition.slotted.join(', '))
    return {
      tag,
      modulePath: importPath(modulePath, component.package, installed),
      installed: installed?.version,
      warning:
        installed?.elements && !api && !component.tagPattern
          ? 'Missing from the installed manifest. Verify availability before use.'
          : installed && installed.version !== registry.c2nVersion
            ? 'Registry rules and examples may differ from the installed API.'
            : undefined,
      slots: api?.slots ?? element.slots,
      rules,
    }
  })
  const matches = grammarMatcher(registry)
  const placements = []
  for (const { tag, element } of elements) {
    for (const { slot, match, min, max, note } of element.grammar?.accepts ?? []) {
      // A wildcard allows arbitrary content. It does not recommend a particular child.
      const specific = match.filter((option) => !('any' in option))
      const children = tags.filter((child) => child !== tag && matches(child, specific))
      if (children.length) placements.push({ container: tag, slot, children, min, max, note })
    }
  }
  const sharedState = elements.flatMap(({ tag, element }) =>
    (element.grammar?.provides ?? []).flatMap((protocol) => {
      const consumers = elements.filter((other) => other.tag !== tag && other.element.grammar?.consumes?.includes(protocol)).map((other) => other.tag)
      return consumers.length ? [{ protocol, provider: tag, consumers }] : []
    }),
  )
  const example = sharedExample(registry, tags, new Set(elements.map((item) => item.component.id)))
  const blocks = Object.values(registry.blocks ?? {})
    .filter((block) => tags.every((tag) => block.tags.includes(tag)))
    .map((block) => block.id)
  return {
    components,
    placements,
    sharedState,
    example,
    blocks,
    registryVersion: registry.c2nVersion,
    guidance:
      'Placements list alternatives per slot. Counts apply to the group. Keep shared state on the provider when consumers are inside it. Examples and blocks show co-occurrence only. Check placement and ID references with validate_markup. Use get_pattern for block source.',
  }
}
