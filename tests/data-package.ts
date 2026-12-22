import type { DataFile } from '../packages/data/src/types'
import type { TableColumnConfig, TableRow } from '../packages/components/table/src/table-types'

/**
 * `@c2n/data` cannot import the types of `c2-table`, a private package, so it declares its own. This file is only
 * type-checked (`pnpm run test:type-check`): it fails when what `readDataFile` returns no longer fits the table.
 */
export function assignableToTable(file: DataFile): { columns: TableColumnConfig[]; rows: TableRow[] } {
  return { columns: file.columns, rows: file.rows }
}
