import { test, expect, reportMouseMoves } from './fixture'
import type { Page } from '@playwright/test'

/** What a chart built here is asked for. */
interface Subject extends HTMLElement {
  data: unknown
  zoom: boolean
  updateData(rows: unknown): void
  getLegendItems(): { color: string }[]
  buildContext(): { theme: { palette: string[]; color: string } }
  highlighted: string | null
  updateComplete: Promise<boolean>
}

/** Notes every text the canvases draw. */
const recordText = (page: Page) =>
  page.addInitScript(() => {
    const drawn: string[] = []
    Object.assign(window, { drawn })
    const fillText = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      drawn.push(text)
      return fillText.call(this, text, ...rest)
    }
  })

test('a line of years has no half years on its axis, but for a zoom inside one', async ({ page, scenario }) => {
  await recordText(page)
  await scenario('family')
  const texts = await page.evaluate(async () => {
    const main = document.querySelector('main')!
    main.innerHTML = ''
    const chart = document.createElement('c2-line-chart') as unknown as Subject
    for (const [name, value] of Object.entries({ 'x-field': 'year', axes: 'x', animation: 'none', zoom: '' })) chart.setAttribute(name, value)
    chart.data = [2023, 2024, 2025].map((year) => ({ year, revenue: year }))
    main.append(chart)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    await frame()
    const { drawn } = window as unknown as { drawn: string[] }
    const { adapter } = chart as unknown as {
      adapter: { resize(width: number, height: number): void; setData(data: unknown, range?: { min: number; max: number }): void }
    }
    const written = () => [...new Set(drawn.filter(Boolean))].sort()
    drawn.length = 0
    adapter.resize(500, 200)
    await frame()
    const all = written()
    drawn.length = 0
    adapter.setData(
      [
        [2023, 2024, 2025],
        [2023, 2024, 2025],
      ],
      { min: 2023.2, max: 2023.8 },
    )
    await frame()
    return { all, inside: written() }
  })
  expect(texts.all).toEqual(['2023', '2024', '2025'])
  expect(texts.inside.length).toBeGreaterThan(1)
  for (const text of texts.inside) expect(text).toMatch(/^2023\.\d+$/)
})

for (const tag of ['c2-line-chart', 'c2-area-chart', 'c2-bar-chart'])
  test(`${tag}: the names on the axis are those of the rows on show, after each update`, async ({ page, scenario }) => {
    await recordText(page)
    await scenario('family')
    const seen = await page.evaluate(async (tag) => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug']
      // The same highest value each time, so no scale changes with the rows.
      const rows = (from: number) => months.slice(from, from + 4).map((month, index) => ({ month, revenue: index === 3 ? 100 : 40 + index }))
      const chart = document.createElement(tag) as Subject
      chart.setAttribute('label-field', 'month')
      chart.setAttribute('y-min', '0')
      chart.data = rows(0)
      document.querySelector('main')!.append(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      await frame()
      const { drawn } = window as unknown as { drawn: string[] }
      const seen: string[][] = []
      for (const from of [1, 2, 3, 4]) {
        drawn.length = 0
        chart.updateData(rows(from))
        await frame()
        seen.push(drawn.filter((text) => months.includes(text)))
      }
      return seen
    }, tag)
    expect(seen).toEqual([
      ['Feb', 'Mar', 'Apr', 'May'],
      ['Mar', 'Apr', 'May', 'Jun'],
      ['Apr', 'May', 'Jun', 'Jul'],
      ['May', 'Jun', 'Jul', 'Aug'],
    ])
  })

