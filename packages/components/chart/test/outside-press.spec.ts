import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

/** One chart per way of drawing: uPlot's, ECharts' own marks, a custom series, and a point cloud. */
const CHARTS: { tag: string; attributes: Record<string, string>; data: unknown[]; at: [x: number, y: number] }[] = [
  { tag: 'c2-line-chart', attributes: { 'label-field': 'name' }, data: named([3, 5, 4]), at: [0.5, 0.5] },
  { tag: 'c2-bar-chart', attributes: { 'label-field': 'name' }, data: named([3, 5, 4]), at: [0.5, 0.6] },
  { tag: 'c2-pie-chart', attributes: { 'label-field': 'name' }, data: named([3, 5, 4]), at: [0.6, 0.5] },
  { tag: 'c2-bullet-chart', attributes: { 'label-field': 'name', bands: '[2, 4, 6]' }, data: named([3, 5]), at: [0.5, 0.25] },
  { tag: 'c2-scatter-chart', attributes: {}, data: Array.from({ length: 2400 }, (_, index) => ({ x: index % 60, y: index % 40 })), at: [0.5, 0.5] },
]

function named(values: number[]) {
  return values.map((value, index) => ({ name: 'abc'[index], value }))
}

/** Adds the chart twice, above a paragraph that keeps its presses to itself. */
async function mount(page: Page, { tag, attributes, data }: (typeof CHARTS)[number]) {
  await page.evaluate(
    async ([tag, attributes, data]) => {
      if (!customElements.get(tag)) await import(`/packages/components/chart/src/${tag.slice(3)}.ts`)
      const main = document.querySelector('main')!
      const outside = document.createElement('p')
      outside.id = 'outside'
      outside.textContent = 'Outside'
      outside.addEventListener('pointerdown', (event) => event.stopPropagation())
      for (const id of ['one', 'two']) {
        const chart = document.createElement(tag)
        for (const [name, value] of Object.entries({ legend: 'none', animation: 'none', ...attributes })) chart.setAttribute(name, value)
        Object.assign(chart, { id, data })
        chart.style.cssText = 'display: flex; width: 300px; height: 200px'
        const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
        main.append(chart)
        await ready
        // After a tap, Chromium's headless shell puts its mouse back at 0,0, where it was, and so out of the plot. A phone has
        // none to put back, and that the hover stays without it is what these tests are about.
        for (const type of ['mouseout', 'mouseleave'])
          chart.shadowRoot!.addEventListener(
            type,
            (event) => {
              const { clientX, clientY } = event as MouseEvent
              if (event.isTrusted && !clientX && !clientY) event.stopImmediatePropagation()
            },
            true,
          )
      }
      main.append(outside)
    },
    [tag, attributes, data] as const,
  )
}

async function tap(page: Page, id: string, [x, y]: [number, number]) {
  const box = (await page.locator(id).locator('.plot').boundingBox())!
  await page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y)
}

/** Sends the events of a finger on something that is not a chart. Safari sends no mouse events, nor a click, after a tap on plain text. */
const pressOutside = (page: Page, types: readonly string[] = ['pointerdown', 'pointerup'], init: { isPrimary?: boolean } = {}) =>
  page.locator('#outside').evaluate(
    (element, [types, init]) => {
      for (const type of types)
        element.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, composed: true, ...init }))
    },
    [types, init] as const,
  )

/** Notes in `window.hovers` what `#one` reports from now on. */
const watchHovers = (page: Page) =>
  page.locator('#one').evaluate((element) => {
    const hovers: unknown[] = []
    Object.assign(window, { hovers })
    element.addEventListener('point-hover', (event) => hovers.push((event as CustomEvent).detail))
  })
const hovers = (page: Page) => page.evaluate(() => (window as unknown as { hovers: unknown[] }).hovers)

test.use({ hasTouch: true, viewport: { width: 400, height: 700 } })

