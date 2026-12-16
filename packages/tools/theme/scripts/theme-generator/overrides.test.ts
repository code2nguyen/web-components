import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overrides } from './overrides.ts'

// The primary-container tint of a selected, hovered row leaves the plain secondary text at 4.19:1; the stronger step
// keeps it above 4.5:1 (the component lab's support-inbox replay checks the rendered result).
test('a selected list item takes the stronger secondary text colour for its description', () => {
  const override = overrides['--c2-list-item__selected__description--color']
  assert.ok(override && 'token' in override, 'no token override for the selected description colour')
  assert.equal(override.token, 'color-on-surface-variant-strong')
  assert.match(String(override.value), /^var\(--c2-theme--color-on-surface-variant-strong, #[0-9a-f]{6}\)$/)
})