/** A chart that zooms, with its range events noted and a way to read what it shows. */
async function zoomable(page: Page, tag: string, attributes: Record<string, string> = {}) {
  await reportMouseMoves(page)
  await page.evaluate(
    async ([tag, attributes]) => {
      const chart = document.createElement(tag) as Subject
      chart.id = 'subject'
      chart.zoom = true
      for (const [name, value] of Object.entries(attributes)) chart.setAttribute(name, value)
      if (tag !== 'c2-histogram-chart') chart.setAttribute('x-field', 'x')
      chart.data =
        tag === 'c2-histogram-chart'
          ? Array.from({ length: 200 }, (_, index) => index % 100)
          : Array.from({ length: 21 }, (_, x) => ({ x, a: x + 1, b: 21 - x }))
      const ranges: [number, number][] = []
      Object.assign(window, { ranges })
      chart.addEventListener('range-change', (event) => {
        const { min, max } = (event as CustomEvent<{ min: number; max: number }>).detail
        ranges.push([Math.round(min), Math.round(max)])
      })
      document.querySelector('main')!.prepend(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    },
    [tag, attributes] as const,
  )
  const chart = page.locator('#subject')
  const over = chart.locator('.u-over')
  const along = attributes.orientation === 'horizontal' ? 'y' : 'x'
  /** A place on the plot, from its shares along the x scale and across it. */
  const at = async (share: number, across: number): Promise<[number, number]> => {
    const { x, y, width, height } = (await over.boundingBox())!
    return along === 'x' ? [x + width * share, y + height * across] : [x + width * across, y + height * share]
  }
  const settle = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const ranges = () => page.evaluate(() => (window as unknown as { ranges: [number, number][] }).ranges)
  return {
    chart,
    at,
    settle,
    ranges,
    /** The x values at both ends of the plot, to a tenth. */
    shown: () =>
      chart.evaluate((element) => {
        const { adapter } = element as unknown as { adapter: { valueAt(x: number, y: number): { x: number } } }
        const { style } = element.shadowRoot!.querySelector<HTMLElement>('.u-over')!
        const [left, top, width, height] = [style.left, style.top, style.width, style.height].map(parseFloat)
        const ends = [adapter.valueAt(left, top).x, adapter.valueAt(left + width, top + height).x]
        return ends.map((value) => Math.round(value * 10) / 10).sort((a, b) => a - b)
      }),
    /** Zooms, and fails with what the mouse did when the chart was not zoomed. */
    drag: async (from: number, to: number) => {
      const before = (await ranges()).length
      await page.mouse.move(...(await at(from, 0.5)))
      await page.mouse.down()
      await page.mouse.move(...(await at(to, 0.5)), { steps: 6 })
      await page.mouse.up()
      await settle()
      const mouse = await page.evaluate(() => (window as unknown as { mouse: string[] }).mouse.slice(-9).join(' | '))
      expect((await ranges()).length, `the drag zooms: ${mouse}`).toBe(before + 1)
    },
  }
}

for (const [tag, attributes] of [
  ['c2-line-chart', {}],
  ['c2-area-chart', {}],
  ['c2-bar-chart', {}],
  ['c2-bar-chart', { orientation: 'horizontal' }],
] as [string, Record<string, string>][])
  test(`${tag} ${attributes.orientation ?? ''}: range-change is fired by a zoom and by its end, once each, and the zoom stays through a change of look`, async ({
    page,
    scenario,
  }) => {
    await scenario('family')
    const { chart, at, settle, ranges, shown, drag } = await zoomable(page, tag, attributes)
    const whole = await shown()
    await settle()
    expect(await ranges(), 'the first drawing').toEqual([])

    await chart.evaluate(async (element) => {
      const chart = element as Subject
      chart.highlighted = 'a'
      await chart.updateComplete
      chart.updateData((chart.data as object[]).slice())
      chart.style.width = '600px'
    })
    await settle()
    expect(await ranges(), 'a highlight, new rows and a resize').toEqual([])

    await drag(0.25, 0.75)
    const zoomed = await shown()
    expect(zoomed[1]! - zoomed[0]!, 'the zoom').toBeLessThan((whole[1]! - whole[0]!) * 0.7)
    expect(await ranges()).toEqual([zoomed.map(Math.round)])

    // Each of these builds the chart again.
    for (const look of ['highlight', 'colour', 'grid'])
      await test.step(look, async () => {
        await chart.evaluate(async (element, look) => {
          const chart = element as Subject
          if (look === 'highlight') chart.highlighted = 'b'
          if (look === 'grid') chart.setAttribute('grid', 'both')
          if (look === 'colour') Object.assign(chart, { series: [{ field: 'a', color: '#123456' }, { field: 'b' }] })
          await chart.updateComplete
        }, look)
        await settle()
        expect(await shown()).toEqual(zoomed)
      })
    expect(await ranges()).toHaveLength(1)

    // The pointer moves between the clicks, so each of them highlights a series and builds the chart again.
    const place = await at(0.5, 0.5)
    await page.mouse.move(...place)
    await page.mouse.down({ clickCount: 1 })
    await page.mouse.up({ clickCount: 1 })
    await page.mouse.move(place[0] + 1, place[1])
    await page.mouse.down({ clickCount: 2 })
    await page.mouse.up({ clickCount: 2 })
    await settle()
    expect(await shown(), 'the double click').toEqual(whole)
    expect(await ranges()).toEqual([zoomed.map(Math.round), whole.map(Math.round)])

    // With nothing to end, a double click is no event.
    await page.mouse.dblclick(...place)
    await settle()
    expect(await ranges()).toHaveLength(2)

    // New rows, and zoom turned off, show the whole chart, and say so.
    for (const end of ['rows', 'zoom'])
      await test.step(end, async () => {
        await drag(0.25, 0.75)
        expect(await shown()).not.toEqual(whole)
        await chart.evaluate(async (element, end) => {
          const chart = element as Subject
          if (end === 'rows') chart.updateData((chart.data as object[]).slice())
          else chart.zoom = false
          await chart.updateComplete
        }, end)
        await settle()
        expect(await shown()).toEqual(whole)
      })
    expect(await ranges()).toEqual(
      Array(3)
        .fill([zoomed.map(Math.round), whole.map(Math.round)])
        .flat(),
    )
  })

for (const [tag, zoom] of [
  ['c2-line-chart', true],
  ['c2-line-chart', false],
  ['c2-area-chart', true],
  ['c2-bar-chart', true],
] as const)
  test(`${tag}${zoom ? ' with zoom' : ''}: a click whose pointer slips a little highlights a series, and is no zoom`, async ({ page, scenario }) => {
    await scenario('family')
    const { chart, at, settle, ranges, shown } = await zoomable(page, tag)
    await chart.evaluate((element, zoom) => ((element as Subject).zoom = zoom), zoom)
    await settle()
    const whole = await shown()
    const [x, y] = await at(0.5, 0.5)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 2, y)
    await page.mouse.up()
    await settle()
    expect(await shown()).toEqual(whole)
    expect(await ranges()).toEqual([])
    expect(await chart.evaluate((element) => (element as Subject).highlighted)).not.toBeNull()
  })

test('a drag right after a click zooms, and the app is told what is on show', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, at, settle, ranges, shown } = await zoomable(page, 'c2-line-chart')
  await page.mouse.click(...(await at(0.25, 0.5)))
  await settle()
  // The browser counts this press as the second of a double click.
  await page.mouse.move(...(await at(0.26, 0.5)))
  await page.mouse.down({ clickCount: 2 })
  await page.mouse.move(...(await at(0.75, 0.5)), { steps: 6 })
  await page.mouse.up({ clickCount: 2 })
  await settle()
  const zoomed = await shown()
  expect(zoomed[1]! - zoomed[0]!).toBeLessThan(14)
  expect(await ranges()).toEqual([zoomed.map(Math.round)])
  await chart.evaluate((element) => ((element as Subject).highlighted = 'b'))
  await settle()
  expect(await shown()).toEqual(zoomed)
})

test('a double click that slips across the plot still ends the zoom', async ({ page, scenario }) => {
  await scenario('family')
  const { at, settle, ranges, shown, drag } = await zoomable(page, 'c2-line-chart')
  const whole = await shown()
  await drag(0.25, 0.75)
  const [x, y] = await at(0.5, 0.5)
  await page.mouse.click(x, y)
  await settle()
  await page.mouse.down({ clickCount: 2 })
  await page.mouse.move(x + 2, y + 7, { steps: 3 })
  await page.mouse.up({ clickCount: 2 })
  await settle()
  expect(await shown()).toEqual(whole)
  expect(await ranges()).toHaveLength(2)
})

test('the drag of a zoom is no click for what is around the chart', async ({ page, scenario }) => {
  await scenario('family')
  const { at, drag } = await zoomable(page, 'c2-line-chart')
  await page.evaluate(() => {
    const clicks: string[] = []
    Object.assign(window, { clicks })
    document.querySelector('main')!.addEventListener('click', () => clicks.push('click'))
  })
  const clicks = () => page.evaluate(() => (window as unknown as { clicks: string[] }).clicks.length)
  await drag(0.25, 0.75)
  expect(await clicks()).toBe(0)
  await page.mouse.click(...(await at(0.5, 0.5)))
  expect(await clicks()).toBe(1)
})

