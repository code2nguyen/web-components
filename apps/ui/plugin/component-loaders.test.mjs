import { test } from 'node:test'
import assert from 'node:assert/strict'
import { componentLoaders } from './component-loaders.mjs'
import { componentPreviews } from '../src/data/component-previews.ts'

// A new preview must have a registration path for every tag it uses, including nested controls and icons.
test('all authored preview tags have independent client registration loaders', () => {
  const plugin = componentLoaders()
  const code = plugin.load.call({ addWatchFile() {} }, plugin.resolveId('virtual:component-loaders'))
  const tags = new Set([...code.matchAll(/^ {2}"(c2-[^"]+)":/gm)].map((match) => match[1]))
  for (const [id, markup] of Object.entries(componentPreviews)) {
    for (const [, tag] of markup.matchAll(/<(c2-[a-z0-9-]+)/g)) assert.ok(tags.has(tag), `${id} preview has no loader for ${tag}`)
  }
})