for (const chart of CHARTS) {
  test(`a tap outside a ${chart.tag} closes the tooltip a tap opened`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, chart)
    const tooltip = page.locator('#one').locator('.tooltip')
    await tap(page, '#one', chart.at)
    await expect(tooltip).toBeVisible()
    await watchHovers(page)
    await pressOutside(page)
    await expect(tooltip).toBeHidden()
    await expect.poll(() => hovers(page)).toEqual([null])
    // The engine let go of the point too, so the same tap opens it again.
    await tap(page, '#one', chart.at)
    await expect(tooltip).toBeVisible()
  })

  test(`a tap on another ${chart.tag} leaves one tooltip open`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, chart)
    await tap(page, '#one', chart.at)
    await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
    await tap(page, '#two', chart.at)
    await expect(page.locator('#two').locator('.tooltip')).toBeVisible()
    await expect(page.locator('#one').locator('.tooltip')).toBeHidden()
  })
}

// The others have one series, which a tap has nothing to set apart from.
for (const chart of CHARTS.slice(2, 4)) {
  test(`a tap outside a ${chart.tag} leaves what a tap highlighted`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, chart)
    const highlighted = () => page.locator('#one').evaluate((element) => (element as unknown as { highlighted: string | null }).highlighted)
    const tooltip = page.locator('#one').locator('.tooltip')
    await tap(page, '#one', chart.at)
    await expect(tooltip).toBeVisible()
    await expect.poll(highlighted).not.toBeNull()
    const key = await highlighted()
    await pressOutside(page)
    await expect(tooltip).toBeHidden()
    expect(await highlighted()).toBe(key)
    // It takes a second tap on the same point.
    await tap(page, '#one', chart.at)
    await expect.poll(highlighted).toBeNull()
  })
}

for (const tag of ['c2-line-chart', 'c2-area-chart', 'c2-bar-chart'])
  test(`a tap that highlights a series of a ${tag} shows its tooltip where the finger is`, async ({ page, scenario }) => {
    await scenario('empty')
    const data = [3, 5, 4].map((value, index) => ({ name: 'abc'[index], value, more: value + 2 }))
    await mount(page, { tag, attributes: { 'label-field': 'name' }, data, at: [0.5, 0.6] })
    const tooltip = page.locator('#one').locator('.tooltip')
    const plot = (await page.locator('#one').locator('.plot').boundingBox())!
    const highlighted = () => page.locator('#one').evaluate((element) => (element as unknown as { highlighted: string | null }).highlighted)
    for (const highlight of [true, false]) {
      await tap(page, '#one', [0.5, 0.6])
      await expect.poll(async () => (await highlighted()) !== null).toBe(highlight)
      await expect(tooltip).toBeVisible()
      await expect(tooltip).toContainText('b')
      const box = (await tooltip.boundingBox())!
      expect(Math.abs(box.x + box.width / 2 - (plot.x + plot.width / 2))).toBeLessThan(2)
    }
    await pressOutside(page)
    await expect(tooltip).toBeHidden()
  })

/** A line chart of two series, whose clicks highlight. */
const TWO_LINES: (typeof CHARTS)[number] = {
  tag: 'c2-line-chart',
  attributes: { 'label-field': 'name' },
  data: [3, 5, 4].map((value, index) => ({ name: 'abc'[index], value, more: value + 2 })),
  at: [0.5, 0.6],
}

const HISTOGRAM: (typeof CHARTS)[number] = {
  tag: 'c2-histogram-chart',
  attributes: {},
  data: Array.from({ length: 40 }, (_, at) => ({ value: at % 9, more: at % 7 })),
  at: [0.5, 0.6],
}

for (const chart of [TWO_LINES, HISTOGRAM])
  test(`an application that sets new series for each hovered point of a ${chart.tag} is told of the point once`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, chart)
    await watchHovers(page)
    await page.locator('#one').evaluate((chart) => {
      const render = () => Object.assign(chart, { series: [{ field: 'value' }, { field: 'more' }] })
      chart.addEventListener('point-hover', render)
    })
    const box = (await page.locator('#one').locator('.plot').boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
    // Long enough for the chart to be built again many times over.
    const count = async () => (await hovers(page)).length
    const before = await count()
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)))
    expect((await count()) - before).toBeLessThan(3)
    expect(await hovers(page)).not.toContain(null)
    await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
  })

