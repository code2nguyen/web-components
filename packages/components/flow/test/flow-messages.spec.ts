import type { Page } from '@playwright/test'
import type { Flow, FlowEdge, FlowMessage, FlowNode } from '../src/flow'
import { test, expect, accessible } from '../../../../tests/component-fixture'

const NODES: FlowNode[] = [
  { id: 'web', label: 'Web' },
  { id: 'api', label: 'API' },
  { id: 'db', label: 'Database' },
]
const EDGES: FlowEdge[] = [
  { source: 'web', target: 'api' },
  { source: 'api', target: 'db' },
]

const flow = (attributes = '', nodes = NODES, edges = EDGES) =>
  `<c2-flow aria-label="Shop" nodes='${JSON.stringify(nodes)}' edges='${JSON.stringify(edges)}' ${attributes}></c2-flow>`
const host = (page: Page) => page.locator(':is(c2-flow, c2-flow-editor)')
const beams = (page: Page) => page.locator('c2-flow .beam')
const labels = (page: Page) => page.locator(':is(c2-flow, c2-flow-editor) .message-label')

/** Sends without waiting for the arrival; the results collect in `window.results`. */
const send = (page: Page, ...messages: FlowMessage[]) =>
  host(page).evaluate((element: Flow, list) => {
    const results = ((window as unknown as { results: boolean[] }).results ??= [])
    for (const message of list) void element.send(message).then((arrived) => results.push(arrived))
  }, messages)
const results = (page: Page) => page.evaluate(() => (window as unknown as { results?: boolean[] }).results ?? [])

/** Holds the only beam at `progress` (0 to 1) and returns where its bright head is lit, as shares (0 to 1) of the edge. */
const litAt = (page: Page, progress: number) =>
  page.locator('c2-flow .beam-head').evaluate((head, at) => {
    const [animation] = head.getAnimations()
    animation.pause()
    animation.currentTime = Number(animation.effect!.getComputedTiming().duration) * at
    const style = getComputedStyle(head)
    const from = -parseFloat(style.strokeDashoffset)
    return { from: from / 100, to: (from + parseFloat(style.strokeDasharray)) / 100 }
  }, progress)

/** The first and last points of the only beam's path, in viewport pixels. */
const pathEnds = (page: Page) =>
  page.locator('c2-flow .beam-head').evaluate((element) => {
    const path = element as SVGPathElement
    const at = (length: number) => {
      const { x, y } = path.getPointAtLength(length).matrixTransform(path.getScreenCTM()!)
      return { x, y }
    }
    return { start: at(0), end: at(path.getTotalLength()) }
  })

const nodeBox = async (page: Page, id: string) => (await page.locator(`:is(c2-flow, c2-flow-editor) .node[data-node-id="${id}"]`).boundingBox())!

test('a message travels from its source to its target, then arrives', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const arrival = await host(page).evaluate(async (element: Flow) => {
    const order: string[] = []
    const message = { source: 'web', target: 'api', label: 'order.created', duration: 50, data: { id: 7 } }
    element.addEventListener('message-arrive', (event) => order.push(event.detail.message === message ? 'same message' : 'other'))
    const arrived = await element.send(message)
    return [...order, arrived]
  })
  expect(arrival).toEqual(['same message', true])
  await expect(beams(page)).toHaveCount(0)

  await send(page, { source: 'web', target: 'api', label: 'order.created', duration: 60_000 })
  await expect(beams(page)).toHaveCount(1)
  await expect(labels(page)).toHaveText('order.created')
  const web = await nodeBox(page, 'web')
  const api = await nodeBox(page, 'api')
  const { start, end } = await pathEnds(page)
  expect(Math.abs(start.x - (web.x + web.width))).toBeLessThan(3)
  expect(Math.abs(start.y - (web.y + web.height / 2))).toBeLessThan(3)
  expect(Math.abs(end.x - api.x)).toBeLessThan(12)
  // The head enters at the source, crosses, and has left by the time the message arrives.
  expect((await litAt(page, 0)).to).toBeCloseTo(0, 2)
  const half = await litAt(page, 0.5)
  expect(half.from).toBeGreaterThan(0.3)
  expect(half.to).toBeLessThan(1)
  expect((await litAt(page, 1)).from).toBeGreaterThanOrEqual(1)
  // The accessibility check waits for finite animations to end.
  await beams(page).evaluate((beam) => beam.getAnimations({ subtree: true }).forEach((animation) => animation.finish()))
  await accessible(page)
})

