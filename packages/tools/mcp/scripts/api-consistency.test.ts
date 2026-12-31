import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import type { ElementEntry } from '../src/registry-types.ts'
import { publicProperties, scriptApi, typeText, type ManifestMember } from '../src/installed.ts'

interface Declaration {
  tagName?: string
  slots?: { name?: string }[]
  attributes?: { name: string; fieldName?: string; type?: unknown }[]
  events?: { name?: string; type?: unknown; behavior?: ElementEntry['events'][number]['behavior'] }[]
  members?: ManifestMember[]
}

const selectionControls = new Set([
  'c2-list',
  'c2-tree',
  'c2-sortable-tree',
  'c2-table',
  'c2-virtual-list',
  'c2-file-browser',
  'c2-select',
  'c2-tree-select',
  'c2-tree-table',
  'c2-group-table',
  'c2-flowsheet',
  'c2-allocation-grid',
])

const overlays = new Set([
  'c2-menu',
  'c2-menubar-menu',
  'c2-shortcut-sheet',
  'c2-split-button',
  'c2-context-menu',
  'c2-view-options',
  'c2-speed-dial',
  'c2-overlay',
  'c2-modal',
  'c2-sheet',
  'c2-share-sheet',
  'c2-confirm-dialog',
  'c2-floating-panel',
  'c2-hover-card',
  'c2-popconfirm',
  'c2-toggletip',
  'c2-tooltip',
])

const nativeBindings = new Map(['readOnly', 'maxLength', 'minLength', 'crossOrigin'].map((property) => [property.toLowerCase(), property]))

