/**
 * No custom element in the built docs site may be left inert behind `defer-hydration`. On this site that means the
 * `c2-*` elements, but any element left in that state is inert, so the check does not filter by prefix.
 *
 * `@astrojs/lit` server-renders every tag whose class is registered on the server, even one written as a plain tag
 * in an `.astro` file: it sets Lit-typed attributes (`data`, `value`, `label`…) as properties, so they are missing from
 * the HTML, and marks the element `defer-hydration`. Only two things ever remove that attribute: Astro's island
 * runtime, for the element an `<astro-island>` wraps, and a hydrating Lit parent, for the elements of its own
 * declarative shadow root. Anything else stays inert for good: a chart that never draws, an editor without syntax
 * highlighting, a copy button that copies nothing. The fix is to emit the element as raw markup (`rawElement` and
 * `set:html`, see apps/ui/src/utils/raw-element.ts) or to make it an island.
 *
 * Reads `apps/ui/dist`, so run it after `pnpm run ui:build`. `node scripts/check-inert-elements.mjs [dir]` scans
 * another build directory.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
/** Elements whose content is text, never markup: a `<c2-…>` inside a script string is not an element. */
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title'])

const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\/([a-zA-Z][\w:.-]*)\s*>|<([a-zA-Z][\w:.-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?|\s*\/(?!>))*)\s*\/?>/g
const ATTRIBUTE = /([^\s"'>/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?/g

const attributeNames = (source) => new Set([...source.matchAll(ATTRIBUTE)].map((match) => match[1].toLowerCase()))

/**
 * The elements of one HTML document that stay inert: each carries `defer-hydration` in the light DOM, outside any
 * declarative shadow root, and is not the element an `<astro-island>` wraps.
 *
 * @param {string} html
 * @returns {{ tag: string, line: number }[]}
 */
export function findInertElements(html) {
  /** @type {{ tag: string, shadow: boolean }[]} */
  const stack = []
  const found = []
  // Lines are counted incrementally, and only up to an inert element: a clean page never counts them.
  let line = 1
  let counted = 0
  const lineAt = (index) => {
    for (let at = html.indexOf('\n', counted); at !== -1 && at < index; at = html.indexOf('\n', at + 1)) line++
    counted = index
    return line
  }
  TOKEN.lastIndex = 0
  let match
  while ((match = TOKEN.exec(html))) {
    const [token, closing, opening, attributes = ''] = match
    if (closing) {
      const tag = closing.toLowerCase()
      for (let index = stack.length - 1; index >= 0; index--) {
        if (stack[index].tag === tag) {
          stack.length = index
          break
        }
      }
      continue
    }
    if (!opening) continue
    const tag = opening.toLowerCase()
    const names = attributeNames(attributes)
    const inShadow = stack.some((entry) => entry.shadow)
    if (names.has('defer-hydration') && !inShadow && stack.at(-1)?.tag !== 'astro-island') {
      found.push({ tag, line: lineAt(match.index) })
    }
    if (RAW_TEXT.has(tag)) {
      // Searched in `html` itself, case-insensitively: a lowercased copy can differ in length and shift every index.
      const close = new RegExp(`</${tag}(?=[\\s/>])`, 'gi')
      close.lastIndex = TOKEN.lastIndex
      const end = close.exec(html)
      TOKEN.lastIndex = end ? end.index : html.length
      continue
    }
    if (VOID.has(tag) || token.endsWith('/>')) continue
    stack.push({ tag, shadow: tag === 'template' && (names.has('shadowrootmode') || names.has('shadowroot')) })
  }
  return found
}

function* htmlFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) yield* htmlFiles(path)
    else if (entry.name.endsWith('.html')) yield path
  }
}

function main() {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const dist = process.argv[2] ?? join(root, 'apps/ui/dist')
  if (!existsSync(dist)) {
    console.error(`[inert] ${relative(process.cwd(), dist) || dist} does not exist: run \`pnpm run ui:build\` first.`)
    process.exit(1)
  }
  let pages = 0
  const failures = []
  for (const file of htmlFiles(dist)) {
    pages++
    const inert = findInertElements(readFileSync(file, 'utf8'))
    if (inert.length) failures.push({ file: relative(dist, file), inert })
  }
  if (!failures.length) {
    console.log(`[inert] ${pages} page(s) checked: no element is left behind defer-hydration.`)
    return
  }
  console.error(`[inert] ${failures.length} of ${pages} page(s) ship elements that never hydrate:\n`)
  for (const { file, inert } of failures) {
    const counts = new Map()
    for (const { tag } of inert) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    const summary = [...counts].map(([tag, count]) => `<${tag}> ×${count}`).join(', ')
    console.error(`  ${file} (first at line ${inert[0].line}): ${summary}`)
  }
  console.error(
    '\nWritten as plain tags in an .astro file, @astrojs/lit server-renders these elements behind `defer-hydration`, which\n' +
      'nothing removes outside an island, and drops their non-reflected attributes. Emit them as raw markup with\n' +
      '`rawElement` and `set:html` (apps/ui/src/utils/raw-element.ts), or make them an island.',
  )
  process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
