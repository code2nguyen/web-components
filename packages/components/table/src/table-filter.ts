import { html, nothing } from 'lit'
import { live } from 'lit/directives/live.js'
import { filterConditionComplete, type FilterValue, type FilterValueType } from '@c2n/core/filter-model.js'
import '@c2n/facet-list'
import '@c2n/overlay'
import '@c2n/button'
import type { Table } from './table.js'
import { filterOperatorMessages as operatorLabels, type TableMessageKey } from './messages.js'
import { columnKey, filterText } from './table-shared.js'
import { numberValue } from './number-value.js'
import { activeFilter, conditionType, filterTypeOf } from './table-query.js'
import type {
  SortDirection,
  TableColumnConfig,
  TableColumnFilter,
  TableFilterCondition,
  TableFilterContext,
  TableFilterValue,
  TableRow,
  TableRowsRequest,
} from './table-types.js'

/** The lazily loaded column filter popover. The table owns the applied filter model. */
export interface TableFilterHost {
  table: Table
  rowsFor(id: string): TableRow[]
  cellValue(row: TableRow, column: TableColumnConfig): unknown
  formatValue(column: TableColumnConfig, value: unknown): string
  query(): Pick<TableRowsRequest, 'filters' | 'search' | 'searchColumns' | 'advancedFilter'>
  sortable(column: TableColumnConfig): boolean
  sort(column: TableColumnConfig, direction: SortDirection): void
  message(key: TableMessageKey, ...args: string[]): string
}

const operators: Record<FilterValueType, (keyof typeof operatorLabels)[]> = {
  text: ['contains', 'eq', 'neq', 'not_contains', 'starts_with', 'ends_with', 'empty', 'not_empty'],
  number: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'not_empty'],
  date: ['eq', 'before', 'after', 'gte', 'lte', 'between', 'last', 'empty', 'not_empty'],
  boolean: ['is_true', 'is_false', 'empty', 'not_empty'],
  set: ['eq', 'neq', 'empty', 'not_empty'],
}
const valueless = new Set(['empty', 'not_empty', 'is_true', 'is_false'])

export class TableFilter {
  openColumn?: string
  #column?: TableColumnConfig
  #anchor?: HTMLElement
  #values: TableFilterValue[] = []
  #draft?: TableColumnFilter
  #query = ''
  #loading = false
  #error?: string
  #controller?: AbortController
  #timer?: ReturnType<typeof setTimeout>
  #opening = false
  #applied?: TableColumnFilter

  constructor(private readonly host: TableFilterHost) {}

