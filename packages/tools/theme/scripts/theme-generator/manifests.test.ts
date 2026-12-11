import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { componentDependencies, renderedPackages, type DiscoveredPackage } from './manifests.ts'

const root = mkdtempSync(join(tmpdir(), 'theme-manifests-'))
after(() => rmSync(root, { recursive: true, force: true }))

function fixture(name: string, fields: Record<string, unknown>, tags: string[], built = ''): DiscoveredPackage {
  const dir = join(root, name.slice('@c2n/'.length))
  mkdirSync(join(dir, 'dist'), { recursive: true })
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, ...fields }))
  const manifestPath = join(dir, 'custom-elements.json')
  writeFileSync(manifestPath, JSON.stringify({ modules: [{ declarations: tags.map((tagName) => ({ tagName })) }] }))
  writeFileSync(join(dir, 'dist', 'index.js'), built)
  return { name, dir, manifestPath }
}

test('renderedPackages maps markup tags to their package and ignores unknown tags and prose', () => {
  const owners = new Map([
    ['c2-list-item', '@c2n/list-item'],
    ['c2-kbd', '@c2n/kbd'],
  ])
  const source = 'html`<c2-list-item value="a"><c2-kbd>K</c2-kbd></c2-list-item><c2-unknown></c2-unknown>` // c2-list'
  assert.deepEqual([...renderedPackages(source, owners)].sort(), ['@c2n/kbd', '@c2n/list-item'])
  // JSDoc usage examples and commented-out lines are not markup the module renders.
  const documented = '/**\n * @example\n * <c2-form><c2-kbd>K</c2-kbd></c2-form>\n */\n// <c2-list-item>\nexport const x = html`<c2-list-item></c2-list-item>`'
  assert.deepEqual([...renderedPackages(documented, owners)], ['@c2n/list-item'])
  // A `/*` inside a string is not a comment: the markup after it still counts.
  const glob = 'this.accept = "image/*"\nreturn html`<c2-kbd>K</c2-kbd>`\n/** a later comment */'
  assert.deepEqual([...renderedPackages(glob, owners)], ['@c2n/kbd'])
})

test('componentDependencies reads dependencies, peerDependencies and optionalDependencies, and adds rendered siblings', () => {
  const packages = [
    fixture('@c2n/picker', { dependencies: { '@c2n/core': 'workspace:*', '@c2n/list': 'workspace:*' }, peerDependencies: { '@c2n/overlay': '*' } }, [
      'c2-picker',
    ]),
    fixture('@c2n/list', { optionalDependencies: { '@c2n/list-item': '*' } }, ['c2-list']),
    fixture('@c2n/list-item', {}, ['c2-list-item']),
    fixture('@c2n/overlay', {}, ['c2-overlay']),
    fixture('@c2n/kbd', {}, ['c2-kbd']),
    // Renders c2-kbd without declaring it, and c2-list-item that it reaches through list.
    fixture(
      '@c2n/flow',
      { dependencies: { '@c2n/list': 'workspace:*' } },
      ['c2-flow'],
      'html`<c2-kbd>⇧</c2-kbd><c2-list-item></c2-list-item><c2-flow></c2-flow>`',
    ),
  ]
  const undeclared: [string, string[]][] = []
  const dependencies = componentDependencies(packages, (pkg, rendered) => undeclared.push([pkg, rendered]))
  assert.deepEqual(dependencies.get('@c2n/picker'), ['@c2n/overlay', '@c2n/list'])
  assert.deepEqual(dependencies.get('@c2n/list'), ['@c2n/list-item'])
  assert.deepEqual(dependencies.get('@c2n/flow'), ['@c2n/list', '@c2n/kbd'])
  assert.deepEqual(undeclared, [['@c2n/flow', ['@c2n/kbd']]])
})
