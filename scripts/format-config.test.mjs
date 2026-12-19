import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import test from 'node:test'
import { formatFile } from '@c2n/config/format.js'
import { workspaceRoot } from '@c2n/config/workspace.js'

const samples = [
  ['scripts/fixture.ts', 'const x={a:1};\n'],
  ['apps/ui/src/content/fixture.mdx', '```ts\nconst x={a:1};\n```\n'],
  ['scripts/fixture.json.hbs', '{"key":[1,2]}\n'],
  ['scripts/package.json', '{"name":"fixture","exports":{".":{"types":"./types.d.ts","default":"./index.js"}}}\n'],
]

for (const [file, input] of samples) {
  test(`generator formatter matches the CLI for ${file}`, async () => {
    const cli = execFileSync(process.execPath, [join(workspaceRoot, 'node_modules/oxfmt/bin/oxfmt'), '--stdin-filepath', file], {
      cwd: workspaceRoot,
      encoding: 'utf8',
      input,
    })
    assert.equal(await formatFile(join(workspaceRoot, file), input), cli)
  })
}

test('generator formatting rejects invalid source', async () => {
  await assert.rejects(formatFile(join(workspaceRoot, 'scripts/fixture.ts'), 'const ='), /Oxfmt could not format/)
})
