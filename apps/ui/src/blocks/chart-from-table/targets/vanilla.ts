import '@c2n/components/table'
import '@c2n/components/chart/bar-chart'
import '@c2n/components/select'
import '@c2n/components/button'
import { defaults, initialResult, readChart, readScope, chartStatus, type ChartTableOptions, type Scope } from '../model'

export function mountChartFromTable(root: Element, { initial = defaults, onError }: ChartTableOptions = {}) {
  const table = root.querySelector('c2-table')!
  const chart = root.querySelector('c2-bar-chart')!
  const select = root.querySelector('c2-select')!
  const status = root.querySelector('[data-chart-status]')!
  const retry = root.querySelector<HTMLElement>('[data-chart-retry]')!
  const lifetime = new AbortController()
  let pending: AbortController | undefined
  let scope: Scope = 'filtered'
  let result = initialResult(initial)
  table.rows = initial
  chart.data = result.points
  status.textContent = chartStatus(result, false, false)
  async function refresh() {
    pending?.abort()
    const request = new AbortController()
    pending = request
    status.textContent = chartStatus(result, true, false)
    retry.hidden = true
    try {
      result = await readChart(table, scope, request.signal)
      if (request.signal.aborted) return
      chart.data = result.points
      status.textContent = chartStatus(result, false, false)
    } catch (error) {
      if (request.signal.aborted) return
      status.textContent = chartStatus(result, false, true)
      retry.hidden = false
      onError?.(error)
    }
  }
  table.addEventListener('state-change', refresh, { signal: lifetime.signal })
  select.addEventListener(
    'change',
    (event) => {
      scope = readScope(event)
      void refresh()
    },
    { signal: lifetime.signal },
  )
  retry.addEventListener('click', refresh, { signal: lifetime.signal })
  void refresh()
  return () => {
    lifetime.abort()
    pending?.abort()
  }
}
