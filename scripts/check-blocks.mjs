/**
 * `pnpm run check:blocks`: the blocks an agent finds through the skill and `@c2n/mcp` are the ones the docs site serves.
 *
 * `blocks.test.ts` of `@c2n/mcp` compares the registry with the site's sources. This reads what is published: the built
 * site (`apps/ui/dist`) and the built registry. For every block and framework, the address, the c2n version, the file
 * names and the SHA-256 of each file must be equal, and the block index, `llms.txt` and the search index must list the
 * same blocks. Every docs address in the skill must be a page or a file of the site.
 *
 * Run it after `pnpm run ui:build` and `pnpm run build:registry`, on the same sources.
 *
 * `shippedBlockFiles` is used by `check-publish-manifests.mjs`: blocks are copied from the site, so no npm package may
 * carry their source.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const DOCS = 'https://code2nguyen.github.io/web-components/'
const sha256 = (text) => createHash('sha256').update(text).digest('hex')
const list = (values) => [...values].sort().join(', ') || 'none'

/**
 * Compares the blocks of a built registry with a built site.
 *
 * @param {Record<string, { docsUrl: string, sources: Record<string, { url: string, version: string, files: { filename: string, revision: string }[] }> }>} blocks
 * @param {(path: string) => string | undefined} read a file of the site by its path, `undefined` when there is none
 * @returns {string[]} one line per difference
 */
export function compareBlocks(blocks, read) {
  const problems = []
  const json = (path) => {
    const text = read(path)
    if (text === undefined) problems.push(`the site has no ${path}`)
    return text === undefined ? undefined : JSON.parse(text)
  }
  const index = json('blocks/index.json')?.blocks ?? []
  const ids = Object.keys(blocks)
  if (!ids.length) problems.push('the registry has no blocks')
  if (list(ids) !== list(index.map(({ id }) => id))) problems.push(`the registry has ${list(ids)}; blocks/index.json has ${list(index.map(({ id }) => id))}`)
  const map = read('llms.txt') ?? ''
  const search = read('search-index.json') ?? ''

  for (const [id, block] of Object.entries(blocks)) {
    const page = block.docsUrl.replace(DOCS, '')
    if (read(`${page}index.html`) === undefined) problems.push(`${id}: the site has no page at ${page}`)
    if (!map.includes(block.docsUrl)) problems.push(`${id}: llms.txt does not list it`)
    if (!search.includes(`/${page}"`)) problems.push(`${id}: the site search does not list it`)
    const listed = index.find((entry) => entry.id === id)?.sources ?? {}
    if (list(Object.keys(block.sources)) !== list(Object.keys(listed)))
      problems.push(`${id}: the registry has ${list(Object.keys(block.sources))}; blocks/index.json has ${list(Object.keys(listed))}`)
    for (const [framework, source] of Object.entries(block.sources)) {
      const name = `${id} ${framework}`
      if (listed[framework] && new URL(listed[framework], `${DOCS}blocks/index.json`).href !== source.url)
        problems.push(`${name}: the registry and blocks/index.json give two addresses`)
      const record = json(source.url.replace(DOCS, ''))
      if (!record) continue
      if (record.id !== id || record.framework !== framework) problems.push(`${name}: its address serves ${record.id} ${record.framework}`)
      if (record.version !== source.version) problems.push(`${name}: the registry is for c2n ${source.version}, the site for ${record.version}`)
      for (const file of record.files)
        if (sha256(file.source) !== file.revision) problems.push(`${name}: ${file.filename} does not match its own SHA-256 on the site`)
      const files = (entries) => list(entries.map(({ filename, revision }) => `${filename} ${revision.slice(0, 12)}`))
      if (files(source.files) !== files(record.files)) problems.push(`${name}: the registry has ${files(source.files)}; the site has ${files(record.files)}`)
    }
  }
  return problems
}

/**
 * The docs addresses in a text that are neither a page nor a file of the site.
 *
 * @param {string} text
 * @param {(path: string) => string | undefined} read
 */
export function deadDocsLinks(text, read) {
  const paths = [...text.matchAll(/https:\/\/code2nguyen\.github\.io\/web-components\/([\w./-]*)/g)].map(([, path]) => path.replace(/\.$/, ''))
  return [...new Set(paths)].filter((path) => read(path) === undefined && read(`${path.replace(/\/$/, '')}/index.html`.replace(/^\//, '')) === undefined)
}

/** Every file of the blocks with the lines that tell it apart: short ones, such as `import { ref } from 'vue'`, are anyone's. */
export function blockFiles(directory = join(root, 'apps/ui/src/blocks')) {
  return readdirSync(directory, { recursive: true })
    .map((path) => join(directory, path))
    .filter((path) => statSync(path).isFile() && relative(directory, path) !== 'catalog.ts')
    .map((path) => {
      const lines = readFileSync(path, 'utf8').split('\n')
      return { name: relative(directory, path), lines: [...new Set(lines.map((line) => line.trim()).filter((line) => line.length >= 40))] }
    })
    .filter(({ lines }) => lines.length)
}

/**
 * The block files whose source is in a text, also as a JSON string: most of their telling lines are there. Components and
 * gallery cards share a few lines with a block, at most half of a small file.
 *
 * @param {string} text
 * @param {{ name: string, lines: string[] }[]} files
 */
export function shippedBlockFiles(text, files) {
  const plain = text.replaceAll('\\"', '"').replaceAll('\\n', '\n')
  return files.filter(({ lines }) => lines.filter((line) => plain.includes(line)).length > (lines.length * 2) / 3).map(({ name }) => name)
}

function main() {
  const dist = join(root, 'apps/ui/dist')
  const registryPath = join(root, 'packages/tools/mcp/data/registry.json')
  for (const [path, command] of [
    [dist, 'ui:build'],
    [registryPath, 'build:registry'],
  ])
    if (!existsSync(path)) {
      console.error(`[blocks] ${relative(root, path)} does not exist: run \`pnpm run ${command}\` first.`)
      process.exit(1)
    }
  const read = (path) => {
    const file = join(dist, path)
    return existsSync(file) && statSync(file).isFile() ? readFileSync(file, 'utf8') : undefined
  }
  const { blocks = {} } = JSON.parse(readFileSync(registryPath, 'utf8'))
  const problems = compareBlocks(blocks, read)
  const skills = join(root, 'packages/tools/skill/skills')
  for (const file of readdirSync(skills, { recursive: true }).filter((path) => path.endsWith('.md')))
    for (const path of deadDocsLinks(readFileSync(join(skills, file), 'utf8'), read)) problems.push(`skill ${file}: the site has no /${path}`)
  if (problems.length) {
    console.error(
      `[blocks] ${problems.length} difference(s) between the docs site, the MCP registry and the skill:\n${problems.map((line) => `- ${line}`).join('\n')}`,
    )
    console.error('\nBuild both from the same sources (`pnpm run ui:build`, `pnpm run build:registry`), then fix what remains.')
    process.exit(1)
  }
  const sources = Object.values(blocks).flatMap((block) => Object.values(block.sources))
  console.log(
    `[blocks] ${Object.keys(blocks).length} blocks, ${sources.length} framework versions and ${sources.flatMap(({ files }) => files).length} files are the same on the site and in the registry.`,
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
