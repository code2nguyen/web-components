import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readInteractions } from './interactions.ts'
import { exportInteraction } from '../src/lib/interaction.ts'

test('a static interaction needs no gallery, module or built registry', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'c2n-interaction-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const folder = join(root, 'apps/ui/src/content/patterns/simple')
  mkdirSync(folder, { recursive: true })
  mkdirSync(join(root, 'packages/umbrella'), { recursive: true })
  mkdirSync(join(root, 'packages/tools/theme/dist'), { recursive: true })
  writeFileSync(join(root, 'packages/umbrella/package.json'), JSON.stringify({ version: '1.0.0', exports: { './button': {} } }))
  writeFileSync(join(root, 'packages/tools/theme/dist/tokens.json'), '{"tokens":[]}')
  const meta = {
    kind: 'interaction',
    title: 'Save',
    category: 'Forms',
    description: 'Save changes',
    hint: 'Press Save',
    components: ['button'],
    intents: ['save'],
    outcomes: ['Save is visible'],
    accessibility: 'Named button',
  }
  writeFileSync(join(folder, 'pattern.json'), JSON.stringify(meta))
  writeFileSync(join(folder, 'example.html'), '<c2-button>Save</c2-button>')
  const { source } = exportInteraction(readInteractions(root).simple)
  assert.match(source, /@c2n\/components\/button/)
  assert.match(source, /<c2-button>Save/)
  writeFileSync(join(folder, 'setup.js'), "import '@c2n/private'")
  assert.throws(() => readInteractions(root), /self-contained/)
  writeFileSync(join(folder, 'pattern.json'), JSON.stringify({ ...meta, gallery: { id: 'slider', slug: 'example' } }))
  assert.throws(() => readInteractions(root), /competing sources/)
})
