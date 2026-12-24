import type { Page } from '@playwright/test'
import type { Flow, FlowEdge, FlowNode, FlowRecordedMessage } from '../src/flow'
import { test, expect } from '../../../../tests/component-fixture'

const NODES: FlowNode[] = [
  { id: 'web', label: 'Web' },
  { id: 'api', label: 'API' },
  { id: 'db', label: 'Database' },
  { id: 'idle', label: 'Idle', status: 'warning' },
]
const EDGES: FlowEdge[] = [
  { source: 'web', target: 'api' },
  { source: 'api', target: 'db' },
  { source: 'api', target: 'idle' },
]
/** 0–1000 web → api, 2000–3000 api → db, 3000–4000 the reply, an error. */
const RUN: FlowRecordedMessage[] = [
  { source: 'web', target: 'api', at: 0, duration: 1000, label: 'one' },
  { source: 'api', target: 'db', at: 2000, duration: 1000, label: 'two' },
  { source: 'db', target: 'api', at: 3000, duration: 1000, label: 'three', kind: 'error' },
]

const flow = (attributes = '', recording: unknown = RUN) =>
  `<c2-flow aria-label="Shop" nodes='${JSON.stringify(NODES)}' edges='${JSON.stringify(EDGES)}' recording='${JSON.stringify(recording)}' ${attributes}></c2-flow>`
const host = (page: Page) => page.locator('c2-flow')
const seek = (page: Page, time: number) => host(page).evaluate((element: Flow, to) => element.seek(to), time)
const node = (page: Page, id: string) => page.locator(`c2-flow .node[data-node-id="${id}"]`)
/** The states as read out: "web: success". */
const states = async (page: Page) => {
  const names = await Promise.all(['web', 'api', 'db', 'idle'].map((id) => node(page, id).getAttribute('aria-label')))
  return names.map((name) => name!.split(', ')[1])
}
/** Where the light of the only beam is in its trip, from 0 to 1, and whether it moves. */
const light = (page: Page) =>
  page.locator('c2-flow .beam-head').evaluate((head) => {
    const [animation] = head.getAnimations()
    return {
      at: Number(animation.currentTime) / Number(animation.effect!.getComputedTiming().duration),
      state: animation.playState,
      rate: animation.playbackRate,
    }
  })

test('a recording shows its state at any time, and gives the nodes back their own once it is gone', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await expect(page.locator('c2-flow .message-label')).toHaveText('one')
  await seek(page, 500)
  expect(await states(page)).toEqual(['succeeded', 'pending', 'pending', 'warning'].map((s) => expect.stringContaining(s.slice(0, 4))))
  expect(await light(page)).toEqual({ at: 0.5, state: 'paused', rate: 1 })
  // Between two messages the node that holds one is at work, and nothing moves.
  await seek(page, 1500)
  await expect(page.locator('c2-flow .beam')).toHaveCount(0)
  expect((await states(page))[1]).toContain('running')
  await seek(page, 2250)
  expect((await states(page))[1]).toContain('succ')
  expect((await light(page)).at).toBeCloseTo(0.25, 2)
  // Back in time as well.
  await seek(page, 750)
  await expect(page.locator('c2-flow .message-label')).toHaveText('one')
  expect((await light(page)).at).toBeCloseTo(0.75, 2)
  await seek(page, 99_999)
  expect((await states(page))[1]).toMatch(/error|fail/)
  await host(page).evaluate((element: Flow) => (element.recording = []))
  await expect(node(page, 'web')).toHaveAttribute('aria-label', /pending/)
})

