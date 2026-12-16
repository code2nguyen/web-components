import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateMarkup } from '../src/lib/validate.ts'
import type { Registry } from '../src/registry-types.ts'

const token = (name: string, light: string, dark?: string, category = 'color') => ({
  name: `--c2-theme--${name}`,
  category,
  light,
  dark,
  description: '',
  usedBy: 0,
})
const registry = {
  schemaVersion: 1,
  c2nVersion: '0.0.0',
  categories: [],
  components: {},
  tagIndex: {},
  packageIndex: {},
  theme: {
    package: '@c2n/theme',
    install: { npm: '', imports: [] },
    tokens: [
      token('color-primary', '#0265dc', '#5aa3ff'),
      token('color-on-primary', '#ffffff', '#032a5c'),
      token('color-surface', '#ffffff', '#18181b'),
      token('color-surface-container', '#f4f4f5', '#27272a'),
      token('color-on-surface', '#18181b', '#f4f4f5'),
      token('color-outline-strong', '#a1a1aa', '#52525b'),
      token('color-outline-variant', '#e4e4e7', '#27272a'),
      token('color-error', '#dc2626', '#f87171'),
      token('color-success', '#15803d', '#4ade80'),
      token('color-dark-surface', '#18181b'),
      token('radius-md', '6px', undefined, 'radius'),
      token('shadow-md', '0 8px 24px rgba(24, 24, 27, 0.08)', '0 8px 24px rgba(0, 0, 0, 0.45)', 'shadow'),
    ],
    mapping: {},
    darkMode: '',
  },
  guides: {},
} as unknown as Registry

const drift = (css: string, filename = 'app.css') =>
  validateMarkup(registry, css, filename)
    .findings.filter((f) => f.rule === 'token-drift')
    .map((f) => `${f.line}:${f.severity}:${/var\(--c2-theme--([a-z-]+)\)/.exec(f.message)?.[1]}`)

test('a literal equal to a role, on a property that role is for, is token drift', () => {
  assert.deepEqual(
    drift('.summary {\n  background: #f4f4f5;\n  color: #18181b;\n  border: 1px solid #E4E4E7;\n  box-shadow: 0 8px  24px rgba(24,24,27,0.08);\n}'),
    ['2:warning:color-surface-container', '3:warning:color-on-surface', '4:warning:color-outline-variant', '5:warning:shadow-md'],
  )
  const [finding] = validateMarkup(registry, '.a { background: #f4f4f5 }', 'app.css').findings
  assert.match(finding.message, /^`#f4f4f5` is the theme's `--c2-theme--color-surface-container`: write `var\(--c2-theme--color-surface-container\)`/)
})

test('it reads component variables, style blocks in markup and the accent', () => {
  assert.deepEqual(drift('c2-radio { --c2-radio__container__checked--border: 1px solid #0265dc; }'), ['1:warning:color-primary'])
  assert.deepEqual(drift('<style>\n.a { fill: #0265dc }\n</style>\n<div class="a"></div>', 'page.html'), ['2:warning:color-primary'])
  assert.deepEqual(drift('.danger { color: #dc2626 }'), ['1:warning:color-error'])
})

test('a literal with no role for its property is left alone', () => {
  // Grey text equal to an outline role, a white border, a grey fill equal to an outline role, a colour no role has.
  assert.deepEqual(drift('.a { color: #a1a1aa }\n.b { border: 2px solid #ffffff }\n.c { background: #a1a1aa }\n.d { color: #3f3f46; background: #fbfbfb }'), [])
  // A status colour is often a fill; a role without a dark value does not flip, so it is not what a bare literal means.
  assert.deepEqual(drift('.ok { color: #15803d }'), [])
  // A radius equal to a token is what anyone writes.
  assert.deepEqual(drift('.a { border-radius: 6px }'), [])
})

test('what already follows the theme, or defines it, is not drift', () => {
  assert.deepEqual(drift('.a { background: var(--c2-theme--color-surface-container, #f4f4f5); color: color-mix(in srgb, #18181b 50%, #ffffff) }'), [])
  assert.deepEqual(drift(':root {\n  --c2-theme--color-surface-container: #f4f4f5;\n  --brand-surface: #f4f4f5;\n  --delta-down: #dc2626;\n}'), [])
})

test('a block designed dark, a strong coloured block, a gradient and a data colour stay as written', () => {
  assert.deepEqual(drift('.terminal { background: #18181b; color: #ffffff; border-color: #a1a1aa }'), [])
  assert.deepEqual(drift('.cta { background: #7c3aed; color: #ffffff; border-color: #e4e4e7 }'), [])
  assert.deepEqual(drift('.face { background: linear-gradient(135deg, #f4f4f5 0%, #a1a1aa 100%) }'), [])
  assert.deepEqual(drift('c2-line-chart { --c2-chart__percentile--color: #dc2626; --c2-distribution-bar__segment-3--color: #dc2626 }'), [])
})

test('text and background are reported together or not at all', () => {
  // A dark label on a white veil, and a role background under text no role owns: flipping one half breaks the pair.
  assert.deepEqual(drift('.pill { --c2-video-tile__name--background: rgba(255, 255, 255, 0.92); --c2-video-tile__name--color: #18181b }'), [])
  assert.deepEqual(drift('.note { background: #f4f4f5; color: #3f3f46; border: 1px solid #e4e4e7 }'), ['1:warning:color-outline-variant'])
  assert.deepEqual(drift('.note { background: #f4f4f5; color: #18181b }'), ['1:warning:color-surface-container', '1:warning:color-on-surface'])
  assert.deepEqual(drift('.note { background: var(--c2-theme--color-surface); color: #18181b }'), ['1:warning:color-on-surface'])
})

test('c2n-ignore silences one line', () => {
  assert.deepEqual(drift('.a {\n  /* c2n-ignore: the print sheet is always white */\n  background: #f4f4f5;\n  color: #18181b;\n}'), [
    '4:warning:color-on-surface',
  ])
})