// CI rebuilds the manifests before running the unit suite and checks them against git.
// Check only the script surface exposed to consumers, excluding Lit and platform internals.
function issuesFor({ tagName, slots = [], attributes = [], events = [], members = [] }: Declaration): string[] {
  const issues: string[] = []
  for (const [kind, entries] of [
    ['attribute', attributes],
    ['event', events],
  ] as const) {
    for (const entry of entries) {
      if (!entry.name) issues.push(`${tagName} unnamed ${kind}`)
      else if (!typeText(entry.type)?.trim()) issues.push(`${tagName} ${kind} ${entry.name} missing type`)
    }
  }
  const properties = new Set(publicProperties(members))
  for (const event of events) {
    const { name, behavior } = event
    const type = typeText(event.type)
    if (!name || !type) continue
    const label = `${tagName} event ${name}`
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) issues.push(`${label} must use lowercase kebab-case`)
    if (type === 'CustomEvent') issues.push(`${label} missing detail type`)
    if (name !== 'input' && name !== 'change' && !name.endsWith('-change')) continue
    if (!behavior?.timing) {
      issues.push(`${label} missing event behavior`)
      continue
    }
    const source = type.startsWith('CustomEvent<') ? 'detail' : 'element'
    if (behavior.readFrom !== source) issues.push(`${label} must read from ${source}`)
    if (source === 'element' && !behavior.properties?.length) issues.push(`${label} missing state properties`)
    for (const key of [...(behavior.properties ?? []), ...(behavior.silentWrites ?? [])]) {
      if (!properties.has(key)) issues.push(`${label} references unknown property ${key}`)
    }
  }
  for (const attr of attributes) {
    if (attr.fieldName && !members.some((item) => item.kind === 'field' && !item.static && item.name === attr.fieldName)) {
      issues.push(`${tagName} attribute ${attr.name} references missing field ${attr.fieldName}`)
    }
    const name = attr.name?.replaceAll('-', '').toLowerCase()
    const property = nativeBindings.get(name)
    if (property && (attr.name !== name || attr.fieldName !== property)) issues.push(`${tagName} ${name} must bind to ${property}`)
  }
  for (const member of members) {
    if (!member.name || member.kind !== 'field' || member.static || (member.privacy && member.privacy !== 'public')) continue
    const property = nativeBindings.get(member.name.toLowerCase())
    if (property && member.name !== property) issues.push(`${tagName} use ${property} for the public property`)
  }
  const api = scriptApi(members, attributes)
  const methods = new Set(api.filter((item) => item.kind === 'method').map((item) => item.name))
  if (properties.has('dataSource')) {
    for (const name of ['refresh', 'retry', 'cancelLoad']) {
      const method = members.find((member) => member.kind === 'method' && member.name === name)
      if (!methods.has(name) || method?.parameters?.length || typeText(method?.return?.type) !== 'void') issues.push(`${tagName} expected ${name}(): void`)
    }
    if (properties.has('page') || properties.has('pageSize')) {
      for (const name of ['page', 'pageSize', 'pageCount']) if (!properties.has(name)) issues.push(`${tagName} missing pagination property ${name}`)
      for (const name of ['goToPage', 'setPageSize']) if (!methods.has(name)) issues.push(`${tagName} missing pagination method ${name}`)
      const page = events.find((event) => event.name === 'page-change')
      if (page?.behavior?.timing !== 'commit' || !page.behavior.silentWrites?.includes('page')) issues.push(`${tagName} missing page-change behavior`)
    }
    const state = members.find((member) => member.name === 'dataState')
    if (!properties.has('dataState') || !state?.readonly || typeText(state.type) !== "'loading' | 'empty' | 'error' | 'ready'") {
      issues.push(`${tagName} missing read-only dataState union`)
    }
    const transition = events.find((event) => event.name === 'data-state-change')
    if (typeText(transition?.type) !== 'CustomEvent<DataStateChangeDetail>' || transition?.behavior?.timing !== 'commit') {
      issues.push(`${tagName} missing data-state-change contract`)
    }
    for (const name of ['loading', 'empty', 'error']) {
      if (!slots.some((slot) => slot.name === name)) issues.push(`${tagName} missing ${name} slot`)
    }
  }
  if (tagName && selectionControls.has(tagName)) {
    const value = members.find((member) => member.name === 'value')
    if (!properties.has('value') || typeText(value?.type) !== 'string[]') issues.push(`${tagName} expected string[] selection value`)
    for (const name of ['isSelected', 'selectAll', 'clearSelection']) {
      if (!methods.has(name)) issues.push(`${tagName} missing selection method ${name}`)
    }
    const query = members.find((member) => member.name === 'isSelected')
    if (!typeText(query?.parameters?.[0]?.type)?.split(' | ').includes('string') || typeText(query?.return?.type) !== 'boolean') {
      issues.push(`${tagName} isSelected must accept a string key and return boolean`)
    }
    const behavior = events.find((event) => event.name === 'selection-change')?.behavior
    if (behavior?.readFrom !== 'detail' || behavior.timing !== 'commit' || !behavior.silentWrites?.includes('value')) {
      issues.push(`${tagName} expected selection-change with detail and silent value writes`)
    }
  }
  if (tagName && overlays.has(tagName)) {
    const toggle = tagName === 'c2-split-button' ? 'toggleMenu' : 'toggle'
    if (!properties.has('open')) issues.push(`${tagName} missing open state`)
    for (const name of ['show', 'close', toggle]) if (!methods.has(name)) issues.push(`${tagName} missing overlay method ${name}`)
    if (methods.has('hide')) issues.push(`${tagName} exposes obsolete hide()`)
    const params = members.find((member) => member.name === toggle && member.kind === 'method')?.parameters
    if (params?.length !== 1 || !params[0]?.optional || typeText(params[0].type) !== 'boolean') issues.push(`${tagName} expected ${toggle}(force?: boolean)`)
    if (typeText(events.find((event) => event.name === 'toggle')?.type) !== 'ToggleEvent') issues.push(`${tagName} missing toggle event`)
  }
  const validation = ['checkValidity', 'reportValidity', 'setCustomValidity']
  if (validation.some((name) => methods.has(name))) {
    for (const name of validation) if (!methods.has(name)) issues.push(`${tagName} missing validation method ${name}`)
  }
  for (const item of api) {
    const label = `${tagName} ${item.kind} ${item.name}`
    if (item.kind === 'property') {
      if (!item.type?.trim()) issues.push(`${label} missing type`)
      continue
    }
    const method = members.find((m) => m.name === item.name && m.kind === 'method' && !m.static)
    if (!typeText(method?.return?.type)?.trim()) issues.push(`${label} missing return type`)
    for (const param of method?.parameters ?? []) {
      if (!typeText(param.type)?.trim()) issues.push(`${label} missing type for ${param.name}`)
    }
  }
  return issues
}