test('a run plays to its end, reports each step and arrival, and plays again', async ({ page, renderScenario }) => {
  await renderScenario(
    flow(
      '',
      RUN.map((message) => ({ ...message, at: message.at! / 20, duration: 50 })),
    ),
  )
  const seen = await host(page).evaluate(async (element: Flow) => {
    const reasons: string[] = []
    const arrived: string[] = []
    element.addEventListener('message-arrive', (event) => arrived.push(event.detail.message.label!))
    const ended = new Promise<void>((resolve) =>
      element.addEventListener('playback-change', ({ detail }) => {
        reasons.push(detail.reason)
        if (detail.reason === 'end') resolve()
      }),
    )
    element.play()
    const playing = !element.playback.paused
    await ended
    await new Promise((resolve) => setTimeout(resolve))
    const { time, duration, paused, step } = element.playback
    element.play()
    return { reasons: reasons.slice(0, reasons.indexOf('end') + 1), arrived, playing, time, duration, paused, step, again: element.playback.time < 50 }
  })
  expect(seen).toMatchObject({ arrived: ['one', 'two', 'three'], playing: true, time: 200, duration: 200, paused: true, step: 2, again: true })
  expect(seen.reasons[0]).toBe('play')
  expect(seen.reasons.at(-1)).toBe('end')
  expect(seen.reasons).toContain('step')
})

test('the light follows play, pause and the speed', async ({ page, renderScenario }) => {
  await renderScenario(flow('playback-rate="2"', [{ source: 'web', target: 'api', duration: 60_000 }]))
  await seek(page, 30_000)
  await host(page).evaluate((element: Flow) => element.play())
  await expect.poll(async () => (await light(page)).state).toBe('running')
  expect((await light(page)).rate).toBe(2)
  // The clock and the light keep the same time from the start: one left to begin at the next frame, however late that
  // comes, has no start time yet and stays behind the clock.
  const gap = await host(page).evaluate(async (element: Flow) => {
    element.pause()
    await element.updateComplete
    element.play()
    await element.updateComplete
    const [animation] = element.shadowRoot!.querySelector('.beam-head')!.getAnimations()
    return animation.startTime === null ? null : Math.abs(element.playback.time - (performance.now() - Number(animation.startTime)) * 2)
  })
  expect(gap).not.toBeNull()
  expect(gap).toBeLessThan(20)
  await host(page).evaluate((element: Flow) => element.pause())
  await expect.poll(async () => (await light(page)).state).toBe('paused')
  const time = await host(page).evaluate((element: Flow) => element.playback.time)
  expect(time).toBeGreaterThan(30_000)
  await host(page).evaluate((element: Flow) => (element.playbackRate = 0.5))
  expect(await host(page).evaluate((element: Flow) => element.playback.time)).toBe(time)
})

test('messages without a time follow one another, and unusable entries are left out', async ({ page, renderScenario }) => {
  await renderScenario(
    flow('', [
      { source: 'web', target: 'api' },
      null,
      { source: 'api', target: 'db', duration: 100, label: 'save' },
      { source: 'api', target: 'idle', at: 1300, duration: 100, label: 'notify' },
    ]),
  )
  const steps = await host(page).evaluate((element: Flow) => element.playback.steps.map(({ start, end }) => [start, end]))
  expect(steps).toEqual([
    [0, 900],
    [1300, 1400],
    [1300, 1400],
  ])
  await seek(page, 1350)
  await expect(page.locator('c2-flow .beam')).toHaveCount(2)
  await expect(page.locator('c2-flow .message-label')).toHaveText(['save', 'notify'])
})

test('a new recording can be played at once', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const playback = await host(page).evaluate(async (element: Flow) => {
    element.recording = [{ source: 'api', target: 'db', label: 'next', duration: 60_000 }]
    element.play()
    await element.updateComplete
    return element.playback
  })
  expect(playback).toMatchObject({ paused: false, duration: 60_000, step: 0 })
  await expect(page.locator('c2-flow .message-label')).toHaveText('next')
})

test('a playlist: the next run loaded at the end of one keeps the arrivals apart', async ({ page, renderScenario }) => {
  await renderScenario(flow('', [{ source: 'web', target: 'api', label: 'old', duration: 60 }]))
  const arrived = await host(page).evaluate(async (element: Flow) => {
    const labels: string[] = []
    element.addEventListener('message-arrive', ({ detail }) => labels.push(detail.message.label!))
    await new Promise<void>((resolve) => {
      element.addEventListener('playback-change', ({ detail }) => {
        if (detail.reason !== 'end') return
        element.recording = [{ source: 'api', target: 'db', label: 'new', duration: 50 }]
        void element.playback
        setTimeout(resolve)
      })
      element.play()
    })
    return labels
  })
  expect(arrived).toEqual(['old'])
})

