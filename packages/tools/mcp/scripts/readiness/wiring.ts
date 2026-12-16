/**
 * Does the composition grammar change what an agent writes? `node scripts/readiness/wiring.ts [options]`.
 *
 * Runs the requirements of `wiring-tasks.json` (answers made of several c2 elements wired together) through Claude
 * Code headless, twice: **before**, against a registry with the grammar taken out (what `get_component` and
 * `validate_markup` knew before it), and **after**, against the registry as built. Both arms are graded with the full
 * grammar, on two files per task: the **first draft** (the first file the agent wrote, before any validator feedback)
 * and the **final** file. A wiring bug is a finding of one of the grammar rules, or of a container's attribute used
 * outside it.
 *
 * Opt-in: it calls a model, about $0.40 a task and arm. The files the agents wrote go to
 * `test-results/readiness-wiring/<arm>/`, the summary to `readiness/wiring.json`.
 *
 *   --arm before|after   one arm only (default: both, before first)
 *   --tasks a,b,c        only these task ids
 *   --model <id>         model passed to `claude --model`
 *   --concurrency <n>    parallel sessions (default 3)
 *   --claude <path>      the Claude Code binary (default `claude`)
 */
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateMarkup, type Finding } from '../../src/lib/validate.ts'
import type { Registry } from '../../src/registry-types.ts'
import { prompt } from './agent.ts'
import type { Task } from './score.ts'

const here = dirname(fileURLToPath(import.meta.url))
const packageRoot = resolve(here, '../..')
const registryFile = join(packageRoot, 'data/registry.json')
const kept = `${registryFile}.full`
const rawDir = resolve(packageRoot, '../../../test-results/readiness-wiring')

export type Arm = 'before' | 'after'

/** The rules that say "these elements are wired wrongly", as opposed to "this name does not exist". */
const WIRING_RULES = new Set<Finding['rule']>(['misplaced-element', 'unexpected-child', 'child-count', 'unresolved-reference', 'reference-requirement'])

/** A container's attribute outside its container is reported as `unknown-attribute`, with this wording. */
const isWiring = (finding: Finding) => WIRING_RULES.has(finding.rule) || /works only on an element inside/.test(finding.message)

/**
 * The registry as it was before the grammar: no `grammar` on any element and no protocols, so `get_component` prints
 * the bare "Expects slotted" list and the grammar rules have nothing to check. `reads` stays, because the validator
 * knew those attributes before too, from a map of its own.
 */
export function withoutGrammar(registry: Registry): Registry {
  const copy = structuredClone(registry)
  delete copy.protocols
  for (const component of Object.values(copy.components)) {
    for (const element of component.elements) {
      if (element.grammar?.reads) element.grammar = { reads: element.grammar.reads }
      else delete element.grammar
    }
  }
  return copy
}

export interface WiringGrade {
  /** Uses every tag the task names. */
  complete: boolean
  /** Wiring findings, as `rule: message`. */
  wiring: string[]
  /** Other validator errors (an unknown attribute, a native control…). */
  otherErrors: number
}

export function gradeWiring(registry: Registry, task: Task, code: string, file = 'index.html'): WiringGrade {
  const findings = code.trim() ? validateMarkup(registry, code, file).findings : []
  return {
    complete: (task.tags ?? []).every((tag) => new RegExp(`<${tag}[\\s>/]`).test(code)),
    wiring: findings.filter(isWiring).map((f) => `${f.rule}: ${f.message}`),
    otherErrors: findings.filter((f) => f.severity === 'error' && !isWiring(f)).length,
  }
}

interface Session {
  first: string
  final: string
  tools: string[]
  costUsd?: number
  error?: string
}

function runClaude(task: Task, claude: string, model: string | undefined): Promise<Session> {
  const dir = mkdtempSync(join(tmpdir(), `c2n-wiring-${task.id}-`))
  const config = join(dir, '.mcp-config.json')
  writeFileSync(config, JSON.stringify({ mcpServers: { c2n: { type: 'stdio', command: process.execPath, args: [join(packageRoot, 'src/cli.ts')] } } }))
  const args = ['-p', prompt(task), '--mcp-config', config, '--strict-mcp-config', '--allowedTools', 'mcp__c2n__*,Write,Edit,Read']
  args.push('--output-format', 'stream-json', '--verbose')
  if (model) args.push('--model', model)
  return new Promise((done) => {
    const child = spawn(claude, args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] })
    const tools: string[] = []
    let first = ''
    let costUsd: number | undefined
    let buffer = ''
    let stderr = ''
    const timer = setTimeout(() => child.kill('SIGTERM'), 6 * 60_000)
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString()
      let newline: number
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        try {
          const event = JSON.parse(line) as {
            type: string
            message?: { content?: { type: string; name?: string; input?: { content?: string } }[] }
            total_cost_usd?: number
          }
          if (event.type === 'assistant') {
            for (const part of event.message?.content ?? []) {
              if (part.type !== 'tool_use' || !part.name) continue
              tools.push(part.name)
              // The first file written is the draft made before the validator said anything about it.
              if (part.name === 'Write' && !first && typeof part.input?.content === 'string') first = part.input.content
            }
          }
          if (event.type === 'result') costUsd = event.total_cost_usd
        } catch {
          // A partial or non-JSON line: ignore.
        }
      }
    })
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('close', (status) => {
      clearTimeout(timer)
      const written = readdirSync(dir).filter((f) => /\.html?$/.test(f))
      const file = written.includes('index.html') ? 'index.html' : written[0]
      const final = file ? readFileSync(join(dir, file), 'utf8') : ''
      rmSync(dir, { recursive: true, force: true })
      done({ first: first || final, final, tools, costUsd, error: status === 0 ? undefined : stderr.trim().split('\n').at(-1) || `exit ${status}` })
    })
  })
}

