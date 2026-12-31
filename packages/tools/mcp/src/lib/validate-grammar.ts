/**
 * The composition grammar as validator rules (docs/planning/COMPOSITION-GRAMMAR.md): an element outside the
 * container it needs, content a closed slot does not accept, too many or too few of a counted child, and an
 * attribute that names an `id` no fitting element has. Two design rules ride on the same walk, both warnings since
 * the markup works: more elements marked with an attribute than its container acts on (`@reads … max`), and content
 * its container discourages (`@avoids`).
 *
 * An element in the wrong container and content a closed slot ignores are errors: the markup does nothing. A count, a
 * reference and a container the file does not show are warnings. Each fires only on what the file shows for certain. The scanner does not see
 * a framework component (`<Columns />`), an expression (`{rows.map(…)}`, `${…}`) or another template, so content
 * that may come from one of them is unknown content: it never makes a count, a closed slot or a placement fail.
 */
import type { ComponentEntry, ElementEntry, GrammarMatch, Registry } from '../registry-types.ts'

export type GrammarRule =
  | 'misplaced-element'
  | 'unexpected-child'
  | 'child-count'
  | 'unresolved-reference'
  | 'reference-requirement'
  | 'marked-child-count'
  | 'discouraged-content'

/** One tag of the source, as the scanner read it. */
export interface ScannedTag {
  name: string
  index: number
  end: number
  selfClosing: boolean
  attributes: { name: string; value?: string; index: number }[]
}

/** An element with its place in the tree the scanner saw. */
export interface GrammarNode {
  tag: ScannedTag
  parent?: GrammarNode
  children: GrammarNode[]
  /** Where its content ends (the start of its closing tag). Absent for a void or self-closing tag, or one never closed. */
  contentEnd?: number
}

type Report = (index: number, rule: GrammarRule, message: string, severity: 'error' | 'warning') => void

/** A rule's severity when it is sure. A placement with no container in sight is a warning whatever the rule. */
const SEVERITY: Record<GrammarRule, 'error' | 'warning'> = {
  'misplaced-element': 'error',
  'unexpected-child': 'error',
  'child-count': 'warning',
  'unresolved-reference': 'warning',
  'reference-requirement': 'warning',
  'marked-child-count': 'warning',
  'discouraged-content': 'warning',
}