test('new values under the pointer are told even when the chart is built again for them', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toContainText('5')
  await page.locator('#one').evaluate((chart) => {
    const data = [3, 6, 4].map((value, index) => ({ name: 'abc'[index], value, more: value + 2 }))
    Object.assign(chart, { data, series: [{ field: 'value', label: 'Renamed' }, { field: 'more' }] })
  })
  await expect(tooltip).toContainText('Renamed')
  await expect(tooltip).toContainText('6')
})

test('a linked tooltip says what a chart built again under the pointer has to say', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  await page.evaluate(async () => {
    await import('/packages/components/chart/src/chart-tooltip.ts' as string)
    document.querySelector('#outside')!.insertAdjacentHTML('beforebegin', '<c2-chart-tooltip for="one" position="inline"></c2-chart-tooltip>')
  })
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const readout = page.locator('c2-chart-tooltip').locator('.bubble')
  await expect(readout).toContainText('More')
  await page.locator('#one').evaluate((chart) => Object.assign(chart, { series: [{ field: 'value' }, { field: 'more', label: 'Renamed' }] }))
  await expect(readout).toContainText('Renamed')
})

test('the crosshair stays under the pointer when new options move the plot', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  const plot = page.locator('#one').locator('.u-over')
  const box = (await plot.boundingBox())!
  const x = Math.round(box.x + box.width * 0.6)
  await page.mouse.move(x, box.y + box.height / 2)
  const crosshair = page.locator('#one').locator('.u-cursor-x')
  const off = async () => Math.abs((await crosshair.boundingBox())!.x - x)
  await expect.poll(off).toBeLessThan(2)
  await page.locator('#one').evaluate((chart) => Object.assign(chart, { yMax: 100_000_000, yFormat: { style: 'decimal' } }))
  await expect.poll(async () => Math.abs((await plot.boundingBox())!.x - box.x)).toBeGreaterThan(8)
  await expect.poll(off).toBeLessThan(2)
})

test('a click that highlights leaves the tooltip where the pointer is, however far it went within the point', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  const plot = (await page.locator('#one').locator('.u-over').boundingBox())!
  const y = plot.y + plot.height / 2
  // The middle one of three points has half of the plot.
  await page.mouse.move(plot.x + plot.width * 0.3, y)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  const x = Math.round(plot.x + plot.width * 0.65)
  await page.mouse.move(x, y)
  const off = async () => {
    const box = (await tooltip.boundingBox())!
    return Math.abs(box.x + box.width / 2 - x)
  }
  await expect.poll(off).toBeLessThan(2)
  await page.mouse.down()
  await page.mouse.up()
  await expect.poll(() => page.locator('#one').evaluate((chart) => (chart as unknown as { highlighted: string | null }).highlighted)).not.toBeNull()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(tooltip).toBeVisible()
  expect(await off()).toBeLessThan(2)
})

test('a click that highlights leaves the tooltip where the pointer is on a page drawn larger', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  await page.locator('#one').evaluate((chart) => Object.assign(chart.style, { transform: 'scale(1.5)', transformOrigin: '0 0' }))
  const plot = (await page.locator('#one').locator('.u-over').boundingBox())!
  const x = Math.round(plot.x + plot.width * 0.5)
  await page.mouse.move(x, plot.y + plot.height / 2)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  const center = async () => {
    const box = (await tooltip.boundingBox())!
    return box.x + box.width / 2
  }
  const before = await center()
  await page.locator('#one').evaluate(async (chart) => {
    const target = chart as unknown as { highlight(field: string): void; updateComplete: Promise<unknown> }
    target.highlight('value')
    await target.updateComplete
  })
  await expect(tooltip).toBeVisible()
  expect(Math.abs((await center()) - before)).toBeLessThan(2)
})

