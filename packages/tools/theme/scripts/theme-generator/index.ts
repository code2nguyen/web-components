/**
 * Theme generator for `@c2n/theme`.
 *
 * Reads the `custom-elements.json` of every `@c2n/*` component package, classifies each documented CSS
 * variable against the `--c2-theme--*` design tokens (`src/tokens.ts`) and writes into `dist/`:
 *
 * - `tokens.css`  the token defaults (light + dark)
 * - `base.css`    `--c2-<component>…: var(--c2-theme--…, <original default>)` for every mapped variable, except a
 *                 per-side variable that falls through to a component shorthand mapped to the same value
 *                 (`shorthands.ts`), so the shorthand stays settable
 * - `theme.css`   tokens.css + base.css
 * - `components/<name>.css` the base theme for one component package and the components it renders: only
 *                 `@import`s of their entries and of `<name>.own.css`, which holds that package's mappings once
 *                 (a comment only for a package with nothing mapped among them, so every package has the path)
 * - `tokens.json` tokens + the variable → token mapping (consumed by the docs site and the MCP server)
 * - `report.json` coverage per package and the list of unmapped variables
 *
 * Components are never modified: the base theme only sets `:root`/`:host` values, so any component variable
 * set by the consumer still wins.
 *
 * Run with `pnpm --dir packages/tools/theme run generate` (Node >= 22.18 / 24: native type stripping, so keep the
 * generator to erasable TypeScript syntax only). Component packages must be built first.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tokens } from '../../src/tokens.ts'
import { classify } from './classify.ts'
import {
  buildReport,
  buildTokensJson,
  dependencyCycles,
  entryPackages,
  formatCss,
  renderBaseCss,
  renderComponentEntryCss,
  renderComponentOwnCss,
  renderTokensCss,
  themedPackages,
  type ClassifiedVar,
} from './emit.ts'
import { componentDependencies, discoverPackages, readCssVars, readFallbackChains } from './manifests.ts'
import { coveredByShorthand } from './shorthands.ts'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const distDir = join(packageRoot, 'dist')

async function main(): Promise<void> {
  const packages = discoverPackages()
  if (packages.length === 0) throw new Error('[theme-generator] no @c2n packages with a custom-elements.json found; run the root build first')
  const dependencies = componentDependencies(packages, (pkg, rendered) =>
    console.warn(`[theme-generator] ${pkg} renders ${rendered.join(', ')} without depending on it; add it to its package.json`),
  )

  const { vars, unparsed } = readCssVars(packages)
  const byPrefix = new Map<string, typeof vars>()
  for (const v of vars) byPrefix.set(v.prefix, [...(byPrefix.get(v.prefix) ?? []), v])

  const classified: ClassifiedVar[] = vars.map((cssVar) => ({ cssVar, result: classify(cssVar, byPrefix.get(cssVar.prefix) ?? []) }))

  const covered = coveredByShorthand(classified, readFallbackChains(packages))

  mkdirSync(distDir, { recursive: true })
  const tokensCss = await formatCss(join(distDir, 'tokens.css'), renderTokensCss(tokens))
  const baseCss = await formatCss(join(distDir, 'base.css'), renderBaseCss(classified, covered))
  writeFileSync(join(distDir, 'tokens.css'), tokensCss)
  writeFileSync(join(distDir, 'base.css'), baseCss)
  writeFileSync(join(distDir, 'theme.css'), `${tokensCss}\n${baseCss}`)
  writeFileSync(join(distDir, 'tokens.json'), JSON.stringify(buildTokensJson(tokens, classified), null, 2) + '\n')

  const componentDir = join(distDir, 'components')
  rmSync(componentDir, { recursive: true, force: true })
  mkdirSync(componentDir, { recursive: true })
  // Each package's mappings are written once, to `<name>.own.css`; `<name>.css` only imports its dependencies'
  // entries and its own file, so importing several entries does not repeat a shared dependency.
  const themed = themedPackages(classified, covered)
  const entries = entryPackages(
    packages.map(({ name }) => name),
    themed,
    dependencies,
  )
  for (const cycle of dependencyCycles(entries, dependencies)) {
    console.warn(`[theme-generator] components/*.css import each other in a cycle: ${cycle.join(' -> ')}; break it in the packages' dependencies`)
  }
  for (const pkg of packages) {
    const name = pkg.name.slice('@c2n/'.length)
    const own = renderComponentOwnCss(classified, pkg.name, covered)
    if (own !== undefined) {
      const file = join(componentDir, `${name}.own.css`)
      writeFileSync(file, await formatCss(file, own))
    }
    const file = join(componentDir, `${name}.css`)
    writeFileSync(file, await formatCss(file, renderComponentEntryCss(pkg.name, themed, entries, dependencies)))
  }

  const report = buildReport(classified, unparsed, covered)
  writeFileSync(join(distDir, 'report.json'), JSON.stringify(report, null, 2) + '\n')

  const rows = Object.entries(report.packages).map(([pkg, r]) => ({
    package: pkg,
    total: r.total,
    mapped: r.mapped,
    unmapped: r.unmapped,
    excluded: r.excluded,
    noDefault: r.noDefault,
  }))
  console.table(rows)
  const { total, mapped, unmapped, excluded, noDefault } = report.totals
  console.log(
    `[theme-generator] ${packages.length} packages, ${total} variables: ${mapped} mapped, ${unmapped} unmapped, ${excluded} excluded, ${noDefault} without default`,
  )
  if (covered.size) console.log(`[theme-generator] ${covered.size} longhand variables fall through to their shorthand: ${[...covered.keys()].join(', ')}`)
  if (unparsed.length) console.warn(`[theme-generator] ${unparsed.length} variable names did not match the grammar:\n  ${unparsed.join('\n  ')}`)
  console.log(
    `[theme-generator] wrote tokens.css, base.css, theme.css, ${packages.length} component CSS entries (${packages.length - entries.size} with nothing to map), tokens.json, report.json to ${distDir}`,
  )
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
