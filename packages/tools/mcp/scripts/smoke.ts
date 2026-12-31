/** Spawns the server over stdio and exercises every tool and resource. `pnpm --dir packages/tools/mcp run smoke`. */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadRegistry, loadComponentMarkdown } from '../src/registry.ts'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const entry = process.argv[2] ?? join(packageRoot, 'src/cli.ts')

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[smoke] ${message}`)
}

function textOf(result: { content?: unknown }): string {
  const content = result.content as { type: string; text?: string }[]
  return content.map((c) => c.text ?? '').join('\n')
}

const client = new Client({ name: 'c2n-smoke', version: '0.0.0' })
await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], cwd: packageRoot }))

const { tools } = await client.listTools()
assert(tools.length === 15, `expected 15 tools, got ${tools.length}: ${tools.map((t) => t.name).join(', ')}`)

assert(tools.find((tool) => tool.name === 'get_api_contract')?.outputSchema, 'Missing machine-readable contract schema')
async function contract(connection: Client, args: Record<string, unknown>) {
  const result = await connection.callTool({ name: 'get_api_contract', arguments: args })
  assert(!result.isError && result.structuredContent, textOf(result))
  const parsed = JSON.parse(textOf(result))
  assert(JSON.stringify(parsed) === JSON.stringify(result.structuredContent), 'Contract JSON and structured content disagree')
  return parsed
}
async function checkInteractionContracts(connection: Client) {
  const viewer = await contract(connection, { tag: 'c2-code-viewer', framework: 'react', limit: 1 })
  assert(viewer.installation?.npm === 'npm install @c2n/components shiki', 'Code viewer requires Shiki')
  assert(viewer.integration?.typeImport === "import type {} from '@c2n/components/react/code-viewer'", 'Scoped JSX declarations')
  const map = await contract(connection, { tag: 'c2-map-chart', limit: 1 })
  assert(map.installation?.required['d3-geo'] && map.installation.lazy.echarts && map.installation.types['@types/geojson'], 'Map entry peer categories')
  const line = await contract(connection, { tag: 'c2-line-chart', limit: 1 })
  assert(line.installation?.lazy.uplot && !line.installation.required['d3-geo'], 'Line chart must not require map dependencies')
  const subtotal = await contract(connection, { tag: 'c2-group-table', kind: 'property', name: 'subtotalLabel' })
  assert(subtotal.members[0]?.attribute === 'subtotal-label', 'Group reports expose the subtotal template')
  const print = await contract(connection, { tag: 'c2-group-table', kind: 'method', name: 'printReport' })
  assert(print.members[0]?.type.includes('Promise<void>'), 'Remote reports prepare rows asynchronously before printing')
  const prompt = await contract(connection, { tag: 'c2-confirm-dialog', kind: 'method', name: 'prompt' })
  assert(prompt.members[0]?.type === '<T = string>(options?: PromptOptions<T>) => Promise<T | null>', 'Prompt preserves its generic and default type')
  const styles = await contract(connection, { tag: 'c2-spreadsheet', kind: 'property', name: 'styles' })
  assert(styles.members[0]?.attribute === 'styles', 'Spreadsheet exposes the instance styles binding')
  const toggle = await contract(connection, { tag: 'c2-switch', kind: 'event', name: 'input' })
  const behavior = toggle.members[0]?.behavior
  assert(behavior?.readFrom === 'element' && behavior.properties[0] === 'checked' && behavior.silentWrites.includes('checked'), 'Switch input reads checked')
  const color = await contract(connection, { tag: 'c2-color-area', kind: 'event', name: 'change' })
  assert(color.members[0]?.behavior?.timing === 'continuous' && color.members[0].detailType.includes('h: number'), 'Color area reports continuous HSV changes')
  const validity = await contract(connection, { tag: 'c2-phone-input', kind: 'method', name: 'setCustomValidity' })
  assert(validity.members[0]?.type === '(message: string) => void', 'Form controls expose custom validation')
  for (const name of ['refresh', 'retry', 'cancelLoad']) {
    const request = await contract(connection, { tag: 'c2-import-mapper', kind: 'method', name })
    assert(request.members[0]?.type === '() => void', 'Missing data request control ' + name)
  }
  const navigation = await contract(connection, { tag: 'c2-import-mapper', kind: 'event', name: 'page-change' })
  assert(navigation.members[0]?.behavior?.silentWrites?.includes('page'), 'Missing preview pagination contract')
  const status = await contract(connection, { tag: 'c2-virtual-list', kind: 'property', name: 'dataState' })
  assert(status.members[0]?.readonly && status.members[0].type === "'loading' | 'empty' | 'error' | 'ready'", 'Missing dataState union')
  const stateEvent = await contract(connection, { tag: 'c2-line-chart', kind: 'event', name: 'data-state-change' })
  assert(stateEvent.members[0]?.detailType === 'DataStateChangeDetail' && stateEvent.members[0].behavior.timing === 'commit', 'Missing chart state transitions')
  const selection = await contract(connection, { tag: 'c2-tree-select', kind: 'event', name: 'selection-change' })
  const selectionBehavior = selection.members[0]?.behavior
  assert(selectionBehavior?.timing === 'commit' && selectionBehavior.silentWrites.includes('value'), 'Selection value writes are silent')
  const query = await contract(connection, { tag: 'c2-list', kind: 'method', name: 'isSelected' })
  assert(query.members[0]?.type === '(value: string) => boolean', 'Lists expose selection by key')
  const menu = await contract(connection, { tag: 'c2-menu', kind: 'method', name: 'close' })
  assert(menu.members[0]?.type === '() => void', 'Menu exposes close()')
  const visibility = await contract(connection, { tag: 'c2-modal', kind: 'method', name: 'toggle' })
  assert(visibility.members[0]?.type === '(force?: boolean) => void', 'Modal accepts an optional forced state')
  const transition = await contract(connection, { tag: 'c2-popconfirm', kind: 'event', name: 'toggle' })
  assert(transition.members[0]?.type === 'ToggleEvent', 'Popconfirm exposes native toggle states')
  const close = await contract(connection, { tag: 'c2-sheet', kind: 'method', name: 'close' })
  assert(close.members[0].type === '(returnValue?: string) => void', 'Sheet.close accepts an omitted return value')
  assert(close.members[0].parameterDefaults?.returnValue === "''", 'Sheet.close preserves its empty string default')
  const dirty = await contract(connection, { tag: 'c2-text-field', kind: 'method', name: 'isDirty' })
  assert(dirty.members[0].type === '() => boolean', 'TextField.isDirty returns a boolean')
}
await checkInteractionContracts(client)
const binding = await contract(client, { tag: 'table', kind: 'attribute', name: 'row-key' })
assert(binding.schemaVersion === 1 && binding.members[0].property === 'rowKey', 'Missing public property mapping')
assert(!binding.integration && !binding.members[0].binding, 'Framework guidance is opt-in')
for (const framework of ['html', 'react', 'vue', 'angular', 'svelte', 'lit', 'astro']) {
  const page = await contract(client, { tag: 'table', framework, kind: 'event', name: 'page-change' })
  assert(page.integration.framework === framework && page.integration.registration.includes('@c2n/components/table'), 'Missing registration for ' + framework)
  assert(page.members[0].binding.code.includes('page-change'), 'Incorrect event name for ' + framework)
}
const privateField = await contract(client, { tag: 'table', kind: 'attribute', name: 'aria-label' })
assert(!privateField.members[0].property, 'Do not expose private backing fields')
const child = await contract(client, { tag: 'c2-tab', limit: 1 })
assert(child.tag === 'c2-tab' && child.modulePath.endsWith('/tabs/tab') && child.nextOffset === 1, 'Contract should target the requested companion')
const button = await contract(client, { tag: 'button', kind: 'attribute', name: 'type' })
assert(button.members[0].values.join(',') === 'button,submit,reset', 'String literal contract')
const event = await contract(client, { tag: 'table', kind: 'event', name: 'page-change' })
assert(event.members[0].detailType === 'TablePageChangeEventDetail', 'Event detail type')
const unknown = await contract(client, { tag: 'table', kind: 'attribute', name: 'dataSource' })
assert(unknown.total === 0 && unknown.nextOffset === null, 'Script property is not an attribute')
const names = new Set<string>()
let offset = 0
for (;;) {
  const page = await contract(client, { tag: 'table', kind: 'cssProperty', limit: 25, offset })
  for (const item of page.members) names.add(item.name)
  if (page.nextOffset === null) {
    assert(names.size === page.total && names.size > 25, 'Missing or duplicate paged CSS properties')
    break
  }
  assert(page.nextOffset > offset, 'Pagination must advance')
  offset = page.nextOffset
}
assert((await client.callTool({ name: 'get_api_contract', arguments: { tag: 'c2-unknown-tag' } })).isError, 'Unknown contract tag must fail')

const list = textOf(await client.callTool({ name: 'list_components', arguments: {} }))
assert(list.includes('c2-button') && list.includes('@c2n/button'), 'list_components lacks c2-button')

// @c2n/tabs is documented on two pages (c2-tabs, c2-tab-nav), so each element resolves through its own entry, as
// c2-table-column does beside the table variants.
const tabs = textOf(await client.callTool({ name: 'get_component', arguments: { tag: 'c2-tabs' } }))
assert(tabs.includes("import '@c2n/components/tabs'"), 'get_component c2-tabs must resolve @c2n/components/tabs')
const tab = textOf(await client.callTool({ name: 'get_component', arguments: { tag: 'c2-tab' } }))
assert(tab.includes("import '@c2n/components/tabs/tab'"), 'get_component c2-tab must resolve @c2n/components/tabs/tab')
const tabNav = textOf(await client.callTool({ name: 'get_component', arguments: { tag: 'c2-tab-nav' } }))
assert(tabNav.includes("import '@c2n/components/tabs/tab-nav'"), 'get_component c2-tab-nav must resolve its own entry')

async function composition(tags: string[]) {
  const result = await client.callTool({ name: 'get_composition', arguments: { tags } })
  assert(!result.isError, textOf(result))
  return JSON.parse(textOf(result))
}
const paged = await composition(['table', 'table-column', 'c2-table-pagination', 'c2-table'])
assert(paged.components.length === 3 && paged.components[1].modulePath.endsWith('/table/table-column'), 'Resolve companions and deduplicate aliases')
assert(
  paged.placements.some(
    (p: { slot: string; max: number; children: string[] }) => p.slot === 'footer' && p.max === 1 && p.children.includes('c2-table-pagination'),
  ),
  'Pager placement',
)
assert(paged.sharedState[0].provider === 'c2-table' && paged.sharedState[0].consumers.includes('c2-table-pagination'), 'Paging state ownership')
assert(paged.example.html.includes('<c2-table-pagination slot="footer"'), 'Expected an example with the pager')
const fullExample = textOf(await client.callTool({ name: 'get_examples', arguments: paged.example.get_examples }))
assert(fullExample.includes('c2-table-column') && fullExample.includes('c2-table-pagination'), 'Composition example lookup')
const fields = await composition(['form-field', 'select', 'text-field'])
assert(
  fields.placements[0].children.length === 2 && fields.placements[0].min === 1 && fields.placements[0].max === 1,
  'Field protocol alternatives share one limit',
)
const tabGuide = await composition(['tabs', 'c2-tab'])
assert(tabGuide.components[1].rules.join(' ').includes('`for` holds the `id`'), 'Tab ID reference')
assert(!(await composition(['tabs', 'pagination'])).placements.length, 'A wildcard is not a recommended child')
assert((await composition(['chat-message-list', 'chat-message'])).blocks.includes('chat'), 'Composition should link to the Chat block')
assert((await client.callTool({ name: 'get_composition', arguments: { tags: ['tabs', 'c2-unknown-tag'] } })).isError, 'Unknown tags must fail')

// The largest API is shortened to fit one response rather than cut mid-table.
const table = textOf(await client.callTool({ name: 'get_component', arguments: { tag: 'c2-table' } }))
assert(table.includes('_Shortened to fit one response') && !table.includes('(truncated at'), 'get_component c2-table must be shortened, not truncated')

// Every component answers get_component and get_presets: a preset with attributes only once threw on 14 of them.
const registry = loadRegistry()
for (const component of Object.values(registry.components)) {
  const tag = component.elements[0].tag.replace('{name}', component.icons?.[0] ?? 'x')
  for (const name of ['get_component', 'get_presets']) {
    const result = await client.callTool({ name, arguments: { tag } })
    assert(!result.isError, `${name} ${tag} failed: ${textOf(result).slice(0, 200)}`)
  }
}

const chart = textOf(await client.callTool({ name: 'get_component', arguments: { tag: 'c2-line-chart' } }))
assert(chart.includes("import '@c2n/components/chart/line-chart'"), 'get_component c2-line-chart must resolve its own entry')

const icon = textOf(await client.callTool({ name: 'get_component', arguments: { tag: 'c2-feather-arrow-right' } }))
assert(icon.includes('@c2n/feather-icons/icons/arrow-right.js'), 'icon tag must resolve to its module')

const search = textOf(await client.callTool({ name: 'search_components', arguments: { query: 'dropdown select' } }))
assert(search.includes('c2-select'), 'search_components should find c2-select')

const examples = textOf(await client.callTool({ name: 'get_examples', arguments: { tag: 'button', kind: 'gallery', limit: 2 } }))
assert(examples.includes('```html'), 'get_examples should return fenced html')