test('a response travels back along the edge of its request', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, { source: 'api', target: 'web', kind: 'response', duration: 60_000 })
  await expect(beams(page)).toHaveClass(/message--response/)
  expect((await litAt(page, 0)).from).toBeCloseTo(1, 2)
  expect((await litAt(page, 1)).to).toBeLessThanOrEqual(0)
})

test('a message follows a foreign key from row to row', async ({ page, renderScenario }) => {
  const rows = [
    { id: 'id', label: 'id' },
    { id: 'ref', label: 'ref' },
    { id: 'note', label: 'note' },
  ]
  await renderScenario(
    flow(
      'edge-type="step"',
      [
        { id: 'a', label: 'a', rows },
        { id: 'b', label: 'b', rows },
      ],
      [
        { source: 'a', target: 'b', sourcePort: 'id', targetPort: 'id' },
        { source: 'a', target: 'b', sourcePort: 'note', targetPort: 'ref' },
      ],
    ),
  )
  await send(page, { source: 'a', target: 'b', sourcePort: 'note', duration: 60_000 })
  const middle = async (table: string, row: string) => {
    const box = (await page.locator(`:is(c2-flow, c2-flow-editor) .node[data-node-id="${table}"] [data-flow-port="${row}"]`).first().boundingBox())!
    return box.y + box.height / 2
  }
  const { start, end } = await pathEnds(page)
  expect(Math.abs(start.y - (await middle('a', 'note')))).toBeLessThan(3)
  expect(Math.abs(end.y - (await middle('b', 'ref')))).toBeLessThan(3)
})

test('a message that cannot arrive resolves to false', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, { source: 'web', target: 'db' }, { source: 'web', target: 'nowhere' })
  await expect.poll(() => results(page)).toEqual([false, false])

  await send(page, { source: 'web', target: 'api', duration: 60_000 }, { source: 'api', target: 'db', duration: 60_000 })
  await expect(beams(page)).toHaveCount(2)
  await host(page).evaluate((element: Flow) => (element.edges = [{ source: 'api', target: 'db' }]))
  await expect(beams(page)).toHaveCount(1)
  await expect.poll(() => results(page)).toEqual([false, false, false])
  await host(page).evaluate((element) => element.remove())
  await expect.poll(() => results(page)).toEqual([false, false, false, false])
})

/** Reports the `data` of the pressed messages in the flow's `data-clicked`. */
const reportClicks = (page: Page) =>
  host(page).evaluate((element: Flow) =>
    element.addEventListener('message-click', (event) => (element.dataset.clicked = JSON.stringify(event.detail.messages.map((message) => message.data)))),
  )

/** Holds beam `index` at `progress` (0 to 1) and returns the point `share` (0 to 1) along its edge, in viewport pixels. */
const holdAt = (page: Page, index: number, progress: number, share: number) =>
  beams(page)
    .nth(index)
    .evaluate(
      (beam, { progress, share }) => {
        for (const animation of beam.getAnimations({ subtree: true })) {
          animation.pause()
          animation.currentTime = Number(animation.effect!.getComputedTiming().duration) * progress
        }
        const path = beam.querySelector<SVGPathElement>('.beam-hit')!
        const { x, y } = path.getPointAtLength(path.getTotalLength() * share).matrixTransform(path.getScreenCTM()!)
        return { x, y }
      },
      { progress, share },
    )

