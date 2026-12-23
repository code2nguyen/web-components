import type { FilterGroup, FilterNode, FilterRule, FilterValueType } from '@c2n/core/filter-model.js'

export type { FilterGroup, FilterNode, FilterRule, FilterValueType } from '@c2n/core/filter-model.js'

/** What the connector reads of a table column: its id, its field, and what says how its values compare. */
export interface RestColumn {
  field: string
  id?: string
  /** The id of a `c2-table-column` element, whose `id` is the HTML one. */
  columnId?: string
  filterType?: FilterValueType | 'auto'
  format?: string
  editor?: string
  options?: readonly unknown[]
}

export interface RestSort {
  field: string
  direction: 'asc' | 'desc'
}

/** A condition on a field, always with the way its values compare. `set` compares them as text. */
export interface RestFilterRule extends FilterRule {
  type: FilterValueType
}

/** The conditions of the table as one tree: the rules hold fields, never column ids, and each has a `type`. */
export interface RestFilterGroup extends FilterGroup {
  rules: RestFilterNode[]
}
export type RestFilterNode = RestFilterRule | RestFilterGroup

/** What is asked of the server for a block of rows. */
export interface RestQuery {
  /** Zero-based index of the first row. */
  start: number
  count: number
  sort: RestSort[]
  /** The words of the search box, and the fields to look in (a list has none: the server chooses). */
  search?: string
  searchFields?: string[]
  /** Column filters and the advanced filter, combined. Absent when nothing is filtered. */
  filter?: RestFilterGroup
}

export interface RestRequest {
  url: string
  init?: RequestInit
}

interface RestSourceOptions {
  /** Where the rows are read. A query string it already has is kept. */
  url: string
  /** `GET` puts the query in the address, `POST` sends it as JSON, for long filters. Default `GET`. */
  method?: 'GET' | 'POST'
  /** Used instead of the global `fetch`: add a token or a tenant header, retry, send the user to sign in on a 401. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>
  /** The request for a query, for an API with its own format. Replaces the query string or JSON body. */
  serialize?: (query: RestQuery) => RestRequest
  /**
   * The text the table or list shows for a failed request. Default: none, so the component shows its own, translated
   * by your app. What the server answered is never shown.
   */
  errorMessage?: (error: { status?: number; body?: unknown; cause?: unknown }) => string
}

export interface RestTableSourceOptions extends RestSourceOptions {
  /** The columns of the table, or a function that returns them when they can change. Without them, column ids are taken as fields. */
  columns?: readonly RestColumn[] | (() => readonly RestColumn[])
  /** Rows and total from the parsed answer, for an API that does not send `{ rows, total }`. */
  parse?: (body: unknown, response: Response) => { rows: Record<string, unknown>[]; total?: number }
  /** Where the values of a column are listed for its filter. Without it, only columns with `options` offer a list. */
  filterValuesUrl?: string
  /** Where every matching row is read for an export. Without it, an export fails unless all the rows it needs are loaded. Always a `POST`. */
  exportUrl?: string
}

export interface RestListSourceOptions extends RestSourceOptions {
  /** Items and total from the parsed answer, for an API that does not send `{ items, total }` or `{ rows, total }`. */
  parse?: (body: unknown, response: Response) => { items: unknown[]; total?: number }
}

/** The parts of the requests of `c2-table` the connector reads. */
export interface RestTableQuery {
  sort: readonly { field: string; direction: 'asc' | 'desc'; columnId?: string }[]
  filters: Readonly<
    Record<
      string,
      { include?: string[]; exclude?: string[]; conditions?: { operator: string; value?: FilterRule['value']; type?: FilterValueType }[]; op?: 'and' | 'or' }
    >
  >
  search?: string
  searchColumns?: string[]
  advancedFilter?: { op: 'and' | 'or'; rules: FilterNode[]; not?: boolean }
}

/** The data source of a `c2-table`. Spread it to add or replace a method, such as `getGroups`. */
export interface RestTableSource {
  getRows(request: RestTableQuery & { start: number; count: number; signal: AbortSignal }): Promise<{ rows: Record<string, unknown>[]; total?: number }>
  getFilterValues?(request: {
    field: string
    search: string
    filters: RestTableQuery['filters']
    rowSearch?: string
    searchColumns?: string[]
    advancedFilter?: RestTableQuery['advancedFilter']
    selected: string[]
    signal: AbortSignal
  }): Promise<{ value: string; label?: string; count?: number }[]>
  exportRows?(
    request: RestTableQuery & {
      scope: string
      columns: { id: string; field: string; header: string }[]
      selectedKeys: string[]
      selectionScope: string
      signal?: AbortSignal
    },
  ): Promise<Record<string, unknown>[]>
}

/** The data source of a `c2-virtual-list`. */
export interface RestListSource {
  getItems(request: { start: number; count: number; search: string; sort?: RestSort; signal: AbortSignal }): Promise<{ items: unknown[]; total?: number }>
}