for (const tag of ['c2-line-chart', 'c2-pie-chart'])
  test(`${tag}: a chart moved in the page is drawn again`, async ({ page, scenario }) => {
    await scenario('family')
    await page.evaluate(async (tag) => {
      const chart = document.createElement(tag) as Subject
      chart.id = 'subject'
      chart.data = [3, 5, 4]
      const main = document.querySelector('main')!
      main.prepend(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      chart.remove()
      await chart.updateComplete
      main.append(chart)
    }, tag)
    await expect(page.locator('#subject')).toHaveState('ready')
    await expect(page.locator('#subject canvas')).toHaveCount(1)
  })

test('a chart moved into another theme takes its colours, in the plot and in the legend', async ({ page, scenario }) => {
  await scenario('family')
  const colours = await page.evaluate(async () => {
    const panel = document.createElement('div')
    panel.style.setProperty('--c2-chart__series-1--color', 'rgb(9, 8, 7)')
    const chart = document.createElement('c2-line-chart') as unknown as Subject
    chart.data = [
      { a: 3, b: 5 },
      { a: 4, b: 2 },
    ]
    document.querySelector('main')!.append(chart, panel)
    await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    panel.append(chart)
    await ready
    await chart.updateComplete
    return [chart.buildContext().theme.palette[0], getComputedStyle(chart.shadowRoot!.querySelector('.legend-marker')!).backgroundColor]
  })
  expect(colours).toEqual(['rgb(9, 8, 7)', 'rgb(9, 8, 7)'])
})

test('a zoomed chart moved in the page keeps its zoom, or tells that other rows ended it', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, settle, ranges, shown, drag } = await zoomable(page, 'c2-line-chart')
  const whole = await shown()
  await drag(0.25, 0.75)
  const zoomed = await shown()
  const move = (rows: boolean) =>
    chart.evaluate(async (element, rows) => {
      const chart = element as Subject
      const parent = chart.parentElement!
      chart.remove()
      if (rows) chart.data = (chart.data as object[]).slice()
      await chart.updateComplete
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      parent.append(chart)
      await ready
    }, rows)
  await move(false)
  await settle()
  expect(await shown()).toEqual(zoomed)
  expect(await ranges()).toHaveLength(1)
  await move(true)
  await settle()
  expect(await shown()).toEqual(whole)
  expect(await ranges()).toEqual([zoomed.map(Math.round), whole.map(Math.round)])
})

test('a listener told that new rows ended the zoom can change the chart', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, settle, drag } = await zoomable(page, 'c2-line-chart')
  await drag(0.25, 0.75)
  await chart.evaluate((element) => {
    const chart = element as Subject & { loading: boolean }
    chart.addEventListener('range-change', () => (chart.loading = true), { once: true })
    chart.data = (chart.data as object[]).slice()
  })
  await settle()
  await expect(chart.locator('[part~=state]')).toBeVisible()
})

test('a zoom ended by an empty chart, or just before a move, is told with the rows that come', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, settle, ranges, drag } = await zoomable(page, 'c2-line-chart')
  await drag(0.25, 0.75)
  await chart.evaluate((element) => (element as Subject).updateData([]))
  await settle()
  expect(await ranges()).toHaveLength(1)
  const rows = Array.from({ length: 31 }, (_, x) => ({ x, a: x, b: 31 - x }))
  await chart.evaluate((element, rows) => (element as Subject).updateData(rows), rows)
  await expect.poll(async () => (await ranges()).slice(1)).toEqual([[0, 30]])

  await expect(chart).toHaveState('ready')
  await settle()
  await drag(0.25, 0.75)
  await chart.evaluate(
    (element, rows) => {
      const chart = element as Subject
      chart.updateData(rows)
      chart.parentElement!.append(chart)
    },
    rows.slice(0, 26),
  )
  await expect.poll(async () => (await ranges()).slice(3)).toEqual([[0, 25]])
})

test('a chart moved in the page tells that no point is hovered, without a tooltip too', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, at } = await zoomable(page, 'c2-line-chart', { tooltip: 'none' })
  await chart.evaluate((element) => {
    const hovers: boolean[] = []
    Object.assign(window, { hovers })
    element.addEventListener('point-hover', (event) => hovers.push((event as CustomEvent).detail !== null))
  })
  const last = () => page.evaluate(() => (window as unknown as { hovers: boolean[] }).hovers.at(-1))
  await page.mouse.move(...(await at(0.4, 0.5)))
  await page.mouse.move(...(await at(0.5, 0.5)))
  await expect.poll(last).toBe(true)
  await chart.evaluate((element) => element.remove())
  expect(await last()).toBe(false)
})

test('the zoom stays through a change of theme, and ends with the cursor', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, settle, ranges, shown, drag } = await zoomable(page, 'c2-line-chart')
  const whole = await shown()
  await drag(0.25, 0.75)
  const zoomed = await shown()
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--c2-chart__series-1--color', 'rgb(9, 8, 7)')
    window.dispatchEvent(new CustomEvent('c2n-theme-change'))
  })
  await expect.poll(() => chart.evaluate((element) => (element as Subject).buildContext().theme.palette[0])).toBe('rgb(9, 8, 7)')
  await settle()
  expect(await shown()).toEqual(zoomed)
  expect(await ranges()).toHaveLength(1)
  await chart.evaluate((element) => element.setAttribute('cursor', 'none'))
  await settle()
  expect(await shown()).toEqual(whole)
  expect(await ranges()).toHaveLength(2)
})

test('a chart moved in the page closes its tooltip, and its linked legend follows its colours', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, at } = await zoomable(page, 'c2-line-chart')
  await page.evaluate(() => {
    const legend = document.createElement('c2-chart-legend')
    legend.setAttribute('for', 'subject')
    document.querySelector('main')!.append(legend)
  })
  const legend = page.locator('c2-chart-legend[for=subject]')
  await expect(legend).toContainText('A')
  await page.mouse.move(...(await at(0.5, 0.5)))
  await expect(chart.locator('[part~=tooltip]')).toBeVisible()
  await page.mouse.move(2, 2)
  await page.mouse.move(...(await at(0.5, 0.5)))
  await expect(chart.locator('[part~=tooltip]')).toBeVisible()
  await chart.evaluate((element) => {
    const panel = document.createElement('div')
    panel.style.setProperty('--c2-chart__series-1--color', 'rgb(9, 8, 7)')
    document.querySelector('main')!.append(panel)
    panel.append(element)
  })
  await expect(chart).toHaveState('ready')
  await expect(chart.locator('[part~=tooltip]')).toBeHidden()
  const colours = () =>
    legend.evaluate((element) => [...element.shadowRoot!.querySelectorAll<HTMLElement>('*')].map((node) => getComputedStyle(node).backgroundColor))
  await expect.poll(colours).toContain('rgb(9, 8, 7)')
})