test('messages alike sent together share a beam, and a press reports them all', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await reportClicks(page)
  const message = { source: 'web', target: 'api', label: 'order', duration: 60_000 }
  await send(page, { ...message, data: 1 }, { ...message, data: 2 })
  await expect(beams(page)).toHaveCount(1)
  await expect(labels(page)).toHaveText('order ×2')
  await labels(page).click()
  await expect(host(page)).toHaveAttribute('data-clicked', '[1,2]')
  // A message of another kind has a beam of its own, and the label is the last one's.
  await send(page, { ...message, label: 'refused', kind: 'error', data: 3 })
  await expect(beams(page)).toHaveCount(2)
  await expect(labels(page)).toHaveText('refused')
  await expect(labels(page)).toHaveClass(/message--error/)
})

test('a short message gets a new beam when the previous one is nearly over', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const now = Date.now()
  await page.clock.install({ time: now - 1000 })
  await page.clock.pauseAt(now)
  const message = { source: 'web', target: 'api', duration: 120 }
  await send(page, message)
  await page.clock.runFor(100)
  await send(page, message)
  await expect(beams(page)).toHaveCount(2)
  await page.clock.runFor(20)
  await expect(beams(page)).toHaveCount(1)
  expect(await results(page)).toEqual([true])
  await page.clock.runFor(100)
  expect(await results(page)).toEqual([true, true])
})

test('the latest message takes the label even when it joins an earlier beam', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await reportClicks(page)
  const message = { source: 'web', target: 'api', duration: 60_000 }
  await send(page, { ...message, label: 'A', data: 1 }, { ...message, label: 'B', kind: 'error', data: 2 }, { ...message, label: 'C', data: 3 })
  await expect(beams(page)).toHaveCount(2)
  await expect(labels(page)).toHaveText('A · C')
  await labels(page).click()
  await expect(host(page)).toHaveAttribute('data-clicked', '[1,3]')
})

test('two messages of one beam keep both names, and more show their count', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const message = { source: 'web', target: 'api', duration: 60_000 }
  await send(page, { ...message, label: 'order.created' }, { ...message, label: 'order.paid' })
  await expect(labels(page)).toHaveText('order.created · order.paid')
  const back = { source: 'db', target: 'api', duration: 60_000 }
  await send(page, { ...back, label: 'a' }, { ...back, label: 'b' }, { ...back, label: 'c' })
  await expect(labels(page).nth(1)).toHaveText('×3')
})

test('a press on an edge reports the message whose light is nearest', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await reportClicks(page)
  await send(page, { source: 'web', target: 'api', duration: 60_000, data: 'first' }, { source: 'web', target: 'api', duration: 50_000, data: 'second' })
  await expect(beams(page)).toHaveCount(2)
  const end = await holdAt(page, 0, 0.75, 0.9)
  const start = await holdAt(page, 1, 0.25, 0.1)
  await page.mouse.click(end.x, end.y)
  await expect(host(page)).toHaveAttribute('data-clicked', '["first"]')
  await page.mouse.click(start.x, start.y)
  await expect(host(page)).toHaveAttribute('data-clicked', '["second"]')
})

test('a message that joins a crowded edge keeps its own duration', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  // Different durations, so that each has a beam of its own up to the limit.
  await send(page, ...Array.from({ length: 6 }, (_, i) => ({ source: 'web', target: 'api', duration: 60_000 + i })))
  await expect(beams(page)).toHaveCount(6)
  await send(page, { source: 'web', target: 'api', duration: 50 })
  await expect.poll(() => results(page)).toEqual([true])
  await expect(beams(page)).toHaveCount(6)
  // It has left the beam it joined.
  await expect(labels(page)).toHaveCount(0)
})

test('a slow message among quick ones has a light of its own to the end', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, ...Array.from({ length: 6 }, (_, i) => ({ source: 'web', target: 'api', duration: 300 + i })))
  await send(page, { source: 'web', target: 'api', label: 'slow job', duration: 60_000 })
  await expect.poll(() => results(page)).toHaveLength(6)
  await expect(beams(page)).toHaveCount(1)
  await expect(beams(page)).toHaveAttribute('style', /--_duration: 60000ms/)
  await expect(labels(page)).toHaveText('slow job')
})

