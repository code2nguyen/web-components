import assert from 'node:assert/strict'
import test from 'node:test'

import { breakingNote, groupEntries, parseCommit, renderMarkdown } from './generate-changelog.mjs'

const commit = (subject, body = '') => ({ hash: '0123456789abcdef', subject, body })

test('reads conventional commits with their scopes', () => {
  assert.deepEqual(parseCommit(commit('feat(table): group rows by one or more fields')), {
    type: 'feat',
    scopes: ['table'],
    text: 'Group rows by one or more fields',
    hash: '0123456',
  })
  assert.equal(parseCommit(commit('test(menu, tree): cover keyboard focus')), null)
  assert.deepEqual(parseCommit(commit('fix(list, select): keep focus on close'))?.scopes, ['list', 'select'])
})

test('drops housekeeping, release commits and noise', () => {
  for (const subject of [
    'chore: bump deps',
    'ci(release): retry push',
    'test(ui): add case',
    'chore(release): publish v0.0.19',
    'update',
    'wip tabs',
    'stash',
  ]) {
    assert.equal(parseCommit(commit(subject)), null, subject)
  }
  assert.equal(parseCommit(commit('fix(ci): build before type-checking')), null)
})

test('marks breaking changes from ! or a BREAKING CHANGE footer', () => {
  assert.equal(parseCommit(commit('feat(core)!: drop the old helper'))?.type, 'breaking')
  assert.equal(parseCommit(commit('refactor(core): rename helper', 'BREAKING CHANGE: renamed'))?.type, 'breaking')
})

test('keeps the BREAKING CHANGE footer as the note, without the trailers after it', () => {
  const body = [
    'A day with no free time stays pickable.',
    '',
    'BREAKING CHANGE: days with no free time are no longer disabled.',
    'To keep a day closed, list it in disabled-dates.',
    'Co-Authored-By: Someone <someone@example.com>',
  ].join('\n')
  assert.deepEqual(
    parseCommit(commit('fix(time-slot-picker)!: let a full day be picked', body))?.note,
    'days with no free time are no longer disabled. To keep a day closed, list it in disabled-dates.',
  )
  assert.equal(parseCommit(commit('feat(core)!: drop the old helper'))?.note, undefined)
  // A prose line that reads like `word: …` is part of the note; a list keeps its line breaks.
  assert.equal(
    breakingNote(
      ['BREAKING CHANGE: render them from', 'range-change: detail.rows lists each row.', '- c2-step: one', '- c2-avatar: two', '', 'Commentary.'].join('\n'),
    ),
    'render them from range-change: detail.rows lists each row.\n- c2-step: one\n- c2-avatar: two\nCommentary.',
  )
  // The text may start after a blank line, and every footer counts.
  assert.equal(breakingNote('BREAKING CHANGE:\n\n- c2-x: renamed foo to bar\n\nBREAKING CHANGE: drop baz'), '- c2-x: renamed foo to bar\ndrop baz')
  assert.equal(parseCommit(commit('fix(menu): close on Escape', 'BREAKING-CHANGE is mentioned only in prose'))?.note, undefined)
})

test('files docs-site scopes separately', () => {
  assert.equal(parseCommit(commit('fix(ui): keep the drawer close button on one row'))?.type, 'site')
  assert.equal(parseCommit(commit('feat(ui, table): sticky header'))?.type, 'feat')
})

test('classifies free-form sentences and finds the component they name', () => {
  assert.deepEqual(parseCommit(commit('Add c2-banner component')), { type: 'feat', scopes: ['banner'], text: 'Add c2-banner component', hash: '0123456' })
  assert.equal(parseCommit(commit('Fix tabs accessibility and chart font sizing'))?.type, 'fix')
  assert.equal(parseCommit(commit('Make switch thumb follow track height'))?.type, 'improve')
  assert.equal(parseCommit(commit('fix attachment browser tests')), null)
})

test('keeps a leading file name lowercase', () => {
  assert.equal(parseCommit(commit('feat(ui): llms.txt for agents'))?.text, 'llms.txt for agents')
})

