/** What {@link readDataFile} takes and returns. */

export type DataFileFormat = 'csv' | 'tsv' | 'xlsx'

/** What a column holds. A column of mixed values is `text`, and all its values are strings. */
export type DataFileColumnType = 'text' | 'number' | 'boolean' | 'date' | 'datetime'

export interface DataFileLimits {
  /** Size of the file. Default 20 MB. */
  bytes?: number
  /** Size of an `.xlsx` once unpacked: it is a zip, and a small one can unpack to gigabytes. Default 200 MB. */
  unpackedBytes?: number
  /** Data rows, header excluded. Default 100,000. */
  rows?: number
  /** Default 500. */
  columns?: number
  /** Rows times columns. Default 5,000,000. The span of a workbook's sheet, empty cells included, may be 4 times that. */
  cells?: number
}

export interface ReadDataFileOptions {
  /** Default: from the content of the file, then its extension. */
  format?: DataFileFormat
  /** Excel only: the sheet, by name or zero-based index. Default: the first sheet that is not hidden. */
  sheet?: string | number
  /**
   * Zero-based index of the row that holds the headers, or `false` when the file has none. Default: the first row that
   * is not empty. Entirely empty lines of a CSV file are not counted.
   */
  headerRow?: number | false
  /** CSV only. Default: detected from the first line, or from a `sep=` line. */
  delimiter?: string
  /**
   * CSV only: any label `TextDecoder` accepts. Default: the byte-order mark, else UTF-8, else (for bytes that are not
   * valid UTF-8) `windows-1252`, with an `encoding-guessed` warning.
   */
  encoding?: string
  /** CSV only: the decimal separator. Default `.`; with `,`, `1,5` is a number and `1.5` is text. */
  decimal?: '.' | ','
  /**
   * CSV only: the order of the parts of a date such as `03/04/2026`. Without it, only ISO dates (`2026-04-03`) are
   * read as dates, because the order cannot be known.
   */
  dateOrder?: 'dmy' | 'mdy'
  /** The type of a column, by its `field`, instead of the one inferred. A value that does not fit becomes `null`, with a warning. */
  types?: Readonly<Record<string, DataFileColumnType>>
  limits?: DataFileLimits
  /** Stops the read; the promise rejects with the signal's reason. */
  signal?: AbortSignal
  /** Parse in a worker, so the page stays responsive. Default: files over 256 KB, where workers exist. */
  worker?: boolean
}

/** A column of the file. It can be used as a column of `c2-table`. */
export interface DataFileColumn {
  /**
   * The key of the column in each row: its header, made unique. A dot becomes a space, because `c2-table` reads
   * `a.b` as a path.
   */
  field: string
  /** The header as the file has it. */
  header: string
  type: DataFileColumnType
  filterType: 'text' | 'number' | 'boolean' | 'date'
  align?: 'end'
  format?: 'date' | 'datetime'
  formatOptions?: Record<string, unknown>
}

/** `null` is an empty cell. A date is `YYYY-MM-DD`; a date with a time is an ISO string, without an offset when the file has none. */
export type DataFileValue = string | number | boolean | null

export type DataFileRow = Record<string, DataFileValue>

export type DataFileWarningCode =
  /** The file is not UTF-8, and its encoding had to be guessed. */
  | 'encoding-guessed'
  /** The file ends before the `headerRow` asked for: nothing of it was read. */
  | 'missing-header'
  /** A header was empty, repeated or unusable as a key, so its `field` differs from it. */
  | 'renamed-column'
  /** Lines with more or fewer cells than the header. */
  | 'uneven-rows'
  /** Values that do not fit the type asked for in `types`, now `null`. */
  | 'invalid-value'
  /** Cells holding an Excel error such as `#DIV/0!`, now `null`. */
  | 'error-value'
  /** Formulas of a workbook saved without their results, now `null`. Opening and saving it in Excel adds them. */
  | 'missing-result'
  /** A quoted cell of a CSV file never closes: the last cell holds the rest of the file. */
  | 'unclosed-quote'

/** Something the read worked around. It holds no text to show: the app words it. */
export interface DataFileWarning {
  code: DataFileWarningCode
  /** How many rows or cells it concerns. */
  count: number
  /** The `field` of the column, when it concerns one. */
  column?: string
  /** Index in `rows` of the first one, when it concerns rows. */
  row?: number
}

export interface DataFile {
  /** The name of the file, or an empty string when it has none. */
  name: string
  format: DataFileFormat
  /** The names of all the sheets of a workbook, hidden ones included. Empty for CSV and TSV. */
  sheets: string[]
  /** The sheet that was read. */
  sheet?: string
  columns: DataFileColumn[]
  rows: DataFileRow[]
  warnings: DataFileWarning[]
}
