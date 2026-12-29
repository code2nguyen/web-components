import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

type Properties = Record<string, unknown>

/** Adds a chart on the built-in engine, drawn as SVG so that what it drew can be read, and waits for it. */
async function add(page: Page, tag: string, attributes: Record<string, string>, properties: Properties, children = '') {
  await page.evaluate(
    async ([tag, attributes, properties, children]) => {
      if (!customElements.get(tag)) await import(`/packages/components/chart/src/${tag.slice(3)}.ts`)
      const chart = document.createElement(tag)
      for (const [name, value] of Object.entries({ engine: 'native', renderer: 'svg', legend: 'none', ...attributes })) chart.setAttribute(name, value)
      chart.innerHTML = children
      Object.assign(chart, properties)
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')!.append(chart)
      await ready
    },
    [tag, attributes, properties, children] as const,
  )
  return page.locator(tag)
}

const PLOT = '.plot svg'

/** Sends pointer events to the middle of the plot, moved by `x` and `y`. */
const touch = (page: Page, tag: string, steps: [type: string, id: number, x: number, y: number][]) =>
  page
    .locator(tag)
    .locator(PLOT)
    .evaluate((plot, steps) => {
      const box = plot.getBoundingClientRect()
      for (const [type, pointerId, x, y] of steps)
        plot.dispatchEvent(
          new PointerEvent(type, {
            pointerId,
            pointerType: 'touch',
            isPrimary: pointerId === 1,
            buttons: /up|leave/.test(type) ? 0 : 1,
            clientX: box.left + box.width / 2 + x,
            clientY: box.top + box.height / 2 + y,
            // As the browser sends them: a leave does not bubble, and is sent to each element that is left.
            bubbles: true,
            composed: true,
          }),
        )
    }, steps)

test('what a finger tapped stays described once the finger is lifted', async ({ page, scenario }) => {
  await scenario('empty')
  const rows = [
    { name: 'a', value: 3 },
    { name: 'b', value: 5 },
  ]
  const chart = await add(page, 'c2-pie-chart', { 'label-field': 'name' }, { data: rows })
  const tooltip = chart.locator('[part~="tooltip"]')
  await touch(page, 'c2-pie-chart', [
    ['pointerdown', 1, 40, 0],
    ['pointerup', 1, 40, 0],
    ['pointerleave', 1, 40, 0],
  ])
  await expect(tooltip).toBeVisible()
  await expect(tooltip).toContainText('a')
  // A tap beside the slices closes it.
  const box = (await chart.locator(PLOT).boundingBox())!
  await touch(page, 'c2-pie-chart', [['pointerdown', 1, 4 - box.width / 2, 4 - box.height / 2]])
  await expect(tooltip).toBeHidden()
})

const HALL = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">
  <defs><linearGradient id="fade"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#0a7"/></linearGradient></defs>
  <rect width="400" height="200" fill="#000" fill-opacity="0.05"/>
  <g display="none"><rect width="400" height="200" fill="#f0f"/></g>
  <rect width="9" height="9" visibility="hidden" fill="#0ff"/>
  <rect x="300" y="10" width="90" height="90" fill="url(#fade)"/>
  <path d="M0 150H400" fill="none" stroke="#123456" stroke-dasharray="6 3"/>
  <g id="hall"><rect x="10" y="10" width="50" height="90"/><rect x="80" y="10" width="50" height="90"/></g>
  <text x="100" y="180" text-anchor="middle" font-size="20" fill="#c00">
    Main <tspan font-weight="700">hall</tspan>
  </text>
