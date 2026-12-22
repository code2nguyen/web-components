import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { runChanges } from '../src/changes-cli.ts'
import { changesAnswer, compareVersions, renderChanges, selectChanges } from '../src/changes.ts'
import type { ChangeRelease, Registry } from '../src/registry-types.ts'

const releases: ChangeRelease[] = [
  {
    version: '1.0.3',
    date: '2026-12-09',
    sections: [
      {
        type: 'breaking',
        items: [{ scopes: ['table'], text: 'Move groups to c2-group-table', hash: 'a', note: 'Replace <c2-table> with `<c2-group-table>` (or ``<c2-x>``).' }],
      },
      {
        type: 'fix',
        items: [
          { scopes: ['select'], text: 'Close on Escape', hash: 'b' },
          { scopes: [], text: 'Address code review findings', hash: 'e' },
        ],
      },
    ],
  },
  { version: '1.0.2', date: '2026-12-01', sections: [{ type: 'feat', items: [{ scopes: ['core'], text: 'Add a live region', hash: 'c' }] }] },
  { version: '1.0.1', date: '2026-11-20', sections: [{ type: 'fix', items: [{ scopes: ['table'], text: 'Old fix', hash: 'd' }] }] },
]

const registry = {
  c2nVersion: '1.0.3',
  changes: releases,
  tagIndex: { 'c2-table': 'table', 'c2-group-table': 'table', 'c2-select': 'select' },
  packageIndex: { '@c2n/table': 'table', '@c2n/select': 'select', '@c2n/feather-icons': 'feather-icons' },
  components: {
    table: { id: 'table', package: '@c2n/table', elements: [{ tag: 'c2-table' }, { tag: 'c2-group-table' }] },
    select: { id: 'select', package: '@c2n/select', elements: [{ tag: 'c2-select' }] },
    'feather-icons': {
      id: 'feather-icons',
      package: '@c2n/feather-icons',
      tagPattern: 'c2-feather-{name}',
      icons: ['x'],
      elements: [{ tag: 'c2-feather-{name}', modulePath: '@c2n/feather-icons/{name}.js', className: 'Feather{Name}' }],
    },
  },
} as unknown as Registry

test('orders versions numerically, a pre-release before its release', () => {
  assert.ok(compareVersions('1.0.10', '1.0.9') > 0)
  assert.ok(compareVersions('1.1.0-rc.1', '1.1.0') < 0)
  assert.equal(compareVersions('v1.0.3', '1.0.3'), 0)
})

test('lists the releases after from, up to and including to', () => {
  assert.deepEqual(
    selectChanges(releases, { from: '1.0.1', to: '1.0.3' }).releases.map((release) => release.version),
    ['1.0.3', '1.0.2'],
  )
  assert.deepEqual(
    selectChanges(releases, { from: '1.0.1', to: '1.0.2' }).releases.map((release) => release.version),
    ['1.0.2'],
  )
})

test('a component filter keeps its changes and the shared ones', () => {
  const answer = changesAnswer(registry, { from: '1.0.1', tags: ['c2-table'] })
  assert.match(answer.text, /Move groups to c2-group-table\n {2}Migration: Replace \\<c2-table> with `<c2-group-table>` \(or ``<c2-x>``\)\./)
  assert.match(answer.text, /Add a live region/)
  assert.doesNotMatch(answer.text, /Close on Escape/)
  // An item with no scope names no component: only an unfiltered answer lists it.
  assert.doesNotMatch(answer.text, /Address code review findings/)
  assert.match(changesAnswer(registry, { from: '1.0.1' }).text, /Address code review findings/)
  // A terminal gets the note as written.
  assert.match(changesAnswer(registry, { from: '1.0.1', tags: ['c2-table'], format: 'text' }).text, /Migration: Replace <c2-table> with/)
  assert.doesNotMatch(answer.text, /Old fix/)
})

test('a component filter keeps the changes of the data connectors', () => {
  const data: typeof releases = [
    { version: '1.0.4', date: '2026-12-22', sections: [{ type: 'fix', items: [{ scopes: ['data'], text: 'Read dates', hash: 'f' }] }] },
  ]
  assert.match(changesAnswer({ ...registry, c2nVersion: '1.0.4', changes: [...data, ...releases] }, { from: '1.0.3', tags: ['c2-table'] }).text, /Read dates/)
})

test('breaking changes come first, then fixes', () => {
  const text = renderChanges(selectChanges(releases, { from: '1.0.0' }))
  assert.ok(text.includes('## Breaking changes') && text.includes('## Fixes') && text.includes('## Features'))
  assert.ok(text.indexOf('## Breaking changes') < text.indexOf('## Fixes'))
  assert.ok(text.indexOf('## Fixes') < text.indexOf('## Features'))
})

