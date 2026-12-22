import { z } from 'zod'
import { bindingFor, bindingSchema, framework, setup } from './bindings.ts'
import { importPath, typeText, type InstalledElement, type InstalledInfo } from './installed.ts'
import type { ResolvedElement } from './registry.ts'

const kind = z.enum(['attribute', 'property', 'method', 'event', 'slot', 'cssPart', 'cssProperty'])

export const contractFilters = {
  framework: framework.optional().describe('Include setup and framework-specific binding fragments'),
  kind: kind.optional(),
  name: z.string().min(1).optional().describe('Exact, case-sensitive member name. Use default for the unnamed slot.'),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(50).default(20),
}

const eventBehavior = z.object({
  timing: z.enum(['edit', 'commit', 'continuous', 'component-specific']),
  readFrom: z.enum(['detail', 'element']),
  properties: z.array(z.string()).optional().describe('Read these properties on the element handling the event. Some depend on the active mode.'),
  silentWrites: z.array(z.string()).optional().describe('Direct assignments known not to fire this event. Omission makes no guarantee.'),
})

const member = z.object({
  binding: bindingSchema.optional(),
  kind,
  name: z.string(),
  type: z.string().optional().describe('Declared TypeScript type or method signature'),
  parameterDefaults: z.record(z.string(), z.string()).optional().describe('Method parameter defaults as unevaluated source expressions'),
  default: z.string().optional().describe('Source expression, not an evaluated value'),
  description: z.string().optional(),
  property: z.string().optional().describe('Public property associated with this attribute'),
  attribute: z.string().optional().describe('HTML attribute associated with this property'),
  readonly: z.boolean().optional(),
  values: z.array(z.string()).optional().describe('Complete list for simple string literal unions'),
  behavior: eventBehavior.optional(),
  detailType: z.string().optional().describe('Declared CustomEvent detail type'),
})

export const contractSchema = z.object({
  schemaVersion: z.literal(1),
  integration: z.object({ framework, setup: z.string(), registration: z.string() }).optional(),
  tag: z.string(),
  className: z.string(),
  modulePath: z.string(),
  source: z.enum(['installed', 'registry', 'missing']),
  registryVersion: z.string(),
  installedVersion: z.string().nullable(),
  warning: z.string().optional(),
  members: z.array(member),
  total: z.number().int(),
  nextOffset: z.number().int().nullable(),
})

export type ApiContract = z.infer<typeof contractSchema>
type Member = z.infer<typeof member>

// Never advertise a partial enum for a mixed union, a type alias or an escaped literal.
function literalValues(type?: string) {
  if (!type) return undefined
  const values = type.split('|').map((value) => value.trim())
  if (values.every((value) => /^(?:'[^'\\]*'|"[^"\\]*")$/.test(value))) return values.map((value) => value.slice(1, -1))
}

// Project only the documented API. In particular, a CEM fieldName can point to a private field.
function membersOf(api: InstalledElement): Member[] {
  const members: Member[] = []
  const publicNames = new Set(api.properties)
  for (const attr of api.attributes) {
    const property = attr.fieldName && publicNames.has(attr.fieldName) ? attr.fieldName : undefined
    const details = { type: typeText(attr.type) || undefined, default: attr.default, description: attr.description }
    members.push({ kind: 'attribute', name: attr.name, property, ...details })
    if (property) members.push({ kind: 'property', name: property, attribute: attr.name, ...details })
  }
  for (const item of api.scriptApi ?? []) members.push({ ...item })
  for (const [kind, entries] of [
    ['event', api.events],
    ['slot', api.slots],
    ['cssPart', api.cssParts],
    ['cssProperty', api.cssProperties],
  ] as const) {
    for (const entry of entries) {
      const name = kind === 'slot' ? entry.name || 'default' : entry.name
      if (!name || name === 'undefined') continue
      // Installed manifests can predate this metadata. Never fill gaps from another version.
      const behavior = kind === 'event' && 'behavior' in entry ? eventBehavior.safeParse(entry.behavior).data : undefined
      members.push({
        ...(behavior && { behavior }),
        kind,
        name,
        description: entry.description,
        type: 'type' in entry ? typeText(entry.type) || undefined : undefined,
        default: 'default' in entry ? entry.default : undefined,
      })
    }
  }
  for (const item of members) {
    if (item.kind === 'attribute' || item.kind === 'property') item.values = literalValues(item.type)
    if (item.kind === 'event') item.detailType = /^CustomEvent<(.+)>$/.exec(item.type ?? '')?.[1]
  }
  return members
}

export function apiContract(
  resolved: ResolvedElement,
  registryVersion: string,
  installed: InstalledInfo | null,
  filters: z.infer<z.ZodObject<typeof contractFilters>>,
): ApiContract {
  const { tag, component, element, modulePath, className } = resolved
  const local = installed?.elements?.get(tag)
  const source = local ? 'installed' : installed?.elements ? 'missing' : 'registry'
  const { kind, name, offset, limit } = filters
  const matches = source === 'missing' ? [] : membersOf(local ?? element).filter((item) => (!kind || item.kind === kind) && (!name || item.name === name))
  const members = matches.slice(offset, offset + limit)
  const path = importPath(modulePath, component.package, installed)
  const target = filters.framework
  const integration = target && source !== 'missing' ? { framework: target, setup: setup[target], registration: `import ${JSON.stringify(path)}` } : undefined
  if (integration) for (const item of members) item.binding = bindingFor(integration.framework, item)
  return {
    schemaVersion: 1,
    tag,
    className: local?.className || className,
    modulePath: path,
    ...(integration && { integration }),
    source,
    registryVersion,
    installedVersion: installed?.version ?? null,
    warning:
      source === 'missing'
        ? `${tag} is absent from the installed manifest. Verify the package before importing it.`
        : installed && !local
          ? 'No readable installed manifest. Verify the registry API against the installed package.'
          : undefined,
    members,
    total: matches.length,
    nextOffset: offset + members.length < matches.length ? offset + members.length : null,
  }
}