</svg>`

const addHall = (page: Page, attributes: Record<string, string> = {}) =>
  add(page, 'c2-map-chart', { 'region-field': 'room', 'value-field': 'people', ...attributes }, { geo: HALL, data: [{ room: 'hall', people: 3 }] })

test('an SVG map keeps the words, the see-through shapes and the hidden layers of its drawing', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await addHall(page)
  const drawn = await chart.locator(PLOT).evaluate((plot) => ({
    words: [...plot.querySelectorAll('text')].map((node) => [node.textContent, node.getAttribute('fill')]),
    // The runs of an anchored line are centred on its place together.
    ...(() => {
      const [first, last] = [...plot.querySelectorAll<SVGTextContentElement>('text')]
      const start = Number(first.getAttribute('x'))
      const end = Number(last.getAttribute('x')) + last.getComputedTextLength()
      return { centre: (start + end) / 2 }
    })(),
    fills: [...plot.querySelectorAll('path')].map((node) => `${node.getAttribute('fill')} ${node.getAttribute('fill-opacity') ?? ''}`.trim()),
    dash: plot.querySelector('path[stroke="#123456"]')?.getAttribute('stroke-dasharray'),
  }))
  expect(drawn.words).toEqual([
    ['Main ', '#c00'],
    ['hall', '#c00'],
  ])
  expect(Math.abs(drawn.centre - 100)).toBeLessThan(1)
  expect(drawn.fills[0]).toBe('#000 0.05')
  expect(drawn.fills).toContain('#0a7')
  expect(drawn.fills.join()).not.toMatch(/#f0f|#0ff|url/)
  expect(drawn.dash).toBe('6 3')
})

test('a region of several shapes is one thing to point at', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await addHall(page)
  const rooms = chart.locator(`${PLOT} path`)
  const places = await rooms.evaluateAll((paths) =>
    paths
      .filter((path) => /^M(10|80) 10h50/.test(path.getAttribute('d') ?? ''))
      .map((path) => {
        const box = path.getBoundingClientRect()
        return [box.left + box.width / 2, box.top + box.height / 2] as const
      }),
  )
  expect(places).toHaveLength(2)
  const outline = (start: string) =>
    rooms.evaluateAll((paths, start) => paths.find((path) => path.getAttribute('d')?.startsWith(start))?.getAttribute('stroke'), `${start} 10h50`)
  const rest = await outline('M80')
  await page.mouse.move(...places[0])
  // The other half is outlined with it.
  await expect.poll(() => outline('M80')).not.toBe(rest)
  expect(await outline('M10')).toBe(await outline('M80'))
})

const zoomOf = (page: Page) =>
  page
    .locator('c2-map-chart')
    .locator(`${PLOT} path`)
    .first()
    .evaluate((path) => Number(/scale\(([\d.]+)/.exec(path.getAttribute('transform') ?? '')?.[1]))

test('two fingers zoom a map that roams, and the page leaves the gesture to it', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await addHall(page, { roam: 'both' })
  expect(
    await chart
      .locator('.plot')
      .evaluate((plot) => getComputedStyle([plot, ...plot.querySelectorAll('*')].find((node) => (node as HTMLElement).style.touchAction) ?? plot).touchAction),
  ).toBe('none')
  const before = await zoomOf(page)
  await touch(page, 'c2-map-chart', [
    ['pointerdown', 1, -20, 0],
    ['pointerdown', 2, 20, 0],
    ['pointermove', 1, -40, 0],
    ['pointermove', 2, 40, 0],
  ])
  await expect.poll(() => zoomOf(page)).toBeCloseTo(before * 2, 3)
  await touch(page, 'c2-map-chart', [
    ['pointerup', 2, 40, 0],
    ['pointerup', 1, -40, 0],
  ])
  // Sideways on a trackpad is no zoom; up is.
  const box = (await chart.locator(PLOT).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(30, 0)
  await page.mouse.wheel(0, -100)
  await expect.poll(() => zoomOf(page)).toBeCloseTo(before * 2 * 1.1, 3)
})

test('a map that only pans leaves pinching to the page', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await addHall(page, { roam: 'pan' })
  expect(
    await chart
      .locator('.plot')
      .evaluate((plot) => [plot, ...plot.querySelectorAll('*')].map((node) => (node as HTMLElement).style.touchAction).filter(Boolean)),
  ).toEqual(['pinch-zoom'])
})

test('the outlines of a map a hundredth of a degree wide are not rounded into steps', async ({ page, scenario }) => {
  await scenario('empty')
  const ring = Array.from({ length: 101 }, (_, index) => {
    const angle = (-index / 100) * Math.PI * 2
    return [2.35 + 0.005 * Math.cos(angle), 48.85 + 0.005 * Math.sin(angle)]
  })
  const geo = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Campus' }, geometry: { type: 'Polygon', coordinates: [ring] } }] }
  const chart = await add(page, 'c2-map-chart', { projection: 'mercator' }, { geo })
  const places = await chart
    .locator(`${PLOT} path`)
    .first()
    .evaluate((path) => {
      const points = path
        .getAttribute('d')!
        .match(/-?[\d.e-]+ -?[\d.e-]+/g)!
        .map((pair) => pair.split(' ').map(Number))
      return new Set(points.map(([x]) => x)).size
    })
  // 100 places around a circle are 51 columns; rounded, many of them fall together.
  expect(places).toBeGreaterThanOrEqual(51)
})

test('an option taken back is gone: a pie goes back to the order of its data', async ({ page, scenario }) => {
  await scenario('empty')
  const rows = [
    { name: 'a', value: 1 },
    { name: 'b', value: 5 },
    { name: 'c', value: 3 },
  ]
  const chart = await add(page, 'c2-pie-chart', { 'label-field': 'name' }, { data: rows })
  const slices = () => chart.locator(`${PLOT} path`).evaluateAll((paths) => paths.map((path) => path.getAttribute('d')))
  const before = await slices()
  await chart.evaluate((element) => element.setAttribute('sort', 'desc'))
  await expect.poll(slices).not.toEqual(before)
  await chart.evaluate((element) => element.setAttribute('sort', 'none'))
  await expect.poll(slices).toEqual(before)
})

test('one date alone on a time axis is shown among its days, in the language of the chart', async ({ page, scenario }) => {
  await scenario('empty')
  const at = new Date(2026, 4, 14, 12).getTime()
  const chart = await add(
    page,
    'c2-scatter-chart',
    { 'x-field': 'at', 'x-type': 'time', locale: 'de-DE' },
    { data: [{ at, value: 3 }] },
    '<c2-chart-series field="value"></c2-chart-series>',
  )
  const words = await chart.locator(`${PLOT} text`).allTextContents()
  expect(words).toContain('14. Mai')
  expect(words.join(' ')).not.toMatch(/\b(19|20)\d\d\b/)
})

test('a bar below the start of its axis is not drawn over the names', async ({ page, scenario }) => {
  await scenario('empty')
  const rows = [
    { name: 'a', left: -20, right: 10 },
    { name: 'b', left: 30, right: 40 },
  ]
  const chart = await add(
    page,
    'c2-butterfly-chart',
    { 'label-field': 'name' },
    { data: rows },
    '<c2-chart-series field="left" color="#ff0000"></c2-chart-series><c2-chart-series field="right" color="#0000ff"></c2-chart-series>',
  )
  const widths = await chart
    .locator(`${PLOT} path`)
    .evaluateAll((paths) =>
      paths.filter((path) => /^(#ff0000|rgb\(255, 0, 0\))$/.test(path.getAttribute('fill') ?? '')).map((path) => (path as SVGGraphicsElement).getBBox().width),
    )
  expect(widths).toHaveLength(2)
  expect(widths[0]).toBe(0)
  expect(widths[1]).toBeGreaterThan(20)
})

test('a gauge that counts down fills as far as its value', async ({ page, scenario }) => {
  await scenario('empty')
  const length = async (min: string, max: string, value: number) => {
    const chart = await add(page, 'c2-gauge-chart', { 'label-field': 'name', min, max }, { data: [{ name: 'Days', value }] })
    const size = await chart.locator(`${PLOT} path`).evaluateAll((paths) => paths.map((path) => path.getAttribute('d')))
    await chart.evaluate((element) => element.remove())
    return size
  }
  expect(await length('30', '0', 10)).toEqual(await length('0', '30', 20))
})

test('the names along an axis of thousands of candles are few, and quick to choose', async ({ page, scenario }) => {
  await scenario('empty')
  const data = Array.from({ length: 20_000 }, (_, index) => ({ day: `Day ${index}`, open: 10, close: 12, low: 8, high: 14 }))
  const chart = await add(page, 'c2-candlestick-chart', { 'x-field': 'day', renderer: 'canvas' }, { data })
  const measured = await chart.evaluate(async (element) => {
    const measure = CanvasRenderingContext2D.prototype.measureText
    let count = 0
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      count += 1
      return measure.call(this, text)
    }
    element.style.width = '500px'
    for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
    CanvasRenderingContext2D.prototype.measureText = measure
    return count
  })
  expect(measured).toBeLessThan(1000)
})

const FLOWS = [
  { source: 'Coal', target: 'Power', value: 4 },
  { source: 'Gas', target: 'Power', value: 3 },
  { source: 'Gas', target: 'Heat', value: 2 },
]

/** The names of the nodes that are not faded, in the order of the picture. */
const lit = (page: Page) =>
  page.locator('c2-sankey-chart').evaluate((chart) => {
    const engine = chart as unknown as { adapter: { flush(): void } }
    engine.adapter.flush()
    return [...chart.shadowRoot!.querySelectorAll('.plot svg text')]
      .filter((node) => Number(node.getAttribute('opacity') ?? 1) === 1)
      .map((node) => node.textContent)
  })

test('the arrow keys light the node they reach, with the mouse at rest on another and after new rows', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await add(page, 'c2-sankey-chart', { 'source-field': 'source', 'target-field': 'target', 'value-field': 'value' }, { data: FLOWS })
  const act = (action: Properties) =>
    chart.evaluate((element, action) => (element as unknown as { adapter: { dispatchAction(action: unknown): void } }).adapter.dispatchAction(action), action)
  const node = (index: number) => ({ type: 'highlight', seriesIndex: 0, dataType: 'node', dataIndex: index })
  const all = await lit(page)
  await act(node(0))
  const first = await lit(page)
  expect(first.length).toBeLessThan(all.length)
  await act({ type: 'downplay' })
  // The mouse rests on the last node; the keys then go to the first one.
  const [x, y] = await chart.evaluate((element) => {
    // At rest: what is lit is drawn last, and every paint replaces the shapes.
    ;(element as unknown as { adapter: { flush(): void } }).adapter.flush()
    // The ribbons are curves, the nodes are not.
    const nodes = [...element.shadowRoot!.querySelectorAll('.plot svg path')].filter((path) => !/c/i.test(path.getAttribute('d') ?? ''))
    const box = nodes[nodes.length - 1].getBoundingClientRect()
    return [box.left + box.width / 2, box.top + box.height / 2]
  })
  await page.mouse.move(x, y)
  await expect.poll(() => lit(page)).not.toEqual(all)
  expect(await lit(page)).not.toEqual(first)
  await act({ type: 'downplay' })
  await act(node(0))
  expect(await lit(page)).toEqual(first)
  // New rows number the nodes afresh.
  await page.mouse.move(0, 0)
  await act(node(0))
  await chart.evaluate((element, rows) => Object.assign(element, { data: rows }), [{ source: 'Wind', target: 'Heat', value: 1 }, ...FLOWS])
  await expect.poll(() => chart.locator(`${PLOT} text`).allTextContents()).toContain('Wind')
  expect((await lit(page)).sort()).toEqual([...first].sort())
  // Gone with its row: nothing fades.
  await chart.evaluate((element, rows) => Object.assign(element, { data: rows }), FLOWS.slice(1))
  await expect.poll(() => lit(page)).toEqual(await chart.locator(`${PLOT} text`).allTextContents())
})

test('a map keeps the place it was moved to when its box changes size', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await addHall(page, { roam: 'both' })
  const act = (action: Properties) =>
    chart.evaluate((element, action) => (element as unknown as { adapter: { dispatchAction(action: unknown): void } }).adapter.dispatchAction(action), action)
  await act({ type: 'geoRoam', zoom: 3, originX: 0, originY: 0 })
  /** The place of the drawing in the middle of the plot. */
  const middle = () =>
    chart.locator(PLOT).evaluate((plot) => {
      const [, x, y, scale] = /translate\((\S+) (\S+)\) scale\((\S+)\)/.exec(plot.querySelector('path')!.getAttribute('transform')!)!.map(Number)
      return [Number(plot.getAttribute('width')), (Number(plot.getAttribute('width')) / 2 - x) / scale, (Number(plot.getAttribute('height')) / 2 - y) / scale]
    })
  await expect.poll(() => zoomOf(page)).toBeGreaterThan(3)
  const [width, x, y] = await middle()
  await chart.evaluate((element) => (element.style.width = '420px'))
  await expect.poll(async () => (await middle())[0]).not.toBe(width)
  const [, afterX, afterY] = await middle()
  expect(afterX).toBeCloseTo(x, 1)
  expect(afterY).toBeCloseTo(y, 1)
})

test('a radar with every series switched off keeps its web and its names', async ({ page, scenario }) => {
  await scenario('empty')
  const rows = ['Speed', 'Price', 'Range', 'Comfort'].map((name, index) => ({ name, car: index + 2 }))
  const chart = await add(page, 'c2-radar-chart', { 'label-field': 'name' }, { data: rows }, '<c2-chart-series field="car"></c2-chart-series>')
  const drawn = () => chart.locator(`${PLOT} path`).count()
  const before = await drawn()
  await chart.evaluate((element) => {
    const { adapter } = element as unknown as { adapter: { setSeriesVisibility(index: number, visible: boolean): void } }
    adapter.setSeriesVisibility(0, false)
  })
  await expect.poll(drawn).toBeLessThan(before)
  expect(await drawn()).toBeGreaterThan(4)
  expect(await chart.locator(`${PLOT} text`).allTextContents()).toEqual(rows.map(({ name }) => name))
})

test('a click counts when the picture is drawn again between press and release', async ({ page, scenario }) => {
  await scenario('empty')
  const rows = [
    { name: 'a', value: 3 },
    { name: 'b', value: 5 },
  ]
  const chart = await add(page, 'c2-pie-chart', { 'label-field': 'name' }, { data: rows })
  await chart.evaluate((element) => element.addEventListener('point-click', () => (document.title = 'clicked')))
  const box = (await chart.locator(PLOT).boundingBox())!
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2)
  await page.mouse.down()
  const shapes = chart.locator(`${PLOT} path`)
  const pressed = await shapes.first().elementHandle()
  await chart.evaluate((element, rows) => Object.assign(element, { data: rows }), [...rows, { name: 'c', value: 0.1 }])
  await expect.poll(() => pressed!.evaluate((node) => node.isConnected)).toBe(false)
  await page.mouse.up()
  await expect(page).toHaveTitle('clicked')
})

test('an axis label of two lines is written on two lines', async ({ page, scenario }) => {
  await scenario('empty')
  await page.evaluate(() => {
    const written: [string, number][] = ((window as unknown as { written: unknown }).written = [])
    const write = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      written.push([text, y / devicePixelRatio])
      return write.call(this, text, x, y, ...rest)
    }
  })
  const data = [
    { period: 'Q1\n2026', value: 3 },
    { period: 'Q2\n2026', value: 5 },
  ]
  await add(page, 'c2-bar-chart', { 'label-field': 'period' }, { data }, '<c2-chart-series field="value"></c2-chart-series>')
  const written = await page.evaluate(() => (window as unknown as { written: [string, number][] }).written)
  const [first] = written.filter(([text]) => text === 'Q1').slice(-1)
  const [second] = written.filter(([text]) => text === '2026').slice(-1)
  expect(second[1] - first[1]).toBeGreaterThan(10)
  expect(written.map(([text]) => text).join()).not.toContain('\n')
})

test('the segments of a stacked bar meet on whole pixels', async ({ page, scenario }) => {
  await scenario('empty')
  await page.evaluate(() => {
    const drawn: number[][] = ((window as unknown as { drawn: unknown }).drawn = [])
    for (const name of ['rect', 'roundRect'] as const) {
      const draw = Path2D.prototype[name] as (...values: unknown[]) => void
      Object.assign(Path2D.prototype, {
        [name](this: Path2D, ...values: unknown[]) {
          drawn.push(values.slice(0, 4) as number[])
          return draw.apply(this, values)
        },
      })
    }
  })
  const data = [
    { name: 'a', one: 3.37, two: 5.21 },
    { name: 'b', one: 2.13, two: 4.79 },
  ]
  await add(
    page,
    'c2-bar-chart',
    { 'label-field': 'name', stack: '' },
    { data },
    '<c2-chart-series field="one"></c2-chart-series><c2-chart-series field="two"></c2-chart-series>',
  )
  const drawn = await page.evaluate(() => (window as unknown as { drawn: number[][] }).drawn)
  expect(drawn.length).toBeGreaterThanOrEqual(4)
  for (const [, y, , height] of drawn) expect([y % 1, height % 1]).toEqual([0, 0])
})

test('pointing at a room leaves the words of the drawing on top of it', async ({ page, scenario }) => {
  await scenario('empty')
  const geo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">
    <g id="room"><rect x="100" y="50" width="200" height="100"/><text x="110" y="70">Room 1</text></g>
  </svg>`
  const chart = await add(page, 'c2-map-chart', { 'region-field': 'room', 'value-field': 'people' }, { geo, data: [{ room: 'room', people: 3 }] })
  const room = chart.locator(`${PLOT} path`)
  const rest = await room.getAttribute('stroke')
  const box = (await chart.locator(PLOT).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(room).not.toHaveAttribute('stroke', rest!)
  expect(await chart.locator(PLOT).evaluate((plot) => plot.lastElementChild?.textContent)).toBe('Room 1')
})

