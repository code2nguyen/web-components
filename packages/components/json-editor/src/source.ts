/** Strings, punctuation and scalars of a document `JSON.parse` has accepted. */
function* tokens(text: string): Generator<string> {
  const other = /[{}[\],:"]|[^\s{}[\],:"]+/g
  for (let match = other.exec(text); match; match = other.exec(text)) {
    if (match[0] !== '"') {
      yield match[0]
      continue
    }
    // Scanned, not matched: a regular expression runs out of stack on a string of many megabytes.
    let end = match.index + 1
    while (text[end] !== '"') end += text[end] === '\\' ? 2 : 1
    other.lastIndex = end + 1
    yield text.slice(match.index, end + 1)
  }
}

/** Lays a valid document out as `JSON.stringify(value, null, 2)` does, keeping every number as it is written. */
export function formatSource(text: string): string {
  let out = ''
  let depth = 0
  let previous = ''
  const line = () => '\n' + '  '.repeat(depth)
  for (const token of tokens(text)) {
    if (token === '}' || token === ']') {
      depth--
      if (previous !== '{' && previous !== '[') out += line()
    } else if (previous === '{' || previous === '[' || previous === ',') {
      out += line()
    }
    out += token === ':' ? ': ' : token.includes('\\') ? JSON.stringify(JSON.parse(token)) : token
    if (token === '{' || token === '[') depth++
    previous = token
  }
  return out
}

/** Significant digits and exponent, so `1.0`, `1` and `10e-1` compare equal. */
function decimal(text: string): string {
  const match = /^-?(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text)
  if (!match) return text
  const digits = (match[1] + (match[2] ?? '')).replace(/^0+/, '')
  const significant = digits.replace(/0+$/, '')
  return significant && `${significant}e${Number(match[3] ?? 0) - (match[2]?.length ?? 0) + digits.length - significant.length}`
}

/** Whether the double nearest to `token` reads as `token` again, also in the 17 digits some serializers print. */
function exact(token: string): boolean {
  const written = decimal(token)
  const value = Number(token)
  // Integer IDs must survive the actual JSON serialization, even if toPrecision can reproduce the input.
  if (Number.isInteger(value)) return written === decimal(String(value))
  const digits = written.indexOf('e')
  return written === decimal(String(value)) || (digits > 0 && digits <= 17 && written === decimal(value.toPrecision(digits)))
}

/** True when a number of a valid document changes once parsed: a 64-bit id, more digits than a double holds, `1e400`. */
export function losesPrecision(text: string): boolean {
  for (const token of tokens(text)) {
    if (/^[-\d]/.test(token) && !exact(token)) return true
  }
  return false
}