/** What turns content into something the file does not fully show: an expression, a component, a loop or a hole. */
const DYNAMIC_TEXT = /\$\{|\{|<[A-Z]|@(?:for|if|switch|defer)\b/
const DYNAMIC_ATTRIBUTE = /^(?:v-for|v-if|v-else|v-else-if|\*ng[A-Z]\w*|x-for|x-if)$/
/** Elements that stand for content written elsewhere. */
const HOLES = new Set(['slot', 'template', 'ng-content', 'ng-container', 'ng-template', 'astro-slot', 'svelte:fragment', 'fragment'])

const code = (value: string) => `\`${value}\``
const anyOf = (values: string[]) => (values.length <= 2 ? values.join(' or ') : `${values.slice(0, -1).join(', ')} or ${values.at(-1)}`)

/** A static attribute value, or `undefined` when the attribute is absent, bound or built from an expression. */
function staticValue(tag: ScannedTag, name: string): string | undefined {
  const attribute = tag.attributes.find((a) => a.name.toLowerCase() === name)
  if (!attribute || attribute.value === undefined) return undefined
  return /[{}]|\$\{/.test(attribute.value) ? undefined : attribute.value
}

/** Whether the tag sets `name` in a way the file does not show: `:slot`, `[slot]`, `.slot=${…}`, `slot={…}`. */
function boundAttribute(tag: ScannedTag, name: string): boolean {
  return tag.attributes.some((a) => {
    const lower = a.name.toLowerCase()
    if (lower === name) return a.value !== undefined && /[{}]|\$\{/.test(a.value)
    return lower.replace(/^(?:[:.?@]|v-bind:|\[attr\.|\[)/, '').replace(/\]$/, '') === name
  })
}

/** A lowercase tag with no hyphen is a native element; with one, and not `c2-`, it is somebody's component. */
const isNative = (name: string) => !name.includes('-') && !name.includes(':') && !HOLES.has(name)

/** Use the same slot and reference matching in composition guidance and diagnostics. */
export function grammarMatcher(registry: Registry) {
  const componentOf = (name: string): ComponentEntry | undefined => registry.components[registry.tagIndex[name] ?? '']
  const categoryOf = (name: string) =>
    componentOf(name)
      ?.category.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')

  return (name: string, match: GrammarMatch[]): boolean =>
    match.some((alternative) => {
      if ('any' in alternative) return true
      if ('tag' in alternative) return alternative.tag === name
      if ('native' in alternative) return alternative.native === name
      if ('category' in alternative) return categoryOf(name) === alternative.category
      return !!registry.protocols?.[alternative.protocol]?.consumers.includes(name)
    })
}

export function checkGrammar(registry: Registry, nodes: GrammarNode[], source: string, wholeDocument: boolean, emit: Report) {
  const report = (index: number, rule: GrammarRule, message: string, severity = SEVERITY[rule]) => emit(index, rule, message, severity)
  const elementOf = (name: string): ElementEntry | undefined => {
    const component = registry.components[registry.tagIndex[name] ?? '']
    return component?.elements.find((element) => element.tag === name)
  }
  const matches = grammarMatcher(registry)
  const words = (match: GrammarMatch[]): string =>
    anyOf(
      match.map((alternative) => {
        if ('tag' in alternative) return code(`<${alternative.tag}>`)
        if ('native' in alternative) return `a native ${code(`<${alternative.native}>`)}`
        if ('category' in alternative) return `a ${alternative.category} component`
        if ('any' in alternative) return 'any content'
        return `an element of the ${alternative.protocol} protocol`
      }),
    )

  // Every tag's extent, so the text between tags (where an expression or a component would be) can be read.
  const extents = nodes.map((node) => [node.tag.index, node.tag.end] as const)
  /** The container's own content with the tags of its descendants cut out. */
  const textInside = (node: GrammarNode, from = node.tag.end, to = node.contentEnd ?? node.tag.end): string => {
    let text = ''
    let at = from
    for (const [start, end] of extents) {
      if (end <= from || start >= to) continue
      text += source.slice(at, Math.max(at, start))
      at = Math.max(at, end)
    }
    return text + source.slice(at, Math.max(at, to))
  }
  /** Whether everything the container holds is written here, as elements the scanner can name. */
  const fullyShown = (node: GrammarNode): boolean => {
    if (node.contentEnd === undefined) return false
    if (DYNAMIC_TEXT.test(textInside(node))) return false
    return node.children.every(
      (child) =>
        !HOLES.has(child.tag.name) &&
        (isNative(child.tag.name) || !!elementOf(child.tag.name)) &&
        !boundAttribute(child.tag, 'slot') &&
        !child.tag.attributes.some((a) => DYNAMIC_ATTRIBUTE.test(a.name)),
    )
  }
  /**
   * Whether an allowed container is further up. Some children find theirs with `closest()` or a context, through any
   * wrapper (a `c2-description-item` in a `c2-card` in its list), so a container in sight is not a certain mistake.
   */
  const containerAbove = (node: GrammarNode, allowed: string[]): boolean => {
    for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) if (allowed.includes(ancestor.tag.name)) return true
    return false
  }
  const slotOf = (node: GrammarNode) => staticValue(node.tag, 'slot') ?? 'default'
  const descendants = (node: GrammarNode): GrammarNode[] => node.children.flatMap((child) => [child, ...descendants(child)])

  const ids = new Map<string, GrammarNode>()
  let unknownIds = false
  for (const node of nodes) {
    const id = staticValue(node.tag, 'id')
    if (id !== undefined) ids.set(id, node)
    else if (boundAttribute(node.tag, 'id')) unknownIds = true
  }

  for (const node of nodes) {
    const name = node.tag.name
    const grammar = name.startsWith('c2-') ? elementOf(name)?.grammar : undefined
    if (!grammar) continue

    // Placement: the nearest c2 container, through plain HTML wrappers only.
    if (grammar.parents?.length) {
      const allowed = [...new Set(grammar.parents.flatMap((parent) => parent.tags))]
      let ancestor = node.parent
      let certain = true
      while (ancestor && !ancestor.tag.name.startsWith('c2-')) {
        if (!isNative(ancestor.tag.name)) certain = false
        ancestor = ancestor.parent
      }
      const where = `${code(`<${name}>`)} belongs inside ${anyOf(allowed.map((tag) => code(`<${tag}>`)))} and does nothing on its own`
      if (!ancestor) {
        // In a component's template the container may be the template that renders this one: only a whole page is sure.
        if (wholeDocument && certain && !node.parent?.children.some((sibling) => HOLES.has(sibling.tag.name)))
          report(node.tag.index, 'misplaced-element', `${where}: no such container is around it.`, 'warning')
      } else if (
        certain &&
        !allowed.includes(ancestor.tag.name) &&
        !containerAbove(ancestor, allowed) &&
        !DYNAMIC_TEXT.test(textInside(ancestor, ancestor.tag.end, node.tag.index))
      ) {
        // A framework component between the two (`<Tabs>` rendering a `c2-tabs`) would be text the scanner skipped.
        report(node.tag.index, 'misplaced-element', `${where}; here it is inside ${code(`<${ancestor.tag.name}>`)}.`)
      } else if (certain && allowed.includes(ancestor.tag.name)) {
        const container = ancestor.tag.name
        const rule = grammar.parents.find((parent) => parent.tags.includes(container))
        const slot = staticValue(node.tag, 'slot')
        if (rule?.slot && node.parent === ancestor && !boundAttribute(node.tag, 'slot') && (slot ?? 'default') !== rule.slot)
          report(
            node.tag.index,
            'misplaced-element',
            `${code(`<${name}>`)} goes in the ${code(rule.slot)} slot of ${code(`<${container}>`)}: add ${code(`slot="${rule.slot}"`)}.`,
          )
      }
    }

    // Containment: per slot, what a closed slot refuses and how many of a counted child there are.
    const accepts = grammar.accepts ?? []
    if (accepts.length && node.children.length && fullyShown(node)) {
      const bySlot = new Map<string, typeof accepts>()
      for (const accept of accepts) bySlot.set(accept.slot, [...(bySlot.get(accept.slot) ?? []), accept])
      for (const [slot, lines] of bySlot) {
        const children = node.children.filter((child) => slotOf(child) === slot)
        const slotName = slot === 'default' ? 'default slot' : `${code(slot)} slot`
        if (lines.some((line) => line.closed)) {
          for (const child of children) {
            // A plain wrapper around what the slot takes: several containers look through one (`firstElementChild`,
            // `querySelectorAll`), so it is not a certain mistake.
            const wraps = isNative(child.tag.name) && descendants(child).some((inner) => lines.some((line) => matches(inner.tag.name, line.match)))
            if (!wraps && !lines.some((line) => matches(child.tag.name, line.match)))
              report(
                child.tag.index,
                'unexpected-child',
                `The ${slotName} of ${code(`<${name}>`)} takes only ${anyOf(lines.map((line) => words(line.match)))}: ${code(`<${child.tag.name}>`)} is ignored there.`,
              )
          }
        }
        for (const line of lines) {
          // "Any content" counts nothing; a line with no bound has nothing to exceed.
          if (line.match.some((alternative) => 'any' in alternative)) continue
          const found = children.filter((child) => matches(child.tag.name, line.match))
          if (line.max !== null && found.length > line.max)
            report(
              found[line.max].tag.index,
              'child-count',
              `The ${slotName} of ${code(`<${name}>`)} holds at most ${line.max} of: ${words(line.match)}. This is number ${line.max + 1}.`,
            )
          else if (found.length < line.min)
            report(
              node.tag.index,
              'child-count',
              `${code(`<${name}>`)} needs ${line.min === 1 ? '' : `${line.min} of `}${words(line.match)} in its ${slotName}${found.length ? `; it has ${found.length}` : ': it has none'}.`,
            )
        }
      }
    }

    // A limit on a read attribute: the container acts on the first `max` elements that carry it.
    for (const read of grammar.reads ?? []) {
      if (read.max === undefined) continue
      const pool = read.on === 'child' ? node.children.filter((child) => !read.slot || slotOf(child) === read.slot) : descendants(node)
      // Two branches of a condition may each carry the mark: only content written out in full is counted.
      if (!fullyShown(node) || pool.some((candidate) => boundAttribute(candidate.tag, read.attribute))) continue
      const marked = pool.filter((candidate) => candidate.tag.attributes.some((a) => a.name.toLowerCase() === read.attribute))
      if (marked.length > read.max) {
        const acted = read.max === 1 ? 'the first one' : `the first ${read.max}`
        report(
          marked[read.max].tag.index,
          'marked-child-count',
          `${code(`<${name}>`)} acts on ${acted} marked ${code(read.attribute)}${read.slot ? ` in its ${code(read.slot)} slot` : ''}; this is number ${read.max + 1}, and the attribute does nothing here. Keep one.`,
        )
      }
    }

    // Discouraged content: it works, and is usually a mistake.
    for (const avoid of grammar.avoids ?? []) {
      for (const inner of avoid.on === 'child' ? node.children : descendants(node)) {
        if (!matches(inner.tag.name, avoid.match)) continue
        if (avoid.slot && (boundAttribute(inner.tag, 'slot') || slotOf(inner) !== avoid.slot)) continue
        report(inner.tag.index, 'discouraged-content', `${code(`<${inner.tag.name}>`)} inside ${code(`<${name}>`)}: ${avoid.reason}.`)
      }
    }

    // References: an attribute that holds another element's id.
    for (const reference of grammar.references ?? []) {
      const id = staticValue(node.tag, reference.attribute)
      if (!id) continue
      const target = ids.get(id)
      if (!target) {
        // The target may be in another template, or get its id from a binding: only a whole page with none is sure.
        if (wholeDocument && !unknownIds)
          report(
            node.tag.index,
            'unresolved-reference',
            `${code(`${reference.attribute}="${id}"`)} on ${code(`<${name}>`)} names no element: nothing here has ${code(`id="${id}"`)}.`,
          )
        continue
      }
      if (!matches(target.tag.name, reference.match)) {
        report(
          node.tag.index,
          'unresolved-reference',
          `${code(`${reference.attribute}="${id}"`)} on ${code(`<${name}>`)} must name ${words(reference.match)}; ${code(`id="${id}"`)} is a ${code(`<${target.tag.name}>`)}.`,
        )
        continue
      }
      for (const [attribute, value] of Object.entries(reference.requires ?? {})) {
        if (boundAttribute(target.tag, attribute) || staticValue(target.tag, attribute) === value) continue
        report(
          target.tag.index,
          'reference-requirement',
          `${code(`<${target.tag.name} id="${id}">`)} is the target of a ${code(`<${name}>`)} and needs ${code(`${attribute}="${value}"`)}.`,
        )
      }
    }
  }
}
