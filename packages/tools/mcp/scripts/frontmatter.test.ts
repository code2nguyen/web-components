import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flowList, introOf, parseFrontmatter } from './frontmatter.ts'

test('keywords read the same from a flow list and a block list, apostrophes included', () => {
  const inline = parseFrontmatter("---\ntitle: Rate\nkeywords: ['stars', \"review\", 'it''s', plain]\n---\nbody").frontmatter
  assert.deepEqual(flowList(inline.keywords), ['stars', 'review', "it's", 'plain'])
  const block = parseFrontmatter("---\ntitle: Rate\nkeywords:\n  - stars\n  - 'it''s'\ncategory: Inputs\n---\n").frontmatter
  assert.deepEqual(flowList(block.keywords), ['stars', "it's"])
  assert.equal(block.category, 'Inputs')
})

test('a block-list item with a comma stays one keyword', () => {
  const block = parseFrontmatter('---\nkeywords:\n  - right click, context\n  - menu\n---\n').frontmatter
  assert.deepEqual(flowList(block.keywords), ['right click, context', 'menu'])
})

test('intents, sentences with commas and apostrophes, read from a block list', () => {
  const block = parseFrontmatter("---\nintents:\n  - 'Pick one option, from a long list.'\n  - 'Show a user''s photo.'\n---\n").frontmatter
  assert.deepEqual(flowList(block.intents), ['Pick one option, from a long list.', "Show a user's photo."])
})

test('only the generator placeholder shape is a placeholder intent', async () => {
  const { PLACEHOLDER_INTENT } = await import('./frontmatter.ts')
  for (const placeholder of ['TODO: what a developer wants done.', 'todo : a need', 'TBD:', 'TBD', 'todo'])
    assert.ok(PLACEHOLDER_INTENT.test(placeholder), placeholder)
  // Deliberately not placeholders: only the generator's shape is recognised, never a guess at other spellings.
  for (const intent of ['Todo items the user ticks off as they go.', 'Todo-list items the user checks off.', 'Todo–list items', 'TODO - a need'])
    assert.ok(!PLACEHOLDER_INTENT.test(intent), intent)
})

test('the intro is the first paragraph of prose, past a multi-line import block', () => {
  const body = [
    "import '@fontsource/material-icons'",
    "import ApiTable from '../../components/ApiTable.astro'",
    '',
    'import {',
    '  FeatherArrowRightIcon as FeatherArrowRight,',
    '  featherIconSource,',
    "} from '@c2n/feather-icons'",
    '',
    '# Feather Icons',
    '',
    '{/* c2n-ignore: example */}',
    '`@c2n/feather-icons` wraps every icon as its own web component.',
    'The set tracks upstream releases.',
    '',
    '<IconSourceBadge />',
    '',
    'A second paragraph.',
  ].join('\n')
  assert.equal(introOf(body), '`@c2n/feather-icons` wraps every icon as its own web component. The set tracks upstream releases.')
  assert.equal(introOf("import A from 'a'\n\n# Title\n\n```html\n<p></p>\n```"), undefined)
  // A wrapped line may begin with a tag; a list that follows is not part of the paragraph.
  assert.equal(introOf('Press\n<kbd>Enter</kbd> to commit the value.\n- first\n- second'), 'Press <kbd>Enter</kbd> to commit the value.')
  assert.equal(introOf('Intro text.\n<UsageBlock />'), 'Intro text.')
})

test("a quoted value is unescaped: '' in single quotes, a backslash in double quotes", () => {
  const { frontmatter } = parseFrontmatter(`---\ndescription: 'Formatted for the reader''s language.'\ntitle: "A \\"quoted\\" word"\nplain: It's plain\n---\n`)
  assert.equal(frontmatter.description, "Formatted for the reader's language.")
  assert.equal(frontmatter.title, 'A "quoted" word')
  const escapes = parseFrontmatter('---\ndescription: "a\\tb \\u00e9 \\/ \\\\ \\q"\n---\n').frontmatter.description
  assert.equal(escapes, 'a\tb é / \\ \\q')
  // A code point past Unicode's last is kept as written, not thrown on.
  assert.equal(parseFrontmatter('---\ntitle: "\\UFFFFFFFF"\n---\n').frontmatter.title, '\\UFFFFFFFF')
  // A surrogate alone is no character: kept as written, not turned into a lone surrogate.
  assert.equal(parseFrontmatter('---\ntitle: "\\uD83D x"\n---\n').frontmatter.title, '\\uD83D x')
  // A pair of them is one character.
  assert.equal(parseFrontmatter('---\ntitle: "\\uD83D\\uDE00 x"\n---\n').frontmatter.title, '\u{1F600} x')
  assert.equal(parseFrontmatter('---\ntitle: "a\\_b\\Lc\\ad\\ve\\N"\n---\n').frontmatter.title, 'a\u00a0b\u2028c\x07d\ve\x85')
  assert.equal(frontmatter.plain, "It's plain")
})