test('labels are in the same place on a right-to-left page', async ({ page, scenario }) => {
  await scenario('empty')
  const data = [
    { x: 1, value: 3 },
    { x: 2, value: 5 },
  ]
  const lefts = async (dir: string) => {
    await page.evaluate((dir) => (document.documentElement.dir = dir), dir)
    const chart = await add(page, 'c2-scatter-chart', { 'x-field': 'x' }, { data }, '<c2-chart-series field="value"></c2-chart-series>')
    const found = await chart.locator(PLOT).evaluate((plot) => {
      const { left } = plot.getBoundingClientRect()
      return [...plot.querySelectorAll('text')].map((text) => Math.round(text.getBoundingClientRect().left - left))
    })
    await chart.evaluate((element) => element.remove())
    return found
  }
  expect(await lefts('rtl')).toEqual(await lefts('ltr'))
})

test.describe('in a time zone that changes to summer time', () => {
  test.use({ timezoneId: 'Europe/Paris', locale: 'en-GB' })

  test('the hours of a time axis stay by the clock after the change', async ({ page, scenario }) => {
    await scenario('empty')
    // Saturday to Tuesday, over Sunday 29 March 2026.
    const data = ['2026-03-28T00:00', '2026-03-31T00:00'].map((at, value) => ({ at: new Date(`${at}:00+0${value + 1}:00`).getTime(), value }))
    const chart = await add(page, 'c2-scatter-chart', { 'x-field': 'at', 'x-type': 'time' }, { data }, '<c2-chart-series field="value"></c2-chart-series>')
    const words = await chart.locator(`${PLOT} text`).allTextContents()
    expect(words).toContain('12:00')
    expect(words).toContain('30 Mar')
    expect(words).not.toContain('13:00')
  })
})