test('moving a playing run to its end ends it', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const reasons = await host(page).evaluate((element: Flow) => {
    const seen: string[] = []
    element.addEventListener('playback-change', ({ detail }) => seen.push(detail.reason))
    element.play()
    element.seek(99_999)
    element.seek(99_999)
    return seen
  })
  expect(reasons).toEqual(['play', 'end', 'seek'])
})

test('a removed flow stops playing', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const paused = await host(page).evaluate((element: Flow) => {
    element.play()
    element.remove()
    return element.playback.paused
  })
  expect(paused).toBe(true)
})

test('follow brings the message being played into view', async ({ page, renderScenario }) => {
  const far = [
    { id: 'web', label: 'Web', position: { x: 0, y: 0 } },
    { id: 'api', label: 'API', position: { x: 2600, y: 0 } },
    { id: 'db', label: 'Database', position: { x: 2900, y: 900 } },
  ]
  await renderScenario(
    `<c2-flow aria-label="Shop" follow style="--c2-flow--height: 300px" fit-min-zoom="1" nodes='${JSON.stringify(far)}' edges='${JSON.stringify(EDGES.slice(0, 2))}' recording='${JSON.stringify(RUN)}'></c2-flow>`,
  )
  await seek(page, 2500)
  await expect(node(page, 'db')).toBeInViewport({ ratio: 1 })
  const stage = (await page.locator('c2-flow .stage').boundingBox())!
  const box = (await node(page, 'db').boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(stage.x)
  expect(box.y + box.height).toBeLessThanOrEqual(stage.y + stage.height)
})

test('follow goes on after the graph has changed', async ({ page, renderScenario }) => {
  const nodes = [
    { id: 'web', label: 'Web', position: { x: 0, y: 0 } },
    { id: 'api', label: 'API', position: { x: 2600, y: 0 } },
  ]
  await renderScenario(
    `<c2-flow aria-label="Shop" follow style="--c2-flow--height: 300px" fit-min-zoom="1" nodes='${JSON.stringify(nodes)}' edges='${JSON.stringify(EDGES.slice(0, 1))}' recording='${JSON.stringify(RUN.slice(0, 1))}'></c2-flow>`,
  )
  await seek(page, 500)
  await expect(node(page, 'api')).toBeInViewport({ ratio: 1 })
  await host(page).evaluate((element: Flow) => {
    element.nodes = [...element.nodes, { id: 'db', label: 'Database', position: { x: 5200, y: 900 } }]
    element.edges = [...element.edges, { source: 'api', target: 'db' }]
    element.recording = [{ source: 'api', target: 'db', label: 'far' }]
  })
  const stage = (await page.locator('c2-flow .stage').boundingBox())!
  await expect
    .poll(async () => {
      const box = (await node(page, 'db').boundingBox())!
      return box.x >= stage.x && box.x + box.width <= stage.x + stage.width && box.y >= stage.y && box.y + box.height <= stage.y + stage.height
    })
    .toBe(true)
})

test('a paused light stays still when the flow is moved in the page', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await seek(page, 500)
  await host(page).evaluate(async (element: Flow) => {
    const place = document.createElement('section')
    element.after(place)
    place.append(element)
    await element.updateComplete
  })
  await expect.poll(() => light(page)).toEqual({ at: 0.5, state: 'paused', rate: 1 })
})

test('with reduced motion each step lights its whole edge', async ({ page, renderScenario }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(flow())
  await seek(page, 2500)
  await expect(page.locator('c2-flow .beam-head')).toHaveCSS('stroke-dasharray', 'none')
  await expect(page.locator('c2-flow .message-label')).toHaveText('two')
})