test('the tooltip closes when the click that highlights has the page move the chart from under the mouse', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  await page.locator('#one').evaluate((chart) => {
    chart.addEventListener('point-click', () => {
      const panel = document.createElement('div')
      panel.style.cssText = 'height:300px'
      chart.before(panel)
    })
  })
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  await page.mouse.down()
  await page.mouse.up()
  await expect(tooltip).toBeHidden()
})

test('the tooltip closes when the mouse leaves a chart that was just built again under it', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  // In one task, before the browser can tell the new plot that the mouse is over it.
  await page.locator('#one').evaluate(
    async (chart, [clientX, clientY]) => {
      const target = chart as unknown as { highlight(field: string): void; updateComplete: Promise<unknown> }
      target.highlight('value')
      await target.updateComplete
      // Over the plot first, on a marker of the chart that is not in it, then away.
      for (const place of [{ clientX, clientY }, {}])
        document.body.dispatchEvent(new PointerEvent('pointermove', { ...place, pointerType: 'mouse', bubbles: true, composed: true }))
    },
    [box.x + box.width / 2 + 3, box.y + box.height / 2] as const,
  )
  await expect(tooltip).toBeHidden()
})

test('the tooltip closes when the application turns the cursor off under the mouse', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  await page.locator('#one').evaluate((chart) => Object.assign(chart, { cursor: 'none' }))
  await expect(tooltip).toBeHidden()
})

test('the tooltip stays when the mouse moves on over a chart that was just built again in a closed shadow root', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  await page.locator('#one').evaluate((chart) => {
    const around = document.createElement('div')
    chart.replaceWith(around)
    around.attachShadow({ mode: 'closed' }).append(chart)
    Object.assign(window, { hiddenChart: chart })
  })
  const closed = await page.evaluateHandle(() => (window as unknown as { hiddenChart: HTMLElement }).hiddenChart)
  await expect.poll(() => closed.evaluate((chart) => chart.matches(':state(ready)'))).toBe(true)
  const box = await closed.evaluate((chart) => {
    const { x, y, width, height } = chart.shadowRoot!.querySelector('.plot')!.getBoundingClientRect()
    return { x, y, width, height }
  })
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  const told = () => closed.evaluate((chart) => (chart as unknown as { getTooltipContext(): unknown }).getTooltipContext() !== null)
  await expect
    .poll(async () => {
      await page.mouse.move(x - 2, y)
      await page.mouse.move(x, y)
      return told()
    })
    .toBe(true)
  const left = await closed.evaluate(
    async (chart, [x, y]) => {
      let left = 0
      chart.addEventListener('tooltip-change', (event) => (left += (event as CustomEvent).detail ? 0 : 1))
      const target = chart as unknown as { highlight(field: string): void; updateComplete: Promise<unknown> }
      target.highlight('value')
      await target.updateComplete
      chart
        .shadowRoot!.querySelector('.plot')!
        .dispatchEvent(new PointerEvent('pointermove', { clientX: x + 1, clientY: y, pointerType: 'mouse', bubbles: true, composed: true }))
      return left
    },
    [x, y] as const,
  )
  expect(left).toBe(0)
  expect(await told()).toBe(true)
})

test('a chart that was replaced says nothing of the pointer any more', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
  const widths = await page.locator('#one').evaluate(async (chart) => {
    const target = chart as unknown as { setSeriesVisible(index: number, visible: boolean): void; getTooltipContext(): { mark: { width: number } } | null }
    const widths: number[] = []
    // Hidden for good, so that the fields of the new rows show it again in the update that builds the chart again.
    target.setSeriesVisible(1, false)
    await new Promise((resolve) => setTimeout(resolve, 100))
    chart.addEventListener('tooltip-change', () => widths.push(target.getTooltipContext()?.mark.width ?? 0))
    Object.assign(chart, { data: [3, 5, 4].map((sold, index) => ({ name: 'abc'[index], sold, kept: sold + 2 })) })
    await new Promise((resolve) => setTimeout(resolve, 100))
    return widths
  })
  // The pointer is on the row of the middle, give or take the room of the axis.
  for (const width of widths) expect(width).toBeLessThan(40)
})

