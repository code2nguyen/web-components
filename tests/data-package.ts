import type { DataFile } from '../packages/data/src/types'
import type { RestColumn, RestListSource, RestTableSource } from '../packages/data/src/rest-types'
import type { TableColumnConfig, TableDataSource, TableRow } from '../packages/components/table/src/table-types'
import type { VirtualListDataSource } from '../packages/components/virtual-list/src/virtual-list-types'

/**
 * `@c2n/data` cannot import the types of `c2-table` and `c2-virtual-list`, private packages, so it declares its own.
 * This file is only type-checked (`pnpm run test:type-check`): it fails when they no longer fit.
 */
export function assignableToTable(file: DataFile): { columns: TableColumnConfig[]; rows: TableRow[] } {
  return { columns: file.columns, rows: file.rows }
}

export const assignableToTableSource = (source: RestTableSource): TableDataSource => source
export const assignableToListSource = (source: RestListSource): VirtualListDataSource => source
export const readableColumns = (columns: TableColumnConfig[]): readonly RestColumn[] => columns
