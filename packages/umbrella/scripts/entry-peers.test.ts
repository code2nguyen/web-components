import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { entryPeers } from './entry-peers.ts'

test('entry peers follow shared chunks, cycles, lazy imports and declaration references independently', () => {
  const dir = mkdtempSync(join(tmpdir(), 'entry-peers-'))
  try {
    writeFileSync(join(dir, 'a.d.ts'), "export * from './shared.js'")
    writeFileSync(join(dir, 'b.d.ts'), 'export {}')
    writeFileSync(join(dir, 'shared.d.ts'), '/// <reference types="maps" />\nimport type { Foo } from "engine/types"')
    const chunks = new Map([
      ['a.js', { imports: ['early.js', 'shared.js'], dynamicImports: ['feature.js'] }],
      ['b.js', { imports: [], dynamicImports: ['shared.js'] }],
      ['early.js', { imports: [], dynamicImports: ['shared.js'] }],
      ['shared.js', { imports: ['engine/core', 'shared.js'], dynamicImports: [] }],
      ['feature.js', { imports: ['@scope/plugin/subpath'], dynamicImports: [] }],
    ])
    const result = entryPeers(['a.js', 'b.js'], chunks, { engine: '^1', '@types/maps': '^2', '@scope/plugin': '^3' }, dir)
    assert.deepEqual(result['@c2n/components/a'], { required: { engine: '^1' }, lazy: { '@scope/plugin': '^3' }, types: { '@types/maps': '^2' } })
    assert.deepEqual(result['@c2n/components/b'], { required: {}, lazy: { engine: '^1' }, types: {} })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
