import { execFileSync, spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { cpus, totalmem, platform, release, arch } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import process from 'node:process'
import { preview } from 'vite'
import { components } from './registry.mjs'
import { collectSample, viewport } from './measure.mjs'
import { bundleSizes, summarize } from './report.mjs'

const directory = fileURLToPath(new URL('.', import.meta.url))
const repo = resolve(directory, '..')
const { values } = parseArgs({
  options: {
    component: { type: 'string', default: 'table' },
    suite: { type: 'string', default: 'operations' },
    scenario: { type: 'string' },
    samples: { type: 'string', default: '3' },
    warmups: { type: 'string', default: '1' },
    'cpu-rate': { type: 'string', default: '1' },
    output: { type: 'string' },
    'skip-build': { type: 'boolean' },
    help: { type: 'boolean' },
  },
})

if (values.help) {
  console.log(
    'pnpm benchmark --component table [--suite operations|interactions] [--scenario flat-10k,wide-10k] [--samples 3] [--warmups 1] [--cpu-rate 1] [--output benchmarks/results/latest] [--skip-build]',
  )
  process.exit(0)
}
const component = components[values.component]
if (!component || !Object.hasOwn(components, values.component))
  throw new Error(`Unknown component: ${values.component}. Available: ${Object.keys(components).join(', ')}`)
const suite = values.suite === 'operations' ? component : component.suites?.[values.suite]
if (!suite || (values.suite !== 'operations' && !Object.hasOwn(component.suites ?? {}, values.suite))) throw new Error(`Unknown suite: ${values.suite}`)
const requested = values.scenario
  ?.split(',')
  .map((id) => id.trim())
  .filter(Boolean)
const selected = requested ?? suite.defaultScenarios
const scenarios = selected ? suite.scenarios.filter(({ id }) => selected.includes(id)) : suite.scenarios
if (!scenarios.length || requested?.some((id) => !scenarios.some((scenario) => scenario.id === id)))
  throw new Error(`Choose scenarios from ${suite.scenarios.map(({ id }) => id).join(', ')}`)
const samples = Number(values.samples),
  warmups = Number(values.warmups),
  cpuRate = Number(values['cpu-rate'])
if (!Number.isInteger(samples) || samples < 1 || samples > 20 || !Number.isInteger(warmups) || warmups < 0 || warmups > 5)
  throw new Error('Samples must be 1–20 and warmups 0–5')
if (!Number.isInteger(cpuRate) || cpuRate < 1 || cpuRate > 8) throw new Error('CPU slowdown must be an integer from 1 to 8')
const output = resolve(repo, values.output ?? `benchmarks/results/latest/${values.component}${values.suite === 'operations' ? '' : `/${values.suite}`}`)
const dist = resolve(directory, 'dist/measurement')

function command(args, cwd = directory) {
  const result = spawnSync('pnpm', args, { cwd, stdio: 'inherit' })
  if (result.status !== 0) throw new Error(`pnpm ${args.join(' ')} failed`)
}
if (!values['skip-build']) {
  command(['run', 'build:umbrella'], repo)
  command(['run', 'type-check'])
  command(['run', 'build:measurement'])
}

const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
const report = {
  schemaVersion: 1,
  measurementVersion: 2,
  component: values.component,
  suite: values.suite,
  status: 'running',
  timestamp: new Date().toISOString(),
  samples,
  warmups,
  environment: {
    commit: git('rev-parse', 'HEAD'),
    dirty: !!git('status', '--porcelain'),
    os: `${platform()} ${release()}`,
    arch: arch(),
    cpu: cpus()[0]?.model,
    cores: cpus().length,
    memoryBytes: totalmem(),
    node: process.version,
    browser: '',
    viewport,
    cpuRate,
  },
  implementations: [],
  scenarios: [],
}
for (const implementation of suite.implementations) {
  const pkg = JSON.parse(await readFile(resolve(directory, 'node_modules', implementation.package, 'package.json'), 'utf8'))
  report.implementations.push({ ...implementation, version: pkg.version, bundle: await bundleSizes(dist, implementation) })
}

const server = await preview({
  root: directory,
  configFile: resolve(directory, 'vite.config.ts'),
  mode: 'measurement',
  preview: { host: '127.0.0.1', port: 0 },
})
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
async function save() {
  await mkdir(output, { recursive: true })
  await writeFile(resolve(output, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  await writeFile(resolve(output, 'report.md'), suite.report(report))
}
try {
  for (const scenario of scenarios) {
    console.log(`\n${scenario.id}: ${scenario.label}`)
    const runs = Object.fromEntries(suite.implementations.map(({ id }) => [id, []]))
    for (let iteration = 0; iteration < samples + warmups; iteration++) {
      // Alternating order reduces drift from heat, background activity and OS caching.
      const implementations = iteration % 2 ? [...suite.implementations].reverse() : suite.implementations
      for (const implementation of implementations) {
        const run = suite.collect
          ? await suite.collect(origin, implementation, scenario, cpuRate)
          : await collectSample(origin, implementation, scenario, suite.steps(scenario), suite.memoryStages, suite.traceSteps, cpuRate)
        report.environment.browser = run.browser
        if (iteration >= warmups) runs[implementation.id].push(run)
        console.log(
          `  ${implementation.id} ${iteration < warmups ? 'warmup' : `sample ${iteration - warmups + 1}`}: ${run.interactions ? `${run.interactions.length} interactions` : `mount ${run.steps.mount.wallMs.toFixed(1)} ms`}`,
        )
      }
    }
    report.scenarios.push({
      ...scenario,
      implementations: Object.fromEntries(Object.entries(runs).map(([id, raw]) => [id, { samples: raw, summary: (suite.summarize ?? summarize)(raw) }])),
    })
    await save()
  }
  report.status = 'complete'
  await save()
  console.log(`\nReports: ${output}`)
} catch (error) {
  report.status = 'failed'
  report.error = error instanceof Error ? error.message : String(error)
  await save()
  throw error
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve))
}
