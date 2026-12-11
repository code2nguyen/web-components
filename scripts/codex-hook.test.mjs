import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { join } from 'node:path'
import { editedFiles } from '../.codex/hooks/post-edit.mjs'

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()

test('finds every existing file in a Codex patch, including a moved destination', () => {
  const files = editedFiles({
    command: `*** Begin Patch
*** Update File: README.md
*** Update File: AGENTS.md
*** Move to: .codex/hooks/post-edit.mjs
*** Delete File: missing.md
*** End Patch`,
  })
  assert.deepEqual(files, [join(root, 'README.md'), join(root, 'AGENTS.md'), join(root, '.codex/hooks/post-edit.mjs')])
})

test('ignores files outside the checkout and duplicate paths', () => {
  assert.deepEqual(
    editedFiles({ file_path: '../outside.md', command: '*** Update File: README.md\n*** Update File: README.md\n*** Update File: ../outside.md' }),
    [join(root, 'README.md')],
  )
})

test('resolves patch paths from a Codex session started in a subdirectory', () => {
  assert.deepEqual(editedFiles({ command: '*** Update File: post-edit.mjs' }, join(root, '.codex/hooks')), [join(root, '.codex/hooks/post-edit.mjs')])
})
