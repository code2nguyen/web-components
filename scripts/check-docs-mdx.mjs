/**
 * Checks docs MDX without building the site: `pnpm run check:docs-mdx [file…]` (no file: every page under
 * `apps/ui/src/content`). `ui:build` finds the same problems five minutes later, and stops at the first one.
 *
 * - The page compiles as MDX. The usual slip is HTML habits in JSX: `<GalleryGrid min=360>` (an attribute value needs
 *   quotes or braces), an unclosed tag, a bare `{` or `<` in prose.
 * - Every code fence names the component that draws it (`tag=CodeBlock` for a plain snippet). Without one the site shows
 *   the bare highlighted text: no padding, no frame, no copy button (`plugin/mdx-codeblock-remark.mjs`).
 * - A gallery page has a `Default` card that sets no `--c2-*` variable (the rule `docs:check` enforces).
 *
 * `.claude/hooks/post-edit.sh` runs it on the page an agent just wrote. Exit 2 lists the problems on stderr; any other
 * non-zero exit is the check itself failing.
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { galleryBaselineProblem } from './lib/gallery-baseline.mjs'

// Real paths on both sides: a checkout reached through a symlink still matches its own gallery folder.
const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)))
const contentRoot = join(root, 'apps/ui/src/content')
// The docs app declares the MDX compiler; a root script resolves it from there (pnpm's node_modules is strict).
const { compile } = await import(pathToFileURL(createRequire(join(root, 'apps/ui/package.json')).resolve('@mdx-js/mdx')).href)
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]))

const named = process.argv.slice(2).map((file) => resolve(file))
const problems = []
for (const file of named) {
  if (!existsSync(file)) problems.push(`${relative(root, file)}: no such file`)
  else if (!file.endsWith('.mdx')) problems.push(`${relative(root, file)}: not an .mdx file`)
}
const files = (named.length ? named.filter((file) => file.endsWith('.mdx') && existsSync(file)).map((file) => realpathSync(file)) : walk(contentRoot)).filter(
  (file) => file.endsWith('.mdx'),
)
// Astro takes the frontmatter off before it compiles a page; blank it here, keeping the line numbers.
const withoutFrontmatter = (source) => source.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/, (block) => block.replace(/[^\r\n]/g, ''))

// The lines of the fences without a `tag=`, collected while the page compiles.
const untaggedFences = (lines) => () => (tree) => {
  const visit = (node) => {
    if (node.type === 'code' && !/(^|[\s,;])tag=[^,;\s]/.test(node.meta ?? '')) lines.push(node.position.start.line)
    node.children?.forEach(visit)
  }
  visit(tree)
}

for (const file of files) {
  const name = relative(root, file)
  const source = readFileSync(file, 'utf8')
  const untagged = []
  try {
    await compile(withoutFrontmatter(source), { jsx: true, remarkPlugins: [untaggedFences(untagged)] })
  } catch (error) {
    const at = error.line ? `:${error.line}:${error.column}` : ''
    problems.push(`${name}${at}: ${error.reason ?? error.message}`)
  }
  for (const line of untagged) problems.push(`${name}:${line}: code fence without a \`tag=\` renders unstyled; use \`tag=CodeBlock\` for a plain snippet`)
  if (file.startsWith(join(contentRoot, 'gallery') + sep)) {
    const problem = galleryBaselineProblem(source)
    if (problem) problems.push(`${name}: ${problem}`)
  }
}

if (problems.length) {
  console.error(`[docs-mdx] ${problems.length} problem(s):`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(2)
}
if (!named.length) console.log(`[docs-mdx] ${files.length} pages compile`)