test('names unknown tags, and refuses a version newer than the server knows or a malformed one', () => {
  assert.match(
    changesAnswer(registry, { from: '1.0.1', tags: ['c2-table', 'my-widget'] }).text,
    /perhaps removed or renamed: my-widget\. Their changes are kept by name/,
  )
  const newer = changesAnswer(registry, { from: '1.0.1', to: '1.0.9' })
  assert.equal(newer.result, undefined)
  assert.match(newer.text, /npx -y @c2n\/mcp@1\.0\.9 changes --from 1\.0\.1/)
  assert.equal(changesAnswer(registry, { from: 'latest' }).result, undefined)
  assert.equal(changesAnswer(registry, {}).result, undefined)
})

test('says so when the app is already on the version, and where to ask for newer releases', () => {
  assert.match(changesAnswer(registry, { from: '1.0.3', to: '1.0.3' }).text, /not newer than 1\.0\.3/)
  assert.match(changesAnswer(registry, { from: '1.0.3' }).text, /npx -y @c2n\/mcp@latest changes --from 1\.0\.3/)
})

test('orders pre-releases by their identifiers', () => {
  assert.ok(compareVersions('1.1.0-rc.2', '1.1.0-rc.1') > 0)
  assert.ok(compareVersions('1.1.0-rc.10', '1.1.0-rc.9') > 0)
  assert.ok(compareVersions('1.1.0-alpha', '1.1.0-alpha.1') < 0)
})

test('a removed component keeps its changes by name, and other packages always stay', () => {
  const withRemoved: ChangeRelease[] = [
    {
      version: '1.0.3',
      date: '2026-12-09',
      sections: [
        { type: 'breaking', items: [{ scopes: ['chatbot'], text: 'Remove c2-chatbot', hash: 'e', note: 'Build a chat from c2-chat-input.' }] },
        { type: 'fix', items: [{ scopes: ['angular'], text: 'Write the value accessor once', hash: 'f' }] },
      ],
    },
  ]
  const text = changesAnswer({ ...registry, changes: withRemoved }, { from: '1.0.2', tags: ['c2-chatbot', 'c2-select'] }).text
  assert.match(text, /Remove c2-chatbot/)
  assert.match(text, /Write the value accessor once/)
})

test('a multi-line migration note stays inside its item', () => {
  const listed: ChangeRelease[] = [
    {
      version: '1.0.3',
      date: '2026-12-09',
      sections: [{ type: 'breaking', items: [{ scopes: ['steps'], text: 'Move to states', hash: 'g', note: '- c2-step: one\n- c2-avatar: two' }] }],
    },
  ]
  const text = renderChanges(selectChanges(listed, { from: '1.0.2' }))
  assert.match(text, /Migration: - c2-step: one\n {4}- c2-avatar: two/)
  assert.doesNotMatch(text, /^- c2-avatar/m)
})

test('an unknown tag keeps every breaking change, so a rename it went through is listed', () => {
  const renamed: ChangeRelease[] = [
    {
      version: '1.0.3',
      date: '2026-12-09',
      sections: [
        { type: 'breaking', items: [{ scopes: ['separator'], text: 'Rename @c2n/seperator to @c2n/separator', hash: 'h', note: 'Write c2-separator.' }] },
        { type: 'fix', items: [{ scopes: ['separator'], text: 'Unrelated separator fix', hash: 'i' }] },
      ],
    },
  ]
  const answer = changesAnswer({ ...registry, changes: renamed }, { from: '1.0.2', tags: ['c2-seperator'] })
  assert.match(answer.text, /Rename @c2n\/seperator to @c2n\/separator/)
  assert.doesNotMatch(answer.text, /Unrelated separator fix/)
  // Still says the list is filtered, though no tag was recognised.
  assert.match(answer.text, /^Only changes to what every component shares/m)
})

