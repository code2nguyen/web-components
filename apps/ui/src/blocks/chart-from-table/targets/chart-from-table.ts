import { LitElement, html, css, unsafeCSS, type PropertyValues } from 'lit'
import { createRef, ref } from 'lit/directives/ref.js'
import '@c2n/components/table'
import '@c2n/components/chart/bar-chart'
import '@c2n/components/select'
import '@c2n/components/button'
import {
  defaults,
  initialResult,
  readChart,
  readScope,
  chartStatus,
  type ChartTableOptions,
  type Order,
  type Result,
  type Scope,
  type TableElement,
} from '../model'
import styles from '../chart-from-table.css?inline'

const columns: NonNullable<TableElement['columns']> = [
  { field: 'customer', width: '2fr', minWidth: 120 },
  { field: 'region', width: '135px' },
  { field: 'amount', format: 'currency', width: '135px', align: 'end' },
]
const series = [{ field: 'amount', label: 'Revenue' }]

class ChartFromTableElement extends LitElement {
  static override properties = {
    initial: { attribute: false },
    onError: { attribute: false },
    scope: { state: true },
    result: { state: true },
    busy: { state: true },
    failed: { state: true },
  }
  static override styles = css`
    :host {
      display: block;
      min-width: 0;
    }
    ${unsafeCSS(styles)}
  `
  declare initial: Order[]
  declare onError?: ChartTableOptions['onError']
  declare private scope: Scope
  declare private result: Result
  declare private busy: boolean
  declare private failed: boolean
  private pending?: AbortController
  private tableRef = createRef<TableElement>()

  constructor() {
    super()
    this.initial = defaults
    this.scope = 'filtered'
    this.result = initialResult(defaults)
    this.busy = false
    this.failed = false
  }
  protected override willUpdate(changed: PropertyValues) {
    if (changed.has('initial')) this.result = initialResult(this.initial)
  }
  protected override updated(changed: PropertyValues) {
    if (changed.has('initial') || changed.has('scope'))
      queueMicrotask(() => {
        if (this.isConnected) void this.refresh()
      })
  }
  override connectedCallback() {
    super.connectedCallback()
    if (this.hasUpdated)
      queueMicrotask(() => {
        if (this.isConnected) void this.refresh()
      })
  }
  override disconnectedCallback() {
    super.disconnectedCallback()
    this.pending?.abort()
  }
  private async refresh() {
    const table = this.tableRef.value
    if (!table || !this.isConnected) return
    this.pending?.abort()
    const request = new AbortController()
    this.pending = request
    this.busy = true
    this.failed = false
    try {
      const result = await readChart(table, this.scope, request.signal)
      if (!request.signal.aborted) this.result = result
    } catch (error) {
      if (!request.signal.aborted) {
        this.failed = true
        this.onError?.(error)
      }
    } finally {
      if (!request.signal.aborted) this.busy = false
    }
  }
  override render() {
    return html`<section class="chart-from-table">
      <div class="chart-panel">
        <h2>Orders</h2>
        <c2-table
          ${ref(this.tableRef)}
          aria-label="Orders"
          row-key="id"
          sortable
          filterable
          selection="multiple"
          checkbox-selection
          .rows=${this.initial}
          .columns=${columns}
          @state-change=${this.refresh}
        >
        </c2-table>
      </div>
      <div class="chart-panel">
        <div class="chart-toolbar">
          <h2>Revenue by region</h2>
          <c2-select
            aria-label="Chart records"
            .value=${[this.scope]}
            @change=${(event: Event) => {
              this.scope = readScope(event)
            }}
            ><c2-list-item value="filtered">Filtered rows</c2-list-item><c2-list-item value="selected">Selected rows</c2-list-item></c2-select
          >
        </div>
        <div class="chart-feedback">
          <span role="status" data-chart-status>${chartStatus(this.result, this.busy, this.failed)}</span
          ><c2-button data-chart-retry ?hidden=${!this.failed} @click=${this.refresh}>Retry</c2-button>
        </div>
        <c2-bar-chart
          aria-label="Revenue by region"
          label-field="region"
          x-type="category"
          legend="none"
          value-labels
          .data=${this.result.points}
          .series=${series}
        ></c2-bar-chart>
      </div>
    </section>`
  }
}
const tag = 'app-chart-from-table'
if (!customElements.get(tag)) customElements.define(tag, ChartFromTableElement)
export const ChartFromTable = customElements.get(tag) as typeof ChartFromTableElement
