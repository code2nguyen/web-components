// The docs pages' frontmatter as build-registry reads it: one value per key, a block list gathered into a flow list.

// YAML 1.2's double-quoted escapes, besides the `\xXX`, `\uXXXX` and `\UXXXXXXXX` code points.
const ESCAPES: Record<string, string> = {
  '0': '\0',
  a: '\x07',
  b: '\b',
  t: '\t',
  '\t': '\t',
  n: '\n',
  v: '\v',
  f: '\f',
  r: '\r',
  e: '\x1b',
  ' ': ' ',
  '"': '"',
  '/': '/',
  '\\': '\\',
  N: '\x85',
  _: '\xa0',
  L: '\u2028',
  P: '\u2029',
}

/**
 * A YAML double-quoted scalar's escapes. A surrogate pair (`\uD83D\uDE00`) is one character; an unknown escape, or a
 * code point that is no Unicode scalar value (a lone surrogate, past `U+10FFFF`), is kept as written.
 */
function unescapeDouble(value: string): string {
  return value.replace(
    /\\(u[dD][89abAB][0-9a-fA-F]{2}\\u[dD][c-fC-F][0-9a-fA-F]{2}|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g,
    (escape, code: string) => {
      if (code.length === 1) return ESCAPES[code] ?? escape
      if (code.length === 11) return String.fromCharCode(parseInt(code.slice(1, 5), 16), parseInt(code.slice(7), 16))
      const point = parseInt(code.slice(1), 16)
      return point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff) ? escape : String.fromCodePoint(point)
    },
  )
}

export function parseFrontmatter(source: string): { frontmatter: Record<string, string>; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(source)
  if (!match) return { frontmatter: {}, body: source }
  const frontmatter: Record<string, string> = {}
  let listKey: string | undefined
  for (const line of match[1].split('\n')) {
    // A YAML block list (`keywords:` then `  - faq` lines) is gathered into the inline form `[a, b]`.
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && listKey) {
      const current = frontmatter[listKey]
      // Each item quoted, so a comma inside one stays inside it (already-quoted items are kept as written).
      const raw = item[1].trim()
      const quoted = /^(['"]).*\1$/.test(raw) ? raw : `'${raw.replace(/'/g, "''")}'`
      frontmatter[listKey] = `${current === '' ? '[' : `${current.slice(0, -1)}, `}${quoted}]`
      continue
    }
    const kv = /^([a-zA-Z_-]+):\s*(.*)$/.exec(line.trim())
    if (!kv) continue
    // A single-quoted YAML scalar writes an apostrophe as `''`; a double-quoted one escapes with a backslash.
    const single = /^'(.*)'$/.exec(kv[2])
    const double = /^"(.*)"$/.exec(kv[2])
    frontmatter[kv[1]] = single ? single[1].replace(/''/g, "'") : double ? unescapeDouble(double[1]) : kv[2]
    listKey = kv[2] === '' ? kv[1] : undefined
  }
  return { frontmatter, body: source.slice(match[0].length) }
}

/**
 * The items of a YAML flow list (`['a', "b", c]`): single-quoted items with `''` for an apostrophe, double-quoted or
 * plain ones.
 */
export function flowList(value: string): string[] {
  return [...value.matchAll(/'((?:[^']|'')*)'|"([^"]*)"|([^,[\]'"\s][^,\]]*)/g)].map((m) => (m[1]?.replace(/''/g, "'") ?? m[2] ?? m[3]).trim()).filter(Boolean)
}

/**
 * The generator's placeholder for an unwritten intent (`'TODO: …'`): not an intent, and counted as missing. Only that
 * shape (`TBD:`, or the bare word): guessing at other spellings dropped real sentences ("Todo–list items…"), so a
 * hand-written "TODO - …" is the author's text.
 */
export const PLACEHOLDER_INTENT = /^(todo|tbd)\s*(:|$)/i

/**
 * The first paragraph of a docs page's body: what `get_component` prints under the description, and what the search
 * reads as the component's intro. Imports (a multi-line `import { … } from` block included), MDX comments
 * (`{/* c2n-ignore: … *\/}` markers for the validator), headings, fences and components are not prose. The paragraph
 * runs to the next blank line (or list, table, heading or fence), so prose wrapped over several lines is kept whole.
 */
export function introOf(body: string): string | undefined {
  const lines = body
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^import\s+['"][^'"\n]+['"];?[ \t]*$/gm, '')
    .replace(/^import\s[^'"]*?\sfrom\s+['"][^'"\n]+['"];?[ \t]*$/gm, '')
    .split('\n')
    .map((line) => line.trim())
  const prose = (line: string) =>
    line !== '' && !line.startsWith('import ') && !line.startsWith('export ') && !line.startsWith('#') && !line.startsWith('```') && !line.startsWith('<')
  const start = lines.findIndex(prose)
  if (start < 0) return undefined
  // Inside the paragraph a line may begin with a tag (`<kbd>Enter</kbd> commits`); a list, a table, a heading, a fence or a component ends it.
  const ends = (line: string) => line === '' || /^(#|```|[-*+] |\d+\. |\||import |export |<\/|<[A-Z])/.test(line)
  const end = lines.findIndex((line, index) => index > start && ends(line))
  return lines.slice(start, end < 0 ? undefined : end).join(' ')
}
