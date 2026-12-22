import assert from 'node:assert/strict'
import { test } from 'node:test'
import { entryPeers } from '../src/installation.ts'
import { apiContract, contractSchema } from '../src/contract.ts'
import { scriptApi, type InstalledInfo } from '../src/installed.ts'
import type { ResolvedElement } from '../src/registry.ts'
import type { ComponentEntry, ElementEntry } from '../src/registry-types.ts'

const element: ElementEntry = {
  tag: 'c2-test',
  className: 'Test',
  modulePath: '@c2n/components/test',
  description: '',
  attributes: [
    { name: 'item-key', fieldName: 'itemKey', type: 'string' },
    { name: 'aria-label', fieldName: 'privateLabel', type: 'string | null' },
  ],
  properties: ['itemKey', 'count'],
  scriptApi: [
    { kind: 'method', name: 'reset', type: '() => void' },
    { kind: 'property', name: 'count', readonly: true, type: 'number' },
  ],
  events: [{ name: 'pick', type: 'CustomEvent<Pick<Item, "id">>' }],
  cssParts: [{ name: 'body' }],
  cssProperties: [],
  slots: [{ name: '' }],
}
const resolved: ResolvedElement = { ...element, element, component: { package: '@c2n/test' } as ComponentEntry }
const page = { offset: 0, limit: 20 }

test('contract members preserve public bindings, signatures, slots and event details', () => {
  const result = contractSchema.parse(apiContract(resolved, '2', null, page))
  assert.equal(result.source, 'registry')
  assert.equal(result.installedVersion, null)
  assert.equal(result.members.find((m) => m.name === 'itemKey')?.attribute, 'item-key')
  assert.ok(!JSON.stringify(result).includes('privateLabel'))
  assert.equal(result.members.find((m) => m.name === 'count')?.readonly, true)
  assert.equal(result.members.find((m) => m.name === 'reset')?.type, '() => void')
  assert.equal(result.members.find((m) => m.name === 'pick')?.detailType, 'Pick<Item, "id">')
  assert.equal(result.members.find((m) => m.kind === 'slot')?.name, 'default')
  assert.equal(result.members.find((m) => m.kind === 'cssPart')?.name, 'body')
})

test('the installed manifest replaces the registry API, including when a tag has disappeared', () => {
  const installed: InstalledInfo = {
    version: '1',
    entries: new Set(),
    elements: new Map([[element.tag, { ...element, attributes: [{ name: 'old', type: "'a' | string" }] }]]),
  }
  const result = apiContract(resolved, '2', installed, { ...page, kind: 'attribute' })
  assert.equal(result.source, 'installed')
  assert.equal(result.total, 1)
  assert.equal(result.members[0].name, 'old')
  assert.equal(result.members[0].values, undefined)
  const missing = apiContract(resolved, '2', { ...installed, elements: new Map() }, page)
  assert.equal(missing.source, 'missing')
  assert.deepEqual(missing.members, [])
  const fallback = apiContract(resolved, '2', { ...installed, elements: undefined }, page)
  assert.equal(fallback.source, 'registry')
  assert.ok(fallback.warning)
})

test('exact filters apply before pagination and exhausting the list terminates it', () => {
  const first = apiContract(resolved, '2', null, { kind: 'property', offset: 0, limit: 1 })
  assert.equal(first.total, 2)
  assert.equal(first.nextOffset, 1)
  const last = apiContract(resolved, '2', null, { kind: 'property', offset: 1, limit: 1 })
  assert.equal(last.members[0].name, 'count')
  assert.equal(last.nextOffset, null)
  assert.equal(apiContract(resolved, '2', null, { ...page, name: 'itemkey' }).total, 0)
})

test('binding fragments preserve attribute, property and event names in each framework', () => {
  for (const [framework, attr, prop, event] of [
    ['html', "el.setAttribute('item-key', String(value))", 'el.itemKey = value', "el.addEventListener('pick', handleEvent)"],
    ['astro', 'item-key={value}', 'el.itemKey = value', "el.addEventListener('pick', handleEvent)"],
    ['lit', 'item-key=${value}', '.itemKey=${value}', '@pick=${handleEvent}'],
    ['vue', ':item-key.attr="value"', ':itemKey.prop="value"', '@pick="handleEvent"'],
    ['angular', '[attr.item-key]="value"', '[itemKey]="value"', '(pick)="handleEvent($event)"'],
    ['svelte', 'item-key={value}', '{@attach (el) => { el.itemKey = value }}', 'onpick={handleEvent}'],
    ['react', 'item-key={value}', 'ref.current.itemKey = value', "el.addEventListener('pick', handleEvent)"],
  ] as const) {
    const result = contractSchema.parse(apiContract(resolved, '2', null, { ...page, framework }))
    assert.equal(result.integration?.framework, framework)
    const binding = (name: string) => result.members.find((m) => m.name === name)?.binding
    assert.equal(binding('item-key')?.code, attr)
    assert.ok(binding('itemKey')?.code.includes(prop))
    assert.ok(binding('pick')?.code.includes(event))
    assert.equal(binding('count')?.code, 'el.count')
    assert.equal(binding('default'), undefined)
    if (framework === 'react') assert.match(binding('pick')!.code, /return .*removeEventListener/)
    if (framework === 'html' || framework === 'astro') assert.equal(binding('pick')?.cleanup, "el.removeEventListener('pick', handleEvent)")
  }
})

