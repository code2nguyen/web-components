import { readSheet } from 'read-excel-file/universal-single-thread'
import type { Grid } from './dataset.ts'
import { DataFileError, tooLarge } from './errors.ts'
import type { DataFileLimits } from './types.ts'
import { readZipDirectory, storeZip, unpackText, type ZipEntry } from './zip.ts'

/** Reads one sheet of an `.xlsx` workbook. Loaded only for such a file. */

interface WorkbookSheet {
  name: string
  hidden: boolean
  /** The path of its XML in the archive, when it is a sheet of cells (not a chart). */
  path?: string
}

/** What a number is when its format shows a date, a time of day (`h:mm`) or a duration (`[h]:mm`). */
type TimeKind = 'date' | 'time' | 'duration'

interface Workbook {
  sheets: WorkbookSheet[]
  date1904: boolean
  timeStyles: Map<string, TimeKind>
  sharedStrings: ZipEntry | undefined
}

export interface XlsxSheet {
  sheets: string[]
  sheet: string
  grid: Grid
  errorCells: number
  missingResults: number
  /** Indexes of rows that are not blank, though the grid has nothing in them. */
  keptRows: ReadonlySet<number>
}

const malformed = (message: string, cause?: unknown) => new DataFileError('malformed', message, { cause })

const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodeXml(text: string): string {
  return text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (match, hex?: string, decimal?: string, name?: string) => {
    if (name) return NAMED_ENTITIES[name] ?? match
    const code = hex ? parseInt(hex, 16) : Number(decimal)
    return code <= 0x10ffff ? String.fromCodePoint(code) : match
  })
}

