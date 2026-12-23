import { tooLarge } from './errors.ts'
import type { DataFileColumn, DataFileColumnType, DataFileLimits, DataFileRow, DataFileValue, DataFileWarning, ReadDataFileOptions } from './types.ts'

/** A cell as a parser returns it. A CSV cell is always a string. */
export type Cell = string | number | boolean | Date | null
export type Grid = (Cell | undefined)[][]

type DatasetOptions = Pick<ReadDataFileOptions, 'headerRow' | 'types' | 'decimal' | 'dateOrder'> & {
  limits: Required<DataFileLimits>
  /** The cells are text whose type is to be found (CSV). A workbook says what each cell is, and is believed. */
  infer: boolean
  /** The cells of a CSV are separated by `;`, as they are where the comma is the decimal mark. */
  semicolons?: boolean
  /** Indexes in the grid of rows to keep though they are blank. */
  keptRows?: ReadonlySet<number>
}

/** Nothing but text is this long. Many cells of a workbook can share one text: each must not cost its length. */
const LONG = 1000

function blankTest() {
  const known = new Map<string, boolean>()
  return (cell: Cell | undefined): cell is null | undefined | '' => {
    if (cell === null || cell === undefined) return true
    if (typeof cell !== 'string') return false
    if (cell.length < LONG) return !cell.trim()
    let blank = known.get(cell)
    if (blank === undefined) known.set(cell, (blank = !cell.trim()))
    return blank
  }
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0')

/** Excel has no time zone: the parser returns the clock time of a cell as UTC. */
function dateParts(date: Date): { date: string; time: string } {
  const [day, time] = date.toISOString().split('T')
  return { date: day, time: time.replace(/(?:\.000)?Z$/, '') }
}

function toText(cell: Cell): string {
  if (!(cell instanceof Date)) return String(cell)
  if (Number.isNaN(cell.getTime())) return ''
  const { date, time } = dateParts(cell)
  // A time without a date, in a cell that holds its date as text: the parser gives it day 0 of Excel.
  if (date === '1899-12-31') return time
  return time === '00:00:00' ? date : `${date}T${time}`
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const DATE_TIME = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2})(:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})?$/

/** Whether `YYYY-MM-DD` is a day of the calendar: `Date` turns 31 February into 3 March. */
function realDay(iso: string): boolean {
  const time = Date.parse(iso)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === iso
}

function readDate(text: string, order: DatasetOptions['dateOrder']): string | undefined {
  if (DATE.test(text)) return realDay(text) ? text : undefined
  const parts = order && /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4})$/.exec(text)
  if (!parts) return undefined
  const [day, month] = order === 'dmy' ? [parts[1], parts[3]] : [parts[3], parts[1]]
  const iso = `${parts[4]}-${pad(Number(month))}-${pad(Number(day))}`
  return realDay(iso) ? iso : undefined
}

function readDateTime(text: string, order: DatasetOptions['dateOrder']): string | undefined {
  // `2026-03-15 9:30 PM`, or `3/4/2026 9:30 PM` when the order of the day and the month is known.
  const local = /^(\S+)[ T](\d{1,2})(:\d{2}(?::\d{2}(?:\.\d+)?)?)(?: ?([ap])m)?$/i.exec(text)
  const day = local && readDate(local[1], order)
  if (day) {
    const half = local[4]?.toLowerCase()
    let hour = Number(local[2])
    if (half && (hour < 1 || hour > 12)) return undefined
    if (half) hour = (hour % 12) + (half === 'p' ? 12 : 0)
    text = `${day}T${pad(hour)}${local[3]}`
  }
  const parts = DATE_TIME.exec(text)
  if (!parts || !realDay(parts[1])) return undefined
  const zone = parts[4] ?? ''
  const offset = zone && zone !== 'Z' && !zone.includes(':') ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone
  const iso = `${parts[1]}T${pad(Number(parts[2]))}${parts[3]}${offset}`
  return Number.isFinite(Date.parse(iso)) ? iso : undefined
}

/** Not a regular expression, which would try again from each zero of a long run. */
function withoutFinalZeros(text: string): string {
  let end = text.length
  while (text[end - 1] === '0') end--
  return text.slice(0, end)
}

/**
 * A number, unless reading it as one would lose something: a leading zero or plus (a postal code, a phone number),
 * more digits than a number holds exactly (an account number). `lenient` is for a column declared a number.
 * Spaces between thousands (`1 234,50`) are dropped, but `552 100 554` may be a code: it needs a fraction or `lenient`.
 */