test('registry and installed contracts preserve method defaults and positional requirements', () => {
  const methods = scriptApi([
    { kind: 'method', name: 'close', parameters: [{ name: 'confirmed', type: { text: 'boolean' }, default: 'false' }], return: { type: { text: 'void' } } },
    {
      kind: 'method',
      name: 'updateRows',
      parameters: [
        { name: 'start', type: 'number', default: '0' },
        { name: 'rows', type: 'Row[]' },
        { name: 'mode', type: 'Mode', default: 'DEFAULT_MODE' },
        { name: 'extra', type: 'string[]', rest: true },
      ],
    },
  ])
  const target = { ...element, scriptApi: methods }
  const installed = { version: '1', entries: new Set<string>(), elements: new Map([[element.tag, target]]) }
  for (const local of [installed, null]) {
    const result = contractSchema.parse(apiContract(local ? resolved : { ...resolved, element: target }, '2', local, { ...page, kind: 'method' }))
    assert.equal(result.source, local ? 'installed' : 'registry')
    assert.deepEqual(
      result.members.map(({ type, parameterDefaults }) => [type, parameterDefaults]),
      [
        ['(confirmed?: boolean) => void', { confirmed: 'false' }],
        ['(start: (number) | undefined, rows: Row[], mode?: Mode, ...extra: string[])', { start: '0', mode: 'DEFAULT_MODE' }],
      ],
    )
  }
})

test('validation methods follow the installed element even when it lacks custom errors', () => {
  const check = { kind: 'method', name: 'checkValidity', return: { type: 'boolean' } }
  const custom = {
    kind: 'method',
    name: 'setCustomValidity',
    parameters: [{ name: 'message', type: 'string' }],
    return: { type: 'void' },
    description: 'Clear with an empty string.',
  }
  const current = { ...resolved, element: { ...element, scriptApi: scriptApi([check, custom]) } }
  const older = { version: '1', entries: new Set<string>(), elements: new Map([[element.tag, { ...element, scriptApi: scriptApi([check]) }]]) }
  const query = { ...page, kind: 'method' as const, name: 'setCustomValidity' }
  assert.equal(apiContract(current, '2', null, query).members[0].description, custom.description)
  assert.equal(apiContract(current, '2', older, query).total, 0)
})

test('event guidance belongs to the resolved manifest and does not leak into older installations', () => {
  const behavior = { readFrom: 'element' as const, properties: ['checked'], timing: 'commit' as const, silentWrites: ['checked'] }
  const change = { name: 'change', type: 'Event' }
  const current = { ...resolved, element: { ...element, events: [{ ...change, behavior }] } }
  const filters = { ...page, kind: 'event' as const }
  assert.deepEqual(contractSchema.parse(apiContract(current, '2', null, filters)).members[0].behavior, behavior)
  const older = { version: '1', entries: new Set<string>(), elements: new Map([[element.tag, { ...element, events: [change] }]]) }
  assert.equal(apiContract(current, '2', older, filters).members[0].behavior, undefined)
})

test('boolean attributes are removed when false, and flags that default to on receive the text "false"', () => {
  const flags = {
    ...resolved,
    element: {
      ...element,
      attributes: [
        { name: 'disabled', fieldName: 'disabled', type: 'boolean', default: 'false' },
        { name: 'auto-upload', fieldName: 'autoUpload', type: 'boolean', default: 'true' },
        { name: 'sortable', fieldName: 'sortable', type: 'boolean | undefined' },
      ],
    },
  }
  for (const [framework, off, on, optional] of [
    ['html', "el.toggleAttribute('disabled', value)", "el.setAttribute('auto-upload', String(value))", "el.setAttribute('sortable', String(value))"],
    ['lit', '?disabled=${value}', 'auto-upload=${value}', 'sortable=${value}'],
    ['vue', `:disabled.attr="value ? '' : null"`, ':auto-upload.attr="value"', ':sortable.attr="value"'],
    ['angular', `[attr.disabled]="value ? '' : null"`, '[attr.auto-upload]="value"', '[attr.sortable]="value"'],
    ['react', 'disabled={value || undefined}', 'auto-upload={String(value)}', 'sortable={value}'],
    ['svelte', 'disabled={value || undefined}', 'auto-upload={String(value)}', 'sortable={value}'],
    ['astro', 'disabled={value || undefined}', 'auto-upload={String(value)}', 'sortable={value == null ? undefined : String(value)}'],
  ] as const) {
    const { members } = apiContract(flags, '2', null, { ...page, kind: 'attribute', framework })
    assert.deepEqual(
      members.map((m) => m.binding?.code),
      [off, on, optional],
      framework,
    )
  }
})

test('peer guidance follows the installed release and never executes manifest strings', () => {
  const peers = { required: { 'example-engine': '^1' }, lazy: { 'optional-engine': '^2' }, types: {} }
  const registry = { ...resolved, element: { ...element, peers } }
  const contract = contractSchema.parse(apiContract(registry, '2', null, page))
  assert.equal(contract.installation?.npm, 'npm install @c2n/components example-engine')
  assert.deepEqual(contract.installation?.missingRequired, ['example-engine'])
  const old = { version: '1', elements: new Map([[element.tag, element]]) }
  assert.equal(apiContract(registry, '2', old, page).installation, undefined)
  assert.equal(apiContract(registry, '2', { version: '1' }, page).installation, undefined)
  for (const name of ['--option', 'fake package', '../path', 'foo;echo', 'foo/bar']) {
    assert.equal(entryPeers.safeParse({ ...peers, required: { [name]: '*' } }).success, false)
  }
})
