import type { TableExportData } from './table-types.js'

/** Leading whitespace/control characters can conceal a formula in spreadsheet text imports. */
const formulaText = /^(?:[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]*[=+\-@＝＋－＠]|[ \u00a0]*[\t\r\n])/

/** Delimited text escapes every delimiter, quote and line break, and neutralizes formula-like text, including headers. */
function field(value: unknown, delimiter: string): string {
  if (value === undefined || value === null) return ''
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'bigint' || typeof value === 'boolean') return String(value)
  const text = value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString() : String(value)
  const unsafe = formulaText.test(text)
  const safe = unsafe ? `'${text}` : text
  return unsafe || safe.includes(delimiter) || /["\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function serializeExport(data: TableExportData, delimiter: ',' | '\t', includeHeaders: boolean): string {
  const rows = includeHeaders ? [data.columns.map((column) => column.header), ...data.rows] : data.rows
  return rows.map((row) => row.map((value) => field(value, delimiter)).join(delimiter)).join('\r\n')
}