export interface WiringResult {
  id: string
  first: WiringGrade
  final: WiringGrade
  /** c2n MCP calls, in order. */
  tools: string[]
  validated: boolean
  costUsd?: number
  error?: string
}

async function runArm(arm: Arm, tasks: Task[], full: Registry, options: { claude: string; model?: string; concurrency: number }): Promise<WiringResult[]> {
  const out = join(rawDir, arm)
  mkdirSync(out, { recursive: true })
  const results: WiringResult[] = new Array(tasks.length)
  let next = 0
  const worker = async () => {
    while (next < tasks.length) {
      const index = next++
      const task = tasks[index]
      const session = await runClaude(task, options.claude, options.model)
      writeFileSync(join(out, `${task.id}.first.html`), session.first)
      writeFileSync(join(out, `${task.id}.html`), session.final)
      const tools = session.tools.filter((t) => t.startsWith('mcp__c2n__')).map((t) => t.slice(10))
      const result = {
        id: task.id,
        first: gradeWiring(full, task, session.first),
        final: gradeWiring(full, task, session.final),
        tools,
        validated: tools.includes('validate_markup'),
        costUsd: session.costUsd,
        error: session.error,
      }
      results[index] = result
      console.log(
        `${arm.padEnd(6)} ${task.id.padEnd(16)} first draft: ${result.first.wiring.length} wiring, final: ${result.final.wiring.length} wiring, ${tools.length} calls${result.final.complete ? '' : ', incomplete'}${session.error ? `, ${session.error}` : ''}`,
      )
    }
  }
  await Promise.all(Array.from({ length: Math.min(options.concurrency, tasks.length) }, worker))
  return results
}

export function summarize(results: WiringResult[]) {
  const sum = (pick: (r: WiringResult) => number) => results.reduce((total, r) => total + pick(r), 0)
  return {
    tasks: results.length,
    complete: results.filter((r) => r.final.complete).length,
    firstDraftWiringBugs: sum((r) => r.first.wiring.length),
    tasksWithFirstDraftBug: results.filter((r) => r.first.wiring.length).length,
    finalWiringBugs: sum((r) => r.final.wiring.length),
    tasksWithFinalBug: results.filter((r) => r.final.wiring.length).length,
    finalOtherErrors: sum((r) => r.final.otherErrors),
    calls: sum((r) => r.tools.length),
    costUsd: Math.round(sum((r) => r.costUsd ?? 0) * 100) / 100,
  }
}

function option(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function main() {
  // A run that was killed left the full registry beside the stripped one: put it back before reading anything.
  if (existsSync(kept)) renameSync(kept, registryFile)
  const full = JSON.parse(readFileSync(registryFile, 'utf8')) as Registry
  let tasks = (JSON.parse(readFileSync(join(here, 'wiring-tasks.json'), 'utf8')) as { tasks: Task[] }).tasks
  const only = option('tasks')?.split(',')
  if (only) tasks = tasks.filter((task) => only.includes(task.id))
  const arms = (option('arm') ? [option('arm')] : ['before', 'after']) as Arm[]
  const options = { claude: option('claude') ?? 'claude', model: option('model'), concurrency: Number(option('concurrency') ?? 3) }
  const summaryFile = join(packageRoot, 'readiness/wiring.json')
  const report = existsSync(summaryFile) ? (JSON.parse(readFileSync(summaryFile, 'utf8')) as Record<string, unknown>) : {}
  // The server reads `data/registry.json` when it starts: the "before" arm swaps a grammar-less one in for its run.
  // An interrupted run must not leave it there, where every later check would read it as the registry.
  const restore = () => {
    if (existsSync(kept)) renameSync(kept, registryFile)
  }
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      restore()
      process.exit(130)
    })
  }
  for (const arm of arms) {
    if (arm === 'before') {
      copyFileSync(registryFile, kept)
      writeFileSync(registryFile, JSON.stringify(withoutGrammar(full)))
    }
    try {
      const results = await runArm(arm, tasks, full, options)
      report[arm] = { date: new Date().toISOString().slice(0, 10), model: options.model, summary: summarize(results), tasks: results }
    } finally {
      restore()
    }
  }
  mkdirSync(dirname(summaryFile), { recursive: true })
  writeFileSync(summaryFile, JSON.stringify(report, null, 2) + '\n')
  for (const arm of ['before', 'after'] as Arm[]) {
    const entry = report[arm] as { summary: ReturnType<typeof summarize> } | undefined
    if (entry) console.log(`\n${arm}: ${JSON.stringify(entry.summary)}`)
  }
  console.log(`\nWrote ${summaryFile}; the agents' files are in ${rawDir}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!existsSync(registryFile)) {
    console.error('No data/registry.json: run `pnpm run build:registry` first.')
    process.exit(1)
  }
  await main()
}