test('the tooltip closes when the click that highlights opens something over the chart', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, TWO_LINES)
  await page.locator('#one').evaluate((chart) => {
    chart.addEventListener('point-click', () => {
      const cover = document.createElement('div')
      cover.style.cssText = 'position:fixed;inset:0;z-index:10;background:white'
      document.body.append(cover)
    })
  })
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  await page.mouse.down()
  await page.mouse.up()
  await expect(tooltip).toBeHidden()
})

test('a tap outside takes the crosshair away and closes a linked tooltip', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[0])
  await page.evaluate(async () => {
    await import('/packages/components/chart/src/chart-tooltip.ts' as string)
    const tooltip = document.createElement('c2-chart-tooltip')
    tooltip.setAttribute('for', 'one')
    document.querySelector('main')!.append(tooltip)
  })
  const linked = page.locator('c2-chart-tooltip')
  await tap(page, '#one', CHARTS[0].at)
  await expect(linked.locator('.bubble')).toBeVisible()
  await expect(page.locator('#one').locator('.u-cursor-x')).not.toHaveClass(/u-off/)
  await pressOutside(page)
  await expect(linked.locator('.bubble')).toBeHidden()
  await expect(page.locator('#one').locator('.u-cursor-x')).toHaveClass(/u-off/)
})

test('an inline tooltip keeps its room until the press outside is over', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[0])
  await page.evaluate(async () => {
    await import('/packages/components/chart/src/chart-tooltip.ts' as string)
    document.querySelector('#outside')!.insertAdjacentHTML('beforebegin', '<c2-chart-tooltip for="one" position="inline"></c2-chart-tooltip>')
  })
  const readout = page.locator('c2-chart-tooltip').locator('.bubble')
  const outside = page.locator('#outside')
  await tap(page, '#one', CHARTS[0].at)
  await expect(readout).toBeVisible()
  const { y } = (await outside.boundingBox())!
  // In one go: the wait for the click is short.
  const kept = await outside.evaluate(async (element) => {
    const send = (type: string) => element.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true }))
    const before = element.getBoundingClientRect().top
    send('pointerdown')
    send('pointerup')
    await new Promise(requestAnimationFrame)
    const after = element.getBoundingClientRect().top
    send('click')
    return after === before
  })
  expect(kept).toBe(true)
  await expect(readout).toBeHidden()
  expect((await outside.boundingBox())!.y).toBeLessThan(y)
})

test('a second finger beside the chart does not end what the first one does on it', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[3])
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[3].at)
  await expect(tooltip).toBeVisible()
  await watchHovers(page)
  await pressOutside(page, ['pointerdown', 'pointerup', 'click'], { isPrimary: false })
  await expect(tooltip).toBeVisible()
  expect(await hovers(page)).toEqual([])
})

test('a tap on the chart right after one outside opens the tooltip for good', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[4])
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[4].at)
  await expect(tooltip).toBeVisible()
  await pressOutside(page)
  await tap(page, '#one', CHARTS[4].at)
  await expect(tooltip).toBeVisible()
  // Longer than the first press may still end the hover.
  await page.waitForTimeout(600)
  await expect(tooltip).toBeVisible()
})

for (const [when, before, after] of [
  ['before the release', ['pointerdown'], ['pointerup', 'click']],
  ['before the click', ['pointerdown', 'pointerup'], ['click']],
] as const)
  test(`rows that arrive ${when} of a tap outside do not keep the tooltip open`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, CHARTS[0])
    const tooltip = page.locator('#one').locator('.tooltip')
    await tap(page, '#one', CHARTS[0].at)
    await expect(tooltip).toBeVisible()
    await watchHovers(page)
    await pressOutside(page, before)
    await page.locator('#one').evaluate(
      async (element, data) => {
        const chart = element as HTMLElement & { data: unknown; updateComplete: Promise<boolean> }
        chart.data = data
        await chart.updateComplete
        for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
      },
      named([4, 6, 2]),
    )
    await pressOutside(page, after)
    await expect(tooltip).toBeHidden()
    await expect.poll(async () => (await hovers(page)).at(-1)).toBeNull()
  })