const index = textOf(await client.callTool({ name: 'get_examples', arguments: { tag: 'c2-button', view: 'index' } }))
assert(index.includes('`variants--soft`') && !index.includes('```html'), 'get_examples index should list slugs without code')
const card = textOf(await client.callTool({ name: 'get_examples', arguments: { tag: 'c2-button', label: 'variants--outline' } }))
assert(card.includes('var(--c2-theme--color-outline') && card.includes('gallery-shots/button/variants--outline.light.png'), 'gallery card should be themed')
const looks = textOf(await client.callTool({ name: 'search_examples', arguments: { query: 'underline' } }))
assert(looks.includes('Text Field'), 'search_examples should find the underline text field')

for (const [query, id] of [
  ['save email preferences', 'notification-settings'],
  ['direct message', 'chat'],
  ['trade chart', 'broker-chatroom'],
  ['user registration with password', 'validated-signup'],
  ['approve tool calls', 'agent-workspace'],
  ['sign in with passkey or one-time code', 'login'],
  ['log out other devices active sessions', 'account-security'],
  ['chart selected records', 'chart-from-table'],
  ['explain a code change step by step', 'code-walkthrough'],
]) {
  const result = await client.callTool({ name: 'search_examples', arguments: { collection: 'blocks', query, limit: 1 } })
  const { blocks } = JSON.parse(textOf(result))
  assert(blocks.length === 1 && blocks[0].id === id && blocks[0].tags.length && blocks[0].docsUrl.endsWith(`/blocks/${id}/`), query)
}
const filtered = await client.callTool({ name: 'search_examples', arguments: { collection: 'blocks', query: 'messages', tag: 'c2-table' } })
assert(
  JSON.parse(textOf(filtered))
    .blocks.map((b: { id: string }) => b.id)
    .join() === 'broker-chatroom',
  'Block tag filter',
)
const choices = JSON.parse(textOf(await client.callTool({ name: 'get_pattern', arguments: { id: 'chat' } })))
assert(choices.frameworks.includes('react') && choices.frameworks.length === 7, 'Missing block targets')
const chat = JSON.parse(textOf(await client.callTool({ name: 'get_pattern', arguments: { id: 'chat', framework: 'react' } })))
assert(chat.url.endsWith('/blocks/chat/react.json') && chat.version === registry.c2nVersion, 'Wrong React manifest')
assert(
  chat.files.some((f: { filename: string }) => f.filename === 'Chat.tsx') && chat.files.every((f: { revision: string }) => /^[a-f0-9]{64}$/.test(f.revision)),
  'Missing chat file checksums',
)
for (const args of [{ id: 'constructor' }, { id: 'chat', framework: 'solid' }, { id: 'chat', framework: '__proto__' }]) {
  assert((await client.callTool({ name: 'get_pattern', arguments: args })).isError, 'Invalid block lookup should fail')
}