test('zoom turned off together with another series or other rows shows them, and tells their range', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, settle, ranges, shown, drag } = await zoomable(page, 'c2-line-chart')
  for (const [change, end] of [
    ['series', 20],
    ['rows', 40],
  ] as const)
    await test.step(change, async () => {
      await chart.evaluate((element) => ((element as Subject).zoom = true))
      await settle()
      await drag(0.25, 0.75)
      await chart.evaluate(async (element, change) => {
        const chart = element as Subject
        chart.zoom = false
        if (change === 'series') Object.assign(chart, { series: [{ field: 'a' }, { field: 'b' }, { field: 'x' }] })
        else chart.data = Array.from({ length: 41 }, (_, x) => ({ x, a: x, b: 41 - x }))
        await chart.updateComplete
      }, change)
      await settle()
      expect(await shown()).toEqual([0, end])
      expect((await ranges()).at(-1)).toEqual([0, end])
    })
  expect(await ranges()).toHaveLength(4)
})

test('a press that slips on a sparkline is still a click for the card around it', async ({ page, scenario }) => {
  await scenario('family')
  await page.locator('c2-sparkline').scrollIntoViewIfNeeded()
  const box = (await page.locator('c2-sparkline').boundingBox())!
  await page.evaluate(() => {
    Object.assign(window, { clicks: 0 })
    document.querySelector('main')!.addEventListener('click', () => ((window as unknown as { clicks: number }).clicks += 1))
  })
  await page.mouse.move(box.x + 40, box.y + 16)
  await page.mouse.down()
  await page.mouse.move(box.x + 50, box.y + 16, { steps: 3 })
  await page.mouse.up()
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1)
})

test('a zoom past the rows that are left ends when a series is taken away', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, settle, shown, drag } = await zoomable(page, 'c2-line-chart')
  // Points added to the chart are not in `data`, which is read again for another set of series.
  await chart.evaluate((element) => {
    const chart = element as Subject & { appendPoint(x: number, values: number[]): void }
    for (let x = 21; x < 100; x++) chart.appendPoint(x, [x, 100 - x])
  })
  await settle()
  await drag(0.7, 0.9)
  expect((await shown())[0]).toBeGreaterThan(60)
  await chart.evaluate(async (element) => {
    Object.assign(element, { series: [{ field: 'a' }] })
    await (element as Subject).updateComplete
  })
  await settle()
  expect(await shown()).toEqual([0, 20])
})

test('a histogram reports the range drawn over its bins, which all stay on show', async ({ page, scenario }) => {
  await scenario('family')
  const { chart, at, settle, ranges, shown, drag } = await zoomable(page, 'c2-histogram-chart')
  const whole = await shown()
  await drag(0.25, 0.75)
  const middle = whole.map((_, index) => Math.round(whole[0]! + (whole[1]! - whole[0]!) * (index ? 0.75 : 0.25)))
  const [[min, max]] = await ranges()
  expect(Math.abs(min - middle[0]!) + Math.abs(max - middle[1]!)).toBeLessThan(3)
  await chart.evaluate((element) => ((element as Subject).highlighted = 'value'))
  await settle()
  expect(await shown()).toEqual(whole)
  await page.mouse.dblclick(...(await at(0.5, 0.2)))
  await settle()
  expect(await ranges()).toEqual([[min, max], whole.map(Math.round)])
})

for (const tag of ['c2-line-chart', 'c2-pie-chart'])
  test(`${tag}: a chart whose wrapper shows it later takes the colours it has there`, async ({ page, scenario }) => {
    await scenario('family')
    const result = await page.evaluate(async (tag) => {
      // As a tab panel before `c2-tabs` has rendered: a child of a shadow host with no slot has no computed style.
      const wrapper = document.createElement('div')
      wrapper.style.setProperty('--c2-chart__series-1--color', 'rgb(9, 8, 7)')
      wrapper.style.setProperty('--c2-chart--color', 'rgb(6, 5, 4)')
      const root = wrapper.attachShadow({ mode: 'open' })
      const chart = document.createElement(tag) as Subject
      chart.style.cssText = 'width: 400px; height: 240px'
      chart.setAttribute('label-field', 'name')
      chart.data = [
        { name: 'One', value: 3 },
        { name: 'Two', value: 5 },
      ]
      wrapper.append(chart)
      document.querySelector('main')!.append(wrapper)
      await chart.updateComplete
      root.append(document.createElement('slot'))
      const settled = () => chart.matches(':state(ready)') && chart.buildContext().theme.color === 'rgb(6, 5, 4)'
      for (let tries = 0; tries < 60 && !settled(); tries++) await new Promise((resolve) => setTimeout(resolve, 50))
      await chart.updateComplete
      const marker = chart.shadowRoot!.querySelector('.legend-marker')
      return {
        first: chart.buildContext().theme.palette[0],
        text: chart.buildContext().theme.color,
        legend: chart.getLegendItems()[0]!.color,
        marker: marker && getComputedStyle(marker).backgroundColor,
      }
    }, tag)
    expect(result).toEqual({ first: 'rgb(9, 8, 7)', text: 'rgb(6, 5, 4)', legend: 'rgb(9, 8, 7)', marker: 'rgb(9, 8, 7)' })
  })

test('an automatic tone follows the data of a sparkline, however it arrives', async ({ page, scenario }) => {
  await scenario('family')
  const colours = await page.evaluate(async () => {
    const line = document.createElement('c2-sparkline') as HTMLElement & {
      data: number[]
      updateData(data: number[]): void
      appendPoint(x: number, values: number[]): void
    }
    line.setAttribute('tone', 'auto')
    line.setAttribute('type', 'area')
    line.style.cssText =
      '--c2-chart--width: 200px; --c2-chart--height: 60px; --c2-chart__tone-positive--color: rgb(0, 200, 0); --c2-chart__tone-negative--color: rgb(200, 0, 0)'
    const read = async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const canvas = line.shadowRoot!.querySelector('canvas')!
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let [red, green] = [0, 0]
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] <= 20) continue
        if (data[i] > data[i + 1]) red++
        else green++
      }
      return red > green * 20 ? 'red' : green > red * 20 ? 'green' : `mixed ${red}/${green}`
    }
    line.data = [3, 4, 5, 8]
    document.querySelector('main')!.replaceChildren(line)
    await new Promise((resolve) => line.addEventListener('chart-ready', resolve, { once: true }))
    const seen = [await read()]
    line.data = [8, 6, 5, 3]
    seen.push(await read())
    line.updateData([2, 3, 4])
    seen.push(await read())
    line.appendPoint(3, [1])
    seen.push(await read())
    line.updateData([3, 4, 5, 8])
    line.appendPoint(4, [null as unknown as number])
    seen.push(await read())
    line.updateData([NaN, 8, 5, 4])
    seen.push(await read())
    return seen
  })
  // The last two have a gap at an end, which is no fall to zero and no rise from it.
  expect(colours).toEqual(['green', 'red', 'green', 'red', 'green', 'red'])
})

