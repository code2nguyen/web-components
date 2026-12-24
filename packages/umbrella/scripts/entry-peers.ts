import { readFileSync, existsSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'

export interface Chunk {
  imports: string[]
  dynamicImports: string[]
}

/** Follow emitted chunks, not workspace dependencies. For example, only the map chart needs d3-geo.
 * A static path always wins, even if a lazy path reaches the same chunk first. */
export function entryPeers(entries: string[], chunks: Map<string, Chunk>, peers: Record<string, string>, dist: string) {
  const declarations = new Map<string, string[]>()
  function typeImports(file: string) {
    const cached = declarations.get(file)
    if (cached) return cached
    const info = ts.preProcessFile(readFileSync(file, 'utf8'))
    const imports = [...info.importedFiles, ...info.typeReferenceDirectives].map(({ fileName }) => fileName)
    declarations.set(file, imports)
    return imports
  }

  const packageName = (id: string) =>
    id
      .split('/')
      .slice(0, id.startsWith('@') ? 2 : 1)
      .join('/')
  const versions = (names: Set<string>) => Object.fromEntries([...names].sort().map((name) => [name, peers[name]]))
  return Object.fromEntries(
    entries.map((entry) => {
      const required = new Set<string>()
      const lazy = new Set<string>()
      const types = new Set<string>()
      const seen = new Set<string>()
      function visit(id: string, deferred: boolean) {
        const chunk = chunks.get(id)
        if (!chunk) {
          const name = packageName(id)
          if (Object.hasOwn(peers, name)) (deferred ? lazy : required).add(name)
          return
        }
        const key = deferred + ':' + id
        if (seen.has(key)) return
        seen.add(key)
        for (const dep of chunk.imports) visit(dep, deferred)
        for (const dep of chunk.dynamicImports) visit(dep, true)
      }
      function visitTypes(file: string) {
        if (seen.has(file)) return
        seen.add(file)
        for (const id of typeImports(file)) {
          if (id.startsWith('.')) {
            const base = resolve(dirname(file), id.replace(/\.js$/, ''))
            const path = [base + '.d.ts', join(base, 'index.d.ts')].find((candidate) => existsSync(candidate))
            if (!path) throw new Error(`Missing declaration for ${id} from ${relative(dist, file)}`)
            visitTypes(path)
          } else {
            const name = packageName(id)
            for (const candidate of [name, '@types/' + name]) if (Object.hasOwn(peers, candidate)) types.add(candidate)
          }
        }
      }
      if (!chunks.has(entry)) throw new Error(`Missing emitted entry ${entry}`)
      visit(entry, false)
      visitTypes(join(dist, entry.replace(/\.js$/, '.d.ts')))
      for (const name of required) {
        lazy.delete(name)
        types.delete(name)
      }
      const path = entry === 'index.js' ? '@c2n/components' : '@c2n/components/' + entry.slice(0, -3)
      return [path, { required: versions(required), lazy: versions(lazy), types: versions(types) }]
    }),
  )
}