test('a message without a label leaves the name of the one before it', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, { source: 'web', target: 'api', label: 'order.created', duration: 60_000 }, { source: 'web', target: 'api', duration: 50_000 })
  await expect(beams(page)).toHaveCount(2)
  await expect(labels(page)).toHaveText('order.created')
})

test('a label that is not text does not stop the flow from drawing', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, { source: 'web', target: 'api', label: 201 as unknown as string, duration: 60_000 })
  await expect(labels(page)).toHaveText('201')
  await send(page, { source: 'api', target: 'db', label: {} as unknown as string, duration: 60_000 })
  await expect(beams(page)).toHaveCount(2)
  await expect(labels(page)).toHaveCount(1)
})

test('what renderMessage draws takes the place of the edge’s label, whatever its classes, and nothing leaves that label', async ({ page, renderScenario }) => {
  await renderScenario(flow('', NODES, [{ ...EDGES[0], label: '1.2k/s' }, EDGES[1]]))
  await reportClicks(page)
  await host(page).evaluate((element: Flow) => {
    element.renderNode = ({ node }) => {
      const body = document.createElement('div')
      body.className = 'messages'
      body.textContent = node.label
      return body
    }
    element.renderMessage = ({ message }) => {
      if (message.kind === 'error') return null
      const own = document.createElement('b')
      own.className = 'message'
      own.textContent = `#${message.data}`
      return own
    }
  })
  await send(page, { source: 'web', target: 'api', kind: 'error', label: 'refused', duration: 60_000 })
  await expect(beams(page)).toHaveCount(1)
  await expect(page.locator('c2-flow .edge-label')).toHaveText('1.2k/s')
  await expect(page.locator('c2-flow .message-custom')).toHaveCount(0)
  await send(page, { source: 'web', target: 'api', duration: 60_000, data: 7 })
  await expect(page.locator('c2-flow .edge-label')).toHaveCount(0)
  await page.locator('c2-flow .message-custom').click()
  await expect(host(page)).toHaveAttribute('data-clicked', '[7]')
})

test('in the editor a press on the edge selects it, and one on the label reports the message', async ({ page, renderScenario }) => {
  await renderScenario(flow().replaceAll('c2-flow', 'c2-flow-editor'))
  await reportClicks(page)
  await send(page, { source: 'web', target: 'api', label: 'order', duration: 60_000, data: 1 })
  const web = await nodeBox(page, 'web')
  const api = await nodeBox(page, 'api')
  await page.mouse.click((web.x + web.width + api.x) / 2, web.y + web.height / 2)
  await expect(page.locator('c2-flow-editor .edge.is-selected')).toHaveCount(1)
  await expect(host(page)).not.toHaveAttribute('data-clicked')
  await labels(page).click()
  await expect(host(page)).toHaveAttribute('data-clicked', '[1]')
  // The label stands in for the edge's own: a right-click still opens the menu of the edge.
  await labels(page).click({ button: 'right' })
  await expect(page.locator('c2-flow-editor c2-menu-item[value="flow:delete"]')).toBeVisible()
})

test('a flood on one edge keeps a bounded number of beams and every message arrives', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const outcome = await host(page).evaluate(async (element: Flow) => {
    let arrived = 0
    element.addEventListener('message-arrive', () => arrived++)
    // Different durations never share a beam for having left together, only for the limit.
    const sent = Array.from({ length: 200 }, (_, i) => element.send({ source: 'web', target: 'api', duration: 300 + i }))
    await element.updateComplete
    const drawn = element.shadowRoot!.querySelectorAll('.beam').length
    const settled = await Promise.all(sent)
    return { drawn, arrived, all: settled.every(Boolean) }
  })
  expect(outcome).toMatchObject({ arrived: 200, all: true })
  expect(outcome.drawn).toBeLessThan(12)
})

test('renderMessage draws the label, and undefined keeps the built-in one', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await host(page).evaluate((element: Flow) => {
    element.renderMessage = ({ message, kind }) => (kind === 'error' ? undefined : `#${(message.data as { id: number }).id}`)
  })
  await send(
    page,
    { source: 'web', target: 'api', duration: 60_000, data: { id: 7 } },
    { source: 'api', target: 'db', kind: 'error', label: 'refused', duration: 60_000 },
  )
  await expect(page.locator('c2-flow .message-custom')).toHaveText('#7')
  await expect(labels(page)).toHaveText('refused')
})

