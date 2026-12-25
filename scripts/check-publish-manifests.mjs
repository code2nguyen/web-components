/**
 * `pnpm run check:publish-manifests`: packs every public package the way `pnpm publish` does and checks the tarball,
 * not the sources. Prints how many files each package ships, and fails when an entry of its `files` field packed nothing,
 * when the package names no `license` or ships no licence file (pnpm packs the root `LICENSE` into a package that has
 * none of its own, which the `--json` file list leaves out: the tarball is what is read), or when a shipped `package.json` still has a `workspace:`, `catalog:`, `link:`, `file:` or `portal:` range, which a
 * consumer cannot install (`@c2n/components@1.0.33` reached npm with
 * `"@c2n/core": "workspace:*"`: Lerna rewrote the ranges before `prepack`, and the umbrella's `prepack` regenerated
 * them). It also fails when a package carries the source of a block, which readers copy from the docs site. pnpm replaces those ranges while it packs, after the pack scripts have run, so this is what the registry gets.
 *
 * Run it after the build: `pnpm pack` runs each package's `prepack`, which uses the built `dist/`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, matchesGlob } from 'node:path'
import { blockFiles, shippedBlockFiles } from './check-blocks.mjs'
import { publicPackages } from './release.mjs'

const FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies']
// Ranges that only resolve inside this repository.
const unpublishable = /^(?:workspace|catalog|link|file|portal):/
const destination = mkdtempSync(join(tmpdir(), 'c2n-pack-'))
const problems = []
const blocks = blockFiles()

try {
  for (const { name, path } of publicPackages()) {
    const output = execFileSync('pnpm', ['pack', '--json', '--pack-destination', destination], { cwd: path, encoding: 'utf8', maxBuffer: 1 << 28 })
    // A pack script may print before pnpm's JSON, which opens on a line of its own.
    const packed = JSON.parse(output.slice(output.startsWith('{') ? 0 : output.lastIndexOf('\n{') + 1))
    const manifest = JSON.parse(execFileSync('tar', ['-xzOf', packed.filename, 'package/package.json'], { encoding: 'utf8', maxBuffer: 1 << 26 }))
    const paths = packed.files.map((file) => file.path)
    console.log(`${name}@${manifest.version}: ${paths.length} files`)
    // A `files` entry that packed nothing: `dist/` not built, or a renamed file.
    for (const entry of manifest.files ?? []) {
      if (entry.startsWith('!')) continue
      const pattern = entry.replace(/^\.?\//, '').replace(/\/$/, '')
      if (!paths.some((path) => path === pattern || path.startsWith(`${pattern}/`) || matchesGlob(path, pattern))) {
        problems.push(`${name}: its "files" entry "${entry}" packs nothing`)
      }
    }
    if (!manifest.license) problems.push(`${name}: its package.json has no "license" field`)
    const shipped = execFileSync('tar', ['-tzf', packed.filename], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n')
    if (!shipped.some((path) => /^package\/licen[cs]e(?:\.\w+)?$/i.test(path))) problems.push(`${name}: it ships no LICENSE file`)
    const contents = execFileSync('tar', ['-xzOf', packed.filename], { encoding: 'utf8', maxBuffer: 1 << 29 })
    for (const file of shippedBlockFiles(contents, blocks)) problems.push(`${name}: it ships the source of a block, ${file}`)
    for (const field of FIELDS) {
      for (const [dependency, range] of Object.entries(manifest[field] ?? {})) {
        if (unpublishable.test(range)) problems.push(`${name}: the packed ${field}.${dependency} is "${range}"`)
      }
    }
  }
} finally {
  rmSync(destination, { recursive: true, force: true })
}

if (problems.length) {
  console.error(`[publish-manifests] ${problems.length} problem(s) in what would be published:\n${problems.map((problem) => `- ${problem}`).join('\n')}`)
  process.exit(1)
}
console.log('[publish-manifests] every public package packs all its files entries and a licence, with installable dependency ranges and no block source.')
