/**
 * `node scripts/check-publish-manifests.mjs`: proves that every public package would reach npm with installable
 * dependency ranges, by replaying what `lerna publish` does to the working tree before it packs.
 *
 * Lerna first writes every package's `package.json` with each `workspace:` range replaced by the version it stands
 * for, then packs the packages, which runs their pack lifecycle scripts (`prepublish`, `prepare`, `prepublishOnly`,
 * `prepack`) on that tree. A script that regenerates any `package.json` puts `workspace:*` back after Lerna's
 * rewrite: `@c2n/components@1.0.33` shipped that way (the `prepack` of the umbrella, `@c2n/mcp` and `@c2n/skill` all
 * built `@c2n/framework-types`, whose umbrella generator writes `workspace:*`), and pnpm refuses to install it.
 * `pnpm pack --dry-run` cannot show this, because pnpm makes the same replacement itself, after the scripts.
 *
 * So: fail on a `catalog:` range (Lerna publishes it unchanged: write the version out); write every public manifest
 * as Lerna would; run each package's lifecycle scripts, one package at a time, and after each script check every
 * public manifest, since a script can rewrite another package's; restore every manifest at the end. Run it after the
 * build: the scripts use the built `dist/`, as they do in release.yml.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// What an install of the published package reads. Its `devDependencies` are never installed with it (the umbrella's
// name the private component packages it bundles), so they are rewritten like Lerna does but not checked.
const CHECKED = ['dependencies', 'peerDependencies', 'optionalDependencies']
const REWRITTEN = [...CHECKED, 'devDependencies']
/** The scripts Lerna's pack step runs in a package, in its order. */
const LIFECYCLE = ['prepublish', 'prepare', 'prepublishOnly', 'prepack']
const unpublishable = /^(?:workspace|catalog):/

const lernaList = (...flags) =>
  JSON.parse(execFileSync('pnpm', ['exec', 'lerna', 'list', '--json', '--loglevel', 'silent', ...flags], { encoding: 'utf8', maxBuffer: 1 << 26 }))
/** What `lerna publish` publishes, in the order it packs them (dependencies first). */
const packages = lernaList('--no-private', '--toposort')
/** Every workspace package's version: Lerna resolves a `workspace:` range to its target's, private or not. */
const versions = new Map(lernaList('--all').map(({ name, version }) => [name, version]))

const problems = []

/** The `package.json` Lerna writes before packing: `workspace:*` → `1.2.3`, `workspace:^` → `^1.2.3`, `workspace:~1.0.0` → `~1.0.0`. */
function asLernaWrites(manifest, name) {
  const next = structuredClone(manifest)
  for (const field of REWRITTEN) {
    for (const [dependency, range] of Object.entries(next[field] ?? {})) {
      if (CHECKED.includes(field) && range.startsWith('catalog:')) {
        problems.push(`${name}: ${field}.${dependency} is "${range}", which Lerna publishes unchanged: write the version out`)
      }
      if (!range.startsWith('workspace:')) continue
      const spec = range.slice('workspace:'.length)
      const version = versions.get(dependency)
      if (!version) {
        problems.push(`${name}: ${field}.${dependency} is "${range}", but no workspace package is called ${dependency}`)
        continue
      }
      next[field][dependency] = spec === '*' ? version : spec === '^' || spec === '~' ? `${spec}${version}` : spec
    }
  }
  return next
}

/** Every public manifest that has an install range npm cannot resolve, after `step`. */
function checkAll(step) {
  for (const { name, location } of packages) {
    const manifest = JSON.parse(readFileSync(join(location, 'package.json'), 'utf8'))
    for (const field of CHECKED) {
      for (const [dependency, range] of Object.entries(manifest[field] ?? {})) {
        if (unpublishable.test(range))
          problems.push(`${step} turned ${name}'s ${field}.${dependency} back into "${range}" after Lerna's rewrite, so npm would get it`)
      }
    }
  }
}

const originals = new Map(packages.map(({ location }) => [join(location, 'package.json'), readFileSync(join(location, 'package.json'), 'utf8')]))
try {
  for (const { name, location } of packages) {
    writeFileSync(
      join(location, 'package.json'),
      `${JSON.stringify(asLernaWrites(JSON.parse(originals.get(join(location, 'package.json'))), name), null, 2)}\n`,
    )
  }
  checkAll('The rewrite itself')
  for (const { name, location } of packages) {
    const scripts = JSON.parse(readFileSync(join(location, 'package.json'), 'utf8')).scripts ?? {}
    for (const script of LIFECYCLE.filter((script) => scripts[script])) {
      const run = spawnSync('pnpm', ['run', script], { cwd: location, encoding: 'utf8', maxBuffer: 1 << 28 })
      if (run.status !== 0) {
        const cause = run.error?.message ?? (run.signal ? `killed by ${run.signal}` : `exit code ${run.status}`)
        problems.push(`${name}: its ${script} script failed (${cause}):\n${run.stdout ?? ''}${run.stderr ?? ''}`)
      }
      checkAll(`${name}'s ${script} script`)
    }
  }
} finally {
  for (const [file, text] of originals) writeFileSync(file, text)
}

if (problems.length) {
  console.error(`[publish-manifests] ${problems.length} problem(s):\n${[...new Set(problems)].map((problem) => `- ${problem}`).join('\n')}`)
  process.exit(1)
}
console.log(`[publish-manifests] ${packages.length} public packages would publish installable dependency ranges.`)
