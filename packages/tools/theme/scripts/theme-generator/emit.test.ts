import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  THEME_LAYER,
  dependencyCycles,
  entryPackages,
  renderBaseCss,
  renderComponentEntryCss,
  renderComponentOwnCss,
  renderTokensCss,
  themedPackages,
} from './emit.ts'
import type { TokenDef } from '../../src/tokens.ts'

const tokens = [{ name: '--c2-theme--color-primary', light: '#2563eb', dark: '#60a5fa' }] as TokenDef[]

/** Splits `css` (comments stripped) into the body of the theme layer and everything outside it; braces must balance. */
function splitLayer(css: string): { inside: string; outside: string } {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const open = `@layer ${THEME_LAYER} {`
  const start = code.indexOf(open)
  assert.notEqual(start, -1, 'no theme layer')
  assert.equal(code.indexOf(open, start + 1), -1, 'more than one theme layer')
  let depth = 1
  let end = start + open.length
  for (; end < code.length && depth > 0; end++) {
    if (code[end] === '{') depth++
    else if (code[end] === '}') depth--
  }
  assert.equal(depth, 0, 'the theme layer is never closed')
  const outside = code.slice(0, start) + code.slice(end)
  const balance = [...outside].reduce((n, ch) => n + (ch === '{' ? 1 : ch === '}' ? -1 : 0), 0)
  assert.equal(balance, 0, 'unbalanced braces outside the layer')
  return { inside: code.slice(start + open.length, end - 1), outside }
}

