import type { Select } from '@c2n/components/select'
import type { Table } from '@c2n/components/table'
import normalUrl from './results/table/2026-12-20-m4-pro-scaled-scroll-interactions/report.json?url'
import throttledUrl from './results/table/2026-12-20-m4-pro-scaled-scroll-interactions-cpu4/report.json?url'

interface Group {
  count: number
  latencyMs: { median: number; p95: number; max: number }
  maxFrameGapMs: { p95: number }
  lateActionPercent: number
  longTaskActionPercent: number
}
interface Report {
  status: string
  environment: { cpu: string; cpuRate: number }
  scenarios: { id: string; implementations: Record<string, { summary: { groups: Record<string, Group>; actions: Record<string, Group> } }> }[]
}

const labels: Record<string, string> = {
  verticalScroll: 'Vertical wheel',
  horizontalScroll: 'Horizontal wheel',
  sort: 'Sort header click',
  filter: 'Apply/change/clear filter',
  visibility: 'Hide/show column',
  schema: 'Remove/add column definition',
  resize: 'Resize column',
}

export async function setupInteractionReference(select: Select, rate: Select, table: Table, profile: HTMLElement) {
  table.columns = [
    { field: 'operation', header: 'Interaction', width: '240px' },
    { field: 'c2p50', header: 'C2N p50', width: '1fr', align: 'end' },
    { field: 'agp50', header: 'AG p50', width: '1fr', align: 'end' },
    { field: 'c2p95', header: 'C2N p95', width: '1fr', align: 'end' },
    { field: 'agp95', header: 'AG p95', width: '1fr', align: 'end' },
    { field: 'c2late', header: 'C2N late', width: '1fr', align: 'end' },
    { field: 'aglate', header: 'AG late', width: '1fr', align: 'end' },
  ]
  const cached = new Map<string, Report>()
  let generation = 0
  const render = async () => {
    const current = ++generation
    const selectedRate = rate.selectedValue || '1'
    try {
      let report = cached.get(selectedRate)
      if (!report) {
        const response = await fetch(selectedRate === '4' ? throttledUrl : normalUrl)
        if (!response.ok) throw new Error('Interaction report could not load')
        report = (await response.json()) as Report
        if (report.status !== 'complete') throw new Error('Interaction report incomplete')
        cached.set(selectedRate, report)
      }
      if (current !== generation) return
      const selected = report.scenarios.find(({ id }) => id === select.selectedValue)
      if (!selected) {
        table.rows = []
        profile.textContent = 'Choose 250,000 rows, wide, or wrapped for an interaction reference'
        return
      }
      profile.textContent = `${report.environment.cpu} · ${report.environment.cpuRate}× CPU · ${selected.implementations.c2.summary.groups.sort.count} actions per operation`
      const c2 = selected.implementations.c2.summary.groups
      const ag = selected.implementations.ag.summary.groups
      const time = (ms: number) => `${ms.toFixed(1)} ms`
      const percent = (value: number) => `${value.toFixed(1)}%`
      const row = (operation: string, a: Group, b: Group) => ({
        operation,
        c2p50: time(a.latencyMs.median),
        agp50: time(b.latencyMs.median),
        c2p95: time(a.latencyMs.p95),
        agp95: time(b.latencyMs.p95),
        c2late: percent(a.lateActionPercent),
        aglate: percent(b.lateActionPercent),
      })
      table.rows = [
        ...Object.keys(c2).map((kind) => row(labels[kind], c2[kind], ag[kind])),
        ...['Hide column', 'Show column', 'Remove column', 'Add column'].map((action) =>
          row(action, selected.implementations.c2.summary.actions[action], selected.implementations.ag.summary.actions[action]),
        ),
      ]
    } catch {
      if (current !== generation) return
      table.rows = []
      profile.textContent = 'Interaction reference unavailable'
    }
  }
  select.addEventListener('change', () => void render())
  rate.addEventListener('change', () => void render())
  await render()
}
