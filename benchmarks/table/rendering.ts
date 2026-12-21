export interface FrameStats {
  elapsedMs: number
  distancePx: number
  idleIntervalMs: number
  frameCount: number
  callbacksPerSecond: number
  p95IntervalMs: number
  maxIntervalMs: number
  lateFrames: number
  lateFramePercent: number
  estimatedMissedFrames: number
  intervalsMs: number[]
}

export interface MutationStats {
  elementsAdded: number
  elementsRemoved: number
  textNodesAdded: number
  textNodesRemoved: number
}

/** Count direct child-list mutations in the rendered grid tree during instrumented jumps. */
export function trackMutations(root: Element | ShadowRoot) {
  const counts: MutationStats = { elementsAdded: 0, elementsRemoved: 0, textNodesAdded: 0, textNodesRemoved: 0 }
  const count = (records: MutationRecord[]) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) counts.elementsAdded++
        else if (node.nodeType === Node.TEXT_NODE) counts.textNodesAdded++
      }
      for (const node of record.removedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) counts.elementsRemoved++
        else if (node.nodeType === Node.TEXT_NODE) counts.textNodesRemoved++
      }
    }
  }
  const observer = new MutationObserver(count)
  observer.observe(root, { subtree: true, childList: true })
  return () => {
    count(observer.takeRecords())
    observer.disconnect()
    return counts
  }
}

export const scrollDurationMs = 1800
export const scrollDistancePx = 3600

function percentile(values: number[], fraction: number) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * fraction) - 1]
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

/** Time-driven scrolling, with no synchronous layout reads in the animation loop. */
export async function continuousScroll(viewport: HTMLElement, axis: 'vertical' | 'horizontal'): Promise<FrameStats> {
  const offset = axis === 'vertical' ? 'scrollTop' : 'scrollLeft'
  const extent = axis === 'vertical' ? viewport.scrollHeight - viewport.clientHeight : viewport.scrollWidth - viewport.clientWidth
  if (extent < scrollDistancePx) throw new Error(`Insufficient ${axis} scroll range: ${extent}`)
  viewport[offset] = 0
  const idle: number[] = []
  let previous = await nextFrame()
  for (let i = 0; i < 12; i++) {
    const now = await nextFrame()
    idle.push(now - previous)
    previous = now
  }
  const idleIntervalMs = percentile(idle, 0.5)
  if (idleIntervalMs <= 0) throw new Error('Invalid idle frame cadence')

  const intervalsMs: number[] = []
  const start = previous
  let elapsedMs: number
  do {
    const now = await nextFrame()
    intervalsMs.push(now - previous)
    previous = now
    elapsedMs = now - start
    viewport[offset] = Math.min(scrollDistancePx, (elapsedMs / scrollDurationMs) * scrollDistancePx)
  } while (elapsedMs < scrollDurationMs)
  // Capture the callback after the last requested scroll position has been rendered.
  const end = await nextFrame()
  intervalsMs.push(end - previous)
  elapsedMs = end - start
  const lateFrames = intervalsMs.filter((ms) => ms > idleIntervalMs * 1.5).length
  const distancePx = viewport[offset]
  if (distancePx < scrollDistancePx * 0.9) throw new Error(`${axis} scroll did not cover the expected distance: ${distancePx}`)
  return {
    elapsedMs,
    distancePx,
    idleIntervalMs,
    frameCount: intervalsMs.length,
    callbacksPerSecond: (intervalsMs.length / elapsedMs) * 1000,
    p95IntervalMs: percentile(intervalsMs, 0.95),
    maxIntervalMs: Math.max(...intervalsMs),
    lateFrames,
    lateFramePercent: (lateFrames / intervalsMs.length) * 100,
    estimatedMissedFrames: intervalsMs.reduce((sum, ms) => sum + Math.max(0, Math.round(ms / idleIntervalMs) - 1), 0),
    intervalsMs,
  }
}
