import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { loadRegistry } from '../../src/registry.ts'
import { createServer } from '../../src/server.ts'
import { runClaude } from './agent.ts'
import { integrationTasks, type IntegrationTask } from './integration-tasks.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))
const output = resolve(root, '../../../test-results/mcp-eval')
type Answer = { code: string; tools: string[]; costUsd?: number; error?: string }
type Result = Answer & { id: string; area: string; notes: string[]; passed: boolean }

export function compare(before: Result[], after: Result[]) {
  const prior = new Map(before.map((row) => [row.id, row]))
  const improved: string[] = [],
    regressed: string[] = [],
    errors: string[] = []
  for (const row of after) {
    const old = prior.get(row.id)
    if (!old || old.error || row.error) errors.push(row.id)
    else if (old.passed !== row.passed) (row.passed ? improved : regressed).push(row.id)
  }
  return { improved, regressed, errors }
}

function report(arm: string, rows: Result[], version: string, model?: string) {
  const passed = rows.filter((row) => row.passed).length
  const byArea = Object.fromEntries(
    [...new Set(rows.map((r) => r.area))].map((area) => {
      const group = rows.filter((r) => r.area === area)
      return [area, { passed: group.filter((r) => r.passed).length, total: group.length }]
    }),
  )
  const summary = {
    arm,
    byArea,
    gradingRegistryVersion: version,
    model,
    passed,
    total: rows.length,
    calls: rows.reduce((n, r) => n + r.tools.filter((t) => t.startsWith('mcp__')).length, 0),
    costUsd: rows.reduce((n, r) => n + (r.costUsd ?? 0), 0),
  }
  console.log(`[${arm}] ${passed}/${rows.length} passed, ${summary.calls} MCP calls`)
  for (const row of rows) console.log(`  ${row.passed ? 'PASS' : 'FAIL'} ${row.area}/${row.id} ${row.notes.join(' ')}`)
  writeFileSync(resolve(output, arm + '.json'), JSON.stringify({ ...summary, rows }, null, 2) + '\n')
}

async function main() {
  const { values } = parseArgs({
    options: {
      live: { type: 'boolean' },
      before: { type: 'string' },
      model: { type: 'string' },
      claude: { type: 'string' },
      tasks: { type: 'string' },
    },
  })
  if (!values.live && (values.before || values.model || values.claude)) throw new Error('Model options require --live')
  const ids = values.tasks?.split(',')
  const tasks = integrationTasks.filter((task) => !ids || ids.includes(task.id))
  if (!tasks.length || (ids && tasks.length !== ids.length)) throw new Error('Choose unique task IDs from ' + integrationTasks.map((t) => t.id).join(', '))
  if (values.before && !existsSync(values.before)) throw new Error('Missing baseline server: ' + values.before)
  const registry = loadRegistry()
  mkdirSync(output, { recursive: true })
  const evaluate = (task: IntegrationTask, answer: Answer): Result => {
    const notes = answer.error ? [answer.error] : task.check(answer.code, registry)
    return { id: task.id, area: task.area, ...answer, notes, passed: !notes.length }
  }
  if (!values.live) {
    const server = createServer(registry)
    const client = new Client({ name: 'c2n-eval', version: '1' })
    const [a, b] = InMemoryTransport.createLinkedPair()
    await server.connect(a)
    await client.connect(b)
    const rows: Result[] = []
    try {
      for (const task of tasks) {
        const tools: string[] = []
        try {
          const code = await task.lookup(async (name, args) => {
            tools.push('mcp__c2n__' + name)
            const response = await client.callTool({ name, arguments: args })
            const text = (response.content as { text: string }[])[0].text
            if (response.isError) throw new Error(text)
            return response.structuredContent ?? JSON.parse(text)
          })
          rows.push(evaluate(task, { code, tools }))
        } catch (error) {
          rows.push(evaluate(task, { code: '', tools, error: String(error) }))
        }
      }
    } finally {
      await client.close()
      await server.close()
    }
    report('tools', rows, registry.c2nVersion)
    if (rows.some((row) => !row.passed)) process.exitCode = 1
    return
  }

  // Each session starts in a fresh directory. Alternate order to reduce systematic first-run effects.
  const entries = { before: values.before && resolve(values.before), after: resolve(root, 'src/cli.ts') }
  const runs: { before: Result[]; after: Result[] } = { before: [], after: [] }
  for (const [index, task] of tasks.entries()) {
    const arms: ('before' | 'after')[] = ['before', 'after']
    for (const arm of index % 2 ? arms.reverse() : arms) {
      const entry = entries[arm]
      if (!entry) continue
      const prompt = `Use the c2n MCP server to answer this task. ${task.prompt} Write the answer to answer.txt without Markdown fences or explanation.`
      const session = await runClaude({ id: task.id, requirement: task.prompt }, values.claude ?? 'claude', values.model, { entry, prompt })
      runs[arm].push(evaluate(task, session))
      if (session.error) {
        report(arm, runs[arm], registry.c2nVersion, values.model)
        throw new Error(`${arm}/${task.id}: ${session.error}`)
      }
    }
  }
  if (entries.before) {
    report('before', runs.before, registry.c2nVersion, values.model)
    const delta = compare(runs.before, runs.after)
    console.log(delta)
    writeFileSync(resolve(output, 'comparison.json'), JSON.stringify(delta, null, 2) + '\n')
  }
  report('after', runs.after, registry.c2nVersion, values.model)
  if (runs.after.some((row) => !row.passed)) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
