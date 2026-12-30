import { defineMessages } from '@c2n/core/localize.js'

/** What `c2-table-pagination` says beside its arrows. The names of the arrows and the landmark are `paginationMessages`. */
export const tablePaginationMessages = defineMessages('table-pagination', {
  /** Text before the rows-per-page select; a trailing colon is dropped from the select's accessible name. */
  pageSize: 'Rows per page:',
  /** The items on show and how many there are. */
  range: (start: number, end: number, total: number) => `${start}–${end} of ${total}`,
})
