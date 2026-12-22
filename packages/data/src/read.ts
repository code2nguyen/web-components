import { detectHeaderDelimiter, readCsv } from '@c2n/core/csv.js'
import { buildDataset } from './dataset.ts'
import { DataFileError, tooLarge } from './errors.ts'
import type { DataFile, DataFileLimits, DataFileWarning, ReadDataFileOptions } from './types.ts'

/** The part of the read that a worker can do: everything but the signal. */

export type ParseOptions = Omit<ReadDataFileOptions, 'signal' | 'worker'>

export function resolveLimits(limits: DataFileLimits = {}): Required<DataFileLimits> {
  return {
    bytes: limits.bytes ?? 20 * 1024 * 1024,
    unpackedBytes: limits.unpackedBytes ?? 200 * 1024 * 1024,
    rows: limits.rows ?? 100_000,
    columns: limits.columns ?? 500,
    cells: limits.cells ?? 5_000_000,
  }
}

const startsWith = (bytes: Uint8Array, signature: number[]) => signature.every((byte, i) => bytes[i] === byte)
const isZip = (bytes: Uint8Array) => startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])
/** An OLE container: a legacy `.xls`, or the envelope around an encrypted `.xlsx`. */
const isOle = (bytes: Uint8Array) => startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])

function isEncrypted(bytes: Uint8Array): boolean {
  // The names of the streams of a container are UTF-16.
  const name = [...'EncryptedPackage'].flatMap((char) => [char.charCodeAt(0), 0])
  for (let at = bytes.indexOf(name[0]); at >= 0; at = bytes.indexOf(name[0], at + 1)) {
    if (name.every((byte, i) => bytes[at + i] === byte)) return true
  }
  return false
}

function byteOrderMark(bytes: Uint8Array): string | undefined {
  if (startsWith(bytes, [0xef, 0xbb, 0xbf])) return 'utf-8'
  if (startsWith(bytes, [0xff, 0xfe])) return 'utf-16le'
  if (startsWith(bytes, [0xfe, 0xff])) return 'utf-16be'
  return undefined
}

function decode(bytes: Uint8Array, encoding: string | undefined, warnings: DataFileWarning[]): string {
  const label = encoding ?? byteOrderMark(bytes)
  if (label) return new TextDecoder(label).decode(bytes)
  if (bytes.includes(0)) throw new DataFileError('unsupported-format', 'The file is binary, not text.')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    // What Excel on Windows writes for "CSV (Comma delimited)".
    warnings.push({ code: 'encoding-guessed', count: 1 })
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export async function parseDataFile(blob: Blob, name: string, options: ParseOptions, loadXlsx: () => Promise<typeof import('./xlsx.ts')>): Promise<DataFile> {
  const limits = resolveLimits(options.limits)
  if (blob.size > limits.bytes) throw tooLarge('bytes', limits.bytes)
  const bytes = await blob.arrayBuffer().then(
    (buffer) => new Uint8Array(buffer),
    (cause: unknown) => {
      throw new DataFileError('unreadable', 'The file cannot be read.', { cause })
    },
  )
  const extension = /\.([a-z]+)$/i.exec(name)?.[1].toLowerCase()

  if (isOle(bytes)) {
    if (isEncrypted(bytes)) throw new DataFileError('encrypted', 'The workbook is protected by a password.')
    throw new DataFileError('unsupported-format', 'Legacy .xls workbooks are not supported.')
  }
  if (isZip(bytes) || options.format === 'xlsx' || (!options.format && /^xl/.test(extension ?? ''))) {
    // An "export to Excel" that is an HTML table named `.xls` ends here too.
    if (!isZip(bytes) || (options.format && options.format !== 'xlsx')) throw new DataFileError('unsupported-format', 'The content does not match the format.')
    const { readXlsx } = await loadXlsx()
    const { sheets, sheet, grid, errorCells, missingResults, keptRows } = await readXlsx(bytes, options.sheet, limits)
    const dataset = buildDataset(grid, { ...options, limits, infer: false, keptRows })
    if (errorCells) dataset.warnings.push({ code: 'error-value', count: errorCells })
    if (missingResults) dataset.warnings.push({ code: 'missing-result', count: missingResults })
    return { name, format: 'xlsx', sheets, sheet, ...dataset }
  }

  const warnings: DataFileWarning[] = []
  let text = decode(bytes, options.encoding, warnings)
  // `sep=;` on the first line is an instruction to Excel, not data.
  const separator = /^\ufeff?sep=(.)\r?\n/i.exec(text)
  if (separator) text = text.slice(separator[0].length)
  const tsv = options.format === 'tsv' || (!options.format && (extension === 'tsv' || extension === 'tab'))
  const delimiter =
    options.delimiter ??
    (tsv
      ? '\t'
      : (separator?.[1] ?? detectHeaderDelimiter(text, { headerRow: options.headerRow === false ? undefined : options.headerRow, decimal: options.decimal })))
  // One row past the limit, and the rows up to the header, so that a file at the limit is not refused.
  const maxRows = limits.rows + 1 + (options.headerRow === false ? 0 : (options.headerRow ?? 0) + 1)
  const { rows: grid, unterminated, truncated } = readCsv(text, { delimiter, maxRows })
  if (truncated) throw tooLarge('rows', limits.rows)
  if (unterminated) warnings.push({ code: 'unclosed-quote', count: 1 })
  const dataset = buildDataset(grid, { ...options, limits, infer: true, semicolons: delimiter === ';' })
  return { name, format: tsv ? 'tsv' : 'csv', sheets: [], ...dataset, warnings: [...warnings, ...dataset.warnings] }
}