  open(column: TableColumnConfig, anchor: HTMLElement) {
    this.#cancelLookup()
    this.#column = column
    this.#anchor = anchor
    this.openColumn = columnKey(column)
    this.#query = ''
    this.#values = []
    this.#error = undefined
    this.#applied = this.host.table.getColumnFilter(this.openColumn)
    this.#draft = this.#applied
    this.#opening = true
    setTimeout(() => (this.#opening = false))
    this.refresh()
    const table = this.host.table
    table.requestUpdate()
    void table.updateComplete.then(() => {
      if (this.openColumn !== columnKey(column)) return
      const content = table.shadowRoot?.querySelector<HTMLElement>('.filter-panel .filter-content')
      const assigned = content?.querySelector('slot')?.assignedElements() ?? []
      const focusableSelector =
        'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"]), c2-button, c2-text-field, c2-search-field, c2-recent-search-field'
      if (assigned.length) {
        const focusable = assigned
          .map((element) =>
            element instanceof HTMLElement && element.matches(focusableSelector) ? element : element.querySelector<HTMLElement>(focusableSelector),
          )
          .find(Boolean)
        ;(focusable ?? content)?.focus({ preventScroll: true })
        return
      }
      const facets = content?.querySelector<HTMLElement & { updateComplete?: Promise<unknown> }>('c2-facet-list')
      if (facets && !table.dataSource?.getFilterValues) {
        void facets.updateComplete?.then(() => {
          if (this.openColumn !== columnKey(column)) return
          const field = facets.shadowRoot?.querySelector<HTMLElement>('input, [tabindex]:not([tabindex="-1"]), button')
          ;(field ?? facets).focus({ preventScroll: true })
        })
      } else {
        ;(content?.querySelector<HTMLElement>(focusableSelector) ?? content)?.focus({ preventScroll: true })
      }
    })
  }

  /** Called after rows or applied conditions change, including changes made outside the popover. */
  refresh() {
    const column = this.#column
    if (!column || !this.openColumn) return
    const applied = this.host.table.getColumnFilter(this.openColumn)
    if (applied !== this.#applied) {
      this.#applied = applied
      this.#draft = applied
    }
    if (filterTypeOf(column) === 'set' || column.renderFilter) void this.#loadValues(this.#query)
  }

  /** New definitions for the same columns, as a framework hands over on every render, leave the popover open. */
  rebind(column: TableColumnConfig | undefined) {
    if (!column) return this.disconnect()
    const previous = this.#column
    this.#column = column
    // The list of values depends on the definition only through these; a remote one is not worth another request.
    if (previous && this.host.table.dataSource?.getFilterValues && previous.field === column.field && filterTypeOf(previous) === filterTypeOf(column)) return
    this.refresh()
  }

  /** Follows the column's button to its new place after the headers rendered, or closes with it. */
  reanchor(button: HTMLElement | null) {
    if (!this.openColumn || button === this.#anchor) return
    this.#anchor = button ?? undefined
    const overlay = this.host.table.shadowRoot?.querySelector<HTMLElement & { anchor?: HTMLElement; open: boolean }>('.filter-popover')
    if (!overlay) return
    // Its toggle event closes this module's side too.
    if (button) overlay.anchor = button
    else overlay.open = false
  }

  disconnect() {
    this.#cancelLookup()
    this.openColumn = undefined
    this.#column = undefined
    this.#anchor = undefined
  }

  #cancelLookup() {
    if (this.#timer !== undefined) clearTimeout(this.#timer)
    this.#timer = undefined
    this.#controller?.abort()
    this.#controller = undefined
    this.#loading = false
  }

  #selectedValues(): string[] {
    const filter = this.#draft ?? this.#applied
    return [...new Set([...(filter?.include ?? []), ...(filter?.exclude ?? [])])]
  }

  #keepSelected(values: TableFilterValue[]): TableFilterValue[] {
    const column = this.#column!
    const seen = new Set(values.map((value) => value.value))
    const previous = new Map(this.#values.map((value) => [value.value, value]))
    return [
      ...values,
      ...this.#selectedValues()
        .filter((value) => !seen.has(value))
        .map((value) => ({
          value,
          label: previous.get(value)?.label ?? (value === '' ? this.host.message('filterBlank') : this.host.formatValue(column, value)),
        })),
    ]
  }

  async #loadValues(query: string) {
    const column = this.#column
    if (!column || !this.openColumn) return
    this.#cancelLookup()
    this.#query = query
    this.#error = undefined
    const table = this.host.table
    const source = table.dataSource
    if (source?.getFilterValues) {
      const controller = new AbortController()
      this.#controller = controller
      this.#loading = true
      table.requestUpdate()
      const { filters, search, searchColumns, advancedFilter } = this.host.query()
      const remaining = { ...filters }
      delete remaining[columnKey(column)]
      try {
        const values = await source.getFilterValues({
          column: columnKey(column),
          field: column.field,
          search: query,
          filters: remaining,
          rowSearch: search,
          searchColumns,
          advancedFilter,
          selected: this.#selectedValues(),
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        this.#values = this.#keepSelected(values)
      } catch {
        if (!controller.signal.aborted) this.#error = this.host.message('filterLoadError')
      } finally {
        if (!controller.signal.aborted) {
          this.#loading = false
          table.requestUpdate()
        }
      }
      return
    }
    const counts = new Map<string, TableFilterValue>()
    for (const row of this.host.rowsFor(columnKey(column))) {
      const value = this.host.cellValue(row, column)
      const text = filterText(value)
      const entry = counts.get(text)
      if (entry) entry.count = (entry.count ?? 0) + 1
      else counts.set(text, { value: text, label: text === '' ? this.host.message('filterBlank') : this.host.formatValue(column, value), count: 1 })
    }
    const values = [...counts.values()]
    for (const option of counts.size ? [] : (column.options ?? [])) {
      const value = typeof option === 'object' ? option.value : option
      const label = typeof option === 'object' ? option.label : undefined
      values.push({ value: filterText(value), label: label ?? this.host.formatValue(column, value) })
    }
    this.#values = this.#keepSelected(
      query ? values.filter((value) => (value.label ?? value.value).toLocaleLowerCase().includes(query.toLocaleLowerCase())) : values,
    )
    table.requestUpdate()
  }

  #searchValues(query: string) {
    if (!this.host.table.dataSource?.getFilterValues) {
      void this.#loadValues(query)
      return
    }
    this.#cancelLookup()
    this.#query = query
    this.#loading = true
    this.host.table.requestUpdate()
    this.#timer = setTimeout(() => void this.#loadValues(query), Math.max(0, this.host.table.filterDebounce))
  }

  #context(column: TableColumnConfig): TableFilterContext {
    return {
      column,
      filter: this.#applied,
      draft: this.#draft,
      values: this.#values,
      loading: this.#loading,
      error: this.#error,
      setDraft: (filter) => this.#setDraft(filter),
      apply: (filter) => this.#apply(filter ?? this.#draft, true),
      clear: () => this.#apply(undefined),
      close: () => this.#close(),
      loadValues: (query) => this.#searchValues(query),
    }
  }