test('the outlines of a scaled drawing are as wide as those of any other', async ({ page, scenario }) => {
  await scenario('empty')
  const room = (transform: string, size: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><g transform="${transform}"><rect name="room" x="${size}" y="${size / 2}" width="${size * 2}" height="${size}"/></g></svg>`
  const pictures: string[] = []
  for (const geo of [room('scale(1)', 100), room('scale(0.1)', 1000), room('scale(10)', 10)]) {
    const chart = await add(
      page,
      'c2-map-chart',
      { renderer: 'canvas', style: '--c2-chart__region--border-width: 4px; --c2-chart__region--border-color: #ff0000' },
      { geo },
    )
    /** The width of the outline half way down the left side of the room, in pixels. */
    pictures.push(
      await chart
        .locator('.plot canvas')
        .first()
        .evaluate(async (canvas) => {
          for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
          const { width, height } = canvas as HTMLCanvasElement
          const { data } = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, Math.round(height / 2), Math.round(width / 2), 1)
          const line = Array.from({ length: data.length / 4 }, (_, at) => [...data.slice(at * 4, at * 4 + 4)].join())
          return line.join(' ')
        }),
    )
    await chart.evaluate((element) => element.remove())
  }
  expect(pictures[0]).toMatch(/255,0,0,255/)
  expect(pictures[1]).toBe(pictures[0])
  expect(pictures[2]).toBe(pictures[0])
})

test('a smooth line keeps a peak that shares its pixel with other rows', async ({ page, scenario }) => {
  await scenario('empty')
  const data = Array.from({ length: 1000 }, (_, at) => ({ at, value: at === 503 ? 100 : 10 }))
  for (const rows of [data, data.slice(470, 530)]) {
    // The peak is the only thing in the upper half.
    const chart = await add(page, 'c2-sparkline', { style: 'width: 40px; height: 40px' }, { data: rows }, '<c2-chart-series field="value"></c2-chart-series>')
    const painted = await chart
      .locator('.plot canvas')
      .first()
      .evaluate((canvas) => {
        const { width, height } = canvas as HTMLCanvasElement
        const { data } = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, Math.floor(height / 2))
        return data.some((value, at) => at % 4 === 3 && value > 100)
      })
    expect(painted).toBe(true)
    await chart.evaluate((element) => element.remove())
  }
})

test('a tap beside a small point clicks it, in a browser whose clicks do not say they are taps', async ({ page, scenario }) => {
  await scenario('empty')
  const data = [
    { x: 1, value: 3 },
    { x: 2, value: 5 },
  ]
  const chart = await add(page, 'c2-scatter-chart', { 'x-field': 'x' }, { data }, '<c2-chart-series field="value"></c2-chart-series>')
  const clicked = await chart.evaluate((element) => {
    const plot = element.shadowRoot!.querySelector('.plot svg')!
    const point = [...plot.querySelectorAll('path')].map((path) => path.getBoundingClientRect()).find((box) => box.width > 0 && box.width === box.height)!
    const at = { clientX: point.right + 4, clientY: point.top + point.height / 2, bubbles: true, composed: true }
    let count = 0
    element.addEventListener('point-click', () => (count += 1))
    plot.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 1 }))
    plot.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerId: 1, pointerType: 'touch', isPrimary: true }))
    plot.dispatchEvent(new MouseEvent('click', at))
    return count
  })
  expect(clicked).toBe(1)
})

test('a chart that has no room yet takes the engine chosen before it is shown', async ({ page, scenario }) => {
  await scenario('empty')
  await page.evaluate(() => {
    const chart = document.createElement('c2-pie-chart')
    chart.setAttribute('label-field', 'name')
    chart.style.cssText = 'height: 0; --c2-chart--height: 0px; --c2-chart--padding: 0'
    Object.assign(chart, { data: [{ name: 'a', value: 3 }], engine: 'default' })
    document.querySelector('main')!.append(chart)
  })
  const chart = page.locator('c2-pie-chart')
  await page.evaluate(async () => {
    for (let frame = 0; frame < 10; frame += 1) await new Promise(requestAnimationFrame)
  })
  expect(await chart.evaluate((element) => element.matches(':state(ready)'))).toBe(false)
  await chart.evaluate((element) => {
    element.setAttribute('engine', 'native')
    element.style.cssText = ''
  })
  await expect.poll(() => chart.evaluate((element) => element.matches(':state(engine-native)'))).toBe(true)
})

test.describe('the size of an SVG map', () => {
  const regions = '<rect name="room" x="200" y="100" width="800" height="400"/><rect name="hall" x="200" y="500" width="800" height="100"/>'
  const plan = (attributes: string, shapes = regions) => `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${shapes}</svg>`

  test('a drawing that gives none is shown whole', async ({ page, scenario }) => {
    await scenario('empty')
    const chart = await add(page, 'c2-map-chart', { 'region-field': 'room', 'value-field': 'people' }, { geo: plan('') })
    const [plot, room] = [(await chart.locator(PLOT).boundingBox())!, (await chart.locator(`${PLOT} path`).first().boundingBox())!]
    expect(room.x).toBeGreaterThanOrEqual(plot.x - 2)
    expect(room.x + room.width).toBeLessThanOrEqual(plot.x + plot.width + 2)
    expect(room.height).toBeGreaterThan(plot.height / 2)
  })

  test('points are placed in the units of its width and height', async ({ page, scenario }) => {
    await scenario('empty')
    const chart = await add(
      page,
      'c2-map-chart',
      {},
      { geo: plan('width="600" height="300" viewBox="0 0 1200 600"') },
      `<c2-map-layer type="points" data='[{"lon":300,"lat":150}]'></c2-map-layer>`,
    )
    const plot = (await chart.locator(PLOT).boundingBox())!
    const point = (await chart.locator(`${PLOT} > path`).last().boundingBox())!
    expect(point.x + point.width / 2).toBeCloseTo(plot.x + plot.width / 2, 0)
    expect(point.y + point.height / 2).toBeCloseTo(plot.y + plot.height / 2, 0)
  })

  test('nothing is drawn outside its viewBox', async ({ page, scenario }) => {
    await scenario('empty')
    const chart = await add(
      page,
      'c2-map-chart',
      { renderer: 'canvas' },
      { geo: plan('viewBox="0 0 100 100"', '<rect x="-500" y="0" width="1000" height="100" fill="#f00"/>') },
    )
    const corner = await chart
      .locator('.plot canvas')
      .first()
      .evaluate((canvas) => {
        const { width, height } = canvas as HTMLCanvasElement
        const read = (x: number) => [...(canvas as HTMLCanvasElement).getContext('2d')!.getImageData(x, height / 2, 1, 1).data].join()
        return [read(2), read(width / 2)]
      })
    expect(corner).toEqual(['0,0,0,0', '255,0,0,255'])
  })
})

test('no two ticks of a short time axis read the same', async ({ page, scenario }) => {
  await scenario('empty')
  const start = new Date(2026, 0, 5).getTime()
  for (const length of [1000, 100, 12]) {
    const data = Array.from({ length: 11 }, (_, step) => ({ at: start + (step * length) / 10, value: step }))
    const chart = await add(page, 'c2-scatter-chart', { 'x-field': 'at', 'x-type': 'time' }, { data }, '<c2-chart-series field="value"></c2-chart-series>')
    const words = (await chart.locator(`${PLOT} text`).allTextContents()).filter((text) => text.includes(':'))
    expect(words.length).toBeGreaterThan(2)
    expect(new Set(words).size).toBe(words.length)
    await chart.evaluate((element) => element.remove())
  }
})

test('the lines of a label in an SVG map are as far apart as it says in font sizes', async ({ page, scenario }) => {
  await scenario('empty')
  const geo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect name="room" width="400" height="200"/>
    <text font-size="20" y="50"><tspan x="10">Hall</tspan><tspan x="10" dy="1.5em" font-size="0.5em">North</tspan></text></svg>`
  const chart = await add(page, 'c2-map-chart', {}, { geo })
  const texts = await chart
    .locator(`${PLOT} text`)
    .evaluateAll((nodes) => nodes.map((node) => [node.textContent, node.getAttribute('y'), (node as SVGElement).style.fontSize]))
  // Half of 20, and one and a half times that further down.
  expect(texts).toEqual([
    ['Hall', '50', '20px'],
    ['North', '65', '10px'],
  ])
})

test('a slice of a pie grows while it is pointed at', async ({ page, scenario }) => {
  await scenario('empty')
  const data = [
    { name: 'a', value: 3 },
    { name: 'b', value: 3 },
  ]
  const chart = await add(page, 'c2-pie-chart', { 'label-field': 'name' }, { data })
  const widest = () => chart.locator(`${PLOT} path`).evaluateAll((paths) => Math.max(...paths.map((path) => (path as SVGGraphicsElement).getBBox().width)))
  const rest = await widest()
  const box = (await chart.locator(PLOT).boundingBox())!
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2)
  await expect.poll(widest).toBeCloseTo(rest + 5, 1)
  await page.mouse.move(box.x + 2, box.y + 2)
  await expect.poll(widest).toBeCloseTo(rest, 1)
})