test('tokens.css keeps every token value, the OS dark fallback included, inside the theme layer', () => {
  const { inside, outside } = splitLayer(renderTokensCss(tokens))
  assert.doesNotMatch(outside, /--c2-theme--/)
  assert.match(inside, /--c2-theme--color-primary: #2563eb;/)
  assert.match(
    inside,
    /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\):not\(\.c2-light\)\s*\{\s*--c2-theme--color-primary: #60a5fa;/,
  )
})

test('tokens.css sets color-scheme outside the layer, so an app root rule cannot pin it to light', () => {
  const { inside, outside } = splitLayer(renderTokensCss(tokens))
  assert.doesNotMatch(inside, /^\s*color-scheme:/m)
  assert.match(outside, /\[data-theme='dark'\],\s*\.c2-dark\s*\{\s*color-scheme: dark;/)
  assert.match(outside, /:root:not\(\[data-theme='light'\]\):not\(\.c2-light\)\s*\{\s*color-scheme: dark;/)
})

test('base.css keeps the component mapping inside the theme layer', () => {
  const css = renderBaseCss([
    {
      cssVar: { pkg: '@c2n/button', name: '--c2-button__container--background-color' },
      result: { kind: 'mapped', token: '--c2-theme--color-primary', value: 'var(--c2-theme--color-primary, #2563eb)', rule: 'R2' },
    },
  ] as Parameters<typeof renderBaseCss>[0])
  const { inside, outside } = splitLayer(css)
  assert.equal(outside.trim(), '')
  assert.match(inside, /--c2-button__container--background-color: var\(--c2-theme--color-primary, #2563eb\);/)
})

const componentVars = [
  {
    cssVar: { pkg: '@c2n/button', name: '--c2-button__container--background-color' },
    result: { kind: 'mapped', token: '--c2-theme--color-primary', value: 'var(--c2-theme--color-primary, #2563eb)', rule: 'R2' },
  },
  { cssVar: { pkg: '@c2n/context-menu', name: '--c2-context-menu--color' }, result: { kind: 'mapped', value: 'red' } },
  { cssVar: { pkg: '@c2n/menu', name: '--c2-menu--color' }, result: { kind: 'mapped', value: 'blue' } },
  { cssVar: { pkg: '@c2n/list', name: '--c2-list--color' }, result: { kind: 'mapped', value: 'green' } },
  { cssVar: { pkg: '@c2n/card', name: '--c2-card--padding' }, result: { kind: 'mapped', value: '1rem' } },
  { cssVar: { pkg: '@c2n/symbols', name: '--c2-symbols--size' }, result: { kind: 'unmapped' } },
] as Parameters<typeof renderBaseCss>[0]
const componentDeps = new Map([
  ['@c2n/context-menu', ['@c2n/menu', '@c2n/core']],
  ['@c2n/menu', ['@c2n/list']],
  ['@c2n/select', ['@c2n/list']],
  ['@c2n/glyph-button', ['@c2n/symbols']],
])
const allPackages = ['@c2n/button', '@c2n/card', '@c2n/context-menu', '@c2n/glyph-button', '@c2n/list', '@c2n/menu', '@c2n/select', '@c2n/symbols']
const shorthandCovered = new Map([['--c2-card--padding', '--c2-card--spacing']])
const themed = themedPackages(componentVars, shorthandCovered)
const entries = entryPackages(allPackages, themed, componentDeps)

test('an own file holds that package’s mappings only, in the theme layer, with a header naming the package', () => {
  const css = renderComponentOwnCss(componentVars, '@c2n/context-menu')
  assert.ok(css)
  assert.match(css, /Base-theme mappings of @c2n\/context-menu alone/)
  assert.doesNotMatch(css, /maps every @c2n component/)
  const { inside, outside } = splitLayer(css)
  assert.match(inside, /--c2-context-menu--color: red;/)
  assert.doesNotMatch(css, /--c2-menu--color|--c2-list--color|--c2-button/)
  assert.doesNotMatch(outside, /--c2-/)
})

test('an entry imports the entries of the components it renders and its own file, and holds no mapping itself', () => {
  const css = renderComponentEntryCss('@c2n/context-menu', themed, entries, componentDeps)
  assert.ok(css)
  assert.match(css, /Base theme for @c2n\/context-menu:/)
  const imports = [...css.matchAll(/^@import '([^']+)';$/gm)].map(([, path]) => path)
  // `@c2n/core` has no entry, so it is not imported; the transitive `list` arrives through `menu.css`.
  assert.deepEqual(imports, ['./menu.css', './context-menu.own.css'])
  assert.doesNotMatch(css, /--c2-[a-z-]+\s*:/)
})

test('a package’s mappings are written once, however many entries reach them', () => {
  const owners = allPackages.filter((pkg) => renderComponentOwnCss(componentVars, pkg, shorthandCovered)?.includes('--c2-list--color'))
  assert.deepEqual(owners, ['@c2n/list'])
  for (const pkg of ['@c2n/menu', '@c2n/select']) {
    assert.match(renderComponentEntryCss(pkg, themed, entries, componentDeps), /^@import '\.\/list\.css';$/m)
  }
})

test('a package with nothing to theme gets no own file, an entry that maps nothing, and no import from others', () => {
  // No mapped variable (an icon set), or its only one falls through to a shorthand (see shorthands.ts).
  assert.equal(renderComponentOwnCss(componentVars, '@c2n/symbols'), undefined)
  assert.equal(renderComponentOwnCss(componentVars, '@c2n/card', shorthandCovered), undefined)
  // The entry still exists, so `@c2n/components/theme/<name>.css` resolves for every component, but holds no rule.
  for (const pkg of ['@c2n/symbols', '@c2n/card', '@c2n/glyph-button']) {
    const css = renderComponentEntryCss(pkg, themed, entries, componentDeps)
    assert.match(css, /nothing to map/)
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /\S/)
  }
  // A package without mappings of its own still imports the components it renders that have some.
  assert.deepEqual([...entries].sort(), ['@c2n/button', '@c2n/context-menu', '@c2n/list', '@c2n/menu', '@c2n/select'])
  assert.deepEqual(
    [...renderComponentEntryCss('@c2n/select', themed, entries, componentDeps).matchAll(/^@import '([^']+)';$/gm)].map(([, path]) => path),
    ['./list.css'],
  )
  assert.match(renderComponentEntryCss('@c2n/select', themed, entries, componentDeps), /components @c2n\/select renders \(it has none of its own\)/)
  assert.match(renderComponentEntryCss('@c2n/menu', themed, entries, componentDeps), /variables of @c2n\/menu and of the components it renders/)
})

test('a dependency cycle is reported and does not loop', () => {
  const cyclic = new Map([
    ['@c2n/menu', ['@c2n/list']],
    ['@c2n/list', ['@c2n/menu']],
  ])
  assert.deepEqual(dependencyCycles(['@c2n/menu', '@c2n/list'], cyclic), [['@c2n/menu', '@c2n/list', '@c2n/menu']])
  assert.deepEqual(dependencyCycles(allPackages, componentDeps), [])
  const cyclicEntries = entryPackages(['@c2n/menu', '@c2n/list'], themed, cyclic)
  assert.match(renderComponentEntryCss('@c2n/menu', themed, cyclicEntries, cyclic), /@import '\.\/list\.css';/)
})
