import assert from 'node:assert/strict'
import { test } from 'node:test'
import { authoredMarkdown, missingMarkdownApi, renderComponentMarkdown } from '../src/component-markdown.ts'
import type { ComponentEntry, Registry } from '../src/registry-types.ts'

const component: ComponentEntry = {
  id: 'tab',
  package: '@c2n/tabs',
  title: 'Tabs',
  description: 'Switch between related panels.',
  category: 'Navigation',
  status: 'stable',
  docsUrl: 'https://code2nguyen.github.io/web-components/components/tabs',
  markdownUrl: 'https://code2nguyen.github.io/web-components/components/tabs/llms.txt',
  elements: [
    {
      tag: 'c2-tabs',
      className: 'Tabs',
      modulePath: '@c2n/components/tabs',
      description: 'Switch panels.',
      attributes: [{ name: 'selected-tab', type: 'string', default: "''" }],
      slots: [{ name: '', description: 'Panels and tabs.' }],
      events: [{ name: 'tab-change', type: 'CustomEvent<{ tab: string }>' }],
      cssParts: [{ name: 'indicator' }],
      cssProperties: [{ name: '--c2-tabs--gap', type: 'length', default: '4px', part: '', property: 'gap' }],
      scriptApi: [{ kind: 'method', name: 'select', type: '(id: string) => void' }],
    },
    {
      tag: 'c2-tab',
      className: 'Tab',
      modulePath: '@c2n/components/tabs/tab',
      description: 'One tab.',
      attributes: [{ name: 'for', type: 'string' }],
      slots: [],
      events: [],
      cssParts: [],
      cssProperties: [],
    },
  ],
  composition: { internal: [], slotted: ['c2-tab'], usedBy: [] },
  install: { npm: 'npm install @c2n/components', import: "import '@c2n/components/tabs'", importClass: '', umbrella: '@c2n/components/tabs' },
  examples: [{ kind: 'gallery', label: 'Default', isDefault: true, html: '<c2-tabs></c2-tabs>' }],
  hasGallery: true,
}
const registry = { c2nVersion: '1.2.3', components: { tab: component } } as Registry

test('MDX export preserves prose and code while removing site rendering machinery', () => {
  const mdx = [
    'import {',
    '  Tabs, Tab,',
    "} from '@c2n/components/tabs'",
    "import Demo from '../../components/Demo.astro'",
    '# Duplicate title',
    'Read the [API](/web-components/components/tabs/api/).',
    '<Demo />',
    'Keep this {/* comment */} note.',
    '```html tag=UsageBlock,package=@c2n/tabs',
    '<c2-tabs client:only="lit">',
    '',
    '',
    '<c2-tab></c2-tab>',
    '</c2-tabs>',
    '```',
    '```astro tag=CodeBlock',
    '<Tabs client:load />',
    '```',
  ].join('\n')
  const result = authoredMarkdown(mdx, component.docsUrl)
  assert.doesNotMatch(result, /import Demo|import \{|<Demo|Duplicate title|comment|tag=UsageBlock|client:only/)
  assert.match(result, /\[API\]\(https:\/\/code2nguyen.github.io\/web-components\/components\/tabs\/api\/\)/)
  assert.ok(result.includes('<c2-tabs>\n\n\n<c2-tab>'))
  assert.ok(result.includes('```astro\n<Tabs client:load />\n```'))
})

test('the published reference includes authored usage and all component API sections without MCP truncation', () => {
  const result = renderComponentMarkdown(registry, component, '## Usage\n\nUse the selected tab.')
  for (const text of [
    'documentation for c2n 1.2.3',
    'npm install @c2n/components',
    "import '@c2n/components/tabs'",
    'Use the selected tab.',
    '## API reference',
    '## c2-tabs',
    '## c2-tab',
    '`selected-tab`',
    '`tab-change`',
    '`select()`',
    '`indicator`',
    '--c2-tabs--gap',
    '`for`',
    'https://code2nguyen.github.io/web-components/components/tabs/gallery/',
    '<c2-tabs></c2-tabs>',
  ])
    assert.ok(result.includes(text), text)
  assert.doesNotMatch(result, /not installed|Shortened to fit|truncated at/)
  assert.deepEqual(missingMarkdownApi(component, result), [])
  assert.ok(missingMarkdownApi(component, result.replaceAll('`tab-change`', 'unrelated')).includes('tab-change'))
})