/** How Excel writes a character that XML cannot hold. */
const unescapeName = (name: string) => name.replace(/_x([\da-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

/** Not a regular expression: `<!--` repeated and never closed would make one take quadratic time. */
function withoutComments(xml: string): string {
  let text = ''
  let from = 0
  for (let open = xml.indexOf('<!--'); open >= 0; open = xml.indexOf('<!--', from)) {
    text += xml.slice(from, open)
    const close = xml.indexOf('-->', open + 4)
    if (close < 0) return text
    from = close + 3
  }
  return text + xml.slice(from)
}

/** The same XML without comments and CDATA, in which the parser loses text. */
function plainText(xml: string): string {
  let text = ''
  let from = 0
  for (let open = xml.indexOf('<!'); open >= 0; open = xml.indexOf('<!', from)) {
    const cdata = xml.startsWith('<![CDATA[', open)
    if (!cdata && !xml.startsWith('<!--', open)) throw malformed('The texts of the workbook are not plain XML.')
    const start = open + (cdata ? 9 : 4)
    const close = xml.indexOf(cdata ? ']]>' : '-->', start)
    if (close < 0) throw malformed('The texts of the workbook are cut short.')
    text += xml.slice(from, open)
    if (cdata) text += xml.slice(start, close).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    from = close + 3
  }
  return text + xml.slice(from)
}

/** The attributes of each `<name …>` element, by local name. For the two small index files of a workbook only. */
function elements(xml: string, name: string): Record<string, string>[] {
  return [...withoutComments(xml).matchAll(new RegExp(`<(?:[\\w.-]+:)?${name}(?=[\\s/>])((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>`, 'g'))].map((element) => {
    const attributes: Record<string, string> = Object.create(null)
    for (const [, key, double, single] of element[1].matchAll(/(?:^|\s)(?:[\w.-]+:)?([\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attributes[key] = decodeXml(double ?? single)
    }
    return attributes
  })
}

type Unpack = (entry: ZipEntry, onText: (text: string) => void) => Promise<void>

async function entryText(unpack: Unpack, entry: ZipEntry): Promise<string> {
  let text = ''
  await unpack(entry, (chunk) => (text += chunk))
  return text
}

/** The path in the archive that a relation of the file `from` points to. */
function resolvePath(from: string, target: string): string | undefined {
  try {
    return decodeURIComponent(new URL(target, `http://archive/${from}`).pathname.slice(1))
  } catch {
    return undefined
  }
}

async function readRelations(unpack: Unpack, entries: Map<string, ZipEntry>, from: string): Promise<{ id: string; type: string; path: string }[] | undefined> {
  const entry = entries.get(from.replace(/[^/]*$/, '_rels/$&.rels').toLowerCase())
  if (!entry) return undefined
  return elements(await entryText(unpack, entry), 'Relationship').flatMap(({ Id, Type, Target }) => {
    const path = Target && resolvePath(from, Target)
    return Type && path ? [{ id: Id, type: Type.slice(Type.lastIndexOf('/') + 1), path }] : []
  })
}

async function readWorkbook(unpack: Unpack, entries: Map<string, ZipEntry>): Promise<Workbook> {
  // Nearly always `xl/workbook.xml`, but the root of the archive says.
  const main = (await readRelations(unpack, entries, ''))?.find(({ type }) => type === 'officeDocument')?.path
  const workbookPath = main && entries.has(main.toLowerCase()) ? main : 'xl/workbook.xml'
  const workbook = entries.get(workbookPath.toLowerCase())
  const xml = workbook ? await entryText(unpack, workbook) : ''
  if (!elements(xml, 'workbook').length) throw new DataFileError('unsupported-format', 'The archive is not an .xlsx workbook.')
  const relations = await readRelations(unpack, entries, workbookPath)
  if (!relations) throw malformed('The workbook does not list its sheets.')
  const paths = new Map<string, string>()
  for (const { id, type, path } of relations) {
    if (type !== 'worksheet') continue
    if (paths.has(id)) throw malformed(`The workbook uses the relation "${id}" twice.`)
    paths.set(id, path)
  }
  const part = (type: string, usual: string) => entries.get((relations.find((relation) => relation.type === type)?.path ?? usual).toLowerCase())
  const styles = part('styles', 'xl/styles.xml')
  const sheets = elements(xml, 'sheet')
    .filter(({ name }) => name)
    .map(({ name, id, state }) => ({ name: unescapeName(name), hidden: state === 'hidden' || state === 'veryHidden', path: paths.get(id) }))
  return {
    sheets,
    date1904: ['1', 'true'].includes(elements(xml, 'workbookPr')[0]?.date1904),
    timeStyles: styles ? readTimeStyles(await entryText(unpack, styles)) : new Map(),
    sharedStrings: part('sharedStrings', 'xl/sharedStrings.xml'),
  }
}

function pickSheet(sheets: WorkbookSheet[], wanted: string | number | undefined): WorkbookSheet & { path: string } {
  const cells = sheets.filter((sheet) => sheet.path)
  const sheet =
    wanted === undefined
      ? (cells.find(({ hidden }) => !hidden) ?? cells[0])
      : typeof wanted === 'number'
        ? sheets[wanted]
        : sheets.find(({ name }) => name === wanted)
  if (!sheet?.path) {
    throw new DataFileError('sheet-not-found', wanted === undefined ? 'The workbook has no sheet with cells.' : `The workbook has no sheet ${wanted}.`)
  }
  return { ...sheet, path: sheet.path }
}

const NAME = '[^\\s<>/"\'=]+'
const ATTRIBUTE = new RegExp(`(${NAME})\\s*=\\s*(?:"([^"<]*)"|'([^'<]*)')`, 'g')
/** An opening, closing or empty tag, or the XML declaration. Not a comment, CDATA or an instruction, which can hold text that looks like tags. */
const TAG = new RegExp(`<(/|\\?(?=xml\\s))?((?![!?])${NAME})((?:\\s+${NAME}\\s*=\\s*(?:"[^"<]*"|'[^'<]*'))*)\\s*([/?]?)>`, 'y')
const MAX_TAG_LENGTH = 64 * 1024

function columnNumber(letters: string): number {
  let number = 0
  for (let i = 0; i < letters.length; i++) number = number * 26 + letters.charCodeAt(i) - 64
  return number
}

/**
 * Follows the addresses of the cells of a sheet without keeping the cells. The parser makes a full grid, from the first
 * cell to the last row and column that hold something, so a file of a few hundred bytes with one cell at `XFD1048576`
 * would need 17 billion of them. `count` is the size of that grid.
 *
 * It reads the tags strictly and refuses what it does not understand (a comment, CDATA, a `<` in an attribute): a cell
 * the parser sees and this does not would defeat it. No spreadsheet application writes any of these in a sheet.
 */
export class SheetExtent {
  errorCells = 0
  /** Formulas without the result that a spreadsheet application saves with them. */
  missingResults = 0
  /** The rows of both, by index: the parser returns nothing for these cells, but the rows are not blank. */
  readonly keptRows = new Set<number>()
  /** The cells whose number is a date or a time, as `[row, column]` indexes. */
  readonly timeCells: [row: number, column: number, kind: TimeKind][] = []
  maxStyle = 0
  readonly #timeStyles: ReadonlyMap<string, TimeKind>
  /** The start of a tag cut by the end of a chunk. */
  #rest = ''
  #row = 0
  #column = 0
  #maxRow = 0
  /** The row says which one it is, or its first cell has. */
  #rowKnown = false
  #lastRow = 0
  #lastColumn = 0
  /** Whether there is text since the last tag, and what the current cell holds. */
  #text = false
  /** Before, in or after the rows. */
  #part: 'head' | 'data' | 'tail' = 'head'
  #formula = false
  #value = false
  #type: string | undefined

  constructor(timeStyles: ReadonlyMap<string, TimeKind> = new Map()) {
    this.#timeStyles = timeStyles
  }

  get count(): number {
    return this.#lastRow * this.#lastColumn
  }

  /** Takes the next chunk of the sheet, and returns what it adds to the rows: all that the parser is to see. */
  add(chunk: string): string {
    // What follows the rows has elements of the same names: the anchor of a button has a `row`.
    if (this.#part === 'tail') return ''
    const text = this.#rest + chunk
    this.#rest = ''
    // Text between two tags is skipped as it comes: carried over, a long one would be read again for every chunk.
    let from = 0
    let data = this.#part === 'data' ? 0 : text.length
    for (let at = text.indexOf('<'); at >= 0;) {
      if (at > from) this.#text = true
      // The parser does not see what precedes the rows. Among them, a comment would hide cells from one of the two.
      const [open, end] = text.startsWith('<?', at) ? ['<?', '?>'] : ['<!--', '-->']
      if (this.#part === 'head' && text.startsWith(open, at)) {
        const close = text.indexOf(end, at + open.length)
        if (close < 0) {
          this.#rest = open + text.slice(Math.max(at + open.length, text.length - 2))
          return ''
        }
        from = close + end.length
        at = text.indexOf('<', from)
        continue
      }
      TAG.lastIndex = at
      const tag = TAG.exec(text)
      if (tag) {
        const [, start, name, attributes, end] = tag
        if ((start === '/' && (attributes || end)) || (end === '?') !== (start === '?')) throw malformed('The sheet is not plain XML.')
        if (start === '?') {
          if (this.#part !== 'head') throw malformed('The sheet is not plain XML.')
        } else if (start) this.#close(name.slice(name.lastIndexOf(':') + 1))
        else this.#open(name.slice(name.lastIndexOf(':') + 1), attributes, end === '/')
        this.#text = false
        if (name.slice(name.lastIndexOf(':') + 1) === 'sheetData') {
          if (start || end) {
            this.#part = 'tail'
            return text.slice(data, at)
          }
          this.#part = 'data'
          data = TAG.lastIndex
        }
      } else if (text.indexOf('<', at + 1) < 0 && text.length - at <= MAX_TAG_LENGTH) {
        this.#rest = text.slice(at)
        return text.slice(data, at)
      } else throw malformed('The sheet is not plain XML.')
      from = TAG.lastIndex
      at = text.indexOf('<', from)
    }
    if (text.length > from) this.#text = true
    return text.slice(data)
  }

  end(): void {
    if (this.#part !== 'tail') throw malformed('The sheet is cut short.')
  }

  #close(element: string): void {
    if (element === 'v' && this.#text) this.#value = true
    if (element !== 'c' || !this.#formula || this.#value) return
    this.missingResults++
    this.keptRows.add(this.#row - 1)
    this.#formula = false
  }

  #open(element: string, attributes: string, empty: boolean): void {
    if (this.#part !== 'data') return
    if (element === 'f') this.#formula = true
    // A cell with nothing in it, or a formula alone, is an empty one: Excel writes styled ones far past the data.
    else if (element !== 'c' && element !== 'row') {
      this.#lastRow = Math.max(this.#lastRow, this.#row)
      this.#lastColumn = Math.max(this.#lastColumn, this.#column)
    }
    // The result of a formula can be an empty text.
    if (element === 'v' && this.#type === 'str') this.#value = true
    if (element !== 'c' && element !== 'row') return
    let address: string | undefined
    let type: string | undefined
    let style: string | undefined
    for (const [, attribute, double, single] of attributes.matchAll(ATTRIBUTE)) {
      const value = double ?? single
      // The parser drops the prefix of an attribute too.
      const local = attribute.slice(attribute.lastIndexOf(':') + 1)
      if (local === 'r') {
        if (address !== undefined) throw malformed('A cell has two addresses.')
        address = value
      } else if (element === 'c' && local === 't') {
        if (type !== undefined) throw malformed('A cell has two types.')
        type = value
      } else if (element === 'c' && local === 's') {
        // Excel has room for 65,490 styles.
        if (style !== undefined || !/^\d{1,5}$/.test(value)) throw malformed('A cell has an invalid style.')
        style = String(Number(value))
        this.maxStyle = Math.max(this.maxStyle, Number(value))
      }
    }
    if (element === 'row') {
      this.#rowKnown = address !== undefined
      this.#moveTo(address === undefined ? this.#maxRow + 1 : /^\d{1,7}$/.test(address) ? Number(address) : NaN, 0)
      return
    }
    let column = this.#column + 1
    if (address === undefined) this.#moveTo(this.#row || 1, column)
    else {
      const parts = /^([A-Z]{1,3})(\d{1,7})$/.exec(address)
      column = parts ? columnNumber(parts[1]) : NaN
      const row = parts ? Number(parts[2]) : NaN
      // The parser would put it in the row that holds it, wherever it says it is.
      if (this.#rowKnown && row !== this.#row) throw malformed('A cell is not in its row.')
      this.#moveTo(row, column)
    }
    this.#rowKnown = true
    if (empty) return
    this.#formula = false
    this.#value = false
    this.#type = type
    if (type === 'e') {
      this.errorCells++
      this.keptRows.add(this.#row - 1)
    }
    const kind = type === undefined || type === 'n' ? this.#timeStyles.get(style ?? '0') : undefined
    if (kind) this.timeCells.push([this.#row - 1, column - 1, kind])
  }

  #moveTo(row: number, column: number): void {
    // The size of a sheet in Excel.
    if (!(row >= 1 && row <= 1_048_576 && column <= 16_384)) throw malformed('A cell has an invalid address.')
    if (row !== this.#row) {
      this.#column = 0
      this.#row = row
      this.#maxRow = Math.max(this.#maxRow, row)
    }
    this.#column = Math.max(this.#column, column)
  }
}

/** The formats that a workbook uses by number, without describing them. Some depend on the language: those are dates. */
function builtInKind(id: number): TimeKind | undefined {
  if (id === 46) return 'duration'
  if ((id >= 18 && id <= 21) || id === 45 || id === 47) return 'time'
  return (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58) || (id >= 71 && id <= 81) ? 'date' : undefined
}

function formatKind(code: string): TimeKind | undefined {
  // The longest one that Excel takes. Longer, some of these expressions would take quadratic time.
  if (code.length > 255) return undefined
  // Without its literal text.
  const sections = code.replace(/"[^"]*"|[\\_*]./g, ' ').split(';')
  // The first is for positive numbers, unless they have conditions: `[<1]h:mm;d/m/y`. A date below 1 is read as a time.
  const kinds = sections.map(sectionKind)
  return /\[[<>=]/.test(code) && kinds.includes('date') ? 'date' : kinds[0]
}

function sectionKind(format: string): TimeKind | undefined {
  if (/\[(?:h+|m+|s+)\]/i.test(format)) return 'duration'
  // Nor its colour, currency and language, nor the fraction of its seconds, whose point may have been a literal: `ss\.000`.
  const letters = format.replace(/\[[^\]]*\]/g, ' ').replace(/(s\s*)[.,]?\s*0+/gi, '$1')
  if (/[0#?]/.test(letters) || !/[ymdhs]/i.test(letters) || /general|standard/i.test(letters)) return undefined
  return /[hs]/i.test(letters) && !/[yd]/i.test(letters) ? 'time' : 'date'
}

/** The cell styles that make a number a date or a time, by index. */
function readTimeStyles(xml: string): Map<string, TimeKind> {
  // Within its list only: the formats of conditional formatting (`<dxfs>`) use the same names, and numbers of their own.
  const list = (parent: string, name: string) => {
    const [, after = ''] = xml.split(new RegExp(`<(?:[\\w.-]+:)?${parent}(?=[\\s>])`))
    return elements(after.split(new RegExp(`</(?:[\\w.-]+:)?${parent}>`))[0], name)
  }
  const codes = new Map(list('numFmts', 'numFmt').map(({ numFmtId, formatCode }) => [Number(numFmtId), formatCode]))
  const base = list('cellStyleXfs', 'xf')
  const kinds = new Map<string, TimeKind>()
  list('cellXfs', 'xf').forEach(({ numFmtId, xfId }, index) => {
    const id = Number(numFmtId ?? base[Number(xfId)]?.numFmtId)
    const code = codes.get(id)
    const kind = code === undefined ? builtInKind(id) : formatKind(code)
    if (kind) kinds.set(String(index), kind)
  })
  return kinds
}

const DAY = 24 * 60 * 60 * 1000

/** Excel keeps 15 digits, which can put a time of today a few milliseconds off a whole second. */
function toMilliseconds(days: number): number {
  const seconds = Math.round(days * 86_400)
  return Math.abs(days * 86_400 - seconds) < 0.005 ? seconds * 1000 : Math.round(days * DAY)
}

/** `36:00:00` for a day and a half. */
function clock(days: number): string {
  const total = toMilliseconds(days)
  const pad = (value: number, length = 2) => String(Math.floor(value)).padStart(length, '0')
  const size = Math.abs(total)
  const fraction = size % 1000 ? `.${pad(size % 1000, 3)}` : ''
  return `${total < 0 ? '-' : ''}${pad(size / 3_600_000)}:${pad((size / 60_000) % 60)}:${pad((size / 1000) % 60)}${fraction}`
}

/** A number as its format shows it. */
function fromSerial(serial: number, kind: TimeKind, date1904: boolean): Date | string | number | null {
  if (kind === 'duration') return clock(serial)
  // Not a date from the year 100 to 9999, but a number in a cell with the wrong format: Excel shows `#####`.
  if (serial < -657_434 || serial >= (date1904 ? 2_957_004 : 2_958_466)) return serial
  // Day 0 of Excel is no date. Nothing is what a formula that points to an empty cell gives, and else the cell holds a time.
  if (kind === 'date' && serial === 0 && !date1904) return null
  // Excel shows a time below zero, -6:00, in a workbook that counts from 1904.
  if (kind === 'time' && serial < 0) return clock((toMilliseconds(serial) % DAY) / DAY)
  if (kind === 'time' || (!date1904 && serial > 0 && serial < 1)) return clock((toMilliseconds(serial - Math.floor(serial)) % DAY) / DAY)
  // Excel counts a 29 February 1900 that did not exist, so its days are one off until then. Only LibreOffice goes below 0.
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : serial >= 0 && serial < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30)
  return new Date(epoch + toMilliseconds(serial))
}

/** Libraries write identifiers as numbers that are too long for one: those stay text, as in a CSV. */
function readCellNumber(text: string): number | string {
  const number = Number(text)
  if (Number.isNaN(number)) throw malformed('A cell has an invalid number.')
  return /^-?\d{16,}$/.test(text) && !Number.isSafeInteger(number) ? text : number
}

const RELATIONS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const WORKBOOK = `<workbook xmlns:r="${RELATIONS}"><sheets><sheet name="S" sheetId="1" r:id="s"/></sheets></workbook>`
const WORKBOOK_RELATIONS = `<Relationships>${[
  ['s', 'worksheet', 'sheet.xml'],
  ['t', 'sharedStrings', 'strings.xml'],
  ['u', 'styles', 'styles.xml'],
]
  .map(([id, type, target]) => `<Relationship Id="${id}" Type="${RELATIONS}/${type}" Target="${target}"/>`)
  .join('')}</Relationships>`

export async function readXlsx(bytes: Uint8Array<ArrayBuffer>, wanted: string | number | undefined, limits: Required<DataFileLimits>): Promise<XlsxSheet> {
  const entries = readZipDirectory(bytes)
  // Counted by what is unpacked, not by name: any entry can be named as the sheet. The rest, images and the like, stays packed.
  let unpacked = 0
  const unpack: Unpack = (entry, onText) => {
    unpacked += entry.size
    if (unpacked > limits.unpackedBytes) throw tooLarge('unpackedBytes', limits.unpackedBytes)
    return unpackText(bytes, entry, onText)
  }

  const workbook = await readWorkbook(unpack, entries)
  const { name, path } = pickSheet(workbook.sheets, wanted)
  const entry = entries.get(path.toLowerCase())
  if (!entry) throw malformed(`The sheet "${name}" is missing from the workbook.`)
  const extent = new SheetExtent(workbook.timeStyles)
  // Room for what does not count towards the limit: the header, blank rows and columns.
  const allocation = limits.cells * 4
  const check = () => {
    // The parser makes a cell for each empty one in between, so a note far from the data costs as much as data there.
    if (extent.count > allocation) {
      const message = `The cells of the sheet are too far apart: from A1 to the last one, it spans more than ${allocation} cells.`
      throw new DataFileError('too-large', message, { limit: 'cells' })
    }
  }
  const encoder = new TextEncoder()
  const sheetXml: Uint8Array<ArrayBuffer>[] = []
  await unpack(entry, (text) => {
    sheetXml.push(encoder.encode(extent.add(text)))
    check()
  })
  extent.end()
  check()

  // The parser gets a workbook made of what was checked, not the file: a crafted one can have two readers find different
  // sheets under one name, or different entries under one path. It gets no date style either, so it returns the numbers.
  const files: [string, Uint8Array<ArrayBuffer>[]][] = [
    ['xl/workbook.xml', [encoder.encode(WORKBOOK)]],
    ['xl/_rels/workbook.xml.rels', [encoder.encode(WORKBOOK_RELATIONS)]],
    ['xl/styles.xml', [encoder.encode(`<styleSheet><cellXfs>${'<xf/>'.repeat(extent.maxStyle + 1)}</cellXfs></styleSheet>`)]],
    ['xl/sheet.xml', [encoder.encode('<worksheet><sheetData>'), ...sheetXml, encoder.encode('</sheetData></worksheet>')]],
  ]
  if (workbook.sharedStrings) {
    files.push(['xl/strings.xml', [encoder.encode(plainText(await entryText(unpack, workbook.sharedStrings)))]])
  }
  let grid: Grid
  try {
    grid = (await readSheet(storeZip(files), 1, { trim: false, parseNumber: readCellNumber })) as Grid
  } catch (error) {
    throw malformed('The workbook cannot be read.', error)
  }
  for (const [row, column, kind] of extent.timeCells) {
    const cell = grid[row]?.[column]
    if (typeof cell === 'number') grid[row][column] = fromSerial(cell, kind, workbook.date1904)
  }
  // The parser leaves out the blank rows at the end.
  for (const row of extent.keptRows) while (grid.length <= row) grid.push([])
  const { errorCells, missingResults, keptRows } = extent
  return { sheets: workbook.sheets.map((sheet) => sheet.name), sheet: name, grid, errorCells, missingResults, keptRows }
}
