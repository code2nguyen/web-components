import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emitVueTsconfig } from './emit-vue-config.ts'
import type { DiscoveredPackage } from './manifests.ts'

const packageWith = (dataProperties: string[]): DiscoveredPackage => ({
  name: '@c2n/x',
  dir: '',
  bindings: [],
  elements: [{ tagName: 'c2-x', className: 'X', pkg: '@c2n/x', module: '@c2n/x', attributes: [], events: [], dataProperties }],
})
const dataAttributes = (...packages: DiscoveredPackage[]) => JSON.parse(emitVueTsconfig(packages, '1.0.0')).vueCompilerOptions.dataAttributes

test('strict Vue templates take data-* attributes', () => {
  assert.deepEqual(dataAttributes(packageWith([])), ['data-*'])
})

test('a property spelled like a data attribute is still checked', () => {
  assert.deepEqual(dataAttributes(packageWith(['dataSource']), packageWith(['dataSource', 'dataMaxAge'])), ['data-!(max-age|source)'])
})