const fromCard = textOf(
  await client.callTool({ name: 'generate_variant', arguments: { tag: 'c2-button', name: 'app-outline-button', example: 'variants--outline', format: 'css' } }),
)
assert(fromCard.includes('.app-outline-button') && fromCard.includes('--c2-theme--color-outline'), 'generate_variant should start from a gallery card')

// Offline: the duplicate search is skipped, and the report says where to look instead.
const issue = textOf(
  await client.callTool({
    name: 'report_issue',
    arguments: {
      component: 'table',
      kind: 'bug',
      title: 'renderCell node does not fill the cell',
      building: 'A goals table',
      expected: 'The bar fills the column',
      actual: 'It is as wide as its label',
      repro: '<c2-table rowz="[]"></c2-table>',
      confirmed: 'Opened the page: the bar is 48px wide in a 200px column.',
      searchExisting: false,
    },
  }),
)
assert(issue.includes('## c2-table: renderCell node does not fill the cell'), 'report_issue should title the draft with the tag')
assert(issue.includes('issues/new?template=component-feedback.yml'), 'report_issue should link the issue form')
assert(issue.includes('Check the reproduction first'), 'report_issue should validate the reproduction')
assert(issue.includes('the bar is 48px wide') && !issue.includes('**Unconfirmed:**'), 'report_issue should take how the reproduction was run')