  #setDraft(filter: TableColumnFilter | undefined) {
    this.#draft = filter
    this.host.table.requestUpdate()
  }

  render(): unknown {
    const column = this.#column
    if (!column) return nothing
    const id = columnKey(column)
    const table = this.host.table
    return html`<c2-overlay
      class="filter-popover"
      part="filter"
      placement="bottom-start"
      free-width
      .anchor=${this.#anchor}
      .open=${live(this.openColumn === id)}
      @toggle=${(event: Event) => {
        if ((event as ToggleEvent).newState !== 'closed' || this.openColumn !== id) return
        if (this.#opening) table.requestUpdate()
        else this.#close()
      }}
    >
      <div class="filter-panel" role="dialog" aria-label=${column.header ?? column.field}>
        ${
          filterTypeOf(column) !== 'set' || column.renderFilter
            ? html`<div class="filter-heading">
                <strong>${this.host.message('filterColumn', column.header ?? column.field)}</strong>
                <button class="filter-button" type="button" aria-label=${this.host.message('closeFilter')} @click=${() => this.#close()}>×</button>
              </div>`
            : nothing
        }
        ${
          this.host.sortable(column)
            ? html`<div class="filter-actions">
                <c2-button class="filter-action" @click=${() => this.#sort(column, 'asc')}>${this.host.message('sortAscending')}</c2-button>
                <c2-button class="filter-action" @click=${() => this.#sort(column, 'desc')}>${this.host.message('sortDescending')}</c2-button>
              </div>`
            : nothing
        }
        <div class="filter-content" part="filter-content" tabindex="-1">
          <slot name=${`filter:${id}`}>
            ${column.renderFilter ? column.renderFilter(this.#context(column)) : filterTypeOf(column) === 'set' ? this.#renderSet(column) : this.#renderConditions(column)}
          </slot>
        </div>
      </div>
    </c2-overlay>`
  }

  #renderSet(column: TableColumnConfig) {
    const remote = Boolean(this.host.table.dataSource?.getFilterValues)
    const filter = this.#applied ?? {}
    return html`${remote ? html`<input class="filter-input" type="search" aria-label=${this.host.message('filterSearch')} placeholder=${this.host.message('filterSearch')} .value=${live(this.#query)} @input=${(event: Event) => this.#searchValues((event.target as HTMLInputElement).value)} />` : nothing}
      ${this.#loading ? html`<span role="status">${this.host.message('filterLoading')}</span>` : nothing}
      ${this.#error ? html`<span role="alert">${this.#error}</span>` : nothing}
      <c2-facet-list
        label=${column.header ?? column.field}
        ?searchable=${!remote}
        sort="label"
        .values=${this.#values}
        .include=${filter.include ?? []}
        .exclude=${filter.exclude ?? []}
        @filter-change=${(event: CustomEvent<{ include: string[]; exclude: string[] }>) => this.#apply({ ...filter, include: event.detail.include, exclude: event.detail.exclude })}
      >
      </c2-facet-list>
      <div class="filter-actions">
        <c2-button class="filter-action" ?disabled=${!activeFilter(filter)} @click=${() => this.#apply(undefined)}
          >${this.host.message('clearFilter')}</c2-button
        >
      </div>`
  }

  #renderConditions(column: TableColumnConfig) {
    const defaultType = filterTypeOf(column)
    const initial = { operator: operators[defaultType][0], type: defaultType }
    const conditions = this.#draft?.conditions?.length ? this.#draft.conditions : [initial]
    const set = (next: TableFilterCondition[], op = this.#draft?.op) => this.#setDraft({ ...this.#draft, conditions: next, op })
    const update = (index: number, patch: Partial<TableFilterCondition>) =>
      set(conditions.map((condition, i) => (i === index ? { ...condition, ...patch, type: conditionType(column, condition) } : condition)))
    return html`${conditions.map((condition, index) => {
        const type = conditionType(column, condition)
        return html`
          ${
            index === 1
              ? html`<select
                  class="filter-input"
                  aria-label=${this.host.message('filterCondition')}
                  @change=${(event: Event) => set(conditions, (event.target as HTMLSelectElement).value as 'and' | 'or')}
                >
                  <option value="and" ?selected=${this.#draft?.op !== 'or'} .selected=${live(this.#draft?.op !== 'or')}>
                    ${this.host.message('filterAnd')}
                  </option>
                  <option value="or" ?selected=${this.#draft?.op === 'or'} .selected=${live(this.#draft?.op === 'or')}>${this.host.message('filterOr')}</option>
                </select>`
              : nothing
          }
          <div class="filter-condition">
            <label
              >${this.host.message('filterCondition')}
              <select
                class="filter-input"
                @change=${(event: Event) => update(index, { operator: (event.target as HTMLSelectElement).value, value: undefined })}
              >
                ${operators[type].map((operator) => html`<option value=${operator} ?selected=${condition.operator === operator} .selected=${live(condition.operator === operator)}>${this.host.message(operatorLabels[operator])}</option>`)}
                ${operators[type].some((operator) => operator === condition.operator) ? nothing : html`<option value=${condition.operator} selected>${condition.operator}</option>`}
              </select>
            </label>
            ${index ? html`<c2-button aria-label=${this.host.message('removeFilterCondition')} @click=${() => set(conditions.filter((_, i) => i !== index))}>×</c2-button>` : nothing}
          </div>
          ${this.#renderConditionValues(type, condition, (value) => update(index, { value }))}
        `
      })}
      <c2-button class="filter-action" @click=${() => set([...conditions, initial])}>${this.host.message('addFilterCondition')}</c2-button>
      <div class="filter-actions filter-condition-actions">
        <c2-button class="filter-action" @click=${() => this.#apply(undefined)}>${this.host.message('clearFilter')}</c2-button>
        <c2-button class="filter-action" @click=${() => this.#close()}>${this.host.message('cancelFilter')}</c2-button>
        <c2-button ?disabled=${!conditions.every(filterConditionComplete)} @click=${() => this.#apply({ ...this.#draft, conditions }, true)}
          >${this.host.message('applyFilter')}</c2-button
        >
      </div>`
  }

  #renderConditionValues(type: FilterValueType, condition: TableFilterCondition, update: (value: FilterValue | undefined) => void) {
    if (valueless.has(condition.operator)) return nothing
    if (condition.operator === 'last') {
      const value = condition.value as { amount?: number; unit?: string } | undefined
      return html`<div class="filter-range">
        <label
          >${this.host.message('filterValue')}<input
            class="filter-input"
            type="number"
            min="1"
            .value=${numberValue(String(value?.amount ?? ''))}
            @input=${(event: Event) => update({ amount: Number((event.target as HTMLInputElement).value), unit: value?.unit ?? 'day' })}
        /></label>
        <label
          >${this.host.message('filterRelative')}<select
            class="filter-input"
            @change=${(event: Event) => update({ amount: value?.amount ?? 7, unit: (event.target as HTMLSelectElement).value })}
          >
            <option value="day" ?selected=${(value?.unit ?? 'day') === 'day'} .selected=${live((value?.unit ?? 'day') === 'day')}>
              ${this.host.message('filterDays')}
            </option>
            <option value="week" ?selected=${value?.unit === 'week'} .selected=${live(value?.unit === 'week')}>${this.host.message('filterWeeks')}</option>
            <option value="month" ?selected=${value?.unit === 'month'} .selected=${live(value?.unit === 'month')}>${this.host.message('filterMonths')}</option>
          </select></label
        >
      </div>`
    }
    const input = (label: TableMessageKey, value: FilterValue | undefined, change: (value: FilterValue) => void) =>
      html`<label
        >${this.host.message(label)}
        <input
          class="filter-input"
          type=${type === 'number' ? 'number' : type === 'date' ? 'date' : 'text'}
          .value=${type === 'number' ? numberValue(value == null ? '' : String(value)) : live(value == null ? '' : type === 'date' && typeof value === 'string' ? value.slice(0, 10) : String(value))}
          @input=${(event: Event) => {
            const raw = (event.target as HTMLInputElement).value
            change(type === 'number' && raw !== '' ? Number(raw) : raw)
          }}
      /></label>`
    if (condition.operator === 'between') {
      const [from, to] = Array.isArray(condition.value) ? condition.value : [null, null]
      return html`<div class="filter-range">
        ${input('filterFrom', from, (value) => update([value, to]))}${input('filterTo', to, (value) => update([from, value]))}
      </div>`
    }
    return input('filterValue', condition.value, update)
  }

  #sort(column: TableColumnConfig, direction: SortDirection) {
    this.host.sort(column, direction)
    this.#close()
  }

  #apply(filter: TableColumnFilter | undefined, close = false) {
    const id = this.openColumn
    if (!id) return
    this.host.table.setColumnFilter(id, filter)
    this.#applied = this.host.table.getColumnFilter(id)
    this.#draft = this.#applied
    if (close) this.#close()
  }

  #close() {
    this.#cancelLookup()
    const anchor = this.#anchor
    const root = this.host.table.shadowRoot
    const focused = root?.activeElement
    const active = document.activeElement
    const customSlot = active?.closest('[slot]')?.getAttribute('slot')
    const inPanel = Boolean(focused?.closest('.filter-popover')) || customSlot === `filter:${this.openColumn}`
    this.openColumn = undefined
    this.#draft = undefined
    this.host.table.requestUpdate()
    if (inPanel || active === null || active === document.body) anchor?.closest<HTMLElement>('.cell--header')?.focus()
  }
}