test('groups by section order and removes duplicates', () => {
  const entries = ['fix(a): one', 'feat(b): two', 'feat(c): two', 'fix(ui): site'].map((subject) => parseCommit(commit(subject)))
  const sections = groupEntries(entries)
  assert.deepEqual(
    sections.map((section) => [section.type, section.items.length]),
    [
      ['feat', 1],
      ['fix', 1],
      ['site', 1],
    ],
  )
  const markdown = renderMarkdown([{ version: '1.0.0', date: '2026-10-01', sections }])
  assert.match(markdown, /## \[1\.0\.0\]\(.+\/releases\/tag\/v1\.0\.0\) — 2026-10-01/)
  assert.match(markdown, /- \*\*b:\*\* Two \(\[0123456\]/)
})

test('a duplicate entry adds its migration note once, and the markdown escapes tags outside code', () => {
  const entry = (hash, note) => ({ type: 'breaking', scopes: ['x'], text: 'Rename x', hash, note })
  const sections = groupEntries([entry('a', 'Use <c2-y> instead.'), entry('b', 'Also `<c2-z>`.'), entry('c', 'Use <c2-y> instead.')])
  assert.equal(sections[0].items.length, 1)
  assert.equal(sections[0].items[0].note, 'Use <c2-y> instead.\nAlso `<c2-z>`.')
  const markdown = renderMarkdown([{ version: '1.0.1', date: '2026-12-09', sections }])
  assert.match(markdown, /^ {2}Use \\<c2-y\\> instead\.$/m)
  assert.match(markdown, /^ {2}Also `<c2-z>`\.$/m)
  // A trailer the list does not name still ends the note.
  assert.equal(breakingNote('BREAKING CHANGE: rename foo\nTested-by: Someone <x@y>'), 'rename foo')
  assert.equal(breakingNote('BREAKING CHANGE: no longer reflects.\nRead-only: use :state(read-only).'), 'no longer reflects. Read-only: use :state(read-only).')
  assert.equal(
    breakingNote('BREAKING CHANGE: the old API is gone.\nReplaced-by: New API\nCo-Authored-By: A <a@b.c>'),
    'the old API is gone. Replaced-by: New API',
  )
  // The footer runs to the next trailer, over blank lines; a stray backtick does not hide a tag from escaping.
  assert.equal(
    breakingNote('BREAKING CHANGE: c2-foo is c2-bar.\n\nReplace --c2-foo-* with\n--c2-bar-*.\n\nCo-Authored-By: X <x@y>'),
    'c2-foo is c2-bar.\nReplace --c2-foo-* with --c2-bar-*.',
  )
  assert.match(renderMarkdown([{ version: '1.0.2', date: '2026-12-09', sections: groupEntries([entry('f', '`c2-x is now <c2-y>.')]) }]), /\\<c2-y\\>/)
  // `Closes #12` ends a note and `Replaced-by: …` prose does not; numbered steps keep their lines.
  assert.equal(breakingNote('BREAKING CHANGE: rename foo\nCloses #12'), 'rename foo')
  assert.equal(breakingNote('BREAKING CHANGE: rename foo\nReviewed-by: Alice Martin'), 'rename foo')
  // A follow-up that repeats a line and adds one adds only that one.
  assert.equal(groupEntries([entry('m', '- a\n- b'), entry('n', '- a\n- c')])[0].items[0].note, '- a\n- b\n- c')
  assert.equal(breakingNote('BREAKING CHANGE: x\nReplaced-by: c2-y, which reads the same.'), 'x Replaced-by: c2-y, which reads the same.')
  // With an address, it is a trailer again.
  assert.equal(breakingNote('BREAKING CHANGE: gone.\nReplaced-by: Alice Smith <alice@example.com>'), 'gone.')
  assert.equal(breakingNote('BREAKING CHANGE: migrate:\n1. rename x\n2. rename y'), 'migrate:\n1. rename x\n2. rename y')
  // A package name in a note is code, not a mention.
  assert.match(
    renderMarkdown([{ version: '1.0.3', date: '2026-12-09', sections: groupEntries([entry('k', 'Import @c2n/components/<name> instead.')]) }]),
    /Import `@c2n\/components\/<name>` instead\./,
  )
  // A multi-line note repeated by a follow-up is not added twice; a shorter note inside a longer one is.
  assert.equal(groupEntries([entry('g', 'Rename foo to foobar.'), entry('h', 'foo')])[0].items[0].note, 'Rename foo to foobar.\nfoo')
  const twice = groupEntries([entry('d', '- a\n- b'), entry('e', '- a\n- b')])
  assert.equal(twice[0].items[0].note, '- a\n- b')
})