test('the backdrop of a bullet that is pointed at stays behind it', async ({ page, scenario }) => {
  await scenario('empty')
  const data = [
    { name: 'a', value: 30, target: 60, bands: [40, 60, 100] },
    { name: 'b', value: 50, target: 70, bands: [40, 60, 100] },
  ]
  const fields = { 'label-field': 'name', 'target-field': 'target', 'bands-field': 'bands' }
  const chart = await add(page, 'c2-bullet-chart', fields, { data }, '<c2-chart-series field="value"></c2-chart-series>')
  const paths = () => chart.locator(`${PLOT} path`).evaluateAll((paths) => paths.map((path) => path.getAttribute('d')))
  const paint = () => chart.locator(PLOT).evaluate((plot) => plot.innerHTML)
  const [order, rest] = [await paths(), await paint()]
  const box = (await chart.locator(PLOT).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 4)
  await expect.poll(paint).not.toBe(rest)
  // The first row is lit as a whole: its marks come after those of the second, in the order they were in.
  const now = await paths()
  const half = order.length / 2
  expect(now).toEqual([...order.slice(half), ...order.slice(0, half)])
})

test('a pie with more labels than there is room for writes the largest ones inside the plot', async ({ page, scenario }) => {
  await scenario('empty')
  const data = Array.from({ length: 60 }, (_, at) => ({ name: `slice ${at}`, value: 60 + at }))
  const chart = await add(page, 'c2-pie-chart', { 'label-field': 'name', labels: 'outside', style: '--c2-chart--height: 200px' }, { data })
  const plot = (await chart.locator(PLOT).boundingBox())!
  const boxes = await chart
    .locator(`${PLOT} text`)
    .evaluateAll((texts) => texts.map((text) => text.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })))
  expect(boxes.length).toBeGreaterThan(10)
  for (const { top, bottom } of boxes) {
    expect(top).toBeGreaterThanOrEqual(plot.y - 2)
    expect(bottom).toBeLessThanOrEqual(plot.y + plot.height + 2)
  }
})

