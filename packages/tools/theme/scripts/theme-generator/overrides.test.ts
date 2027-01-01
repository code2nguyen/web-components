import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overrides } from './overrides.ts'
import { tokens } from '../../src/tokens.ts'

// The primary-container tint of a selected, hovered row leaves the plain secondary text at 4.19:1; the stronger step
// keeps it above 4.5:1 (the component lab's support-inbox replay checks the rendered result).
test('a selected list item takes the stronger secondary text colour for its description', () => {
  const override = overrides['--c2-list-item__selected__description--color']
  assert.ok(override && 'token' in override, 'no token override for the selected description colour')
  assert.equal(override.token, 'color-on-surface-variant-strong')
  assert.match(String(override.value), /^var\(--c2-theme--color-on-surface-variant-strong, #[0-9a-f]{6}\)$/)
})

/** WCAG contrast of the status pairs once `color-mix()` and the default tokens are resolved. */
const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16))
const mix = (a: string, share: number, b: string) => channels(a).map((value, at) => value * share + channels(b)[at] * (1 - share))
const luminance = (rgb: number[]) =>
  rgb
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, at) => sum + value * [0.2126, 0.7152, 0.0722][at], 0)
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

test('status badges and status-panel media keep their light colours, and follow the theme in the dark', () => {
  const pairs = [
    ...['success', 'warning', 'info'].map((tone) => [`--c2-badge__${tone}--background`, `--c2-badge__${tone}--color`]),
    ...['success', 'warning', 'error'].map((status) => [`--c2-status-panel__media__${status}--background-color`, `--c2-status-panel__media__${status}--color`]),
  ]
  /** The dark half of a mapping, with the tokens of one theme. */
  const darkHalf = (name: string, theme: 'light' | 'dark') => {
    const override = overrides[name]
    assert.ok('value' in override && override.value, `${name} is not mapped`)
    const half = /^light-dark\(\{orig\}, (.+)\)$/.exec(override.value)?.[1]
    assert.ok(half, `${name} changes the light theme`)
    if (half.startsWith('#')) return luminance(channels(half))
    const [, hue, share, base] = /^color-mix\(in srgb, var\(--c2-theme--([\w-]+), #\w+\) (\d+)%, var\(--c2-theme--([\w-]+), #\w+\)\)$/.exec(half)!
    const value = (token: string) => tokens.find(({ name }) => name === `--c2-theme--${token}`)![theme]!
    return luminance(mix(value(hue), Number(share) / 100, value(base)))
  }
  for (const [background, text] of pairs) {
    assert.ok(darkHalf(background, 'dark') < 0.06, `${background} stays light in the dark theme`)
    // The light tokens: a dark part of a light page, where the tokens are resolved on the root.
    for (const theme of ['dark', 'light'] as const)
      assert.ok(contrast(darkHalf(background, theme), darkHalf(text, theme)) >= 4.5, `${text} is unreadable with the ${theme} tokens`)
  }
})

test('what a machine or a formula reads does not follow the theme', () => {
  // Many readers do not turn an inverted code round, and a text font draws no root sign.
  for (const name of [
    '--c2-qr-code__module--color',
    '--c2-qr-code__background--color',
    '--c2-qr-code__center--background-color',
    '--c2-barcode__bar--color',
    '--c2-barcode__background--color',
    '--c2-math--font-family',
  ]) {
    const override = overrides[name]
    assert.ok(override && 'exclude' in override, `${name} follows the theme`)
  }
})