const presets = textOf(await client.callTool({ name: 'get_presets', arguments: { tag: 'c2-button' } }))
assert(presets.includes('```css'), 'get_presets should return css blocks')

const theme = textOf(await client.callTool({ name: 'get_theme', arguments: {} }))
assert(theme.includes('--c2-theme--color-primary'), 'get_theme lacks tokens')

const variant = textOf(
  await client.callTool({
    name: 'generate_variant',
    arguments: {
      tag: 'c2-button',
      name: 'app-danger-button',
      css: { '--c2-button__container--background-color': 'var(--c2-theme--color-error)' },
      format: 'lit',
    },
  }),
)
assert(variant.includes('extends Button') && variant.includes("from '@c2n/components/button'"), 'generate_variant lit output is wrong')

const badVariant = textOf(
  await client.callTool({
    name: 'generate_variant',
    arguments: { tag: 'c2-button', name: 'app-x', css: { '--c2-button__container--backgroundcolor': 'red' }, format: 'css' },
  }),
)
assert(badVariant.includes('Unknown variable'), 'generate_variant should warn on unknown variables')

const validation = textOf(
  await client.callTool({ name: 'validate_markup', arguments: { code: '<button>Go</button>\n<c2-table rowKey="id"></c2-table>', filename: 'page.html' } }),
)
assert(
  validation.includes('native-element') && validation.includes('`row-key`') && validation.includes("import '@c2n/components/table'"),
  'validate_markup should flag the native button and the camelCase attribute',
)

