import { test, expect } from './fixture'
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
  // uPlot takes a drag whose moves report no movement for a stray event. Playwright's mouse reports none in WebKit, where a
  // real one does.
  await page.evaluate(() => {
    const mouse: string[] = []
    Object.assign(window, { mouse })
    let last: MouseEvent | undefined
    const note = (event: MouseEvent) => mouse.push(`${event.type} ${event.clientX},${event.clientY} moved ${event.movementX},${event.movementY}`)
    for (const type of ['mousedown', 'mouseup'] as const) window.addEventListener(type, note, true)
    window.addEventListener(
      'mousemove',
      (event) => {
        note(event)
        const { clientX = event.clientX, clientY = event.clientY } = last ?? {}
        last = event
        if (event.movementX || event.movementY) return
        Object.defineProperties(event, { movementX: { value: event.clientX - clientX }, movementY: { value: event.clientY - clientY } })
      },
      true,
    )
  })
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
