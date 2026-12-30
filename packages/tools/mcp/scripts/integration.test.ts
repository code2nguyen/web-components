import { test } from 'node:test'
import assert from 'node:assert/strict'
import { integrationTasks } from './readiness/integration-tasks.ts'
import { compare } from './readiness/integration.ts'
import { loadRegistry } from '../src/registry.ts'
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runClaude } from './readiness/agent.ts'

test('integration prompts have stable unique IDs and reject empty or unrelated answers', () => {
  const ids = integrationTasks.map((t) => t.id)
  assert.equal(ids.length, new Set(ids).size)
  for (const task of integrationTasks.filter((t) => t.area !== 'composition')) {
    for (const answer of ['', 'unknown']) assert.ok(task.check(answer, {} as ReturnType<typeof loadRegistry>).length, task.id)
  }
})

test(
  'composition grading checks the requested relationship and ignores commented markup',
  { skip: !existsSync(new URL('../data/registry.json', import.meta.url)) },
  () => {
    const registry = loadRegistry()
    const column = '<c2-table-column field="id"></c2-table-column>'
    const pager = '<c2-table-pagination slot="footer"></c2-table-pagination>'
    const tabs = '<c2-tab for="a"></c2-tab><c2-tab for="b"></c2-tab>'
    const panels = '<div id="a">A</div><div id="b">B</div>'
    for (const [id, good, bad] of [
      ['pager', `<c2-table>${column}${pager}</c2-table>`, `<c2-table>${pager}</c2-table>${column}`],
      [
        'field',
        '<c2-form-field label="Email"><c2-text-field type="email"></c2-text-field></c2-form-field>',
        '<c2-form-field label="Email"><c2-text-field></c2-text-field></c2-form-field>',
      ],
      ['panels', `<c2-tabs>${tabs}${panels}</c2-tabs>`, `<c2-tabs></c2-tabs>${tabs}${panels}`],
    ]) {
      const task = integrationTasks.find((t) => t.id === id)!
      assert.deepEqual(task.check(good, registry), [], id)
      for (const invalid of ['', bad, `<!--${good}-->`]) assert.ok(task.check(invalid, registry).length, id)
    }
  },
)

test('paired evaluations match tasks by ID and separate session errors from regressions', () => {
  const result = (id: string, passed: boolean, error?: string) => ({ id, area: 'contract', code: '', tools: [], notes: [], passed, error })
  assert.deepEqual(
    compare([result('a', false), result('b', true), result('c', true)], [result('c', false, 'timeout'), result('b', false), result('a', true)]),
    { improved: ['a'], regressed: ['b'], errors: ['c'] },
  )
})

test(
  'the live runner passes the requested server and collects an answer, tool use and cost without a model',
  { skip: process.platform === 'win32' },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), 'c2n-eval-stub-'))
    try {
      const stub = join(dir, 'fixture.cjs')
      writeFileSync(
        stub,
        `#!/usr/bin/env node
const fs=require('node:fs')
const args=process.argv.slice(2)
const config=JSON.parse(fs.readFileSync(args[args.indexOf('--mcp-config')+1],'utf8'))
if(config.mcpServers.c2n.args[0]!=='previous.js'||!args.includes('fixture prompt')||!args.includes('fixture-model'))process.exit(1)
fs.writeFileSync('answer.txt','rowKey')
console.log(JSON.stringify({type:'assistant',message:{content:[{type:'tool_use',name:'mcp__c2n__get_component'}]}}))
console.log(JSON.stringify({type:'result',total_cost_usd:0.01}))
`,
        { mode: 0o700 },
      )
      const result = await runClaude({ id: 'identity', requirement: 'test' }, stub, 'fixture-model', { entry: 'previous.js', prompt: 'fixture prompt' })
      assert.equal(result.error, undefined)
      assert.equal(result.code, 'rowKey')
      assert.deepEqual(result.tools, ['mcp__c2n__get_component'])
      assert.equal(result.costUsd, 0.01)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
