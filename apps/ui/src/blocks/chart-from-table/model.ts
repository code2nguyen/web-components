export type Scope = 'filtered' | 'selected'
export type Order = { id: string; customer: string; region: string; amount: number }
export type ChartPoint = { region: string; amount: number }
export type Result = { points: ChartPoint[]; count: number }
export type TableElement = HTMLElementTagNameMap['c2-table']
export type ChartTableOptions = { initial?: Order[]; onError?: (error: unknown) => void }

export const defaults: Order[] = [
  { id: '1', customer: 'Acme', region: 'Europe', amount: 1200 },
  { id: '2', customer: 'Brio', region: 'Europe', amount: 900 },
  { id: '3', customer: 'Cedar', region: 'Asia Pacific', amount: 1700 },
  { id: '4', customer: 'Delta', region: 'Americas', amount: 1900 },
  { id: '5', customer: 'Ember', region: 'Americas', amount: 1100 },
  { id: '6', customer: 'Fjord', region: 'Asia Pacific', amount: 600 },
]

export function summarize(rows: unknown[][]): Result {
  const totals = new Map<string, number>()
  for (const [region, amount] of rows) {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) continue
    const label = String(region ?? '').trim() || 'Unassigned'
    totals.set(label, (totals.get(label) ?? 0) + amount)
  }
  return { points: [...totals].map(([region, amount]) => ({ region, amount })).sort((a, b) => a.region.localeCompare(b.region)), count: rows.length }
}

export function initialResult(rows: Order[]): Result {
  return summarize(rows.map((row) => [row.region, row.amount]))
}

export function readScope(event: Event): Scope {
  const select = event.currentTarget as HTMLElementTagNameMap['c2-select']
  return select.value[0] === 'selected' ? 'selected' : 'filtered'
}

export async function readChart(table: TableElement, scope: Scope, signal: AbortSignal): Promise<Result> {
  const data = await table.getExportData({ scope, columns: ['region', 'amount'], signal })
  signal.throwIfAborted()
  return summarize(data.rows)
}

export function chartStatus(result: Result, busy: boolean, failed: boolean): string {
  if (busy) return 'Updating chart…'
  if (failed) return 'Could not read the table result. Try again.'
  if (!result.count) return 'No records for this view.'
  return `${result.count} ${result.count === 1 ? 'record' : 'records'}`
}