test('two fingers on a map that only pans do not throw it from one to the other', async ({ page, scenario }) => {
  await scenario('empty')
  const chart = await addHall(page, { roam: 'pan' })
  const place = () =>
    chart
      .locator(`${PLOT} path`)
      .first()
      .evaluate((path) => /translate\(([-\d.]+)/.exec(path.getAttribute('transform') ?? '')?.[1])
  const before = Number(await place())
  await touch(page, 'c2-map-chart', [
    ['pointerdown', 1, -100, 0],
    ['pointerdown', 2, 100, 0],
    ['pointermove', 2, 110, 0],
    ['pointermove', 1, -90, 0],
  ])
  await expect.poll(async () => Number(await place())).toBeCloseTo(before + 10, 1)
})

test('a point added by the listener of a hover that ended is drawn', async ({ page, scenario }) => {
  await scenario('empty')
  const data = [1, 2, 3].map((x) => ({ x, one: x, two: 4 - x / 2 }))
  const chart = await add(
    page,
    'c2-scatter-chart',
    { 'x-field': 'x' },
    { data },
    '<c2-chart-series field="one"></c2-chart-series><c2-chart-series field="two"></c2-chart-series>',
  )
  const points = () =>
    chart.locator(`${PLOT} path`).evaluateAll((paths) => {
      const boxes = paths.map((path) => path.getBoundingClientRect())
      return boxes
        .filter(({ width, height }) => width > 4 && width < 30 && Math.abs(width - height) < 0.5)
        .map((box) => [box.x + box.width / 2, box.y + box.height / 2])
    })
  expect(await points()).toHaveLength(6)
  const [[x, y]] = await points()
  await page.mouse.move(x, y)
  await expect(chart.locator('[part~="tooltip"]')).toBeVisible()
  // The first series goes, and with it the point that was pointed at.
  await chart.evaluate((element) => {
    const target = element as unknown as { appendPoint(x: number, values: number[]): void; setSeriesVisible(index: number, visible: boolean): void }
    element.addEventListener('point-hover', (event) => {
      if (!(event as CustomEvent).detail) target.appendPoint(2.5, [2, 3])
    })
    target.setSeriesVisible(0, false)
  })
  await expect.poll(async () => (await points()).length).toBe(4)
})

test.describe('a picture of thousands of marks', () => {
  /** The colour half a pixel into a place of the plot, over all its canvases. */
  const colorAt = (page: Page, tag: string, x: number, y: number) =>
    page
      .locator(tag)
      .locator('.plot')
      .first()
      .evaluate(
        async (plot, [x, y]) => {
          for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
          const picture = new OffscreenCanvas(1, 1).getContext('2d')!
          for (const canvas of plot.querySelectorAll('canvas')) {
            const scale = canvas.width / canvas.getBoundingClientRect().width
            picture.drawImage(canvas, x * scale, y * scale, 1, 1, 0, 0, 1, 1)
          }
          return [...picture.getImageData(0, 0, 1, 1).data].join()
        },
        [x, y] as const,
      )

  test('pointing at a region of a map leaves the point on it in sight', async ({ page, scenario }) => {
    await scenario('empty')
    // One large region, and 3,100 small ones beside it.
    const square = (name: string, x: number, y: number, size: number) => ({
      type: 'Feature',
      properties: { name },
      geometry: { type: 'Polygon', coordinates: [[[x, y], [x, y + size], [x + size, y + size], [x + size, y], [x, y]]] }, // prettier-ignore
    })
    const small = Array.from({ length: 3100 }, (_, at) => square(`s${at}`, 11 + (at % 62) * 0.15, Math.floor(at / 62) * 0.15, 0.1))
    const geo = { type: 'FeatureCollection', features: [square('large', 0, 0, 10), ...small] }
    const style = '--c2-chart__region__hover--border-width: 4px; --c2-chart__region__hover--border-color: #00ff00'
    const layer = `<c2-map-layer type="points" color="#ff0000" data='[{"lon":5,"lat":5}]'></c2-map-layer>`
    const chart = await add(page, 'c2-map-chart', { renderer: 'canvas', projection: 'equirectangular', style }, { geo }, layer)
    const red = await chart
      .locator('.plot canvas')
      .first()
      .evaluate((canvas) => {
        const { width, height } = canvas as HTMLCanvasElement
        const scale = width / canvas.getBoundingClientRect().width
        const { data } = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height)
        const at: [number, number][] = []
        for (let index = 0; index < data.length; index += 4)
          if (data[index] > 200 && data[index + 1] < 90 && data[index + 2] < 90) at.push([(index / 4) % width, Math.floor(index / 4 / width)])
        const middle = (side: 0 | 1) => at.reduce((sum, place) => sum + place[side], 0) / at.length / scale
        return { x: middle(0), y: middle(1) }
      })
    const before = await colorAt(page, 'c2-map-chart', red.x, red.y)
    const box = (await chart.locator('.plot').first().boundingBox())!
    await page.mouse.move(box.x + red.x + 40, box.y + red.y)
    // Its outline turns green.
    const green = () =>
      chart.locator('.plot canvas').evaluateAll((canvases) =>
        canvases.some((canvas) => {
          const { width, height } = canvas as HTMLCanvasElement
          const { data } = (canvas as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height)
          return data.some((value, at) => at % 4 === 1 && value > 240 && data[at - 1] < 20 && data[at + 1] < 20)
        }),
      )
    await expect.poll(green).toBe(true)
    expect(await colorAt(page, 'c2-map-chart', red.x, red.y)).toBe(before)
  })

  test('new data under a pointer on the name of a treemap group does not blank the group', async ({ page, scenario }) => {
    await scenario('empty')
    const data = (grow: number) => Array.from({ length: 3200 }, (_, at) => ({ name: `n${at}`, group: at % 2 ? 'odd' : 'even', size: 1 + (at % 5) * grow }))
    const chart = await add(
      page,
      'c2-treemap-chart',
      { renderer: 'canvas', 'label-field': 'name', 'group-field': 'group' },
      { data: data(1) },
      '<c2-chart-series field="size"></c2-chart-series>',
    )
    const box = (await chart.locator('.plot').first().boundingBox())!
    await page.mouse.move(box.x + 20, box.y + 14)
    await chart.evaluate((element, data) => Object.assign(element, { data }), data(2))
    const inside = async () => new Set(await Promise.all([80, 120, 160, 200].map((y) => colorAt(page, 'c2-treemap-chart', 41, y))))
    await expect(chart).toBeVisible()
    for (const color of await inside()) expect(color).not.toMatch(/^(255,255,255|250,250,250|0,0,0,0)/)
  })
})