test('leaves out whole sections to fit a budget, breaking changes last', () => {
  const many: ChangeRelease[] = [
    {
      version: '1.0.3',
      date: '2026-12-09',
      sections: [
        { type: 'breaking', items: [{ scopes: ['table'], text: 'Break', hash: 'j', note: 'Migrate.' }] },
        { type: 'fix', items: [{ scopes: ['table'], text: 'Fix', hash: 'k' }] },
        { type: 'feat', items: Array.from({ length: 200 }, (_, at) => ({ scopes: ['table'], text: `Feature number ${at}`, hash: `f${at}` })) },
      ],
    },
  ]
  for (const format of ['text', 'json'] as const) {
    const answer = changesAnswer({ ...registry, changes: many }, { from: '1.0.2', max: 2000, format })
    assert.deepEqual(answer.result?.omitted, [{ type: 'feat', through: '1.0.3' }])
    // The breaking change and the fix survive the cut.
    assert.match(answer.text, /\*\*table:\*\* Break/)
    assert.match(answer.text, /\*\*table:\*\* Fix\b/)
    assert.match(answer.text, /Left out to fit this answer: features up to 1\.0\.3\./)
    if (format === 'json') assert.ok(JSON.stringify(answer.result, null, 2).length <= 2000)
    else assert.ok(answer.text.length <= 2000)
  }
})

test('being up to date is an answer, not an error', () => {
  assert.equal(changesAnswer(registry, { from: '1.0.3' }).upToDate, true)
})

test('icon tags are known, even an icon the version dropped; an unknown package name keeps every breaking change', () => {
  const answer = changesAnswer(registry, { from: '1.0.1', tags: ['c2-select', 'c2-feather-x', 'C2-Feather-Gone'] })
  assert.deepEqual(answer.result?.unknownTags, [])
  // Every breaking change stays: its note may name a component its scope does not.
  assert.match(answer.text, /Move groups to c2-group-table/)
  assert.doesNotMatch(answer.text, /Old fix/)
  const renamed = changesAnswer(registry, { from: '1.0.1', tags: ['@c2n/old-table'] })
  assert.deepEqual(renamed.result?.unknownTags, ['@c2n/old-table'])
  assert.match(renamed.text, /Move groups to c2-group-table/)
})

test('the budget leaves out the oldest releases of a section first', () => {
  const spread: ChangeRelease[] = ['1.0.6', '1.0.5', '1.0.4', '1.0.3'].map((version) => ({
    version,
    date: '2026-12-09',
    sections: [
      { type: 'fix', items: Array.from({ length: 20 }, (_, at) => ({ scopes: ['table'], text: `Fix ${version} number ${at}`, hash: `${version}-${at}` })) },
    ],
  }))
  const answer = changesAnswer({ ...registry, c2nVersion: '1.0.6', changes: spread }, { from: '1.0.2', max: 2500 })
  assert.match(answer.text, /Fix 1\.0\.6 number 0/)
  assert.doesNotMatch(answer.text, /Fix 1\.0\.3 number 0/)
  assert.match(answer.text, /fixes up to 1\.0\.[345]\./)
})

test('a package directory name is a scope, not an unknown component', () => {
  const answer = changesAnswer(registry, { from: '1.0.1', tags: ['table', '@c2n/components'] })
  assert.deepEqual(answer.result?.unknownTags, [])
})

test('a suggested command carries only shell-safe tags', () => {
  const text = changesAnswer(registry, { from: '1.0.1', to: '1.0.9', tags: ['c2-table', 'x; rm -rf ~'] }).text
  assert.match(text, /--tags c2-table`/)
  assert.doesNotMatch(text, /rm -rf/)
})

test('the changes command: option errors exit 2, an answer exits 0', () => {
  const output: string[] = []
  const log = console.log
  const error = console.error
  console.log = (line: string) => output.push(`out:${line}`)
  console.error = (line: string) => output.push(`err:${line}`)
  try {
    assert.equal(runChanges(['--from', '--to', '1.0.5']), 2)
    assert.match(output.pop()!, /^err:--from needs a value/)
    assert.equal(runChanges(['--from', '1.0.0', '--format', 'yaml']), 2)
    assert.match(output.pop()!, /^err:--format must be json, text or markdown/)
    assert.equal(runChanges(['--to', '1.0.5']), 2)
    assert.match(output.pop()!, /^err:--from is required/)
    // The value is everything after the first `=`, not cut at a second one.
    assert.equal(runChanges(['--format=json=x', '--from=1.0.0']), 2)
    assert.match(output.pop()!, /^err:--format must be/)
  } finally {
    console.log = log
    console.error = error
  }
})

// It reads the git-ignored registry, which CI builds after running these tests.
const built = new URL('../data/registry.json', import.meta.url)
test('the changes command answers from the built registry', { skip: !existsSync(built) && 'data/registry.json not built' }, () => {
  const output: string[] = []
  const log = console.log
  console.log = (line: string) => output.push(line)
  try {
    assert.equal(runChanges(['--from=999.0.0', '--format', 'json']), 0)
    assert.equal(JSON.parse(output.pop()!).upToDate, true)
  } finally {
    console.log = log
  }
})