test('published component manifests declare types for the whole MCP surface', () => {
  const cwd = fileURLToPath(new URL('../../../components/', import.meta.url))
  const files = globSync('*/custom-elements.json', { cwd })
  assert.ok(files.length, 'Build the component manifests first')
  const issues: string[] = []
  for (const file of files) {
    const manifest = JSON.parse(readFileSync(join(cwd, file), 'utf8'))
    for (const mod of manifest.modules) {
      for (const decl of mod.declarations ?? []) {
        if (decl.tagName) issues.push(...issuesFor(decl))
      }
    }
  }
  assert.deepEqual(issues.sort(), [])
})

test('incomplete contracts identify the tag and member without flagging private helpers', () => {
  assert.deepEqual(
    issuesFor({
      tagName: 'c2-test',
      attributes: [{ name: 'value' }],
      events: [{}, { name: 'change' }],
      members: [
        { name: 'helper', kind: 'method', privacy: 'private' },
        { name: 'options', kind: 'field' },
        { name: 'show', kind: 'method', parameters: [{ name: 'index', default: '0' }] },
      ],
    }),
    [
      'c2-test attribute value missing type',
      'c2-test unnamed event',
      'c2-test event change missing type',
      'c2-test property options missing type',
      'c2-test method show missing return type',
      'c2-test method show missing type for index',
    ],
  )
})

test('readonly is an HTML attribute and readOnly is its only JavaScript binding', () => {
  const attr = { name: 'readonly', type: 'boolean' }
  assert.deepEqual(issuesFor({ tagName: 'c2-test', attributes: [{ ...attr, fieldName: 'readonly' }], members: [{ kind: 'field', name: 'readonly' }] }), [
    'c2-test readonly must bind to readOnly',
    'c2-test use readOnly for the public property',
  ])
})

test('length limits and CORS use native HTML and DOM spellings', () => {
  const attributes = [
    { name: 'max-length', fieldName: 'maxLength', type: 'number' },
    { name: 'min-length', fieldName: 'minLength', type: 'number' },
    { name: 'crossorigin', fieldName: 'crossorigin', type: 'string' },
  ]
  const members = attributes.map(({ fieldName }) => ({ kind: 'field', name: fieldName, type: 'string' }))
  assert.deepEqual(issuesFor({ tagName: 'c2-test', attributes, members }), [
    'c2-test maxlength must bind to maxLength',
    'c2-test minlength must bind to minLength',
    'c2-test crossorigin must bind to crossOrigin',
    'c2-test use crossOrigin for the public property',
  ])
})

test('a static field cannot back an instance attribute', () => {
  const attributes = [{ name: 'styles', fieldName: 'styles', type: 'object' }]
  const members = [{ name: 'styles', kind: 'field', static: true }]
  assert.deepEqual(issuesFor({ tagName: 'c2-test', attributes, members }), ['c2-test attribute styles references missing field styles'])
})

test('validation methods are exposed together', () => {
  const members = ['checkValidity', 'reportValidity'].map((name) => ({ kind: 'method', name, return: { type: 'boolean' } }))
  assert.deepEqual(issuesFor({ tagName: 'c2-test', members }), ['c2-test missing validation method setCustomValidity'])
})

test('event checks catch incorrect payload sources, names and stale property references', () => {
  assert.deepEqual(
    issuesFor({
      tagName: 'c2-test',
      events: [
        { name: 'itemChange', type: 'CustomEvent' },
        { name: 'input', type: 'Event', behavior: { readFrom: 'detail', properties: ['value'], timing: 'edit' } },
        { name: 'selection-change', type: 'CustomEvent<Selection>' },
      ],
    }),
    [
      'c2-test event itemChange must use lowercase kebab-case',
      'c2-test event itemChange missing detail type',
      'c2-test event input must read from element',
      'c2-test event input references unknown property value',
      'c2-test event selection-change missing event behavior',
    ],
  )
})
