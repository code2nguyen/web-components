import type { GridAdapter, GridStats } from './adapter.ts'
import { columnsFor, dataFor, horizontalTargets, scenarios, stepsFor, verticalFractions, type Row, type Scenario, type Step } from './scenarios.ts'
import { continuousScroll, trackMutations, type FrameStats, type MutationStats } from './rendering.ts'

export interface StepResult {
  wallMs: number
  callMs: number
  stats: GridStats | null
  displayedRows: number | null
  frames?: FrameStats
  mutations?: MutationStats
}

export interface BenchmarkPage {
  prepare(scenarioId: string): void
  run(step: Step): Promise<Omit<StepResult, 'stats' | 'displayedRows'>>
  inspect(): Pick<StepResult, 'stats' | 'displayedRows'>
}

declare global {
  interface Window {
    benchmark: BenchmarkPage
  }
}

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

export function installHarness(adapter: GridAdapter) {
  let scenario: Scenario
  let data: Row[]
  let updates: Row[]
  let next = 0

  async function settled(check: () => boolean, description: string) {
    const deadline = performance.now() + 15_000
    do {
      await adapter.settle()
      await frame()
      await frame()
      await adapter.settle()
      // Force style and layout before reading the visual assertion.
      document.querySelector('#grid')!.getBoundingClientRect()
      if (check()) return
    } while (performance.now() < deadline)
    throw new Error(`Grid did not render ${description}`)
  }

  window.benchmark = {
    prepare(scenarioId) {
      const selected = scenarios.find(({ id }) => id === scenarioId)
      if (!selected) throw new Error(`Unknown scenario: ${scenarioId}`)
      scenario = selected
      data = dataFor(scenario)
      updates = data.slice(0, 50).map((row, i) => ({ ...row, score: scenario.rows + i, amount: row.amount + 1 }))
      next = 0
    },
    async run(step) {
      if (!scenario) throw new Error('Prepare the data before running a benchmark')
      const expected = stepsFor(scenario)
      if (expected[next] !== step) throw new Error(`Expected ${expected[next]}, got ${step}`)
      next++
      const start = performance.now()
      let callMs = 0
      let frames: FrameStats | undefined
      let mutations: MutationStats | undefined
      const call = (action: () => void | Promise<void>) => {
        const time = performance.now()
        const result = action()
        callMs += performance.now() - time
        return result
      }
      const threshold = Math.floor(scenario.rows / 2)
      const expectedFiltered = scenario.rows - threshold
      const finishMutations = step === 'paintScroll' || step === 'paintHorizontal' ? trackMutations(adapter.mutationRoot()) : undefined
      try {
        switch (step) {
          case 'mount':
            await call(() => adapter.mount(data, columnsFor(scenario), scenario))
            await settled(() => {
              if (adapter.count() !== scenario.rows || adapter.renderedRow(0)?.id !== '0') return false
              if (scenario.mode !== 'wrapped') return true
              const { minRowHeight, maxRowHeight } = adapter.rowHeights()
              return maxRowHeight > minRowHeight + 1
            }, 'initial row, count and variable heights when requested')
            break
          case 'scroll':
          case 'paintScroll':
            for (const fraction of verticalFractions) {
              const index = Math.floor((scenario.rows - 1) * fraction)
              call(() => adapter.scrollToRow(index))
              await settled(() => adapter.renderedRow(index)?.id === String(index), `row ${index}`)
            }
            break
          case 'horizontalScroll':
          case 'paintHorizontal':
            for (const field of horizontalTargets) {
              call(() => adapter.scrollToColumn(field))
              await settled(() => adapter.hasColumn(field), `column ${field}`)
            }
            break
          case 'renderScroll':
          case 'renderHorizontal': {
            const axis = step === 'renderScroll' ? 'vertical' : 'horizontal'
            const viewport = adapter.scrollElement(axis)
            frames = await continuousScroll(viewport, axis)
            await settled(() => adapter.hasVisibleCell(), 'a rendered cell at the center of the viewport after continuous scrolling')
            if (axis === 'vertical') call(() => adapter.scrollToRow(0))
            else call(() => adapter.scrollToColumn('name'))
            await settled(() => adapter.renderedRow(0)?.id === '0' && adapter.hasColumn('name'), 'initial window after continuous scrolling')
            break
          }
          case 'sort':
            call(() => adapter.sort())
            await settled(() => adapter.renderedRow(0)?.score === scenario.rows - 1 && adapter.count() === scenario.rows, 'descending score order')
            break
          case 'filter':
            call(() => adapter.filter(threshold))
            await settled(() => adapter.count() === expectedFiltered && adapter.renderedRow(0)?.score === scenario.rows - 1, 'filtered count and first row')
            break
          case 'transactions': {
            call(() => {
              for (const row of updates.slice(0, 25)) adapter.update([row])
            })
            const newlyIncluded = data.slice(0, 25).filter((row) => row.score < threshold).length
            await settled(
              () => adapter.count() === expectedFiltered + newlyIncluded && adapter.renderedRow(0)?.score === scenario.rows + 24,
              'updated sorted and filtered records',
            )
            break
          }
          case 'transactionBatch': {
            call(() => adapter.update(updates.slice(25)))
            const newlyIncluded = data.slice(0, 50).filter((row) => row.score < threshold).length
            await settled(
              () => adapter.count() === expectedFiltered + newlyIncluded && adapter.renderedRow(0)?.score === scenario.rows + 49,
              'batched sorted and filtered records',
            )
            break
          }
          case 'destroy':
            call(() => adapter.destroy())
            await frame()
            await frame()
            break
        }
      } finally {
        mutations = finishMutations?.()
      }
      const wallMs = performance.now() - start
      return {
        wallMs,
        callMs,
        ...(frames ? { frames } : {}),
        ...(mutations ? { mutations } : {}),
      }
    },
    inspect() {
      const destroyed = stepsFor(scenario)[next - 1] === 'destroy'
      return { stats: destroyed ? null : adapter.stats(), displayedRows: destroyed ? null : adapter.count() }
    },
  }
}