test('a button of a readout filled from the hover still finds the point', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.locator('#one').evaluate((chart) => {
    let point: unknown = null
    chart.addEventListener('point-hover', (event) => (point = (event as CustomEvent).detail?.index ?? null))
    const button = document.createElement('button')
    button.id = 'details'
    button.textContent = 'View details'
    button.addEventListener('click', () => (button.dataset.point = String(point)))
    document.querySelector('main')!.append(button)
  })
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  // Without the mouse events Chromium adds to a tap, which take the pointer off the chart by themselves.
  await page.locator('#details').evaluate((button) => {
    for (const type of ['pointerdown', 'pointerup', 'click'])
      button.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, composed: true }))
  })
  await expect(page.locator('#details')).toHaveAttribute('data-point', '1')
  await expect(tooltip).toBeHidden()
})

/** Moves `#one` into a closed shadow root, and gives a tooltip with a button in it. The handle still reaches it. */
const enclose = (page: Page) =>
  page.evaluateHandle(async () => {
    const chart = document.querySelector<HTMLElement>('#one')!
    const host = document.createElement('div')
    document.querySelector('main')!.prepend(host)
    const link = document.createElement('button')
    link.slot = 'tooltip'
    link.textContent = 'Details'
    link.style.pointerEvents = 'auto'
    link.addEventListener('click', () => (link.dataset.tapped = ''))
    chart.append(link)
    const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    host.attachShadow({ mode: 'closed' }).append(chart)
    await ready
    const root = chart.shadowRoot as ShadowRoot
    return {
      center: (selector: string, x = 0.5, y = 0.5): [number, number] => {
        const box = (selector === 'link' ? link : root.querySelector(selector)!).getBoundingClientRect()
        return [box.left + box.width * x, box.top + box.height * y]
      },
      visible: () => root.querySelector('.tooltip')!.matches(':popover-open'),
      tapped: () => 'tapped' in link.dataset,
    }
  })

test('a press on the plot of a chart in a closed shadow root is not outside it', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  const chart = await enclose(page)
  const visible = () => chart.evaluate(({ visible }) => visible())
  const [x, y] = await chart.evaluate(({ center }) => center('.plot', 0.5, 0.6))
  await page.mouse.move(x, y)
  await expect.poll(visible).toBe(true)
  await page.mouse.down()
  expect(await visible()).toBe(true)
  await page.mouse.up()
  await page.touchscreen.tap(x, y)
  await expect.poll(visible).toBe(true)
  await pressOutside(page)
  await expect.poll(visible).toBe(false)
})

test('a link in the tooltip of a chart in a closed shadow root can be tapped', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[3])
  const chart = await enclose(page)
  const [x, y] = await chart.evaluate(({ center }, [x, y]) => center('.plot', x, y), CHARTS[3].at)
  await page.touchscreen.tap(x, y)
  await expect.poll(() => chart.evaluate(({ visible }) => visible())).toBe(true)
  const [linkX, linkY] = await chart.evaluate(({ center }) => center('link'))
  await page.touchscreen.tap(linkX, linkY)
  await expect.poll(() => chart.evaluate(({ tapped }) => tapped())).toBe(true)
})

test('new series set by the control that was tapped do not keep the hover from ending', async ({ page, scenario }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await scenario('empty')
  await mount(page, {
    ...CHARTS[4],
    data: [
      { x: 1, y: 1, z: 2 },
      { x: 2, y: 2, z: 1 },
      { x: 3, y: 3, z: 3 },
    ],
    attributes: { 'x-field': 'x' },
  })
  await watchHovers(page)
  // The middle point of the first series.
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  const pixel = await page.locator('#one').evaluate((element) => {
    const { adapter } = element as unknown as { adapter: { pixelAt(x: number, y: number): { x: number; y: number } } }
    return adapter.pixelAt(2, 2)
  })
  await page.touchscreen.tap(box.x + pixel.x, box.y + pixel.y)
  await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
  await page.locator('#one').evaluate(async (element) => {
    const chart = element as HTMLElement & { series: unknown; updateComplete: Promise<boolean> }
    const outside = document.querySelector('#outside')!
    const send = (type: string) =>
      outside.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, composed: true }))
    send('pointerdown')
    chart.series = [{ field: 'z' }]
    await chart.updateComplete
    send('pointerup')
    send('click')
  })
  await expect.poll(async () => (await hovers(page)).at(-1)).toBeNull()
  expect(errors).toEqual([])
})