test('with reduced motion a message lights its whole edge and still arrives', async ({ page, renderScenario }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await renderScenario(flow('', NODES, [{ ...EDGES[0], rate: 5 }, EDGES[1]]))
  await send(page, { source: 'web', target: 'api', duration: 1500 })
  const head = page.locator('c2-flow .beam-head')
  await expect(head).toHaveCSS('animation-name', 'none')
  await expect(head).toHaveCSS('stroke-dasharray', 'none')
  await expect(page.locator('c2-flow .traffic--head')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('c2-flow .traffic--tail')).toHaveCSS('stroke-dashoffset', '0px')
  await expect.poll(() => results(page)).toEqual([true])
})

test('a rate draws traffic, denser on the busier edge, and none for an unusable rate', async ({ page, renderScenario }) => {
  const nodes = [...NODES, { id: 'log', label: 'Log' }]
  await renderScenario(
    flow('', nodes, [
      { ...EDGES[0], rate: 400 },
      { ...EDGES[1], rate: 100 },
      { source: 'api', target: 'log', rate: -1 },
    ]),
  )
  const traffic = page.locator('c2-flow .traffic--head')
  await expect(traffic).toHaveCount(2)
  const gaps = await traffic.evaluateAll((paths) => paths.map((path) => Number((path as SVGPathElement).style.getPropertyValue('--_gap'))))
  expect(gaps).toEqual([44, 88])
  const [offset, duration] = await traffic.first().evaluate((path) => {
    const [animation] = path.getAnimations()
    animation.pause()
    const timing = Number(animation.effect!.getComputedTiming().duration)
    animation.currentTime = 0
    const start = parseFloat(getComputedStyle(path).strokeDashoffset)
    animation.currentTime = timing / 2
    return [parseFloat(getComputedStyle(path).strokeDashoffset) - start, timing]
  })
  expect(offset).toBeCloseTo(-22, 1)
  expect(duration).toBeCloseTo(660, 0)
  await host(page).evaluate((element) => {
    element.style.setProperty('--c2-flow__traffic--length', '33px')
    element.style.setProperty('--c2-flow__traffic--animation-duration', '10s')
  })
  await expect(page.locator('c2-flow .traffic--tail').first()).toHaveCSS('stroke-dasharray', '33px, 11px')
  await expect(traffic.first()).toHaveCSS('animation-duration', '4.4s')
  // Longer than the gap, the beams would join into a line.
  await host(page).evaluate((element) => element.style.setProperty('--c2-flow__traffic--length', '90px'))
  // WebKit computes 35.200001px.
  await expect(page.locator('c2-flow .traffic--tail').first()).toHaveCSS('stroke-dasharray', /^35\.2\d*px, 8\.8\d*px$/)
})

test('live rates move a stream only when its traffic about doubles or halves', async ({ page, renderScenario }) => {
  const edges = (rate: number) => [
    { ...EDGES[0], rate: 400 },
    { ...EDGES[1], rate },
  ]
  await renderScenario(flow('', NODES, edges(100)))
  const gap = () =>
    host(page).evaluate(async (element: Flow) => {
      await element.updateComplete
      return [...element.shadowRoot!.querySelectorAll<SVGPathElement>('.traffic--head')].map((path) => path.style.getPropertyValue('--_gap').trim())
    })
  const set = (rate: number) => host(page).evaluate((element: Flow, next) => (element.edges = next), edges(rate))
  await set(112)
  expect(await gap()).toEqual(['44', '88'])
  await set(50)
  expect(await gap()).toEqual(['44', '124'])
  await set(0.001)
  expect(await gap()).toEqual(['44', '352'])
  // Motion turned off through the variable: the stream still shows on a quiet edge.
  await host(page).evaluate((element) => element.style.setProperty('--c2-flow__traffic--animation-duration', '0s'))
  await expect(page.locator('c2-flow .traffic--tail').nth(1)).toHaveCSS('stroke-dashoffset', '0px')
})

