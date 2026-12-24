export type SortDirection = 'asc' | 'desc'

export interface SortEntry {
  field: string
  direction: SortDirection
}

/** Reads a possibly dotted `field` path out of a record. */
export function getFieldValue(item: unknown, field: string): unknown {
  if (!item || !field) return undefined
  const record = item as Record<string, unknown>
  if (!field.includes('.')) return record[field]
  let current: unknown = record
  for (const part of field.split('.')) {
    if (current === null || current === undefined) return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

/**
 * The collator behind {@link defaultCompare}: the same options `localeCompare` was called with, built once, since
 * `localeCompare` with options builds a collator per call and a sort calls it n·log n times.
 */
let collator: Intl.Collator | undefined

/**
 * Orders two cell values the way a person expects a column to sort: empties last, numbers and dates by magnitude,
 * everything else by a numeric-aware, case-insensitive locale compare so `item 2` comes before `item 10`.
 */
export function defaultCompare(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined || a === '') return 1
  if (b === null || b === undefined || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b)
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  collator ??= new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return collator.compare(String(a), String(b))
}

/** `name:asc` or its JSON ⇄ `SortEntry`; a string assigned to the property is parsed the same way. */
export const sortEntryConverter = {
  toAttribute: (value: SortEntry | undefined) => {
    if (!value?.field) return null
    // A field that would read back as something else is written as JSON.
    return /^\s*\{|:/.test(value.field) ? JSON.stringify({ field: value.field, direction: value.direction }) : `${value.field}:${value.direction}`
  },
  fromAttribute: (value: string | null) => parseSortEntry(value),
  fromProperty: (value: unknown) => (typeof value === 'string' ? parseSortEntry(value) : value),
}

function parseSortEntry(value: string | null): SortEntry | undefined {
  const text = value?.trim()
  if (!text) return undefined
  if (text.startsWith('{')) {
    try {
      const entry = JSON.parse(text) as Partial<SortEntry>
      return typeof entry.field === 'string' && entry.field ? { field: entry.field, direction: entry.direction === 'desc' ? 'desc' : 'asc' } : undefined
    } catch {
      return undefined
    }
  }
  const [field, direction] = text.split(':')
  const name = field?.trim()
  if (!name) return undefined
  return { field: name, direction: direction?.trim() === 'desc' ? 'desc' : 'asc' }
}

/** State of a component's primary dataset, independent of how it was supplied. */
export type DataState = 'loading' | 'empty' | 'error' | 'ready'

export interface DataStateChangeDetail {
  previous: DataState
  state: DataState
}

/** Report committed transitions only. The first render establishes the baseline. */
export function observeDataState(host: import('lit').ReactiveControllerHost & EventTarget & { readonly dataState: DataState }): void {
  let previous: DataState | undefined
  host.addController({
    hostUpdated() {
      const state = host.dataState
      const before = previous
      previous = state
      if (before !== undefined && before !== state) {
        host.dispatchEvent(new CustomEvent<DataStateChangeDetail>('data-state-change', { detail: { previous: before, state } }))
      }
    },
  })
}