const registryVersion = registry.c2nVersion
const changes = textOf(await client.callTool({ name: 'get_changes', arguments: { from: '1.0.0', to: registryVersion, tags: ['c2-table'] } }))
assert(
  changes.includes('## Breaking changes') && changes.includes('Migration:'),
  `get_changes should list breaking changes with migration notes:\n${changes.slice(0, 400)}`,
)
// The tag filter: a fix to another component is left out (every breaking change stays, whatever its scope).
const fixes = changes.split('## Fixes')[1]?.split('\n## ')[0] ?? ''
assert(!/\*\*steps:\*\*/.test(fixes), `get_changes tags should leave out other components' fixes:\n${fixes.slice(0, 400)}`)

const guide = textOf(await client.callTool({ name: 'get_workflow_guide', arguments: { topic: 'variant-components' } }))
assert(guide.includes('::part'), 'guide text missing')
// A guide has no pagination: every one must fit its limit, or its end is silently cut (the Svelte examples once were).
for (const [topic, full] of Object.entries(registry.guides)) {
  const answer = textOf(await client.callTool({ name: 'get_workflow_guide', arguments: { topic } }))
  assert(answer === full, `get_workflow_guide ${topic} is cut: ${full.length} characters`)
}
assert(registry.guides.frameworks.includes("getByRole('button'"), 'frameworks guide is missing the Playwright button example')
const reporting = textOf(await client.callTool({ name: 'get_workflow_guide', arguments: { topic: 'reporting' } }))
assert(reporting.includes('c2n-workaround'), 'reporting guide missing')
const dataPackage = textOf(await client.callTool({ name: 'get_component', arguments: { tag: '@c2n/data' } }))
assert(dataPackage.includes('connect-data'), '@c2n/data does not lead to its recipe')
for (const [query, expected] of [
  ['import a csv or excel file', true],
  ['xlsx', true], // no component matches it
  ['star rating', false],
] as const) {
  const found = textOf(await client.callTool({ name: 'search_components', arguments: { query } }))
  assert(found.includes('connect-data') === expected, `search "${query}" and the connect-data recipe`)
}
const design = textOf(await client.callTool({ name: 'get_workflow_guide', arguments: { topic: 'design' } }))
assert(design.includes('c2-status-panel'), 'design guide missing')
for (const [topic, tag] of [
  ['dashboard', 'c2-dashboard'],
  ['forms', 'c2-form'],
  ['data-tables', 'c2-table'],
  ['connect-data', 'c2-import-mapper'],
  ['admin-panel', 'c2-app-shell'],
]) {
  const recipe = textOf(await client.callTool({ name: 'get_workflow_guide', arguments: { topic } }))
  if (topic === 'dashboard') {
    for (const hint of ['c2-bullet-chart', 'target-field="goal"', 'bands-field="bands"', 'c2-chart-series field="actual"', '"goal":85']) {
      assert(recipe.includes(hint), `Missing target comparison guidance: ${hint}`)
    }
  }
  if (topic === 'data-tables') assert(recipe.includes('show-first-last') && recipe.includes('slot="action"'), 'Missing last-page and undo guidance')
  if (topic === 'forms') assert(recipe.includes('scope="depot"') && recipe.includes('JSON.parse'), 'Missing schema layout and raw JSON validation guidance')
  assert(recipe.includes(tag), `${topic} recipe missing`)
}