test('a stream goes on undisturbed when the rate of another edge starts or stops', async ({ page, renderScenario }) => {
  await renderScenario(flow('', NODES, [EDGES[0], { ...EDGES[1], rate: 5 }]))
  const kept = await host(page).evaluate(async (element: Flow) => {
    const head = () => [...element.shadowRoot!.querySelectorAll('.traffic--head')].pop()
    const before = head()
    const [web, api] = element.edges
    element.edges = [{ ...web, rate: 5 }, api]
    await element.updateComplete
    const started = head() === before
    element.edges = [web, api]
    await element.updateComplete
    return [started, head() === before]
  })
  expect(kept).toEqual([true, true])
})

test('a name longer than its edge leaves the nodes under it to the pointer', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await reportClicks(page)
  await send(page, { source: 'web', target: 'api', label: 'a.very.long.event.name.indeed', duration: 60_000, data: 1 })
  const label = (await labels(page).boundingBox())!
  const web = await nodeBox(page, 'web')
  expect(label.x).toBeLessThan(web.x + web.width - 20)
  await page.mouse.click(label.x + 8, label.y + label.height / 2)
  await expect(page.locator('c2-flow .node.is-selected')).toHaveAttribute('data-node-id', 'web')
  await expect(host(page)).not.toHaveAttribute('data-clicked')
  await labels(page).click()
  await expect(host(page)).toHaveAttribute('data-clicked', '[1]')
})

test('an edge that is not drawn does not thin out the others', async ({ page, renderScenario }) => {
  await renderScenario(flow('', NODES, [{ ...EDGES[0], rate: 5 }, EDGES[1], { source: 'api', target: 'hidden', rate: 100_000 }]))
  await expect(page.locator('c2-flow .traffic--head')).toHaveAttribute('style', /--_gap: 44/)
})

test('a label follows the way its edge runs, not the direction of the flow', async ({ page, renderScenario }) => {
  const nodes = [
    { id: 'web', label: 'Web', position: { x: 0, y: 0 } },
    { id: 'api', label: 'API', position: { x: 0, y: 200 } },
    { id: 'db', label: 'Database', position: { x: 260, y: 0 } },
  ]
  await renderScenario(
    flow('direction="LR"', nodes, [
      { source: 'web', target: 'api', sourceSide: 'bottom', targetSide: 'top' },
      { source: 'web', target: 'db' },
    ]),
  )
  const label = 'a.very.long.event.name.indeed'
  await send(page, { source: 'web', target: 'api', label, duration: 60_000 }, { source: 'web', target: 'db', label, duration: 60_000 })
  await expect(labels(page)).toHaveCount(2)
  const shares = await labels(page).evaluateAll((all) => all.map((one) => one.querySelector<HTMLElement>('.message-press')!.offsetWidth / one.clientWidth))
  expect(shares[0]).toBeCloseTo(1, 1)
  expect(shares[1]).toBeLessThan(0.8)
})

test('a steady flow of messages on one edge is lit to the end of each trip', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const { late, most } = await host(page).evaluate(async (element: Flow) => {
    const light = () => element.shadowRoot!.querySelectorAll('.beam').length
    let late = 0
    let most = 0
    const trips: Promise<unknown>[] = []
    for (let i = 0; i < 20; i++) {
      const last = element.send({ source: 'web', target: 'api', duration: 900 })
      trips.push(last)
      await new Promise((resolve) => setTimeout(resolve, 125))
      most = Math.max(most, light())
      // The youngest light is never much older than the message that has just left.
      const heads = [...element.shadowRoot!.querySelectorAll('.beam-head')]
      const age = Number(heads[heads.length - 1].getAnimations()[0]?.currentTime ?? 900)
      late = Math.max(late, age - 125)
    }
    await Promise.all(trips)
    return { late, most }
  })
  expect(late).toBeLessThan(350)
  expect(most).toBeLessThan(12)
})

