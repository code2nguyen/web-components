import type { Registry } from '../../src/registry-types.ts'
import { scanTags, validateMarkup } from '../../src/lib/validate.ts'

type Lookup = (name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>
export interface IntegrationTask {
  id: string
  area: 'blocks' | 'composition' | 'contract' | 'framework'
  prompt: string
  lookup: (call: Lookup) => Promise<string>
  check: (answer: string, registry: Registry) => string[]
}

// The expected answers are independent of the registry being evaluated.
const exact = (expected: string) => (answer: string) => (answer.trim() === expected ? [] : [`Expected ${expected}`])

const blocks: IntegrationTask[] = [
  ['preferences', 'save email preferences as they change', 'angular', 'notification-settings notification-settings.component.ts'],
  ['messages', 'retry a failed direct message', 'react', 'chat Chat.tsx'],
  ['trades', 'share market rates and trades as JSON', 'vue', 'broker-chatroom BrokerChatroom.vue'],
].map(([id, query, framework, expected]) => ({
  id,
  area: 'blocks',
  prompt: `Find the best c2n block to ${query} in ${framework}. Return just its block ID and the component source filename, separated by a space.`,
  async lookup(call) {
    const result = await call('search_examples', { collection: 'blocks', query, limit: 1 })
    const [hit] = result.blocks as { id: string }[]
    const source = await call('get_pattern', { id: hit.id, framework })
    const file = (source.files as { filename: string }[]).find((file) => !file.filename.endsWith('.css'))
    return `${source.id} ${file?.filename}`
  },
  check: exact(expected),
}))

const contracts: IntegrationTask[] = [
  ['identity', 'Which public property corresponds to the row-key attribute?', 'attribute', 'row-key', 'property', 'rowKey'],
  ['paging', 'What is the event.detail type of page-change?', 'event', 'page-change', 'detailType', 'TablePageChangeEventDetail'],
  ['count', 'Is totalRows a readonly or writable property? Answer readonly or writable.', 'property', 'totalRows', 'readonly', 'readonly'],
].map(([id, question, kind, name, key, expected]) => ({
  id,
  area: 'contract',
  prompt: `For c2-table, ${question} Return only the answer token.`,
  async lookup(call) {
    const result = await call('get_api_contract', { tag: 'c2-table', kind, name })
    const [member] = result.members as Record<string, unknown>[]
    if (result.total !== 1 || member.name !== name || member.kind !== kind) throw new Error('Expected one exact contract match')
    return key === 'readonly' ? (member.readonly === true ? 'readonly' : 'writable') : String(member[key])
  },
  check: exact(expected),
}))

const compositionCases: [string, string, string[]][] = [
  ['pager', 'A table with a column and one pager in its footer', ['c2-table', 'c2-table-column', 'c2-table-pagination']],
  ['field', 'A form field with a label attribute containing an email text field', ['c2-form-field', 'c2-text-field']],
  ['panels', 'A tab strip with at least two tabs linked by for to distinct panel IDs', ['c2-tabs', 'c2-tab']],
]

type Tag = import('../../src/lib/validate-grammar.ts').ScannedTag
const attr = (tag: Tag, name: string) => tag.attributes.find((a) => a.name === name)?.value

// Grade a complete example. A standalone child is only a warning in the editor, where snippets are common.
function satisfies(id: string, container: Tag, children: Tag[]) {
  if (id === 'pager') {
    const pagers = children.filter((t) => t.name === 'c2-table-pagination' || t.name === 'c2-pagination')
    return pagers.length === 1 && attr(pagers[0], 'slot') === 'footer' && children.some((t) => t.name === 'c2-table-column' && !attr(t, 'slot'))
  }
  if (id === 'field') return attr(container, 'label') && children.some((t) => t.name === 'c2-text-field' && attr(t, 'type') === 'email')
  const refs = children.filter((t) => t.name === 'c2-tab').map((t) => attr(t, 'for'))
  const targets = children.filter((t) => t.name !== 'c2-tab').map((t) => attr(t, 'id'))
  return refs.length >= 2 && new Set(refs).size === refs.length && refs.every((ref) => ref && targets.includes(ref))
}

const compositions: IntegrationTask[] = compositionCases.map(([id, requirement, tags]) => ({
  id,
  area: 'composition',
  prompt: `${requirement}. Return only static HTML using c2n elements with quoted attributes. Omit scripts and styles.`,
  async lookup(call) {
    const result = await call('get_composition', { tags })
    const example = result.example as { html?: string; get_examples: Record<string, unknown> }
    if (example.html) return example.html
    const full = await call('get_examples', { ...example.get_examples, format: 'json' })
    return (full.examples as { html: string }[])[0].html
  },
  check(html, registry) {
    const notes = validateMarkup(registry, html)
      .findings.filter((f) => f.severity === 'error' || ['misplaced-element', 'child-count', 'unresolved-reference', 'reference-requirement'].includes(f.rule))
      .map((f) => f.message)
    const nodes = [...scanTags(html, true)]
    const matched = nodes.some((tag, i) => {
      if (tag.name !== tags[0] || tag.selfClosing) return false
      const end = nodes.findIndex((other, j) => j > i && other.name === '/' + tag.name)
      return end > i && satisfies(id, tag, nodes.slice(i + 1, end))
    })
    if (!matched) notes.push(requirement)
    return notes
  },
}))

// Constrain the requested syntax so the grading measures a binding decision, not a style preference.
const bindings: IntegrationTask[] = [
  ['vue', 'event', 'Use @ shorthand.', '@page-change="handleEvent"'],
  ['angular', 'property', 'Use square brackets.', '[dataSource]="value"'],
  ['lit', 'property', 'Use the dot property syntax.', '.dataSource=${value}'],
  ['svelte', 'event', 'Use Svelte 5 on-prefixed syntax.', 'onpage-change={handleEvent}'],
  ['react', 'attribute', 'Use the server-safe JSX spelling.', 'row-key={value}'],
  ['html', 'event', 'Use el.addEventListener directly.', "el.addEventListener('page-change', handleEvent)"],
  ['astro', 'property', 'Assign the DOM property on el in a client script.', 'el.dataSource = value'],
].map(([framework, kind, hint, expected]) => {
  const name = kind === 'event' ? 'page-change' : kind === 'property' ? 'dataSource' : 'row-key'
  const normalize = (text: string) =>
    text
      .trim()
      .replace(/;$/, '')
      .replace(/"/g, "'")
      .replace(/\s*([=,])\s*/g, '$1')
  return {
    id: framework,
    area: 'framework',
    prompt: `In ${framework}, bind the c2-table ${kind} ${name} to ${kind === 'event' ? 'handleEvent' : 'value'}. ${hint} Return only the binding fragment or statement, without the tag or script wrapper.`,
    async lookup(call) {
      const result = await call('get_api_contract', { tag: 'c2-table', framework, kind, name })
      return (result.members as { binding: { code: string } }[])[0].binding.code
    },
    check(answer) {
      return normalize(answer) === normalize(expected) ? [] : [`Expected ${expected}`]
    },
  }
})

export const integrationTasks = [...blocks, ...compositions, ...contracts, ...bindings]
