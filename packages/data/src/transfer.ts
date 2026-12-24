import type { DataFileErrorCode } from './errors.ts'
import type { ParseOptions } from './read.ts'
import type { DataFile, DataFileValue } from './types.ts'

/** What the page and the worker send each other. */

export interface WorkerRequest {
  blob: Blob
  name: string
  options: ParseOptions
}

/**
 * A result whose rows are lists of values. Sending an object copies its keys, and a text once for each cell that uses
 * it, though the cells of a workbook can share one of several megabytes: `texts` holds each long one once.
 */
export interface PackedResult {
  result: Omit<DataFile, 'rows'>
  values: DataFileValue[][]
  texts: { text: string; cells: [row: number, column: number][] }[]
}

export type WorkerReply =
  | PackedResult
  /** Sent once the module has loaded: from then on, a failure is the file's and not the worker's. */
  | { ready: true }
  | { error: { code: DataFileErrorCode; message: string; limit?: string } }

export function packResult({ rows, ...result }: DataFile): PackedResult {
  const texts = new Map<string, [number, number][]>()
  const values = rows.map((row, rowIndex) =>
    result.columns.map(({ field }, column) => {
      const value = row[field]
      if (typeof value !== 'string' || value.length < 1000) return value
      const cells = texts.get(value)
      if (cells) cells.push([rowIndex, column])
      else texts.set(value, [[rowIndex, column]])
      return null
    }),
  )
  return { result, values, texts: [...texts].map(([text, cells]) => ({ text, cells })) }
}

export function unpackResult({ result, values, texts }: PackedResult): DataFile {
  for (const { text, cells } of texts) for (const [row, column] of cells) values[row][column] = text
  const { warnings, ...rest } = result
  const rows = values.map((row) => Object.fromEntries(result.columns.map(({ field }, column) => [field, row[column]])))
  return { ...rest, rows, warnings }
}
