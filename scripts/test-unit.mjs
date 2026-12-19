import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const coverage = args.includes('--coverage')
const force = args.includes('--force')
const forwarded = args.filter((arg) => arg !== '--coverage' && arg !== '--force')
const summary = join(root, 'coverage/unit/summary.md')
const lcov = join(root, 'coverage/unit/lcov.info')

// A cache hit must restore its own reports. Never publish files left over from an earlier run.
if (coverage) {
  rmSync(summary, { force: true })
  rmSync(lcov, { force: true })
}

// Interactive and filtered Node runs are useful locally but must never satisfy the full-suite cache key.
const command = forwarded.length
  ? [join(root, 'scripts/run-unit-tests.mjs'), ...(coverage ? ['--coverage'] : []), ...forwarded]
  : [
      fileURLToPath(import.meta.resolve('turbo/bin/turbo')),
      'run',
      coverage ? 'test:unit:coverage:run' : 'test:unit:run',
      '--filter=//',
      '--output-logs=new-only',
      ...(force ? ['--force'] : []),
    ]
const result = spawnSync(process.execPath, command, {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, C2N_UNIT_RUNTIME: `${process.platform}-${process.arch}-${process.version}` },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1

// Publishing is a per-invocation side effect, even when Turborepo restored the coverage artifacts.
if (coverage && existsSync(summary) && existsSync(lcov)) {
  const report = readFileSync(summary, 'utf8')
  console.log(`\n${report}`)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${report}`)
} else if (coverage && process.exitCode === 0) {
  throw new Error('The unit test run did not produce both coverage reports')
}