test('a name over a node close beside a long edge leaves that node to the pointer', async ({ page, renderScenario }) => {
  const nodes = [0, 200, 400].map((x, i) => ({ ...NODES[i], position: { x, y: 0 } }))
  await renderScenario(flow('', nodes, [{ source: 'web', target: 'db' }]))
  await reportClicks(page)
  // The edge passes 4px under the node in the middle, so it stays straight and its name reaches over that node.
  await host(page).evaluate((element: Flow) => {
    const { height } = element.shadowRoot!.querySelector<HTMLElement>('.node[data-node-id="api"]')!.getBoundingClientRect()
    const { height: end } = element.shadowRoot!.querySelector<HTMLElement>('.node[data-node-id="web"]')!.getBoundingClientRect()
    const zoom = height / element.shadowRoot!.querySelector<HTMLElement>('.node[data-node-id="api"]')!.offsetHeight
    element.nodes = element.nodes.map((node) => (node.id === 'api' ? { ...node, position: { x: 200, y: (end / 2 - height) / zoom - 4 } } : node))
  })
  await send(page, { source: 'web', target: 'db', label: 'order', duration: 60_000, data: 1 })
  const label = (await labels(page).boundingBox())!
  const api = await nodeBox(page, 'api')
  const point = { x: label.x + label.width / 2, y: (label.y + api.y + api.height) / 2 }
  // Over both.
  expect(point.y).toBeGreaterThan(label.y)
  expect(point.y).toBeLessThan(api.y + api.height)
  await page.mouse.click(point.x, point.y)
  await expect(page.locator('c2-flow .node.is-selected')).toHaveAttribute('data-node-id', 'api')
  await expect(host(page)).not.toHaveAttribute('data-clicked')
})

test('a tall message leaves the nodes it covers to the pointer', async ({ page, renderScenario }) => {
  const nodes = [
    { id: 'web', label: 'Web', position: { x: 0, y: 120 } },
    { id: 'api', label: 'API', position: { x: 420, y: 120 } },
    { id: 'db', label: 'Database', position: { x: 210, y: 40 } },
  ]
  await renderScenario(flow('', nodes, [{ source: 'web', target: 'api' }]))
  await reportClicks(page)
  await host(page).evaluate((element: Flow) => {
    element.renderMessage = () => {
      const box = document.createElement('div')
      box.style.cssText = 'width: 100px; height: 80px; opacity: 0.5; background: gold'
      return box
    }
  })
  await send(page, { source: 'web', target: 'api', duration: 60_000, data: 1 })
  await expect(page.locator('c2-flow .message-custom')).toHaveCount(1)
  const db = await nodeBox(page, 'db')
  await page.mouse.click(db.x + db.width / 2, db.y + db.height / 2)
  await expect(page.locator('c2-flow .node.is-selected')).toHaveAttribute('data-node-id', 'db')
  await expect(host(page)).not.toHaveAttribute('data-clicked')
})

test('a duration no timer can hold does not arrive at once', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  const outcome = await host(page).evaluate((element: Flow) =>
    Promise.race([element.send({ source: 'web', target: 'api', duration: 3e9 }), new Promise((resolve) => setTimeout(resolve, 200, 'on its way'))]),
  )
  expect(outcome).toBe('on its way')
})

test('traffic rests while the flow is scrolled out of view', async ({ page, renderScenario }) => {
  await renderScenario(`${flow('', NODES, [{ ...EDGES[0], rate: 5 }, EDGES[1]])}<div style="height: 3000px"></div>`)
  const traffic = page.locator('c2-flow .traffic--head')
  await expect(traffic).toHaveCSS('animation-play-state', 'running')
  await page.evaluate(() => window.scrollTo(0, 2000))
  await expect(traffic).toHaveCSS('animation-play-state', 'paused')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(traffic).toHaveCSS('animation-play-state', 'running')
})

