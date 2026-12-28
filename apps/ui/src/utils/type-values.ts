/** The values behind the names of types: `TableSelectionMode` tells nobody what to write, `'none' | 'single'` does. */
const sources = import.meta.glob<string>('../../../../packages/components/*/src/**/*.ts', { query: '?raw', import: 'default' })
const UNION = /export type (\w+) =\s*((?:\|\s*)?(?:'[^']*'|\d+)(?:\s*\|\s*(?:'[^']*'|\d+))*)\s*\n/g

let values: Promise<Map<string, string>> | undefined

async function readValues() {
  const found = new Map<string, string>()
  await Promise.all(
    Object.values(sources).map(async (load) => {
      for (const [, name, union] of (await load()).matchAll(UNION)) found.set(name, union.replace(/\s+/g, ' ').replace(/^\| /, ''))
    }),
  )
  return found
}

/** A function that writes out the unions of literals a type names. Other names (`TableRow[]`) stay. */
export async function typeValues(): Promise<(type?: string) => string | undefined> {
  const found = await (values ??= readValues())
  return (type) =>
    type?.replace(/'[^']*'|\b[A-Z]\w*\b(\[\])?/g, (name, list?: string) => {
      const union = found.get(list ? name.slice(0, -2) : name)
      return union ? (list ? `(${union})[]` : union) : name
    })
}
