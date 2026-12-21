import type { GridAdapter } from './adapter.ts'
import { columnsFor, dataFor, scenarios, type Row, type Scenario } from './scenarios.ts'
import { keys, interactionLabel, type Interaction } from './interaction-scenarios.ts'

export interface InteractionResult {
  action: Interaction
  label: string
  latencyMs: number
  inputDelayMs: number
  verifiedStateMs: number
  maxFrameGapMs: number
  lateFrames: number
  longTasks: number
  longTaskMs: number
  eventTimingMs: number | null
  eventProcessingMs: number | null
  frameIntervalsMs: number[]
}

interface Pending {
  action: Interaction
  check: () => boolean
  apply?: () => void
  eventType: 'wheel' | 'click' | 'keydown'
  eventTime?: number
  receivedAt?: number
}

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

async function waitFor(check: () => boolean) {
  const deadline = performance.now() + 15_000
  while (performance.now() < deadline) {
    await frame()
    if (check()) return
  }
  throw new Error('Interaction fixture did not settle')
}

export interface InteractionPage {
  prepare(scenarioId: string): Promise<{ idleFrameMs: number }>
  resetScroll(): Promise<void>
  headerPoint(): { x: number; y: number }
  scrollPoint(): { x: number; y: number }
  arm(action: Interaction): Promise<void>
  result(): Promise<InteractionResult>
  destroy(): void
}

declare global {
  interface Window {
    interactions: InteractionPage
  }
}