test('the message variables and a message’s own colour reach its light and its label', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await host(page).evaluate((element: Flow) => {
    element.style.setProperty('--c2-flow__message__request--color', 'rgb(1, 2, 3)')
    element.style.setProperty('--c2-flow__beam--width', '7px')
    element.style.setProperty('--c2-flow__beam--length', '30')
    element.style.setProperty('--c2-flow__beam--animation-timing-function', 'linear')
    element.style.setProperty('--c2-flow__beam-glow--opacity', '0.5')
    const label = {
      'background-color': 'rgb(4, 5, 6)',
      color: 'rgb(250, 251, 252)',
      'font-size': '15px',
      'font-weight': '700',
      padding: '3px 9px',
      'border-width': '2px',
      'border-radius': '4px',
    }
    for (const [name, value] of Object.entries(label)) element.style.setProperty(`--c2-flow__message-label--${name}`, value)
  })
  await send(
    page,
    { source: 'web', target: 'api', kind: 'request', label: 'GET', duration: 60_000 },
    { source: 'api', target: 'db', color: 'rgb(7, 8, 9)', duration: 60_000 },
  )
  const head = page.locator('c2-flow .beam.message--request .beam-head')
  await expect(head).toHaveCSS('stroke', 'rgb(1, 2, 3)')
  await expect(head).toHaveCSS('stroke-width', '7px')
  await expect(head).toHaveCSS('animation-timing-function', 'linear')
  await expect(page.locator('c2-flow .beam.message--request .beam-tail')).toHaveCSS('stroke-dasharray', '30px, 300px')
  await expect(page.locator('c2-flow .beam.message--request .beam-glow')).toHaveCSS('opacity', '0.5')
  await expect(labels(page)).toHaveCSS('background-color', 'rgb(4, 5, 6)')
  await expect(labels(page)).toHaveCSS('color', 'rgb(250, 251, 252)')
  await expect(labels(page)).toHaveCSS('font-size', '15px')
  await expect(labels(page)).toHaveCSS('font-weight', '700')
  await expect(labels(page)).toHaveCSS('padding', '3px 9px')
  await expect(labels(page)).toHaveCSS('border-top-width', '2px')
  await expect(labels(page)).toHaveCSS('border-radius', '4px')
  await expect(labels(page)).toHaveCSS('border-top-color', 'rgb(1, 2, 3)')
  await expect(page.locator('c2-flow .beam.message--event .beam-head')).toHaveCSS('stroke', 'rgb(7, 8, 9)')
})

test('a message colour from data cannot carry other styles', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, { source: 'web', target: 'api', color: 'red; position: fixed; background: url(//example.test)', duration: 60_000 })
  await expect(beams(page)).toHaveCSS('position', 'static')
  await expect(beams(page)).toHaveCSS('background-image', 'none')
  await send(page, { source: 'api', target: 'db', color: 'var(--none, url(https://example.test/a.svg#a))', duration: 60_000 })
  await expect(beams(page)).toHaveCount(2)
  await expect(page.locator('c2-flow .beam-head').nth(1)).toHaveCSS('stroke', /^rgb/)
})

test('a flow taken out and put back shows none of its old messages', async ({ page, renderScenario }) => {
  await renderScenario(flow())
  await send(page, { source: 'web', target: 'api', duration: 60_000 })
  await expect(beams(page)).toHaveCount(1)
  await host(page).evaluate((element: Flow) => {
    const parent = element.parentElement!
    element.remove()
    parent.append(element)
  })
  await expect(beams(page)).toHaveCount(0)
  await expect.poll(() => results(page)).toEqual([false])
})

test('the label of a passing message takes the place of the edge’s own, and a press on it reports the message', async ({ page, renderScenario }) => {
  await renderScenario(flow('', NODES, [{ ...EDGES[0], label: '1.2k/s' }, EDGES[1]]))
  await host(page).evaluate((element: Flow) =>
    element.addEventListener('message-click', (event) => (element.dataset.clicked = String(event.detail.message.data))),
  )
  await expect(page.locator('c2-flow .edge-label')).toHaveText('1.2k/s')
  await send(page, { source: 'web', target: 'api', label: 'order.created', duration: 60_000, data: 'payload' })
  await expect(page.locator('c2-flow .edge-label')).toHaveCount(0)
  await labels(page).click()
  await expect(host(page)).toHaveAttribute('data-clicked', 'payload')
})
