import '@c2n/components/theme.css'
import '@c2n/components/button'
import '@c2n/components/select'
import '@c2n/components/list-item'
import '@c2n/components/table'
import type { Button } from '@c2n/components/button'
import type { Select } from '@c2n/components/select'
import type { Table } from '@c2n/components/table'
import type { BenchmarkPage, StepResult } from './table/harness.ts'
import { scenarios, stepsFor, type Step } from './table/scenarios.ts'
import { setupReference } from './reference.ts'
import { setupInteractionReference } from './interaction-reference.ts'
import './dashboard.css'

const scenario = document.querySelector<Select>('#scenario')!
const run = document.querySelector<Button>('#run')!
const status = document.querySelector<HTMLElement>('#status')!
const results = document.querySelector<Table>('#results')!
const resultsProfile = document.querySelector<HTMLElement>('#results-profile')!

for (const item of scenarios) {
  const option = document.createElement('c2-list-item')
  option.setAttribute('value', item.id)
  option.textContent = item.label
  scenario.append(option)
}
results.columns = [
  { field: 'metric', header: 'Metric', width: '2fr' },
  { field: 'c2', header: 'C2N Table', width: '1fr', align: 'end' },
  { field: 'ag', header: 'AG Grid', width: '1fr', align: 'end' },
]
const referenceTable = document.querySelector<Table>('#reference')!
referenceTable.columns = results.columns
const referenceRate = document.querySelector<Select>('#reference-rate')!
void setupReference(scenario, referenceRate, referenceTable, document.querySelector<HTMLElement>('#reference-profile')!)
void setupInteractionReference(
  scenario,
  referenceRate,
  document.querySelector<Table>('#interaction-reference')!,
  document.querySelector<HTMLElement>('#interaction-profile')!,
)

async function load(id: 'c2' | 'ag'): Promise<BenchmarkPage> {
  const iframe = document.querySelector<HTMLIFrameElement>(`#${id}-preview`)!
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Unable to load ${id} grid`)), 15_000)
    iframe.addEventListener(
      'load',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
    iframe.src = `./table/${id}.html?run=${Date.now()}`
  })
  const page = (iframe.contentWindow as Window | null)?.benchmark
  if (!page) throw new Error(`Missing benchmark harness: ${id}`)
  return page
}

const labels: Partial<Record<Step, string>> = {
  mount: 'Mount',
  scroll: 'Five vertical jumps',
  horizontalScroll: 'Four horizontal jumps',
  sort: 'Sort descending',
  filter: 'Numeric filter',
  transactions: '25 row transactions',
  transactionBatch: '25 updates in one transaction',
}
const format = (value: number) => `${value.toFixed(1)} ms`

run.addEventListener('click', async () => {
  run.disabled = true
  results.rows = []
  try {
    const selected = scenarios.find((item) => item.id === scenario.selectedValue) ?? scenarios[1]
    resultsProfile.textContent = selected.label
    const steps = stepsFor(selected).filter((step) => step !== 'destroy')
    const measurements: Record<string, Partial<Record<Step, StepResult>>> = {}
    for (const id of ['c2', 'ag'] as const) {
      status.textContent = `Running ${id === 'c2' ? 'C2N Table' : 'AG Grid'}…`
      const page = await load(id)
      page.prepare(selected.id)
      const measured: Partial<Record<Step, StepResult>> = {}
      for (const step of steps) measured[step] = { ...(await page.run(step)), ...page.inspect() }
      measurements[id] = measured
    }
    results.rows = [
      ...steps
        .filter((step) => labels[step])
        .map((step) => ({ metric: labels[step], c2: format(measurements.c2[step]!.wallMs), ag: format(measurements.ag[step]!.wallMs) })),
      ...(['renderScroll', 'renderHorizontal'] as const).flatMap((step) => {
        const c2 = measurements.c2[step]?.frames,
          ag = measurements.ag[step]?.frames
        if (!c2 || !ag) return []
        const axis = step === 'renderScroll' ? 'Vertical' : 'Horizontal'
        return [
          { metric: `${axis} scroll callbacks/s`, c2: c2.callbacksPerSecond.toFixed(1), ag: ag.callbacksPerSecond.toFixed(1) },
          { metric: `${axis} scroll p95 frame gap`, c2: format(c2.p95IntervalMs), ag: format(ag.p95IntervalMs) },
          { metric: `${axis} scroll late frames`, c2: `${c2.lateFramePercent.toFixed(1)}%`, ag: `${ag.lateFramePercent.toFixed(1)}%` },
        ]
      }),
      { metric: 'Mounted rows', c2: String(measurements.c2.mount!.stats!.logicalRows), ag: String(measurements.ag.mount!.stats!.logicalRows) },
      { metric: 'Mounted cells', c2: String(measurements.c2.mount!.stats!.cells), ag: String(measurements.ag.mount!.stats!.cells) },
    ]
    status.textContent = `Comparison complete · ${selected.label}`
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error)
  } finally {
    run.disabled = false
  }
})
