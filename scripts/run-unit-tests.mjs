import { spawnSync } from 'node:child_process'
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const extension = '{js,mjs,cjs,ts,mts,cts}'
const tests = globSync(
  [
    `scripts/**/*.test.${extension}`,
    `lab/scripts/**/*.test.${extension}`,
    `apps/ui/{src,plugin,scripts,test}/**/*.test.${extension}`,
    `apps/examples/*/test/unit/**/*.test.${extension}`,
    `packages/{core,data,components/*,tools/*,icons/*,adapters/*,umbrella}/{src,scripts,test}/**/*.test.${extension}`,
    `tests/**/*.test.${extension}`,
  ],
  { cwd: root, exclude: ['**/node_modules', '**/dist', '**/build', '**/coverage', '**/test-results', '**/.turbo'] },
).sort()

const args = process.argv.slice(2)
const coverage = args.includes('--coverage')
const nodeArgs = args.filter((arg) => arg !== '--coverage')
const reportDir = join(root, 'coverage/unit')
const lcovPath = join(reportDir, 'lcov.info')
const summaryPath = join(reportDir, 'summary.md')
// Older Node 24 point releases support coverage, but cannot include source files never loaded by a test.
const includeAll = process.allowedNodeEnvironmentFlags.has('--test-coverage-include-all')

if (coverage) {
  mkdirSync(reportDir, { recursive: true })
  rmSync(lcovPath, { force: true })
  rmSync(summaryPath, { force: true })
  nodeArgs.unshift(
    '--experimental-test-coverage',
    ...(includeAll ? ['--test-coverage-include-all'] : []),
    '--test-coverage-include=packages/core/src/**/*.{ts,js,mts,mjs,cts,cjs}',
    '--test-coverage-include=packages/data/src/**/*.{ts,js,mts,mjs,cts,cjs}',
    '--test-coverage-include=packages/components/*/src/**/*.{ts,js,mts,mjs,cts,cjs}',
    '--test-coverage-exclude=**/*.test.{ts,js,mts,mjs,cts,cjs}',
    '--test-coverage-exclude=**/*.d.{ts,mts,cts}',
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    `--test-reporter-destination=${lcovPath}`,
  )
}

// Unit tests use the native Node runner. Explicit discovery keeps Playwright .spec files and generated output out.
if (!tests.length) throw new Error('No unit test files found')
console.log(`[unit] ${tests.length} test files`)
const result = spawnSync(process.execPath, ['--test', ...nodeArgs, ...tests], { cwd: root, stdio: 'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 1

if (coverage && existsSync(lcovPath)) {
  const groups = {
    '@c2n/core': { files: 0, LF: 0, LH: 0, BRF: 0, BRH: 0, FNF: 0, FNH: 0 },
    '@c2n/data': { files: 0, LF: 0, LH: 0, BRF: 0, BRH: 0, FNF: 0, FNH: 0 },
    'Component source': { files: 0, LF: 0, LH: 0, BRF: 0, BRH: 0, FNF: 0, FNH: 0 },
  }
  for (const record of readFileSync(lcovPath, 'utf8').split('end_of_record')) {
    const source = record.match(/^SF:(.+)$/m)?.[1]?.replaceAll('\\', '/')
    if (!source) continue
    const group = groups[source.includes('packages/core/src/') ? '@c2n/core' : source.includes('packages/data/src/') ? '@c2n/data' : 'Component source']
    group.files++
    for (const [, metric, count] of record.matchAll(/^(LF|LH|BRF|BRH|FNF|FNH):(\d+)$/gm)) group[metric] += Number(count)
  }
  const ratio = (hit, total) => (total ? `${((100 * hit) / total).toFixed(2)}% (${hit}/${total})` : '—')
  const summary = [
    '## Unit test coverage',
    '',
    includeAll ? 'Coverage includes matching source files that no unit test loaded.' : 'This Node version reports coverage for loaded source files only.',
    'Branch and function counts reflect the runtime coverage data available to Node. Browser suites are outside this report.',
    '',
    '| Source | Files | Lines | Branches | Functions |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...Object.entries(groups).map(
      ([name, { files, LH, LF, BRH, BRF, FNH, FNF }]) => `| ${name} | ${files} | ${ratio(LH, LF)} | ${ratio(BRH, BRF)} | ${ratio(FNH, FNF)} |`,
    ),
    '',
    'Full LCOV data is saved in `coverage/unit/lcov.info`.',
    '',
  ].join('\n')
  writeFileSync(summaryPath, summary)
} else if (coverage && process.exitCode === 0) {
  throw new Error('The unit test run did not produce an LCOV report')
}
