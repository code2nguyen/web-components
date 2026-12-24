import assert from 'node:assert/strict'
import { test } from 'node:test'
import { THEME_LAYER, renderBaseCss, renderComponentBaseCss, renderSubtreeCss, renderTailwindCss, renderTokensCss } from './emit.ts'
import { tokens as themeTokens, type TokenDef } from '../../src/tokens.ts'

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

test('per-component CSS preserves only that package’s mappings', () => {
  const classified = [
    {
      cssVar: { pkg: '@c2n/button', name: '--c2-button__container--background-color' },
      result: { kind: 'mapped', token: '--c2-theme--color-primary', value: 'var(--c2-theme--color-primary, #2563eb)', rule: 'R2' },
    },
    {
      cssVar: { pkg: '@c2n/switch', name: '--c2-switch__track--color' },
      result: { kind: 'mapped', token: '--c2-theme--color-outline', value: 'var(--c2-theme--color-outline, #d4d4d8)', rule: 'R2' },
    },
  ] as Parameters<typeof renderBaseCss>[0]
  const css = renderComponentBaseCss(classified, '@c2n/button')
  const { inside } = splitLayer(css)
  assert.match(inside, /--c2-button__container--background-color:/)
  assert.doesNotMatch(inside, /--c2-switch__track--color:/)
})

test('per-component CSS includes transitive runtime component dependencies', () => {
  const classified = [
    { cssVar: { pkg: '@c2n/context-menu', name: '--c2-context-menu--color' }, result: { kind: 'mapped', value: 'red' } },
    { cssVar: { pkg: '@c2n/menu', name: '--c2-menu--color' }, result: { kind: 'mapped', value: 'blue' } },
    { cssVar: { pkg: '@c2n/list', name: '--c2-list--color' }, result: { kind: 'mapped', value: 'green' } },
    { cssVar: { pkg: '@c2n/button', name: '--c2-button--color' }, result: { kind: 'mapped', value: 'yellow' } },
  ] as Parameters<typeof renderBaseCss>[0]
  const dependencies = new Map([
    ['@c2n/context-menu', ['@c2n/menu']],
    ['@c2n/menu', ['@c2n/list']],
  ])
  const css = renderComponentBaseCss(classified, '@c2n/context-menu', new Map(), dependencies)
  assert.match(css, /--c2-context-menu--color:/)
  assert.match(css, /--c2-menu--color:/)
  assert.match(css, /--c2-list--color:/)
  assert.doesNotMatch(css, /--c2-button--color:/)
})

test('tailwind.css adds a utility per colour token and prefixes every name', () => {
  const css = renderTailwindCss(themeTokens)
  assert.match(css, /@theme inline \{/)
  assert.match(css, /--color-c2-primary: var\(--c2-theme--color-primary\);/)
  assert.match(css, /--color-c2-chart-series-1: var\(--c2-theme--chart-series-1\);/)
  assert.match(css, /--radius-c2-lg: var\(--c2-theme--radius-lg\);/)
  assert.match(css, /--shadow-c2-md: var\(--c2-theme--shadow-md\);/)
  assert.match(css, /--text-c2-sm: var\(--c2-theme--font-size-sm\);/)
  for (const [, name] of css.matchAll(/^ {2}--(?:color|text|radius|shadow|font)-([\w-]+):/gm)) assert.match(name, /^c2-/)
  // A token with no default has no value to resolve to.
  assert.doesNotMatch(css, /var\(--c2-theme--(?:font-family|border)\)/)
})

test('subtree.css repeats, below the root, the mappings that change with the theme and only those', () => {
  const mapped = (name: string, value: string) => ({
    cssVar: { pkg: '@c2n/button', name },
    result: { kind: 'mapped', token: '', value, rule: 'R2' },
  })
  const classified = [
    mapped('--c2-button--color', 'var(--c2-theme--color-primary, #2563eb)'),
    mapped('--c2-button--border-radius', 'var(--c2-theme--radius-md, 6px)'),
    mapped('--c2-button--border', 'var(--c2-theme--border, var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline, #ccc))'),
    mapped('--c2-button__icon--color', 'var( --c2-button--color, red)'),
    mapped('--c2-button--border-top', 'var(--c2-theme--color-primary, #2563eb)'),
    mapped('--c2-button__info--color', 'light-dark(#075985, #67cbf7)'),
    { cssVar: { pkg: '@c2n/button', name: '--c2-button--width' }, result: { kind: 'unmapped', rule: 'R9', reason: '' } },
  ] as unknown as Parameters<typeof renderSubtreeCss>[1]
  const { inside, outside } = splitLayer(renderSubtreeCss(themeTokens, classified, new Map([['--c2-button--border-top', '--c2-button--border']])))
  assert.equal(outside.trim(), '')
  assert.match(inside, /:is\(\[data-theme='dark'\], \[data-theme='light'\], \.c2-dark, \.c2-light\):not\(:root\) \{/)
  assert.deepEqual([...inside.matchAll(/^ *(--c2-button[\w-]*):/gm)].map(([, name]) => name).sort(), [
    '--c2-button--border',
    '--c2-button--color',
    '--c2-button__icon--color',
    '--c2-button__info--color',
  ])
})
