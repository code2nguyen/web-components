export type DataFileErrorCode =
  /** Not a CSV, TSV or `.xlsx` file. Legacy `.xls` and binary `.xlsb` workbooks end here. */
  | 'unsupported-format'
  /** The workbook is protected by a password. */
  | 'encrypted'
  /** The file exceeds one of the `limits`, named by the error's `limit`. */
  | 'too-large'
  /** The browser can no longer read the file: it was changed, moved or deleted since the user picked it. */
  | 'unreadable'
  /** The file is damaged. */
  | 'malformed'
  /** The workbook has no such sheet, or has none with cells. */
  | 'sheet-not-found'

/** Why a file could not be read. Show your own text for each `code`: the `message` is for developers, in English. */
export class DataFileError extends Error {
  readonly code: DataFileErrorCode
  /** For `too-large`: the limit that was exceeded. */
  readonly limit?: string

  constructor(code: DataFileErrorCode, message: string, options: { limit?: string; cause?: unknown } = {}) {
    super(message, 'cause' in options ? { cause: options.cause } : undefined)
    this.name = 'DataFileError'
    this.code = code
    this.limit = options.limit
  }
}

export function tooLarge(limit: string, max: number): DataFileError {
  return new DataFileError('too-large', `The file exceeds the limit of ${max} ${limit}.`, { limit })
}
