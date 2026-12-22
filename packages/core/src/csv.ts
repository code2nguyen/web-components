/** Delimited text (CSV, TSV), read as RFC 4180 describes it. No DOM: usable in a worker and on a server. */

const DELIMITERS = [',', ';', '\t', '|']

/**
 * Where the first line of `text` ends after `from`, and how often each delimiter splits it. A quote counts only at the
 * start of a cell, as when the cells are read: in `Pipe 12";4` it is an inch mark.
 */
function scanLine(text: string, from: number): { end: number; counts: Record<string, number> } {
  const counts: Record<string, number> = Object.fromEntries(DELIMITERS.map((delimiter) => [delimiter, 0]))
  let quoted = false
  let start = true
  let end = from
  for (; end < text.length; end++) {
    const char = text[end]
    if (quoted) {
      if (char !== '"') continue
      if (text[end + 1] === '"') end++
      else quoted = false
    } else if (char === '\n' || char === '\r') break
    else if (char === '"' && start) quoted = true
    else if (char in counts) {
      counts[char]++
      start = true
      continue
    }
    // Lenient about `, "Lyon; Paris"`, which is one quoted text to whoever wrote it.
    start &&= char === ' '
  }
  return { end, counts }
}

/** `1,5`, with its sign, currency or unit, and its thousands: `1.234,50 €`. */
const AMOUNT = /^[^\d,]{0,5}\d+(?:[ \u00a0\u202f.'’]\d{3})*,\d+[^\d,]{0,5}$/
const mostFrequent = (counts: Record<string, number>, delimiters = DELIMITERS) =>
  delimiters.reduce((best, delimiter) => (counts[delimiter] > counts[best] ? delimiter : best))

/** The delimiter that splits the first line into the most fields, ignoring quoted text. Comma on a tie. */
export function detectDelimiter(text: string): string {
  return mostFrequent(scanLine(text, text.charCodeAt(0) === 0xfeff ? 1 : 0).counts)
}

/** The lines after the header, ten at most, that say which delimiter it has. */
function sampleLines(text: string, from: number): { line: string; counts: Record<string, number> }[] {
  const lines = []
  while (from < text.length && lines.length < 10) {
    const { end, counts } = scanLine(text, from)
    // A quoted text says nothing.
    const line = text.slice(from, end).replace(/"[^"]*"/g, '')
    if (text.slice(from, end).trim()) lines.push({ line, counts })
    from = end + 1
  }
  return lines
}

/**
 * The delimiter that splits the next lines into as many cells as the header, if there is one: the most frequent of
 * them, but not the comma where it is the decimal mark of the cells that another one makes, `1,5;2,5`.
 */
function steadyDelimiter(lines: ReturnType<typeof sampleLines>, header: Record<string, number>, delimiters: string[], decimal?: string): string | undefined {
  let steady = delimiters.filter((delimiter) => header[delimiter] > 0 && lines.every(({ counts }) => counts[delimiter] === header[delimiter]))
  if (!lines.length) return undefined
  // The header is no evidence: `Amount, EUR` has a comma too.
  const decimals = (delimiter: string) =>
    delimiter !== ',' && lines.every(({ line }) => line.split(delimiter).every((cell) => !cell.includes(',') || AMOUNT.test(cell)))
  if (steady.includes(',') && steady.some((delimiter) => (decimal === ',' ? delimiter !== ',' : decimals(delimiter))))
    steady = steady.filter((delimiter) => delimiter !== ',')
  // On a tie, the comma is more often part of a text (`Doe, J;5`) than a semicolon or a tab is.
  const order = [';', '\t', ',', '|'].filter((delimiter) => steady.includes(delimiter))
  return order.length ? mostFrequent(header, order) : undefined
}

/**
 * The delimiter of the header line, which a title or blank lines may precede. `headerRow` counts rows from 0, as
 * {@link readCsv} returns them; without it, the header is the first line that is not blank. `decimal` is the mark of
 * the numbers in the file, which is then a delimiter only when nothing else splits the lines, and they are not one amount each.
 */
export function detectHeaderDelimiter(text: string, { headerRow, decimal }: { headerRow?: number; decimal?: string } = {}): string {
  const delimiters = DELIMITERS.filter((delimiter) => delimiter !== decimal)
  let skip = headerRow ?? 0
  for (let from = text.charCodeAt(0) === 0xfeff ? 1 : 0; from < text.length;) {
    const { end, counts } = scanLine(text, from)
    const line = text.slice(from, end)
    // An empty line is not a row. One of spaces is, but it is not the header unless `headerRow` says so.
    // Nor is `""`, a cell that is empty.
    if (line !== '""' && (headerRow === undefined ? line.trim() : line) && skip-- === 0) {
      const lines = sampleLines(text, end + 1)
      // The decimal mark can still be the delimiter, with the numbers in quotes: `2024,2025`, then `"1,5","2,5"`. Not
      // when nothing else splits the header and each line is one amount: `Price, EUR`, then `1,5`.
      // `id,count` is two names, though.
      const one =
        !delimiters.some((delimiter) => counts[delimiter]) &&
        (AMOUNT.test(line) || !/,(?! )/.test(line)) &&
        (lines.length ? lines.every((next) => !next.line.includes(',') || AMOUNT.test(next.line)) : AMOUNT.test(line))
      const candidates = decimal && counts[decimal] && !one ? [...delimiters, decimal] : delimiters
      const steady = steadyDelimiter(lines, counts, candidates, decimal)
      if (steady) return steady
      const best = mostFrequent(counts, delimiters)
      return counts[best] || !decimal || !counts[decimal] || one ? best : decimal
    }
    from = end + 1
  }
  return delimiters[0]
}

export interface ReadCsvOptions {
  /** Default: detected from the first line. */
  delimiter?: string
  /**
   * Stop after this many rows, header included. Rows of blank cells (`,,,`) do not count: a spreadsheet writes thousands
   * of them for formatted, empty rows. They are returned as `[]`.
   */
  maxRows?: number
}

export interface ReadCsvResult {
  rows: string[][]
  /** The text ended inside a quoted cell: a quote is missing, and the last cell holds everything after it. */
  unterminated: boolean
  /** `maxRows` was reached with text left to read. */
  truncated: boolean
}

/** {@link parseCsv} with a row limit, and a report of what stopped or spoiled the read. */
export function readCsv(text: string, options: ReadCsvOptions = {}): ReadCsvResult {
  const { delimiter = detectDelimiter(text), maxRows = Infinity } = options
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let counted = 0
  const endRow = () => {
    row.push(cell)
    if (row.length > 1 || row[0] !== '') {
      if (maxRows === Infinity || row.some((value) => value.trim())) {
        rows.push(row)
        counted++
      } else rows.push([])
    }
    row = []
    cell = ''
  }
  for (let i = 0; i < source.length; i++) {
    if (counted >= maxRows) return { rows, unterminated: false, truncated: true }
    const char = source[i]
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += char
    } else if (char === '"' && cell === '') quoted = true
    else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++
      endRow()
    } else cell += char
  }
  if (cell !== '' || row.length) endRow()
  return { rows, unterminated: quoted, truncated: false }
}

/**
 * Splits delimited text into rows of cells, as RFC 4180 reads it: a quoted cell may hold the delimiter, line breaks
 * and doubled quotes. The delimiter is detected from the first line unless given. A byte-order mark and a final line
 * break are dropped, and so are lines that are entirely empty.
 */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  return readCsv(text, { delimiter }).rows
}