test.describe('data that starts with a gap', () => {
  type Chart = HTMLElement & {
    data: unknown
    appendPoint(x: number, values: number[]): void
    frame: { x: ArrayLike<number>; columns: ArrayLike<number | null>[]; length: number }
    resolvedSeries: { field: string }[]
    updateComplete: Promise<boolean>
  }

  /** Gives a chart one set of data after the other, and says after each what it holds and how much colour it drew. */
  const draw = (page: Page, tag: string, attributes: Record<string, string>, steps: unknown[], append: [number, number[]][] = []) =>
    page.evaluate(
      async ([tag, attributes, steps, append]) => {
        const chart = document.createElement(tag) as unknown as Chart
        for (const [name, value] of Object.entries(attributes)) chart.setAttribute(name, value)
        chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
        document.querySelector('main')!.replaceChildren(chart)
        const seen: { series: string[]; x: (number | null)[]; columns: (number | null)[][]; drawn: boolean; legend: string[] }[] = []
        const settle = async () => {
          await chart.updateComplete
          const ready = () => chart.matches(':state(ready)') || !chart.frame?.length
          while (!ready()) await new Promise((resolve) => requestAnimationFrame(resolve))
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const canvas = chart.shadowRoot!.querySelector('canvas')
          let ink = 0
          if (canvas) {
            const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
            for (let i = 0; i < data.length; i += 4)
              if (data[i + 3] > 60 && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) ink++
          }
          const cut = (column: ArrayLike<number | null>) => Array.from(column).slice(0, chart.frame.length)
          seen.push({
            series: chart.resolvedSeries.map((series) => series.field),
            x: cut(chart.frame.x),
            columns: chart.frame.columns.map(cut),
            drawn: ink > 50,
            legend: [...chart.shadowRoot!.querySelectorAll('[part~="legend"] button')].map((item) => item.textContent!.trim()),
          })
        }
        for (const data of steps) {
          chart.data = data
          await settle()
        }
        for (const [x, values] of append) chart.appendPoint(x, values)
        if (append.length) await settle()
        return seen
      },
      [tag, attributes, steps, append] as const,
    )

  test.beforeEach(async ({ page, scenario }) => {
    // The engines draw at once.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await scenario('family')
  })

  test('a list of numbers, a missing row and an empty field are drawn from their first value on', async ({ page }) => {
    const rows = [
      { month: 'Feb', sales: 20 },
      { month: 'Mar', sales: 30 },
    ]
    for (const tag of ['c2-line-chart', 'c2-bar-chart', 'c2-sparkline']) {
      const [numbers] = await draw(page, tag, {}, [[null, 3, 4]])
      expect(numbers, tag).toMatchObject({ series: ['value'], columns: [[null, 3, 4]], drawn: true })
      const [missing] = await draw(page, tag, { 'label-field': 'month' }, [[null, ...rows]])
      expect(missing, tag).toMatchObject({ series: ['sales'], columns: [[null, 20, 30]], drawn: true })
      const [empty] = await draw(page, tag, { 'label-field': 'month' }, [[{ month: 'Jan', sales: null }, ...rows]])
      expect(empty, tag).toMatchObject({ series: ['sales'], columns: [[null, 20, 30]], drawn: true })
    }
  })

  test('only gaps draw nothing, and the line comes with its first values', async ({ page }) => {
    const [numbers, later] = await draw(page, 'c2-line-chart', {}, [
      [null, null],
      [null, null, 5, 6],
    ])
    expect(numbers.drawn).toBe(false)
    expect(later).toMatchObject({ series: ['value'], drawn: true, legend: ['Value'] })
    const [rows, filled] = await draw(page, 'c2-line-chart', { 'label-field': 'month' }, [
      [{ month: 'Jan', sales: null }],
      [
        { month: 'Jan', sales: null },
        { month: 'Feb', sales: 20 },
        { month: 'Mar', sales: 30 },
      ],
    ])
    expect(rows.drawn).toBe(false)
    expect(filled).toMatchObject({ series: ['sales'], drawn: true, legend: ['Sales'] })
  })

  test('points appended before there is any value keep the gaps as gaps', async ({ page }) => {
    const points: [number, number[]][] = [
      [2, [5]],
      [3, [7]],
    ]
    expect((await draw(page, 'c2-sparkline', {}, [[null, null]], points)).at(-1)).toMatchObject({ columns: [[null, null, 5, 7]], drawn: true })
    expect((await draw(page, 'c2-sparkline', {}, [[]], points)).at(-1)).toMatchObject({ series: ['value'], columns: [[5, 7]], drawn: true })
  })

  test('rows without a time stand between their neighbours, not in 1970', async ({ page }) => {
    const start = 1767225600000
    const [frame] = await draw(page, 'c2-line-chart', { 'x-field': 't', 'x-type': 'time' }, [
      [null, { t: start, cpu: 20 }, { t: null, cpu: null }, { t: start + 2000, cpu: 30 }, null],
    ])
    expect(frame).toMatchObject({ x: [start - 1000, start, start + 1000, start + 2000, start + 3000] })
  })

  test('columns wait for their x, and are drawn when it comes', async ({ page }) => {
    const ys = [
      [10, 20],
      [30, 40],
    ]
    const [without, complete] = await draw(page, 'c2-line-chart', {}, [
      [null, ...ys],
      [[1, 2], ...ys],
    ])
    expect(without).toMatchObject({ x: [], drawn: false })
    expect(complete).toMatchObject({ x: [1, 2], columns: ys, drawn: true })
  })

  test('new rows with other fields are drawn and named as what they are', async ({ page }) => {
    for (const tag of ['c2-line-chart', 'c2-scatter-chart']) {
      const [before, after] = await draw(page, tag, { 'label-field': 'month' }, [
        [
          { month: 'Jan', sales: 1 },
          { month: 'Feb', sales: 2 },
        ],
        [
          { month: 'Jan', cost: 3, margin: 2 },
          { month: 'Feb', cost: 5, margin: 1 },
        ],
      ])
      expect(before.legend, tag).toEqual(['Sales'])
      expect(after, tag).toMatchObject({ series: ['cost', 'margin'], legend: ['Cost', 'Margin'], drawn: true })
    }
  })

  test('a chart of one series keeps the first field that has a number in the first row', async ({ page }) => {
    const [frame] = await draw(page, 'c2-waterfall-chart', { 'label-field': 'step' }, [
      [
        { step: 'Start', forecast: null, amount: 100 },
        { step: 'Sales', forecast: 120, amount: 20 },
      ],
    ])
    expect(frame.series).toEqual(['amount'])
    const [sides] = await draw(page, 'c2-butterfly-chart', { 'label-field': 'age' }, [
      [
        { age: '0-4', target: null, men: 5, women: 6 },
        { age: '5-9', target: 4, men: 7, women: 8 },
      ],
    ])
    expect(sides.series).toEqual(['men', 'women'])
  })

  test('a point without an x does not stretch a scatter chart', async ({ page }) => {
    const [frame] = await draw(page, 'c2-scatter-chart', { 'x-field': 'age' }, [
      [
        { age: 5, score: 1 },
        { age: 100, score: 2 },
        { age: null, score: 3 },
      ],
    ])
    expect(Math.max(...(frame.x as number[]))).toBe(100)
  })

  test('a highlighted series that is not in the new rows fades none of them', async ({ page }) => {
    const seen = await page.evaluate(async () => {
      const chart = document.createElement('c2-line-chart') as unknown as Chart & {
        highlight(key: string): void
        getLegendItems(): { key: string; dimmed: boolean }[]
      }
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
      const first = [{ sales: 1, visits: 3 }]
      chart.data = first
      document.querySelector('main')!.replaceChildren(chart)
      await chart.updateComplete
      chart.highlight('sales')
      const states = []
      for (const data of [first, [{ cost: 1, margin: 3 }], [...first]]) {
        chart.data = data
        await chart.updateComplete
        states.push(
          chart
            .getLegendItems()
            .filter((item) => item.dimmed)
            .map((item) => item.key),
        )
      }
      return states
    })
    expect(seen).toEqual([['visits'], [], ['visits']])
  })

  test('colours, a hidden and a highlighted series stay with their field from one window to the next', async ({ page }) => {
    const seen = await page.evaluate(async () => {
      const chart = document.createElement('c2-line-chart') as unknown as Chart & {
        highlighted: string | null
        highlight(key: string): void
        setSeriesVisible(index: number, visible: boolean): void
        getLegendItems(): { key: string; visible: boolean }[]
      }
      chart.setAttribute('x-field', 't')
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      chart.data = [
        { t: 1, cpu: 1, mem: null },
        { t: 2, cpu: 2, mem: 3 },
      ]
      document.querySelector('main')!.replaceChildren(chart)
      await ready
      const legend = () => chart.getLegendItems().map((item) => `${item.key}${item.visible ? '' : ' hidden'}`)
      chart.setSeriesVisible(0, false)
      chart.highlight('mem')
      const states = []
      for (const data of [
        [
          { t: 2, cpu: null, mem: 3 },
          { t: 3, cpu: 4, mem: 5 },
        ],
        [],
        [{ t: 4, disk: 1, cpu: 4, mem: 5 }],
        [{ t: 5, cpu: null, mem: 1 }],
        [{ t: 6, value: 1, cpu: 2, mem: 1 }],
        [{ t: 7, cost: 1 }],
      ]) {
        chart.data = data
        await chart.updateComplete
        await new Promise((resolve) => setTimeout(resolve))
        states.push([...(data.length ? legend() : []), chart.highlighted])
      }
      return states
    })
    expect(seen).toEqual([
      ['cpu hidden', 'mem', 'mem'],
      ['mem'],
      ['disk', 'cpu hidden', 'mem', 'mem'],
      ['mem', 'mem'],
      ['value', 'cpu hidden', 'mem', 'mem'],
      ['cost', 'mem'],
    ])
  })

  test('what is hidden stays hidden, and only that, on both engines', async ({ page }) => {
    for (const tag of ['c2-line-chart', 'c2-scatter-chart']) {
      const seen = await page.evaluate(async (tag) => {
        const chart = document.createElement(tag) as unknown as Chart & {
          setSeriesVisible(index: number, visible: boolean): void
          getLegendItems(): { key: string; visible: boolean }[]
        }
        chart.setAttribute('x-field', 't')
        chart.style.cssText =
          '--c2-chart--width: 300px; --c2-chart--height: 200px; --c2-chart__series-1--color: #ff0000; --c2-chart__series-2--color: #00ff00; --c2-chart__series-3--color: #0000ff'
        const colours = async () => {
          await chart.updateComplete
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const canvas = chart.shadowRoot!.querySelector('canvas')!
          const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
          const found = new Set<string>()
          for (let i = 0; i < data.length; i += 4) {
            const channel = [0, 1, 2].filter((c) => data[i + c] > 200)
            if (data[i + 3] > 200 && channel.length === 1 && data[i] + data[i + 1] + data[i + 2] < 300) found.add(['red', 'green', 'blue'][channel[0]])
          }
          return [...found].sort()
        }
        const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
        chart.data = [1, 2, 3].map((t) => ({ t, cpu: t, mem: 5 - t }))
        // Before the chart has drawn, or read a field.
        chart.setSeriesVisible(0, false)
        document.querySelector('main')!.replaceChildren(chart)
        await ready
        const first = await colours()
        chart.data = [1, 2, 3].map((t) => ({ t, disk: 2, cpu: t, mem: 5 - t }))
        const second = await colours()
        chart.data = [1, 2, 3].map((t) => ({ t, cost: t, margin: 5 - t }))
        return [first, second, await colours()]
      }, tag)
      expect(seen, tag).toEqual([['green'], ['blue', 'red'], ['green', 'red']])
    }
  })

  test('a hidden series stays hidden when a scatter chart grows past the count it draws itself from', async ({ page }) => {
    const blue = await page.evaluate(async () => {
      const chart = document.createElement('c2-scatter-chart') as unknown as Chart & { setSeriesVisible(index: number, visible: boolean): void }
      chart.setAttribute('x-field', 't')
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px; --c2-chart__series-1--color: #0000ff; --c2-chart__series-2--color: #ff0000'
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      const rows = (count: number) => Array.from({ length: count }, (_, t) => ({ t, cpu: t % 7, mem: 10 + (t % 5) }))
      chart.data = rows(100)
      document.querySelector('main')!.replaceChildren(chart)
      await ready
      const count = async () => {
        await chart.updateComplete
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const canvas = chart.shadowRoot!.querySelector('canvas')!
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        let found = 0
        for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i + 2] > 200 && data[i] < 60 && data[i + 1] < 60) found++
        return found
      }
      const counts = [await count()]
      chart.setSeriesVisible(0, false)
      counts.push(await count())
      chart.data = rows(1500)
      counts.push(await count())
      return counts
    })
    expect(blue[0]).toBeGreaterThan(50)
    expect(blue.slice(1)).toEqual([0, 0])
  })

  test('an index to hide counts the series of the rows just set, and of the rows still to come', async ({ page }) => {
    const seen = await page.evaluate(async () => {
      type Live = Chart & { setSeriesVisible(index: number, visible: boolean): void; getLegendItems(): { key: string; visible: boolean }[] }
      const start = async (data?: unknown) => {
        const chart = document.createElement('c2-line-chart') as unknown as Live
        chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
        if (data) chart.data = data
        document.querySelector('main')!.replaceChildren(chart)
        await chart.updateComplete
        return chart
      }
      const hidden = async (chart: Live) => {
        await chart.updateComplete
        return chart
          .getLegendItems()
          .filter((item) => !item.visible)
          .map((item) => item.key)
      }
      const row = await start([{ cpu: 1, mem: 2 }])
      row.data = [{ disk: 1, cpu: 2, mem: 3 }]
      row.setSeriesVisible(1, false)
      const live = await start()
      live.setSeriesVisible(0, false)
      live.appendPoint(1, [1, 2])
      await live.updateComplete
      live.data = [{ cpu: 1, mem: 2 }]
      // A point without a name first, then rows whose field has the name it was given.
      const named = await start()
      named.appendPoint(1, [5])
      await named.updateComplete
      named.data = [{ value: 5 }]
      await named.updateComplete
      named.setSeriesVisible(0, false)
      named.data = [{ cpu: 1, value: 6 }]
      // Rows that came while the chart was loading were never drawn.
      const loading = (await start([{ cpu: 1, mem: 2 }])) as Live & { loading: boolean }
      while (!loading.matches(':state(ready)')) await new Promise((resolve) => requestAnimationFrame(resolve))
      loading.loading = true
      loading.data = [{ mem: 2 }]
      await loading.updateComplete
      loading.loading = false
      loading.data = [{ cpu: 1, mem: 2 }]
      loading.setSeriesVisible(0, false)
      return [await hidden(row), await hidden(live), await hidden(named), await hidden(loading)]
    })
    expect(seen).toEqual([['cpu'], ['cpu'], ['value'], ['cpu']])
  })

  test('rows that came while the chart was in a closed tab are drawn when it opens', async ({ page }) => {
    for (const tag of ['c2-line-chart', 'c2-scatter-chart']) {
      const drawn = await page.evaluate(async (tag) => {
        const chart = document.createElement(tag) as unknown as Chart
        chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px; --c2-chart__series-1--color: #0000ff; --c2-chart__series-2--color: #ff0000'
        const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
        chart.data = [{ sales: 1 }, { sales: 2 }]
        const tab = document.createElement('div')
        tab.append(chart)
        document.querySelector('main')!.replaceChildren(tab)
        await ready
        const frames = async () => {
          for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
        }
        const red = () => {
          const canvas = chart.shadowRoot!.querySelector('canvas')!
          const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
          let found = 0
          for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i] > 200 && data[i + 1] < 80 && data[i + 2] < 80) found++
          return found > 20
        }
        const before = red()
        tab.style.display = 'none'
        await frames()
        chart.data = [
          { cost: 1, margin: 3 },
          { cost: 2, margin: 5 },
        ]
        await chart.updateComplete
        tab.style.display = ''
        await frames()
        return [before, red()]
      }, tag)
      expect(drawn, tag).toEqual([false, true])
    }
  })

  test('the points of another source do not take the names of the rows before it', async ({ page }) => {
    const labels = await page.evaluate(async () => {
      const chart = document.createElement('c2-line-chart') as unknown as Chart & { dataSource: unknown; retry(): void; getLegendItems(): { label: string }[] }
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
      chart.data = [{ cpu: 1, mem: 2 }]
      document.querySelector('main')!.replaceChildren(chart)
      await chart.updateComplete
      let push: (x: number, values: number[]) => void = () => undefined
      // Its first window fails, and is asked for again.
      let asked = 0
      const failed = new Promise((resolve) => chart.addEventListener('chart-error', resolve, { once: true }))
      chart.dataSource = {
        getWindow: async () => {
          if (asked++ === 0) throw new Error('offline')
          return { data: [] }
        },
        subscribe: (listener: typeof push) => {
          push = listener
          return () => undefined
        },
      }
      await failed
      chart.retry()
      while (chart.frame?.length !== 0) await new Promise((resolve) => requestAnimationFrame(resolve))
      push(1, [20, 55])
      while (!chart.frame.length) await new Promise((resolve) => requestAnimationFrame(resolve))
      await chart.updateComplete
      return chart.getLegendItems().map((item) => item.label)
    })
    expect(labels).toEqual(['Series 1', 'Series 2'])
  })

  test('a hidden series stays hidden when another source brings rows with one more field', async ({ page }) => {
    const hidden = await page.evaluate(async () => {
      const chart = document.createElement('c2-line-chart') as unknown as Chart & {
        dataSource: unknown
        setSeriesVisible(index: number, visible: boolean): void
        getLegendItems(): { key: string; visible: boolean }[]
      }
      const source = (row: object) => ({ getWindow: async () => ({ data: [row] }) })
      chart.dataSource = source({ cpu: 1, mem: 2 })
      document.querySelector('main')!.replaceChildren(chart)
      const holds = async (count: number) => {
        while (chart.resolvedSeries.length !== count) await new Promise((resolve) => requestAnimationFrame(resolve))
        await chart.updateComplete
      }
      await holds(2)
      chart.setSeriesVisible(0, false)
      chart.dataSource = source({ disk: 1, cpu: 2, mem: 3 })
      await holds(3)
      return chart
        .getLegendItems()
        .filter((item) => !item.visible)
        .map((item) => item.key)
    })
    expect(hidden).toEqual(['cpu'])
  })

  test('candles stay hidden when another field opens them', async ({ page }) => {
    const visible = await page.evaluate(async () => {
      const chart = document.createElement('c2-candlestick-chart') as unknown as Chart & {
        openField: string
        setSeriesVisible(index: number, visible: boolean): void
        getLegendItems(): { visible: boolean }[]
      }
      const rows = [{ day: 'Mon', open: 1, adjOpen: 1.5, close: 2, low: 0, high: 3 }]
      chart.setAttribute('label-field', 'day')
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
      chart.data = rows
      document.querySelector('main')!.replaceChildren(chart)
      await chart.updateComplete
      chart.setSeriesVisible(0, false)
      await chart.updateComplete
      chart.openField = 'adjOpen'
      chart.data = [...rows]
      await chart.updateComplete
      return chart.getLegendItems()[0].visible
    })
    expect(visible).toBe(false)
  })

  test('a cleared bubble chart keeps the name of its measure when points are appended', async ({ page }) => {
    const labels = await page.evaluate(async () => {
      const chart = document.createElement('c2-bubble-chart') as unknown as Chart & { getLegendItems(): { label: string }[] }
      chart.setAttribute('x-field', 'gdp')
      chart.setAttribute('size-field', 'pop')
      chart.data = [{ gdp: 1, life: 70, pop: 5 }]
      document.querySelector('main')!.replaceChildren(chart)
      await chart.updateComplete
      chart.data = []
      await chart.updateComplete
      chart.appendPoint(1, [70])
      await chart.updateComplete
      return chart.resolvedSeries.map((series) => (series as { label?: string }).label)
    })
    expect(labels).toEqual(['Life'])
  })

  test('a hidden series that came back visible is not hidden again later', async ({ page }) => {
    const seen = await page.evaluate(async () => {
      const chart = document.createElement('c2-line-chart') as unknown as Chart & {
        setSeriesVisible(index: number, visible: boolean): void
        getLegendItems(): { key: string; visible: boolean }[]
      }
      chart.data = [{ cpu: 1, mem: 2 }]
      document.querySelector('main')!.replaceChildren(chart)
      await chart.updateComplete
      chart.setSeriesVisible(0, false)
      const states = []
      const steps = [
        [{ mem: 2 }],
        [
          [1, 2],
          [3, 4],
        ],
        [{ cpu: 1, mem: 2 }],
        [{ cpu: 1, mem: 2, disk: 3 }],
      ]
      for (const data of steps) {
        chart.data = data
        await chart.updateComplete
        states.push(chart.getLegendItems().every((item) => item.visible))
      }
      return states
    })
    expect(seen).toEqual([true, true, true, true])
  })

  test('a cleared live chart keeps the names of its series, and a ready-made frame has none', async ({ page }) => {
    const seen = await page.evaluate(async () => {
      const chart = document.createElement('c2-line-chart') as unknown as Chart & {
        setSeriesVisible(index: number, visible: boolean): void
        getLegendItems(): { label: string; visible: boolean }[]
      }
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px'
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      chart.data = [
        { cpu: 1, mem: 3 },
        { cpu: 2, mem: 4 },
      ]
      document.querySelector('main')!.replaceChildren(chart)
      await ready
      const legend = () => chart.getLegendItems().map((item) => `${item.label}${item.visible ? '' : ' hidden'}`)
      chart.setSeriesVisible(0, false)
      chart.data = []
      await chart.updateComplete
      chart.appendPoint(1, [5, 6])
      chart.appendPoint(2, [6, 7])
      await chart.updateComplete
      const appended = legend()
      chart.data = { x: Float64Array.of(0, 1), columns: [Float64Array.of(1, 2), Float64Array.of(3, 4)], length: 2, capacity: 2, revision: 0 }
      await chart.updateComplete
      const framed = legend()
      // Data of another shape ends those names.
      chart.setSeriesVisible(0, true)
      chart.data = [
        [1, 2],
        [10, 20],
        [30, 40],
      ]
      await chart.updateComplete
      chart.data = []
      await chart.updateComplete
      chart.appendPoint(3, [30, 50])
      await chart.updateComplete
      return [appended, framed, legend()]
    })
    expect(seen).toEqual([
      ['Cpu hidden', 'Mem'],
      ['Series 1 hidden', 'Series 2'],
      ['Series 1', 'Series 2'],
    ])
  })

  test('a linked legend lists the series of points appended to an empty chart', async ({ page }) => {
    await page.evaluate(async () => {
      document.querySelector('main')!.innerHTML =
        '<c2-line-chart id="live" style="--c2-chart--width: 300px; --c2-chart--height: 200px"></c2-line-chart><c2-chart-legend for="live"></c2-chart-legend>'
      const chart = document.querySelector('#live') as unknown as Chart
      await chart.updateComplete
      chart.appendPoint(1, [5, 7])
      chart.appendPoint(2, [6, 8])
    })
    await expect(page.locator('c2-chart-legend button')).toHaveText(['Series 1', 'Series 2'])
  })

  test('a series without a name is named in the language of the page', async ({ page }) => {
    await page.evaluate(async () => {
      await import('/packages/components/chart/test/translations.ts' as string)
      document.documentElement.lang = 'fr'
    })
    expect((await draw(page, 'c2-line-chart', {}, [[null, 3, 4]]))[0].legend).toEqual(['Valeur'])
    const columns = [
      [0, 1],
      [2, 3],
      [4, 5],
    ]
    expect((await draw(page, 'c2-line-chart', {}, [columns]))[0].legend).toEqual(['Série 1', 'Série 2'])
    // A hidden one stays hidden under its new name.
    const drawn = await page.evaluate(async (columns) => {
      document.documentElement.lang = 'en'
      const chart = document.createElement('c2-scatter-chart') as unknown as Chart & {
        loading: boolean
        setSeriesVisible(index: number, visible: boolean): void
      }
      chart.style.cssText = '--c2-chart--width: 300px; --c2-chart--height: 200px; --c2-chart__series-1--color: #0000ff; --c2-chart__series-2--color: #ff0000'
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      chart.data = columns
      document.querySelector('main')!.replaceChildren(chart)
      await ready
      const blue = async () => {
        await chart.updateComplete
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const canvas = chart.shadowRoot!.querySelector('canvas')!
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        let found = 0
        for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && data[i + 2] > 200 && data[i] < 60 && data[i + 1] < 60) found++
        return found > 20
      }
      const seen = [await blue()]
      chart.setSeriesVisible(0, false)
      seen.push(await blue())
      document.documentElement.lang = 'fr'
      while (!chart.shadowRoot!.textContent!.includes('Série 1')) await new Promise((resolve) => requestAnimationFrame(resolve))
      seen.push(await blue())
      // Shown under the new name, it is there under the old one again.
      chart.setSeriesVisible(0, true)
      seen.push(await blue())
      document.documentElement.lang = 'en'
      while (!chart.shadowRoot!.textContent!.includes('Series 1')) await new Promise((resolve) => requestAnimationFrame(resolve))
      seen.push(await blue())
      // Another language while the chart is loading: the hidden one stays hidden then too.
      chart.setSeriesVisible(0, false)
      chart.loading = true
      await chart.updateComplete
      document.documentElement.lang = 'fr'
      await new Promise((resolve) => setTimeout(resolve))
      await chart.updateComplete
      chart.loading = false
      seen.push(await blue())
      return seen
    }, columns)
    expect(drawn).toEqual([true, false, false, true, true, false])
  })
})
