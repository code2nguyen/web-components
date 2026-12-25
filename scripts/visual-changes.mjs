/**
 * The changed files that can change what a person sees: they call for the `ui-designer` review
 * (`docs/agents/ui-design.md`, section 4), which no command can run. `pnpm run check:pr` ends with this list. It errs on
 * the side of asking: a refactor of a listed file is named too, and its author says that nothing visible changed.
 */
import { spawnSync } from 'node:child_process'

const PLACES = [
  /^packages\/(components|icons)\/[^/]+\/src\//,
  /^packages\/core\/src\//,
  /^packages\/umbrella\/.*\.css$/,
  /^packages\/tools\/sass\//,
  /^packages\/tools\/theme\/(src|scripts)\//,
  /^apps\/ui\/(src|public|plugin)\//,
  /^apps\/(examples|reference)\/[^/]+\//,
  /^lab\/apps\/[^/]+\//,
]
const KINDS = /\.(astro|avif|css|html|jpe?g|jsx?|mdx|mjs|png|scss|svelte|svg|tsx?|txt|vue|webp)$/
// Tests, type declarations, configuration, and what runs on a server or before a build. `src/scripts/` is browser code.
const NOT_SEEN = /\.(d|test|spec|config)\.[cm]?[jt]sx?$|\/(test|tests|server|db|\.c2n)\/|^apps\/(examples|reference)\/[^/]+\/scripts\//

export const canBeSeen = (file) =>
  (/^apps\/ui\/src\/content\/.*\.md$/.test(file) || (PLACES.some((place) => place.test(file)) && KINDS.test(file))) && !NOT_SEEN.test(file)

/** `{ files }`, or `{ error }` when git cannot compare with `base`. */
export function visualChanges(cwd, base = 'origin/develop') {
  const files = new Set()
  for (const args of [
    ['diff', '--name-only', '--merge-base', base],
    ['ls-files', '--others', '--exclude-standard'],
  ]) {
    const run = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
    if (run.status !== 0) return { error: (run.stderr || run.error?.message || 'git failed').trim() }
    for (const file of run.stdout.split('\n')) if (canBeSeen(file)) files.add(file)
  }
  return { files: [...files] }
}