function readNumber(text: string, decimal: '.' | ',', lenient = false): number | undefined {
  if (decimal === ',' && text.includes('.')) return undefined
  const grouped = /^[+-]?\d{1,3}(?:([ \u00a0\u202f])\d{3})(?:\1\d{3})*(?:[.,]\d+)?$/.test(text)
  if (grouped && (lenient || text.includes(decimal))) text = text.replace(/[ \u00a0\u202f]/g, '')
  const point = decimal === ',' ? text.replace(',', '.') : text
  // `1E5` can be a code. With a point or a negative exponent, it is how programs write a number.
  const pattern = lenient ? /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i : /^-?(?:0|[1-9]\d*)(?:\.\d+(?:e[+-]?\d+)?|e-\d+)?$/i
  if (!pattern.test(point)) return undefined
  const number = Number(point)
  // A number holds 15 digits exactly. Programs write 17 for a fraction (0.30000000000000004), but a longer integer is a code.
  const [mantissa] = point.toLowerCase().split('e')
  const fraction = mantissa.includes('.')
  const digits = (fraction ? withoutFinalZeros(mantissa) : mantissa).replace(/\D/g, '').replace(/^0+/, '').length
  const whole = mantissa.split('.')[0].replace('-', '').length
  if (!lenient && (whole > 15 || digits > (fraction ? 17 : 15))) return undefined
  return Number.isFinite(number) ? number : undefined
}

function readBoolean(text: string): boolean | undefined {
  const lower = text.toLowerCase()
  return lower === 'true' ? true : lower === 'false' ? false : undefined
}

function typeOf(cell: Cell, options: DatasetOptions): DataFileColumnType {
  if (typeof cell === 'number') return 'number'
  if (typeof cell === 'boolean') return 'boolean'
  if (cell instanceof Date) {
    const text = toText(cell)
    return DATE.test(text) ? 'date' : text.includes('T') ? 'datetime' : 'text'
  }
  if (!options.infer || (typeof cell === 'string' && cell.length > LONG)) return 'text'
  const text = String(cell).trim()
  if (readNumber(text, options.decimal ?? '.') !== undefined) return 'number'
  if (readBoolean(text) !== undefined) return 'boolean'
  if (readDate(text, options.dateOrder)) return 'date'
  return readDateTime(text, options.dateOrder) ? 'datetime' : 'text'
}

/** `undefined`: the cell does not fit the type. */
function convert(cell: Cell, type: DataFileColumnType, options: DatasetOptions): DataFileValue | undefined {
  if (type === 'text') return toText(cell)
  if (type === 'number' && typeof cell === 'number') return cell
  if (type === 'boolean' && typeof cell === 'boolean') return cell
  if (typeof cell === 'string' && cell.length > LONG) return undefined
  const text = toText(cell).trim()
  switch (type) {
    case 'number':
      return typeof cell === 'string' ? readNumber(text, options.decimal ?? '.', true) : undefined
    case 'boolean':
      return readBoolean(text)
    case 'date':
      return readDate(text, options.dateOrder) ?? readDateTime(text, options.dateOrder)?.slice(0, 10)
    case 'datetime': {
      const day = readDate(text, options.dateOrder)
      return day ? `${day}T00:00:00` : readDateTime(text, options.dateOrder)
    }
  }
}

function columnOf(field: string, header: string, type: DataFileColumnType): DataFileColumn {
  switch (type) {
    case 'number':
      // No `format`: it would group the digits of a year or an identifier.
      return { field, header, type, filterType: 'number', align: 'end' }
    case 'boolean':
      return { field, header, type, filterType: 'boolean' }
    case 'date':
      // A date without a time is midnight UTC: formatted in the time zone of a viewer in America, it is the day before.
      return { field, header, type, filterType: 'date', format: 'date', formatOptions: { timeZone: 'UTC' } }
    case 'datetime':
      return { field, header, type, filterType: 'date', format: 'datetime' }
    default:
      return { field, header, type, filterType: 'text' }
  }
}

/** `positions` are those of the columns in the file, some of which are empty and left out. */
function fieldNames(headers: string[], positions: number[]): string[] {
  const used = new Set<string>()
  // A repeated header must not take the name a later one has: `a, a, a (2)`.
  const own = new Set(headers)
  return headers.map((header, index) => {
    let base =
      header
        .split('.')
        .map((part) => part.trim())
        .join(' ')
        .trim() || `Column ${positions[index] + 1}`
    // Assigning this key would set the prototype of the row.
    if (base === '__proto__') base = 'proto'
    let field = base
    for (let n = 2; used.has(field) || (field !== header && own.has(field)); n++) field = `${base} (${n})`
    used.add(field)
    return field
  })
}

