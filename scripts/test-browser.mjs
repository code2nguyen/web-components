import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { release } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const force = args.includes('--force')
const playwrightArgs = args.filter((arg) => arg !== '--force')

// Diagnostics, timing benchmarks and nonstandard browser/report configurations need a real run.
const uncachedOption =
  /^(?:-c|-u|--(?:ui(?:-host|-port)?|headed|debug|list|last-failed|only-changed|config|output|reporter|trace|test-list|test-list-invert|update-snapshots|repeat-each|help|version))(?:=|$)/
const uncached =
  playwrightArgs.some((arg) => uncachedOption.test(arg)) ||
  Boolean(
    process.env.CHROMIUM_PATH ||
    process.env.PWDEBUG ||
    process.env.C2_BENCH ||
    process.env.C2_BENCH_UPDATE ||
    process.env.PLAYWRIGHT_HTML_OUTPUT_DIR ||
    process.env.PLAYWRIGHT_HTML_OPEN ||
    process.env.PLAYWRIGHT_HTML_REPORT,
  )

let command
let env = process.env
if (uncached) {
  console.log('[browser] Running Playwright directly for the requested configuration')
  command = [fileURLToPath(import.meta.resolve('@playwright/test/cli')), 'test', ...playwrightArgs]
} else {
  // Playwright normally clears these directories itself. A cache hit must restore its own report and results.
  for (const directory of ['playwright-report', 'test-results']) rmSync(join(root, directory), { force: true, recursive: true })
  env = { ...process.env, C2N_PLAYWRIGHT_CACHE_RUN: '1', C2N_BROWSER_RUNTIME: `${process.platform}-${process.arch}-${release()}-${process.version}` }
  command = [
    fileURLToPath(import.meta.resolve('turbo/bin/turbo')),
    'run',
    'test:browser:run',
    '--filter=//',
    '--output-logs=new-only',
    ...(force ? ['--force'] : []),
    '--',
    ...playwrightArgs,
    '--fail-on-flaky-tests',
  ]
}

const result = spawnSync(process.execPath, command, { cwd: root, env, stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
if (!uncached && process.exitCode === 0 && !existsSync(join(root, 'playwright-report/index.html'))) {
  throw new Error('The cached browser test task did not produce its HTML report')
}
