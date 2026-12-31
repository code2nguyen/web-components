/**
 * The composition grammar on its way from the manifests to the registry: an element's grammar merged along its
 * superclass chain, and the table of protocols with who provides and who consumes each. The tags themselves are
 * parsed by the CEM plugin (`scripts/cem-plugin-customize/grammar.js`); see docs/planning/COMPOSITION-GRAMMAR.md.
 */
import type { ComponentEntry, ElementGrammar, Protocol } from '../src/registry-types.ts'

const LISTS = ['accepts', 'parents', 'reads', 'references', 'avoids'] as const
const NAMES = ['provides', 'consumes'] as const

/**
 * One grammar from an element's own and its superclasses' (nearest first). A subclass adds to what it inherits:
 * `c2-group-table` takes `c2-table`'s columns and its pager. An entry stated twice is kept once. What a subclass says
 * of a slot replaces what it inherits for that slot: `c2-matrix-board` extends the kanban and draws its own columns,
 * so its default slot is not the kanban's. A count of 0 takes an inherited slot away (`c2-chat-history` shows no
 * messages written as children): it reaches the registry as content to avoid, never as a place to put something.
 */
export function mergeGrammar(chain: (ElementGrammar | undefined)[]): ElementGrammar | undefined {
  const merged: ElementGrammar = {}
  const seen = new Set<string>()
  const settled = new Set<string>()
  for (const grammar of chain) {
    if (!grammar) continue
    for (const key of LISTS) {
      for (const entry of grammar[key] ?? []) {
        if (key === 'accepts' && settled.has((entry as { slot: string }).slot)) continue
        const id = `${key}:${JSON.stringify(entry)}`
        if (seen.has(id)) continue
        seen.add(id)
        ;((merged[key] ??= []) as unknown[]).push(entry)
      }
    }
    // The slots this class spoke of are settled for the classes above it.
    for (const accept of grammar.accepts ?? []) settled.add(accept.slot)
    for (const key of NAMES) {
      for (const name of grammar[key] ?? []) if (!merged[key]?.includes(name)) (merged[key] ??= []).push(name)
    }
  }
  const refused = merged.accepts?.filter((accept) => accept.max === 0) ?? []
  if (refused.length) {
    merged.accepts = merged.accepts!.filter((accept) => accept.max !== 0)
    if (!merged.accepts.length) delete merged.accepts
    merged.avoids = [
      ...(merged.avoids ?? []),
      ...refused.map(({ slot, match, note }) => ({ match, on: 'child' as const, slot, reason: note ?? 'it is not shown there' })),
    ]
  }
  return Object.keys(merged).length ? merged : undefined
}

/** The tags an element takes as slotted children, without those its grammar says a slot does not show. */
export function shownChildren(tags: string[], grammar: ElementGrammar | undefined): string[] {
  const refused = (grammar?.avoids ?? []).filter((avoid) => avoid.slot).flatMap((avoid) => avoid.match)
  return tags.filter((tag) => !refused.some((match) => 'tag' in match && match.tag === tag))
}

/**
 * Every protocol an element provides or consumes, with its providers and consumers. `describe` returns what is
 * known about a protocol the core defines (its module and doc comment); a context a component declares for its own
 * children (`accordion`, `radio-group`) has neither.
 */
export function protocolsOf(
  components: Iterable<Pick<ComponentEntry, 'elements'>>,
  describe: (name: string) => Pick<Protocol, 'description' | 'module'> | undefined = () => undefined,
): Record<string, Protocol> {
  const protocols: Record<string, Protocol> = {}
  const entry = (name: string) => (protocols[name] ??= { ...describe(name), providers: [], consumers: [] })
  for (const component of components) {
    for (const element of component.elements) {
      for (const name of element.grammar?.provides ?? []) if (!entry(name).providers.includes(element.tag)) entry(name).providers.push(element.tag)
      for (const name of element.grammar?.consumes ?? []) if (!entry(name).consumers.includes(element.tag)) entry(name).consumers.push(element.tag)
    }
  }
  for (const protocol of Object.values(protocols)) {
    protocol.providers.sort()
    protocol.consumers.sort()
  }
  return Object.fromEntries(Object.entries(protocols).sort(([a], [b]) => a.localeCompare(b)))
}

/**
 * Protocols only one side takes part in: a provider nobody consumes, or consumers with no provider. Either the
 * detection missed a side (it then needs a written `@provides` or `@consumes`), or a component enrolls in a contract
 * nothing offers. Each is one line for the registry build to fail on.
 */
export function oneSidedProtocols(protocols: Record<string, Protocol>): string[] {
  return Object.entries(protocols).flatMap(([name, protocol]) => {
    if (protocol.providers.length && protocol.consumers.length) return []
    const [has, lacks, tags] = protocol.providers.length ? ['a provider', 'no consumer', protocol.providers] : ['consumers', 'no provider', protocol.consumers]
    return [
      `protocol '${name}' has ${has} (${tags.slice(0, 3).join(', ')}${tags.length > 3 ? ', …' : ''}) and ${lacks}: add the missing @provides or @consumes tag`,
    ]
  })
}

/** The doc comment that opens a contract module: the first block comment, as one paragraph. */
export function contractDescription(source: string): string | undefined {
  const block = /\/\*\*([\s\S]*?)\*\//.exec(source)?.[1]
  if (!block) return undefined
  const paragraph = block
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .join('\n')
    .trim()
    .split(/\n\s*\n/)[0]
  return paragraph.replace(/\s+/g, ' ') || undefined
}