test('the opacity of a group in an SVG map adds to that of the shapes in it', async ({ page, scenario }) => {
  await scenario('empty')
  const geo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><g opacity="0.5"><rect opacity="50%" width="400" height="200" fill="#000"/></g></svg>`
  const chart = await add(page, 'c2-map-chart', {}, { geo })
  await expect(chart.locator(`${PLOT} path`)).toHaveAttribute('fill-opacity', '0.25')
})

test('just inside a region, the region is what is pointed at, not the one drawn after it', async ({ page, scenario }) => {
  await scenario('empty')
  const geo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200">
    <rect name="left" width="200" height="200"/><rect name="right" x="200" width="200" height="200"/></svg>`
  const data = [
    { room: 'left', people: 1 },
    { room: 'right', people: 2 },
  ]
  const chart = await add(
    page,
    'c2-map-chart',
    { 'region-field': 'room', 'value-field': 'people' },
    { geo, data },
    '<c2-chart-series field="people"></c2-chart-series>',
  )
  const plot = (await chart.locator(PLOT).boundingBox())!
  const middle = plot.x + plot.width / 2
  const tooltip = chart.locator('[part~="tooltip"]')
  await page.mouse.move(middle - 1.5, plot.y + plot.height / 2)
  await expect(tooltip).toContainText('left')
  await page.mouse.move(middle + 1.5, plot.y + plot.height / 2)
  await expect(tooltip).toContainText('right')
})

