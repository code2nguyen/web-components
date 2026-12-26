import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { canBeSeen, visualChanges } from './visual-changes.mjs'

test('a file that can change what a person sees calls for a design review', () => {
  for (const file of [
    'packages/components/button/src/button.scss',
    'packages/components/button/src/messages.ts',
    'packages/icons/symbols/src/symbols/no-messages.ts',
    'packages/tools/sass/animation.scss',
    'packages/core/src/image-block.ts',
    'apps/ui/plugin/component-theme.mjs',
    'apps/ui/src/blocks/chat/targets/react.tsx.txt',
    'apps/ui/src/content/gallery/button.mdx',
    'apps/ui/src/content/blogs/an-article.md',
    'apps/examples/wayline-marketing-astro/src/scripts/pricing.ts',
    'lab/apps/catalog-filter/default/main.js',
  ])
    assert.equal(canBeSeen(file), true, file)
})

test('tests, types, configuration and server code do not', () => {
  for (const file of [
    'packages/components/button/test/button.spec.ts',
    'packages/components/button/react.d.ts',
    'packages/components/button/custom-elements.json',
    'apps/ui/src/blocks/chat/model.test.ts',
    'apps/examples/support-inbox-vue/vite.config.ts',
    'docs/agents/ui-design.md',
    'apps/examples/README.md',
    'scripts/check-pr.mjs',
  ])
    assert.equal(canBeSeen(file), false, file)
})

test('a base that git does not know is an error, not an empty list', () => {
  const { files, error } = visualChanges(fileURLToPath(new URL('..', import.meta.url)), 'no-such-branch')
  assert.equal(files, undefined)
  assert.match(error, /no-such-branch/)
})
