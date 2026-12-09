/**
 * Rewrites `c2nVersion` in the generated `data/registry.json` to the version in the root `package.json`, and the two versions
 * in the committed `server.json` (the MCP Registry entry, which must name a published `@c2n/mcp` version).
 *
 * `node scripts/release.mjs version <bump>` writes the new version into the root and every public `package.json`, then
 * runs the root `version` script, which runs this. Rebuilding the whole registry there is too heavy, so the release workflow
 * builds it before versioning and this script stamps the new version in place before regenerating the committed
 * skill catalog and plugin manifests.
 *
 * Run with `pnpm --dir packages/tools/mcp run version` (Node 24 type stripping: erasable TypeScript only).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = resolve(packageRoot, '../../..')

const version: string = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version
const registryFile = join(packageRoot, 'data/registry.json')
const registry = JSON.parse(readFileSync(registryFile, 'utf8')) as { c2nVersion: string }

if (registry.c2nVersion === version) {
  console.log(`[stamp-version] registry already at ${version}`)
} else {
  const previous = registry.c2nVersion
  registry.c2nVersion = version
  writeFileSync(registryFile, JSON.stringify(registry, null, 2) + '\n')
  console.log(`[stamp-version] registry ${previous} -> ${version}`)
}

const serverFile = join(packageRoot, 'server.json')
const server = JSON.parse(readFileSync(serverFile, 'utf8')) as { version: string; packages: { version: string }[] }
server.version = version
for (const entry of server.packages) entry.version = version
writeFileSync(serverFile, JSON.stringify(server, null, 2) + '\n')
console.log(`[stamp-version] server.json -> ${version}`)