test('the words of an SVG map are placed again when their font comes in', async ({ page, scenario }) => {
  await scenario('empty')
  const geo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect name="room" width="400" height="200"/>
    <text x="200" y="100" text-anchor="middle" font-size="20" font-family="Late">Meeting room</text></svg>`
  const chart = await add(page, 'c2-map-chart', {}, { geo })
  const start = () => chart.locator(`${PLOT} text`).evaluate((text) => Number(text.getAttribute('x')))
  const before = await start()
  // WebKit drops the listeners of `document.fonts` with it when nothing holds on to it.
  await page.requestGC()
  // Wider by half in every letter, as if another font had come in.
  await page.evaluate(() => {
    const measure = CanvasRenderingContext2D.prototype.measureText
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      const found = measure.call(this, text)
      return { ...found, width: found.width * 1.5 } as TextMetrics
    }
    document.fonts.dispatchEvent(new Event('loadingdone'))
  })
  await expect.poll(start).toBeCloseTo(200 - (200 - before) * 1.5, 1)
})

test('a slice that is pointed at stays lit by its name when new rows number it afresh', async ({ page, scenario }) => {
  await scenario('empty')
  const row = (name: string, value: number) => ({ name, value })
  const chart = await add(page, 'c2-pie-chart', { 'label-field': 'name' }, { data: [row('a', 9), row('b', 1), row('c', 1)] })
  const box = (await chart.locator(PLOT).boundingBox())!
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2)
  await expect(chart.locator('[part~="tooltip"]')).toContainText('a')
  await chart.evaluate((element) => {
    const seen: unknown[] = ((window as unknown as { seen: unknown }).seen = [])
    element.addEventListener('point-hover', (event) => seen.push((event as CustomEvent).detail?.index ?? null))
  })
  await chart.evaluate((element, data) => Object.assign(element, { data }), [row('c', 1), row('a', 9), row('b', 1)])
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: unknown[] }).seen.at(-1))).toBe(1)
})