export function installInteractions(adapter: GridAdapter) {
  let scenario: Scenario
  let data: Row[]
  let idleFrameMs = 16.7
  let pending: Pending | undefined
  let result: Promise<InteractionResult> | undefined
  const events: PerformanceEventTiming[] = []
  const tasks: PerformanceEntry[] = []
  const eventObserver = new PerformanceObserver((list) => events.push(...(list.getEntries() as PerformanceEventTiming[])))
  eventObserver.observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit)
  const taskObserver = new PerformanceObserver((list) => tasks.push(...list.getEntries()))
  taskObserver.observe({ type: 'longtask' })

  for (const type of ['click', 'wheel', 'keydown'] as const) {
    document.addEventListener(
      type,
      (event) => {
        const current = pending
        if (!current || current.eventType !== type || current.eventTime !== undefined || !event.isTrusted) return
        if (type === 'keydown') {
          const key = keys[current.action.kind as keyof typeof keys]
          if ((event as KeyboardEvent).key !== key) return
          event.preventDefault()
          event.stopPropagation()
        }
        current.eventTime = event.timeStamp
        current.receivedAt = performance.now()
        current.apply?.()
      },
      { capture: true },
    )
  }

  function plan(action: Interaction): Pending {
    const column = 'quantity'
    switch (action.kind) {
      case 'verticalScroll':
      case 'horizontalScroll': {
        const axis = action.kind === 'verticalScroll' ? 'scrollTop' : 'scrollLeft'
        const viewport = adapter.scrollElement(action.kind === 'verticalScroll' ? 'vertical' : 'horizontal')
        const start = viewport[axis]
        const initial = action.kind === 'verticalScroll' ? adapter.centerRow() : adapter.centerColumn()
        const limit = action.kind === 'verticalScroll' ? viewport.scrollHeight - viewport.clientHeight : viewport.scrollWidth - viewport.clientWidth
        const distance = Math.min(Math.abs(action.delta), action.delta > 0 ? limit - start : start)
        if (distance < 1) throw new Error('Wheel action starts at a scroll boundary')
        return {
          action,
          eventType: 'wheel',
          check: () => {
            const center = action.kind === 'verticalScroll' ? adapter.centerRow() : adapter.centerColumn()
            return (viewport[axis] - start) * Math.sign(action.delta) >= distance * 0.8 && center !== undefined && center !== initial
          },
        }
      }
      case 'sort': {
        const first = action.direction === 'desc' ? scenario.rows - 1 : 0
        const second = action.direction === 'desc' ? scenario.rows - 2 : action.direction === 'asc' ? 1 : data[1].score
        return { action, eventType: 'click', check: () => adapter.cellText(0, 'score') === String(first) && adapter.cellText(1, 'score') === String(second) }
      }
      case 'filter': {
        const minimum = action.fraction == null ? 0 : Math.floor(scenario.rows * action.fraction)
        const first = data.find((row) => row.score >= minimum)!.id
        return {
          action,
          eventType: 'keydown',
          apply: () => (action.fraction == null ? adapter.clearFilter() : adapter.filter(minimum)),
          check: () => adapter.count() === scenario.rows - minimum && adapter.cellText(0, 'id') === first,
        }
      }
      case 'visibility':
        return {
          action,
          eventType: 'keydown',
          apply: () => adapter.setColumnVisible(column, action.visible),
          check: () => !!adapter.header(column) === action.visible && adapter.hasColumn(column) === action.visible,
        }
      case 'schema':
        return {
          action,
          eventType: 'keydown',
          apply: () =>
            adapter.setColumns(
              columnsFor(scenario).filter(({ field }) => action.visible || field !== column),
              scenario,
            ),
          check: () => !!adapter.header(column) === action.visible && adapter.hasColumn(column) === action.visible,
        }
      case 'resize':
        return {
          action,
          eventType: 'keydown',
          apply: () => adapter.resizeColumn('name', action.width),
          check: () => Math.abs((adapter.header('name')?.getBoundingClientRect().width ?? 0) - action.width) <= 2,
        }
    }
  }

  async function measure(current: Pending, previous: number): Promise<InteractionResult> {
    const intervals: number[] = []
    const deadline = performance.now() + 15_000
    while (performance.now() < deadline) {
      const time = await frame()
      if (current.eventTime !== undefined) intervals.push(time - previous)
      previous = time
      if (current.eventTime === undefined || !current.check()) continue
      const verified = performance.now()
      // The next callback follows the frame in which the verified DOM can be painted.
      const painted = await frame()
      intervals.push(painted - previous)
      await frame() // Let Event Timing and long-task observer deliveries arrive outside the measured interval.
      events.push(...(eventObserver.takeRecords() as PerformanceEventTiming[]))
      tasks.push(...taskObserver.takeRecords())
      const start = current.eventTime
      const entry = events.find((item) => item.name === current.eventType && Math.abs(item.startTime - start) < 2)
      const overlapping = tasks.filter((task) => task.startTime < painted && task.startTime + task.duration > start)
      return {
        action: current.action,
        label: interactionLabel(current.action),
        latencyMs: painted - start,
        inputDelayMs: Math.max(0, current.receivedAt! - start),
        verifiedStateMs: verified - start,
        maxFrameGapMs: Math.max(...intervals),
        lateFrames: intervals.filter((gap) => gap > idleFrameMs * 1.5).length,
        longTasks: overlapping.length,
        longTaskMs: overlapping.reduce((sum, task) => sum + task.duration, 0),
        eventTimingMs: entry?.duration ?? null,
        eventProcessingMs: entry ? entry.processingEnd - entry.processingStart : null,
        frameIntervalsMs: intervals,
      }
    }
    throw new Error(`Interaction did not reach its expected rendered state: ${interactionLabel(current.action)}`)
  }

  window.interactions = {
    async prepare(id) {
      scenario = scenarios.find((item) => item.id === id)!
      if (!scenario) throw new Error(`Unknown scenario ${id}`)
      data = dataFor(scenario)
      await adapter.mount(data, columnsFor(scenario), scenario)
      await adapter.settle()
      await waitFor(() => adapter.count() === scenario.rows && adapter.cellText(0, 'id') === '0' && adapter.hasVisibleCell())
      const idle: number[] = []
      let previous = await frame()
      for (let i = 0; i < 12; i++) {
        const next = await frame()
        idle.push(next - previous)
        previous = next
      }
      idle.sort((a, b) => a - b)
      idleFrameMs = (idle[5] + idle[6]) / 2
      return { idleFrameMs }
    },
    async resetScroll() {
      adapter.scrollToRow(0)
      adapter.scrollToColumn('name')
      await waitFor(() => adapter.cellText(0, 'id') === '0' && adapter.hasVisibleCell())
      await frame()
    },
    headerPoint() {
      const header = adapter.header('score')!.getBoundingClientRect()
      return { x: header.left + 18, y: header.top + header.height / 2 }
    },
    scrollPoint() {
      const box = adapter.scrollElement('vertical').getBoundingClientRect()
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    },
    async arm(action) {
      if (pending) throw new Error('Previous interaction is still pending')
      const current = plan(action)
      events.length = 0
      tasks.length = 0
      eventObserver.takeRecords()
      taskObserver.takeRecords()
      const last = await frame()
      pending = current
      result = measure(current, last).finally(() => {
        pending = undefined
      })
      // A failure is read through result() after the input driver returns.
      void result.catch(() => {})
    },
    result() {
      if (!result) throw new Error('Arm an interaction first')
      return result
    },
    destroy() {
      eventObserver.disconnect()
      taskObserver.disconnect()
      adapter.destroy()
    },
  }
}