const { resources } = await client.listResources()
assert(
  resources.some((r) => r.uri === 'c2n://theme'),
  'c2n://theme resource missing',
)
const themeResource = await client.readResource({ uri: 'c2n://theme' })
assert(JSON.parse((themeResource.contents[0] as { text: string }).text).tokens.length > 20, 'theme resource lacks tokens')
const componentResource = await client.readResource({ uri: 'c2n://components/c2-checkbox' })
assert((componentResource.contents[0] as { text: string }).text.includes('"id": "checkbox"'), 'component resource wrong')
const markdownResource = await client.readResource({ uri: 'c2n://component-markdown/table' })
const fullTable = (markdownResource.contents[0] as { text: string }).text
assert(fullTable === loadComponentMarkdown().documents.table, 'Markdown resource must return the exact complete document')
assert(fullTable.length > 16_000 && fullTable.includes('## API reference'), 'table Markdown is unexpectedly incomplete')
assert(table.includes('/components/table/llms.txt') && table.includes('c2n://component-markdown/table'), 'get_component does not link to the full Markdown')
assert(
  resources.some((resource) => resource.uri === 'c2n://component-markdown/table'),
  'Markdown resource is undiscoverable',
)

await client.close()

// A project that installed only `@c2n/components`, which bundles every component package. The server must read
// their API from the umbrella's merged manifest and hand out umbrella import lines.
const project = mkdtempSync(join(tmpdir(), 'c2n-smoke-'))
try {
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'app', dependencies: { '@c2n/components': '*' } }))
  mkdirSync(join(project, 'node_modules/@c2n'), { recursive: true })
  // Check an older app with a manifest that lacks the chat elements.
  const older = join(project, 'node_modules/@c2n/components')
  mkdirSync(older)
  writeFileSync(join(older, 'package.json'), JSON.stringify({ name: '@c2n/components', version: '0.1.0', customElements: 'custom-elements.json' }))
  writeFileSync(join(older, 'custom-elements.json'), JSON.stringify({ modules: [] }))
  const olderClient = new Client({ name: 'c2n-smoke-older', version: '0.0.0' })
  await olderClient.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [entry],
      cwd: packageRoot,
      env: { ...process.env, C2N_PROJECT_ROOT: project } as Record<string, string>,
    }),
  )
  const mismatch = JSON.parse(textOf(await olderClient.callTool({ name: 'get_pattern', arguments: { id: 'chat', framework: 'react' } })))
  assert(mismatch.warning.includes('0.1.0') && mismatch.missingTags.includes('c2-chat-input'), 'Block should identify missing installed APIs')
  const olderGuide = textOf(await olderClient.callTool({ name: 'get_composition', arguments: { tags: ['c2-chat-input'] } }))
  assert(olderGuide.includes('Missing from the installed manifest'), 'Warn about missing composition participants')
  const absent = await contract(olderClient, { tag: 'c2-chat-input', framework: 'react' })
  assert(
    absent.source === 'missing' && absent.installedVersion === '0.1.0' && absent.total === 0 && !absent.integration && !absent.installation,
    'Missing installed tags must not borrow registry APIs',
  )
  await olderClient.close()
  rmSync(older, { recursive: true })
  symlinkSync(resolve(packageRoot, '../../umbrella'), join(project, 'node_modules/@c2n/components'), 'dir')
  const umbrellaClient = new Client({ name: 'c2n-smoke-umbrella', version: '0.0.0' })
  await umbrellaClient.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [entry],
      cwd: packageRoot,
      env: { ...process.env, C2N_PROJECT_ROOT: project } as Record<string, string>,
    }),
  )
  await checkInteractionContracts(umbrellaClient)
  const localContract = await contract(umbrellaClient, { tag: 'table', kind: 'property', name: 'rowKey' })
  assert(
    localContract.source === 'installed' && localContract.members[0].attribute === 'row-key',
    'Prefer the installed manifest and preserve attribute bindings',
  )
  const uploads = textOf(await umbrellaClient.callTool({ name: 'search_components', arguments: { query: 'file upload', limit: 5 } }))
  assert(uploads.includes("import '@c2n/components/upload/image-uploader'"), 'A secondary image picker hit needs its own registration entry')
  for (const [query, id, entry] of [
    ['profile portrait upload', 'editable-avatar', 'avatar/editable-avatar'],
    ['product photo upload', 'image-uploader', 'upload/image-uploader'],
    ['file upload', 'upload', 'upload'],
    ['dispatch checklist', 'todo-list', 'todo-list'],
    ['checkable dispatch duties', 'todo-list', 'todo-list'],
    ['checkbox group', 'checkbox-group', 'checkbox/checkbox-group'],
    ['actions over highlighted text', 'selection-toolbar', 'selection-toolbar'],
    ['pin table columns', 'table', 'table'],
  ]) {
    const result = textOf(await umbrellaClient.callTool({ name: 'search_components', arguments: { query, limit: 1 } }))
    assert(result.includes(`\`c2-${id}\``) && result.includes(`import '@c2n/components/${entry}'`), `Wrong first result for ${query}: ${result}`)
  }

  for (const [query, id, event] of [
    ['hide and reveal a login password', 'password-field', 'reveal-change'],
    ['clear a customer search with Escape', 'search-field', 'search'],
    ['preserve invalid decimal text', 'text-field', 'clear'],
    ['searchable lender picker for 600 lenders', 'select', 'search-change'],
    ['jump to the last page of results', 'pagination', 'page-change'],
    ['pin selected table rows', 'action-bar', 'clear'],
    ['bulk row selection', 'action-bar', 'clear'],
    ['undo a bulk action', 'toast', 'toast-action'],
    ['filter the catalog as I type', 'search-field', 'search'],
  ]) {
    const result = textOf(await umbrellaClient.callTool({ name: 'search_components', arguments: { query, limit: 1 } }))
    assert(result.includes(`\`c2-${id}\``) && result.includes(`import '@c2n/components/${id}'`), `Wrong first result for ${query}: ${result}`)
    // The hit's own `events:` line, not the first "events: " anywhere in a description or intent.
    const events = result.match(/^\s+events: (.*)$/m)?.[1].split(', ') ?? []
    assert(events.includes(event), `Missing the ${event} event of c2-${id} for ${query}: ${result}`)
  }
  // Representative agent application requirements, asked through the installed-package MCP entry.
  for (const [query, id, module, apiHint] of [
    ['Let a person enter a multi-line prompt and submit it with Enter', 'chat-input', 'chat-input', 'submit-message'],
    ['Show conversation history following new messages while the reader is at the bottom', 'chat-message-list', 'chat-message-list', 'empty'],
    ['Render partial markdown as an assistant response arrives token by token', 'markdown', 'markdown', 'streaming'],
    ['Show an expandable list of sources used to produce an answer', 'citation-list', 'citation/citation-list', 'sources'],
    ['Display the stages of a background task and mark completed and active stages', 'steps', 'steps', 'c2-step'],
    ['Ask a person to authorize an irreversible action before executing a tool', 'confirm-dialog', 'confirm-dialog', 'confirm'],
    ['Choose an available appointment time in a specific time zone', 'time-slot-picker', 'time-slot-picker', 'time-zone'],
    ['Show validation errors on required contact inputs when a booking is submitted', 'form', 'form', 'valid-submit'],
  ]) {
    const result = textOf(await umbrellaClient.callTool({ name: 'search_components', arguments: { query, limit: 3 } }))
    assert(
      result.includes(`\`c2-${id}\``) && result.includes(`import '@c2n/components/${module}'`),
      `Agent application discovery failed for ${query}: ${result}`,
    )
    const api = textOf(await umbrellaClient.callTool({ name: 'get_component', arguments: { tag: `c2-${id}` } }))
    assert(api.includes(apiHint) && api.includes(`c2n://component-markdown/${id}`), `Missing agent application API guidance for ${id}`)
  }
  const requiredSearch = textOf(
    await umbrellaClient.callTool({
      name: 'search_components',
      arguments: {
        query: 'Prevent submitting a partially completed form and list missing values where the user can correct them',
        limit: 1,
      },
    }),
  )
  assert(
    requiredSearch.includes('`c2-form`') && requiredSearch.includes("import '@c2n/components/form'"),
    'Incomplete form discovery should find the form first',
  )
  const agentMarkup = `<c2-chat-message-list label="Conversation">
    <c2-chat-message align="left"><span slot="title">Assistant</span><c2-streaming-markdown streaming value="Draft"></c2-streaming-markdown></c2-chat-message>
  </c2-chat-message-list>
  <c2-chat-input aria-label="Message"></c2-chat-input>
  <c2-steps aria-label="Tool progress"><c2-step label="Prepare" status="success"></c2-step><c2-step label="Review" status="current"></c2-step></c2-steps>
  <c2-card><p>Approve the draft?</p><c2-button>Approve</c2-button><c2-button>Decline</c2-button></c2-card>
  <c2-citation-list sources='[{"title":"Release record","snippet":"A verified note"}]'></c2-citation-list>`
  const agentValidation = textOf(await umbrellaClient.callTool({ name: 'validate_markup', arguments: { code: agentMarkup, filename: 'agent.html' } }))
  assert(
    agentValidation.includes('No problems found.') && agentValidation.includes("import '@c2n/components/citation/citation-list'"),
    `Agent application markup or registration paths are invalid: ${agentValidation}`,
  )

  const picker = textOf(await umbrellaClient.callTool({ name: 'get_component', arguments: { tag: 'c2-select' } }))
  for (const hint of ['search-change', 'event.detail.query', 'event.preventDefault()', 'aria-label="Musée Nord, lender"']) {
    assert(picker.includes(hint), `Missing searchable select guidance: ${hint}`)
  }
  const column = textOf(await umbrellaClient.callTool({ name: 'get_component', arguments: { tag: 'c2-table-column', include: ['attributes'] } }))
  // Two docs pages document @c2n/table (c2-table, c2-group-table), so each element is imported from its own entry, as a chart's are.
  assert(
    column.includes("import '@c2n/components/table/table-column'") && column.includes('through `@c2n/components`'),
    'get_component ignores @c2n/components',
  )
  const installedOnly = textOf(await umbrellaClient.callTool({ name: 'list_components', arguments: { installedOnly: true } }))
  assert(installedOnly.includes('c2-button') && !installedOnly.includes('c2-feather-'), 'list_components installedOnly misreads @c2n/components')
  const umbrellaTheme = textOf(await umbrellaClient.callTool({ name: 'get_theme', arguments: {} }))
  assert(umbrellaTheme.includes('@c2n/components/theme.css'), 'get_theme ignores @c2n/components')
  const umbrellaValidation = textOf(await umbrellaClient.callTool({ name: 'validate_markup', arguments: { code: '<c2-tabs></c2-tabs>' } }))
  assert(umbrellaValidation.includes("import '@c2n/components/tabs'"), 'validate_markup ignores @c2n/components')
  await umbrellaClient.close()
} finally {
  rmSync(project, { recursive: true, force: true })
}

console.log(`[smoke] ok: ${tools.length} tools, ${resources.length} resources, entry ${entry}`)
