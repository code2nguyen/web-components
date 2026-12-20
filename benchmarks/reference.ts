import type { Select } from '@c2n/components/select'
import type { Table } from '@c2n/components/table'
import referenceUrl from './results/table/2026-12-20-m4-pro-scaled-scroll-rendering/report.json?url'
import throttledReferenceUrl from './results/table/2026-12-20-m4-pro-scaled-scroll-rendering-cpu4/report.json?url'

type Median = { median: number } | null
interface Summary {
  startupMs: Median
  totalCpuMs: Median
  steps: Record<
    string,
    {
      wallMs: Median
      processCpuMs: Median
      taskMs: Median
      scriptMs: Median
      styleMs: Median
      layoutMs: Median
      stats: Record<string, Median>
      frames?: Record<string, Median>
      trace?: Record<string, { durationMs: Median }>
      mutations?: Record<string, Median>
    }
  >
  memory: Record<string, Record<string, Median>>
}
interface ReferenceReport {
  status: string
  timestamp: string
  samples: number
  environment: { cpu: string; browser: string; cpuRate: number }
  implementations: { id: string; bundle: Record<'initial' | 'total', { js: { gzip: number }; css: { gzip: number } }> }[]
  scenarios: { id: string; implementations: Record<string, { summary: Summary }> }[]
}

type Unit = 'ms' | 'MiB' | 'count' | 'rate' | '%'

function display(value: Median | undefined, unit: Unit) {
  if (value == null) return '—'
  if (unit === 'MiB') return `${(value.median / 1024 ** 2).toFixed(1)} MiB`
  if (unit === 'ms') return `${value.median.toFixed(1)} ms`
  if (unit === '%') return `${value.median.toFixed(1)}%`
  if (unit === 'rate') return value.median.toFixed(1)
  return String(Math.round(value.median))
}

export async function setupReference(select: Select, rate: Select, table: Table, profile: HTMLElement) {
  const cached = new Map<string, ReferenceReport>()
  let generation = 0
  const compared = ['c2', 'ag'] as const
  const render = async () => {
    const current = ++generation
    const selectedRate = rate.selectedValue || '1'
    profile.textContent = 'Loading reference…'
    try {
      let report = cached.get(selectedRate)
      if (!report) {
        const response = await fetch(selectedRate === '4' ? throttledReferenceUrl : referenceUrl)
        if (!response.ok) throw new Error('Reference could not load')
        report = (await response.json()) as ReferenceReport
        if (report.status !== 'complete') throw new Error('Reference is incomplete')
        cached.set(selectedRate, report)
      }
      if (current !== generation) return
      const selected = report.scenarios.find(({ id }) => id === select.selectedValue)
      if (!selected) {
        table.rows = []
        profile.textContent = `No ${selectedRate}× CPU reference for this workload`
        return
      }
      profile.textContent = `${report.environment.cpu} · ${report.environment.cpuRate}× CPU · ${report.samples} runs · ${report.timestamp.slice(0, 10)}`
      const metric = (name: string, value: (summary: Summary) => Median | undefined, unit: Unit) => ({
        metric: name,
        ...Object.fromEntries(compared.map((id) => [id, display(value(selected.implementations[id].summary), unit)])),
      })
      const bundle = (name: string, mode: 'initial' | 'total') => ({
        metric: name,
        ...Object.fromEntries(
          compared.map((id) => {
            const assets = report!.implementations.find((implementation) => implementation.id === id)!.bundle[mode]
            return [id, `${((assets.js.gzip + assets.css.gzip) / 1024).toFixed(1)} KiB`]
          }),
        ),
      })
      table.rows = [
        bundle('Initial production bundle (gzip)', 'initial'),
        bundle('Total reachable bundle (gzip)', 'total'),
        metric('Cold startup', (summary) => summary.startupMs, 'ms'),
        metric('Mount', (summary) => summary.steps.mount.wallMs, 'ms'),
        metric('Sort', (summary) => summary.steps.sort.wallMs, 'ms'),
        metric('Filter', (summary) => summary.steps.filter.wallMs, 'ms'),
        metric('25 individual transactions', (summary) => summary.steps.transactions.wallMs, 'ms'),
        metric('25 updates in one batch', (summary) => summary.steps.transactionBatch.wallMs, 'ms'),
        metric('Browser CPU, mount', (summary) => summary.steps.mount.processCpuMs, 'ms'),
        metric('Browser CPU, all operations', (summary) => summary.totalCpuMs, 'ms'),
        metric('Mount script', (summary) => summary.steps.mount.scriptMs, 'ms'),
        metric('Mount style recalculation', (summary) => summary.steps.mount.styleMs, 'ms'),
        metric('Mount layout', (summary) => summary.steps.mount.layoutMs, 'ms'),
        ...(['renderScroll', 'renderHorizontal'] as const).flatMap((step) => {
          if (!selected.implementations.c2.summary.steps[step]) return []
          const axis = step === 'renderScroll' ? 'Vertical' : 'Horizontal'
          const traceStep = step === 'renderScroll' ? 'paintScroll' : 'paintHorizontal'
          return [
            metric(`${axis} scroll callbacks/s`, (summary) => summary.steps[step].frames?.callbacksPerSecond, 'rate'),
            metric(`${axis} scroll p95 frame gap`, (summary) => summary.steps[step].frames?.p95IntervalMs, 'ms'),
            metric(`${axis} scroll late frames`, (summary) => summary.steps[step].frames?.lateFramePercent, '%'),
            metric(`${axis} scroll renderer task`, (summary) => summary.steps[step].taskMs, 'ms'),
            metric(`${axis} scroll script`, (summary) => summary.steps[step].scriptMs, 'ms'),
            metric(`${axis} scroll style recalculation`, (summary) => summary.steps[step].styleMs, 'ms'),
            metric(`${axis} scroll layout`, (summary) => summary.steps[step].layoutMs, 'ms'),
            metric(`${axis} jump traced paint`, (summary) => summary.steps[traceStep].trace?.paint.durationMs, 'ms'),
            metric(`${axis} jump traced raster`, (summary) => summary.steps[traceStep].trace?.raster.durationMs, 'ms'),
            metric(`${axis} jump elements added`, (summary) => summary.steps[traceStep].mutations?.elementsAdded, 'count'),
            metric(`${axis} jump elements removed`, (summary) => summary.steps[traceStep].mutations?.elementsRemoved, 'count'),
          ]
        }),
        metric('Mounted JavaScript heap', (summary) => summary.memory.mount.heapBytes, 'MiB'),
        metric('Mounted browser RSS', (summary) => summary.memory.mount.rssBytes, 'MiB'),
        metric('Mounted rows', (summary) => summary.steps.mount.stats.logicalRows, 'count'),
        metric('Mounted cells', (summary) => summary.steps.mount.stats.cells, 'count'),
      ]
    } catch {
      if (current !== generation) return
      table.rows = []
      profile.textContent = 'Recorded reference unavailable'
    }
  }
  select.addEventListener('change', () => void render())
  rate.addEventListener('change', () => void render())
  await render()
}
