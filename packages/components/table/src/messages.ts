import { defineMessages } from '@c2n/core/localize.js'

const en = {
  /** Default message for a failed request. */
  loadFailed: 'Could not load rows',
  /** Shown when the table has no rows and `empty-message` is not set. */
  empty: 'No rows',
  /** Accessible name of the chevron that opens a row's detail panel. */
  detailToggle: 'Details',
  /** Tooltip of a value of a `status` column: `{0}` is the column's header, `{1}` the value's label. */
  statusTitle: (column: string, label: string) => `${column}: ${label}`,
  /** Said after a summary that misses its `summary-target`, `{0}` being the target as the column formats it. */
  summaryOffTarget: (target: string) => `should be ${target}`,
  /** Accessible name of a group's checkbox in `c2-group-table`, which selects the group's rows. */
  selectGroupRows: 'Select group rows',
  /** Label of the group of rows whose value is empty, in `c2-group-table`. */
  emptyGroup: 'No value',
  /** Report subtotal template. Keep the two placeholders in translations. */
  subtotal: 'Subtotal {value} · {count}',
  /** The server group metadata does not partition the ordered records. */
  remoteGroupInvalidMetadata: 'Invalid remote group metadata. Refresh the table.',
  /** The server metadata and fetched records disagree. */
  remoteGroupRowsMismatch: 'Remote group metadata and rows do not describe the same result. Refresh the table.',
  /** A page export needs the server's display-line metadata. */
  remoteGroupLoading: 'Wait for the groups to load before exporting the page.',
  /** Accessible name of a column's filter button, `{0}` being the column's header. */
  filterColumn: (column: string) => `Filter ${column}`,
  /** The value of an empty cell in a column's filter. */
  filterBlank: '(Blanks)',
  /** Buttons of a column's filter. */
  sortAscending: 'Sort A to Z',
  sortDescending: 'Sort Z to A',
  clearFilter: 'Clear filter',
  applyFilter: 'Apply',
  cancelFilter: 'Cancel',
  closeFilter: 'Close filter',
  addFilterCondition: 'Add condition',
  removeFilterCondition: 'Remove condition',
  filterCondition: 'Condition',
  filterValue: 'Value',
  filterFrom: 'From',
  filterTo: 'To',
  filterAnd: 'AND',
  filterOr: 'OR',
  filterContains: 'Contains',
  filterNotContains: 'Does not contain',
  filterEquals: 'Equals',
  filterNotEquals: 'Does not equal',
  filterStartsWith: 'Starts with',
  filterEndsWith: 'Ends with',
  filterLess: 'Less than',
  filterAtMost: 'At most',
  filterGreater: 'Greater than',
  filterAtLeast: 'At least',
  filterBetween: 'Between',
  filterBefore: 'Before',
  filterAfter: 'After',
  filterRelative: 'In the last',
  filterDays: 'Days',
  filterWeeks: 'Weeks',
  filterMonths: 'Months',
  filterEmpty: 'Is empty',
  filterNotEmpty: 'Is not empty',
  filterTrue: 'True',
  filterFalse: 'False',
  filterAll: 'All',
  filterSearch: 'Search values',
  filterLoading: 'Loading values',
  filterLoadError: 'Could not load filter values',
  filterActive: 'Filtered',
  filterConditionCount: (count: string) => `${count} conditions`,
  filterExcluded: (values: string) => `Except ${values}`,
  filterSearchPlaceholder: 'Contains…',
  filterMinPlaceholder: 'Min amount',
  filterInlineDate: 'On or after',
  filterCollapseGroup: (group: string) => `Collapse ${group}`,
  filterExpandGroup: (group: string) => `Expand ${group}`,
  moveColumn: (column: string) => `Move ${column} (Alt + Left or Right)`,
  fitColumn: (column: string) => `Fit ${column} to content`,
  /** Tooltip of a cell's change from the baseline, `{0}` being the baseline value. */
  previousValue: (value: string) => `Was ${value}`,
  /** The mark of a cell outside its row's `reference-range` or `critical-range`, as a lab report prints it. */
  flagLow: 'L',
  flagHigh: 'H',
  flagCriticalLow: 'LL',
  flagCriticalHigh: 'HH',
  /** What a screen reader says for each mark. */
  flagLowName: 'Low',
  flagHighName: 'High',
  flagCriticalLowName: 'Critically low',
  flagCriticalHighName: 'Critically high',
  /** Tooltip of a mark: `{0}` is its name, `{1}` the row's normal range (`3.5–5.1`). */
  flagRange: (flag: string, range: string) => `${flag}, normal ${range}`,
  /** Read after the header of the current time's column of `c2-flowsheet` (`now`). */
  currentTime: 'now',
  /** The load of a cell of `c2-allocation-grid`, read after its value. */
  allocationUnder: 'under capacity',
  allocationAt: 'at capacity',
  allocationOver: 'over capacity',
  /** Header of the total column of `c2-allocation-grid` (`row-totals`). */
  rowTotal: 'Total',
  /** Accessible name of a row's selection checkbox. */
  selectRow: 'Select row',
  /** Accessible name of the header checkbox, which selects the rows on show. */
  selectAllRows: 'Select all rows',
  /** Accessible name of the caret beside it (`bulk-select`), and the rows of its menu. */
  selectionOptions: 'Selection options',
  selectPageRows: (count: string) => `Select this page (${count})`,
  selectAllCount: (count: string) => `Select all ${count}`,
  clearSelection: 'Clear selection',
  /** Accessible name of the input that edits a cell, `{0}` being the column's header. */
  editCell: (column: string) => `Edit ${column}`,
  /** A `required` cell is empty. */
  errorRequired: 'Required',
  /** A `number` cell holds text that is not a number. */
  errorNumber: 'Enter a number',
  /** A `date` cell holds text that is not a date. */
  errorDate: 'Enter a date',
  /** A `url` cell holds text that is not a web address. */
  errorUrl: 'Enter a web address',
  /** A `select` cell holds a value that is not one of its options. */
  errorOption: 'Choose one of the options',
}

/** The table's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const tableMessages = defineMessages('table', en)
export type TableMessageKey = keyof typeof en

export const filterOperatorMessages = {
  contains: 'filterContains',
  not_contains: 'filterNotContains',
  eq: 'filterEquals',
  neq: 'filterNotEquals',
  starts_with: 'filterStartsWith',
  ends_with: 'filterEndsWith',
  lt: 'filterLess',
  lte: 'filterAtMost',
  gt: 'filterGreater',
  gte: 'filterAtLeast',
  between: 'filterBetween',
  before: 'filterBefore',
  after: 'filterAfter',
  last: 'filterRelative',
  empty: 'filterEmpty',
  not_empty: 'filterNotEmpty',
  is_true: 'filterTrue',
  is_false: 'filterFalse',
} as const satisfies Record<string, TableMessageKey>