/** Turns the cells of a file into named, typed columns and one record per row. */
export function buildDataset(grid: Grid, options: DatasetOptions): { columns: DataFileColumn[]; rows: DataFileRow[]; warnings: DataFileWarning[] } {
  const { limits } = options
  const blank = blankTest()
  const warnings: DataFileWarning[] = []
  const headerIndex = options.headerRow ?? grid.findIndex((row, index) => options.keptRows?.has(index) || row.some((cell) => !blank(cell)))
  if (typeof headerIndex === 'number' && headerIndex >= grid.length) warnings.push({ code: 'missing-header', count: 1 })
  const headerCells = headerIndex === false || headerIndex < 0 ? [] : (grid[headerIndex] ?? [])
  const first = headerIndex === false ? 0 : headerIndex < 0 ? grid.length : headerIndex + 1
  const body = grid.slice(first).filter((row, index) => options.keptRows?.has(index + first) || row.some((cell) => !blank(cell)))
  if (body.length > limits.rows) throw tooLarge('rows', limits.rows)

  let width = headerCells.length
  for (const row of body) width = Math.max(width, row.length)
  // Delimiters at the end of each line, or styled cells, leave columns with no header and no value.
  const filled = new Array<boolean>(width).fill(false)
  for (const row of [headerCells, ...body]) for (let i = 0; i < row.length; i++) if (!blank(row[i])) filled[i] = true
  const kept = [...filled.keys()].filter((i) => filled[i])
  if (kept.length > limits.columns) throw tooLarge('columns', limits.columns)
  if (kept.length * body.length > limits.cells) throw tooLarge('cells', limits.cells)

  if (options.infer) {
    const expected = headerIndex === false ? (body[0]?.length ?? 0) : headerCells.length
    const uneven = body.filter((row) => row.length !== expected)
    if (uneven.length) warnings.push({ code: 'uneven-rows', count: uneven.length, row: body.indexOf(uneven[0]) })
  }

  const originals = kept.map((i) => {
    const cell = headerCells[i]
    return blank(cell) ? '' : toText(cell).trim()
  })
  // Each row repeats it as a key.
  const headers = originals.map((header) => header.slice(0, LONG))
  const fields = fieldNames(headers, kept)
  const types = kept.map((source, index) => {
    // By `field`, or by the header as the file has it.
    for (const name of [fields[index], ...(fields.includes(originals[index]) ? [] : [originals[index]])]) {
      if (options.types?.[name] && Object.hasOwn(options.types, name)) return options.types[name]
    }
    let type: DataFileColumnType | undefined
    for (const row of body) {
      const cell = row[source]
      if (blank(cell)) continue
      const next = typeOf(cell, options)
      if (type === undefined || type === next) type = next
      else if ((type === 'date' || type === 'datetime') && (next === 'date' || next === 'datetime')) type = 'datetime'
      else return 'text'
      if (type === 'text') return 'text'
    }
    // `1.234` is 1234 in the countries whose files have semicolons, unless `decimal` says otherwise.
    if (type === 'number' && options.semicolons && options.decimal === undefined) {
      const points = body.map((row) => String(row[source] ?? '').trim()).filter((text) => text.includes('.'))
      if (points.length && points.every((text) => /^-?[1-9]\d{0,2}\.\d{3}$/.test(text))) return 'text'
    }
    return type ?? 'text'
  })

  const invalid = new Map<number, DataFileWarning>()
  const rows = body.map((source, rowIndex) => {
    const row: DataFileRow = {}
    for (let i = 0; i < kept.length; i++) {
      const cell = source[kept[i]]
      if (blank(cell)) {
        row[fields[i]] = null
        continue
      }
      const value = convert(cell, types[i], options)
      row[fields[i]] = value ?? null
      if (value !== undefined) continue
      const warning = invalid.get(i)
      if (warning) warning.count++
      else invalid.set(i, { code: 'invalid-value', count: 1, column: fields[i], row: rowIndex })
    }
    return row
  })

  // Without a header row there was no name to change.
  if (headerIndex !== false) {
    fields.forEach((field, i) => {
      if (field !== originals[i]) warnings.push({ code: 'renamed-column', count: 1, column: field })
    })
  }
  warnings.push(...invalid.values())
  return { columns: kept.map((_, i) => columnOf(fields[i], headers[i] || fields[i], types[i])), rows, warnings }
}