test('a value that joins the tapped bar during a press outside does not open its tooltip again', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, { ...CHARTS[1], attributes: { 'x-field': 'x' }, data: [1, 2, 3].map((x) => ({ x, value: x })) })
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.9, 0.6])
  await expect(tooltip).toBeVisible()
  await watchHovers(page)
  await pressOutside(page)
  await page.locator('#one').evaluate(async (element) => {
    const chart = element as HTMLElement & { appendPoint(x: number, values: number[]): void; updateComplete: Promise<boolean> }
    chart.appendPoint(3, [2])
    await chart.updateComplete
  })
  await expect(tooltip).toBeHidden()
  expect((await hovers(page)).filter(Boolean)).toEqual([])
})

test('a link in the tooltip of the chart can be tapped', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[3])
  await page.locator('#one').evaluate((chart) => {
    const link = document.createElement('button')
    link.slot = 'tooltip'
    link.textContent = 'Details'
    link.style.pointerEvents = 'auto'
    link.addEventListener('click', () => (link.dataset.tapped = ''))
    chart.append(link)
  })
  await tap(page, '#one', CHARTS[3].at)
  const link = page.locator('#one > button')
  await expect(link).toBeVisible()
  await link.tap()
  await expect(link).toHaveAttribute('data-tapped', '')
})

test('a press outside whose release a menu keeps does not leave the chart without a tooltip', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  await watchHovers(page)
  await pressOutside(page, ['pointerdown'])
  const box = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 2 })
  await expect.poll(async () => (await hovers(page)).at(-1)).toMatchObject({ index: 1 })
  expect((await hovers(page))[0]).toBeNull()
  await expect(tooltip).toBeVisible()
})

test('a finger that scrolls the page leaves the readout it may be scrolling to', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[3])
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[3].at)
  await expect(tooltip).toBeVisible()
  await watchHovers(page)
  await pressOutside(page, ['pointerdown', 'pointermove', 'pointercancel'])
  // Longer than a press may still end the hover.
  await page.waitForTimeout(600)
  await expect(tooltip).toBeVisible()
  expect(await hovers(page)).toEqual([])
  await pressOutside(page)
  await expect(tooltip).toBeHidden()
})

test('rows that go and come back after a tap outside do not open the tooltip again', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[0])
  const tooltip = page.locator('#one').locator('.tooltip')
  await page.locator('#one').evaluate((chart) => Object.assign(chart, { series: [{ field: 'value' }] }))
  await tap(page, '#one', CHARTS[0].at)
  await expect(tooltip).toBeVisible()
  await watchHovers(page)
  await pressOutside(page)
  await page.locator('#one').evaluate(
    async (element, rows) => {
      const chart = element as HTMLElement & { updateData(rows: unknown[]): void }
      chart.updateData([])
      await new Promise((resolve) => setTimeout(resolve, 600))
      chart.updateData(rows)
      for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
    },
    named([4, 6, 2]),
  )
  await expect(tooltip).toBeHidden()
  expect((await hovers(page)).filter(Boolean)).toEqual([])
})

test('a long press outside that the browser takes right after its menu still ends the hover', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[3])
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[3].at)
  await expect(tooltip).toBeVisible()
  await watchHovers(page)
  await pressOutside(page, ['pointerdown', 'contextmenu', 'pointercancel'])
  await expect.poll(() => hovers(page)).toEqual([null])
  await tap(page, '#one', CHARTS[3].at)
  await expect(tooltip).toBeVisible()
})
