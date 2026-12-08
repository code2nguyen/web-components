/**
 * The release's versioning, which `lerna version` did before: every public package shares one version, kept in the root
 * `package.json` (`version`), and `pnpm -r publish` publishes the ones npm does not have yet.
 *
 *   node scripts/release.mjs next <bump>      prints the version a bump leads to (patch, minor, major, premajor,
 *                                             preminor, prepatch, prerelease; a prerelease keeps its identifier)
 *   node scripts/release.mjs version <bump>   writes that version into the root `package.json` and every public
 *                                             package's, then runs the root `version` script (stamps the MCP server
 *                                             and the skill, and stages what they wrote), as `lerna version` did
 *   node scripts/release.mjs current          prints the version
 *   node scripts/release.mjs packages         prints the public packages, one `name<TAB>path` per line
 *
 * Private packages (the component packages, the apps) keep their version: they ship inside `@c2n/components` or not at
 * all. `workspace:` and `catalog:` ranges stay in the sources: `pnpm publish` replaces them when it packs.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import semver from 'semver'

const root = fileURLToPath(new URL('..', import.meta.url))
const rootManifest = join(root, 'package.json')
const BUMPS = ['patch', 'minor', 'major', 'premajor', 'preminor', 'prepatch', 'prerelease']

export const currentVersion = () => JSON.parse(readFileSync(rootManifest, 'utf8')).version

/** The version `bump` leads to from `version`; a prerelease keeps its identifier (`1.0.0-beta.1` → `1.0.0-beta.2`). */
export function nextVersion(version, bump) {
  if (!BUMPS.includes(bump)) throw new Error(`Unknown bump "${bump}": one of ${BUMPS.join(', ')}`)
  const [identifier] = semver.prerelease(version) ?? []
  // A numeric identifier (`1.0.0-1`) is kept by passing none; a release with no prerelease starts at `alpha`.
  const next = semver.inc(version, bump, identifier === undefined ? 'alpha' : typeof identifier === 'string' ? identifier : undefined)
  if (!next) throw new Error(`Cannot ${bump} ${version}`)
  return next
}

/** The workspace packages `pnpm -r publish` publishes: every one not marked `private`. */
export function publicPackages() {
  const listed = JSON.parse(execFileSync('pnpm', ['ls', '-r', '--depth', '-1', '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }))
  return listed.filter((pkg) => !pkg.private).map(({ name, path }) => ({ name, path }))
}

/** Rewrites only the `version` field, keeping the file's formatting. */
function writeVersion(file, version) {
  const text = readFileSync(file, 'utf8')
  const next = text.replace(/^(\s*"version":\s*)"[^"]*"/m, `$1"${version}"`)
  if (next === text && JSON.parse(text).version !== version) throw new Error(`${file} has no "version" field to set`)
  writeFileSync(file, next)
}

function version(bump) {
  const next = nextVersion(currentVersion(), bump)
  writeVersion(rootManifest, next)
  for (const { path } of publicPackages()) writeVersion(join(path, 'package.json'), next)
  // The root `version` script reads the new version from the root package.json.
  execFileSync('pnpm', ['run', 'version'], { cwd: root, stdio: 'inherit' })
  console.log(next)
}

// Run as a script, not imported (check-publish-manifests.mjs imports it): compared as URLs, through symlinks and spaces.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [command, argument] = process.argv.slice(2)
  if (command === 'next') console.log(nextVersion(currentVersion(), argument))
  else if (command === 'version') version(argument)
  else if (command === 'current') console.log(currentVersion())
  else if (command === 'packages') for (const { name, path } of publicPackages()) console.log(`${name}\t${path}`)
  else {
    console.error('Usage: node scripts/release.mjs next|version <bump> | current | packages')
    process.exit(1)
  }
}
