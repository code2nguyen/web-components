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

for (const linked of [false, true])
  for (const scroller of ['the page', 'a box'] as const)
    for (const chart of [CHARTS[1], CHARTS[3]])
      test(`${linked ? 'a linked tooltip' : 'the tooltip'} of a ${chart.tag} stays on its point as ${scroller} scrolls, out of sight and back`, async ({
        page,
        scenario,
      }) => {
        await scenario('empty')
        await mount(page, chart)
        await page.evaluate(
          async ([linked, scroller]) => {
            const main = document.querySelector('main')!
            const after = document.createElement('div')
            after.style.height = '2000px'
            main.append(after)
            // Out of the box, the point is still in the window.
            if (scroller === 'a box') main.style.cssText = 'height: 460px; margin-top: 200px; overflow: auto'
            if (!linked) return
            await import('/packages/components/chart/src/chart-tooltip.ts' as string)
            after.insertAdjacentHTML(
              'beforebegin',
              '<c2-chart-tooltip for="one"></c2-chart-tooltip><c2-chart-tooltip id="inline" for="one" position="inline"></c2-chart-tooltip>',
            )
          },
          [linked, scroller] as const,
        )
        const scrollTo = (top: number) =>
          page.evaluate(([scroller, top]) => (scroller === 'a box' ? document.querySelector('main')! : window).scrollTo(0, top), [scroller, top] as const)
        const away = scroller === 'a box' ? 530 : 600
        const tooltip = linked ? page.locator('c2-chart-tooltip:not(#inline)').locator('.bubble') : page.locator('#one').locator('.tooltip')
        await tap(page, '#one', chart.at)
        await expect(tooltip).toBeVisible()
        await withoutMouse(page)
        await watchHovers(page)

        const offset = async () => {
          const [bubble, plot] = [(await tooltip.boundingBox())!, (await page.locator('#one').locator('.plot').boundingBox())!]
          return [Math.round(bubble.x - plot.x), Math.round(bubble.y - plot.y)]
        }
        const placed = await offset()
        /** The page takes it out of the window, and it is hidden where a box would not clip it. */
        const expectAway = async () => {
          if (scroller === 'a box') return expect(tooltip).toBeHidden()
          await expect(tooltip).not.toBeInViewport()
          expect(await offset()).toEqual(placed)
        }
        // Up to the edge it neither changes sides nor stops.
        for (const top of [60, 120, 180]) {
          await scrollTo(top)
          await expect.poll(offset).toEqual(placed)
          await expect(tooltip).toBeVisible()
        }
        // A phone folds its toolbar away as it scrolls, and the window is taller.
        await page.setViewportSize({ width: 400, height: 760 })
        await expect.poll(() => page.evaluate(() => innerHeight)).toBe(760)
        expect(await offset()).toEqual(placed)
        await scrollTo(away)
        await expectAway()
        // The hover goes on: a readout in the page keeps its point.
        if (linked) await expect(page.locator('#inline').locator('.bubble')).toBeVisible()
        // Rows that arrive meanwhile leave it there.
        await page.locator('#one').evaluate((element, data) => Object.assign(element, { data }), named([4, 6, 5].slice(0, chart.data.length)))
        await page.locator('#one').evaluate(async (element) => {
          await (element as unknown as { updateComplete: Promise<boolean> }).updateComplete
          for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
        })
        await expectAway()

        await scrollTo(0)
        await expect(tooltip).toBeVisible()
        await expect.poll(offset).toEqual(placed)
        expect((await hovers(page)).filter((detail) => !detail)).toEqual([])

        // Ended out of sight, the next one is shown at once.
        await scrollTo(away)
        await expectAway()
        await pressOutside(page)
        await expect.poll(async () => (await hovers(page)).at(-1)).toBeNull()
        await scrollTo(0)
        await expect(tooltip).toBeHidden()
        await tap(page, '#one', chart.at)
        await expect(tooltip).toBeVisible()
      })

/** How far the tooltip, or what shows it, is from the plot of `#one`. */
const offsetOf = async (page: Page, tooltip = page.locator('#one').locator('.tooltip')) => {
  const [bubble, plot] = [(await tooltip.boundingBox())!, (await page.locator('#one').locator('.plot').boundingBox())!]
  return [Math.round(bubble.x - plot.x), Math.round(bubble.y - plot.y)]
}
const layoutOf = (page: Page) =>
  page
    .locator('#one')
    .locator('.tooltip')
    .evaluate((tooltip) => getComputedStyle(tooltip).position)

test('the tooltip is laid out in the page, unless the chart does not scroll with it', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.evaluate(() => {
    document.querySelector('main')!.style.paddingBottom = '3000px'
    document.body.insertAdjacentHTML('afterbegin', '<div id="log" style="height: 40px; overflow: auto"><div style="height: 900px"></div></div>')
  })
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  const placed = await offsetOf(page)
  expect(await layoutOf(page)).toBe('absolute')
  // A box beside the chart says nothing of it.
  await page.evaluate(async () => {
    document.querySelector('#log')!.scrollTop = 300
    for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame)
  })
  expect(await layoutOf(page)).toBe('absolute')
  await pressOutside(page)
  await expect(tooltip).toBeHidden()

  // In a panel that stays in the window the tooltip stays too, from the first scroll on.
  await page.locator('#one').evaluate((chart) => Object.assign(chart.style, { position: 'fixed', top: '200px', left: '20px' }))
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  expect(await layoutOf(page)).toBe('fixed')
  const inPanel = await offsetOf(page)
  await page.evaluate(async () => {
    window.scrollTo(0, 500)
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  expect(await layoutOf(page)).toBe('fixed')
  expect(await offsetOf(page)).toEqual(inPanel)
  expect(inPanel).toEqual(placed)

  // As in a panel stuck to the edge of the window.
  await pressOutside(page)
  await expect(tooltip).toBeHidden()
  await page.locator('#one').evaluate((chart) => Object.assign(chart.style, { position: 'sticky', top: '80px', left: '', zIndex: '1' }))
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  expect(await layoutOf(page)).toBe('fixed')
})

for (const linked of [false, true])
  test(`${linked ? 'a linked tooltip' : 'the tooltip'} follows a chart that scrolls inside a shadow root`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, CHARTS[1])
    await page.evaluate(async (linked) => {
      const shell = document.createElement('div')
      shell.attachShadow({ mode: 'open' }).innerHTML = '<div style="height: 500px; overflow: auto"><slot></slot><div style="height: 2000px"></div></div>'
      const chart = document.querySelector('#one')!
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')!.replaceWith(shell)
      shell.append(chart)
      await ready
      if (!linked) return
      await import('/packages/components/chart/src/chart-tooltip.ts' as string)
      shell.insertAdjacentHTML('afterend', '<c2-chart-tooltip for="one"></c2-chart-tooltip>')
    }, linked)
    const tooltip = linked ? page.locator('c2-chart-tooltip').locator('.bubble') : page.locator('#one').locator('.tooltip')
    const scrollTo = (top: number) =>
      page.evaluate((top) => (document.querySelector('#one')!.parentElement!.shadowRoot!.querySelector('div')!.scrollTop = top), top)
    await tap(page, '#one', CHARTS[1].at)
    await expect(tooltip).toBeVisible()
    const placed = await offsetOf(page, tooltip)
    await scrollTo(50)
    await expect.poll(async () => (await page.locator('#one').boundingBox())!.y).toBeLessThan(0)
    await expect.poll(() => offsetOf(page, tooltip)).toEqual(placed)
    await scrollTo(400)
    await expect(tooltip).toBeHidden()
    await scrollTo(0)
    await expect(tooltip).toBeVisible()
    await expect.poll(() => offsetOf(page, tooltip)).toEqual(placed)
  })

test('the tooltip is at the mouse after a scroll inside a shadow root', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[0])
  await page.evaluate(async () => {
    const shell = document.createElement('div')
    shell.attachShadow({ mode: 'open' }).innerHTML = '<div style="height: 500px; overflow: auto"><slot></slot><div style="height: 2000px"></div></div>'
    const chart = document.querySelector('#one')!
    const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    document.querySelector('main')!.replaceWith(shell)
    shell.append(chart)
    await ready
  })
  const plot = (await page.locator('#one').locator('.u-over').boundingBox())!
  const [x, y] = [plot.x + plot.width / 2, plot.y + plot.height * 0.3]
  await page.mouse.move(x, y)
  await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
  await page.evaluate(() => (document.querySelector('#one')!.parentElement!.shadowRoot!.querySelector('div')!.scrollTop = 40))
  await expect.poll(async () => (await page.locator('#one').locator('.u-over').boundingBox())!.y).toBe(plot.y - 40)
  await page.mouse.move(x + 1, y + 1)
  const fromMouse = () =>
    page.locator('#one').evaluate((element, y) => {
      const chart = element as unknown as { getTooltipContext(): { py: number }; getPlotBounds(): DOMRect }
      return Math.round(chart.getPlotBounds().top + chart.getTooltipContext().py - y)
    }, y + 1)
  // The browser gives the mouse whole pixels.
  await expect.poll(async () => Math.abs(await fromMouse())).toBeLessThanOrEqual(1)
})

test('the tooltip comes back when its box grows over its point', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.evaluate(() => (document.querySelector('main')!.style.cssText = 'height: calc(100vh - 100px); overflow: auto'))
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  await page.setViewportSize({ width: 400, height: 450 })
  await expect(tooltip).toBeHidden()
  await page.setViewportSize({ width: 400, height: 700 })
  await expect(tooltip).toBeVisible()
})

test('a tooltip opened for a point above the window takes its place when the page scrolls to it', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[3])
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
  const tooltip = page.locator('#one').locator('.tooltip')
  await page.evaluate(() => window.scrollTo(0, 800))
  await page.locator('#one').evaluate((chart) => {
    const inside = chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!
    inside.focus({ preventScroll: true })
    inside.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, composed: true }))
  })
  await expect
    .poll(() => page.locator('#one').evaluate((chart) => (chart as unknown as { getTooltipContext(): unknown }).getTooltipContext() !== null))
    .toBe(true)
  await page.evaluate(() => window.scrollTo(0, 0))
  const gap = async () => {
    const { py, mark } = await page
      .locator('#one')
      .evaluate((chart) => (chart as unknown as { getTooltipContext(): { py: number; mark?: { y: number; height: number } } }).getTooltipContext())
    const box = mark ?? { y: py, height: 0 }
    const { height } = (await tooltip.boundingBox())!
    const [, top] = await offsetOf(page)
    return Math.min(Math.abs(box.y - top - height), Math.abs(top - box.y - box.height))
  }
  await expect.poll(gap).toBeLessThanOrEqual(11)
})

test('the tooltip of a cell partly above the window is beside it, after one for another cell', async ({ page, scenario }) => {
  await scenario('empty')
  const data = ['a', 'b'].flatMap((x) => ['p', 'q'].map((y) => ({ x, y, value: 5 })))
  await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0.6, 0.75] })
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.6, 0.7])
  await expect(tooltip).toBeVisible()
  const markOf = () =>
    page.locator('#one').evaluate((element) => {
      const chart = element as unknown as { getTooltipContext(): { mark: { y: number; height: number } }; getPlotBounds(): DOMRect }
      const { mark } = chart.getTooltipContext()
      const top = chart.getPlotBounds().top + mark.y
      return { top, bottom: top + mark.height }
    })
  const lower = await markOf()
  // The cell above it has its upper half out of the window.
  const height = lower.bottom - lower.top
  await page.evaluate((by) => window.scrollTo(0, by), Math.round(lower.top - height / 2))
  await expect.poll(async () => Math.round((await markOf()).top - height / 2)).toBeLessThanOrEqual(1)
  const plot = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.touchscreen.tap(plot.x + plot.width * 0.6, height / 4)
  await expect.poll(async () => (await markOf()).top).toBeLessThan(0)
  await expect(tooltip).toBeInViewport({ ratio: 1 })
  const { bottom } = await markOf()
  await expect.poll(async () => Math.round((await tooltip.boundingBox())!.y - bottom)).toBe(10)
})

test('the tooltip of a set reached by keyboard goes out of sight with it in a box', async ({ page, scenario }) => {
  await scenario('overlap')
  const chart = page.locator('c2-overlap-chart')
  await expect(chart).toHaveState('ready')
  await page.evaluate(() => {
    const box = document.querySelector('main')!
    box.style.cssText = 'height: 300px; overflow: auto'
    box.insertAdjacentHTML('beforeend', '<div style="height: 2000px"></div>')
  })
  const tooltip = chart.locator('.tooltip')
  const nameOf = () =>
    chart.evaluate((element) => (element as unknown as { getTooltipContext(): { py: number; mark: { y: number; height: number } } | null }).getTooltipContext())
  await chart.evaluate((element) => {
    const plot = element.shadowRoot!.querySelector<HTMLElement>('.plot')!
    plot.focus({ preventScroll: true })
    plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, composed: true }))
  })
  await expect.poll(nameOf).not.toBeNull()
  const { mark } = (await nameOf())!
  // The name of the set just out of the box, with most of the plot still in it.
  await page.evaluate((by) => (document.querySelector('main')!.scrollTop = by), Math.round(mark.y + mark.height + 40))
  await expect(tooltip).toBeHidden()
  await page.evaluate(() => (document.querySelector('main')!.scrollTop = 0))
  await expect(tooltip).toBeVisible()
})

test('the tooltip of another point out of the window is at its edge, not away with the first', async ({ page, scenario }) => {
  await scenario('empty')
  const data = ['a', 'b'].flatMap((x) => ['p', 'q'].map((y) => ({ x, y, value: 5 })))
  await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
  const press = (key: string) =>
    page.locator('#one').evaluate((chart, key) => {
      const inside = chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!
      inside.focus({ preventScroll: true })
      inside.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }))
    }, key)
  const tooltip = page.locator('#one').locator('.tooltip')
  await press('ArrowRight')
  await expect(tooltip).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 900))
  await expect(tooltip).not.toBeInViewport()
  await press('ArrowDown')
  await expect(tooltip).toBeInViewport({ ratio: 1 })
})

test('a tooltip out of the window stays there when new rows move its point in the plot', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[0])
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[0].at)
  await expect(tooltip).toBeVisible()
  const pxOf = () => page.locator('#one').evaluate((chart) => (chart as unknown as { getTooltipContext(): { px: number } }).getTooltipContext().px)
  const before = await pxOf()
  await page.evaluate(() => window.scrollTo(0, 900))
  await expect(tooltip).not.toBeInViewport()
  // Longer numbers along the axis: the plot is narrower.
  await page.locator('#one').evaluate((chart, data) => Object.assign(chart, { data }), named([3_000_000, 5_000_000, 4_000_000]))
  await expect.poll(async () => Math.abs((await pxOf()) - before)).toBeGreaterThan(2)
  await expect(tooltip).not.toBeInViewport()
})

for (const scrolled of [0, 20])
  test(`the tooltip changes sides when the window gets too short for it${scrolled ? ', after a scroll' : ''}`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, CHARTS[1])
    await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
    await page.locator('#one').evaluate((chart) => chart.setAttribute('tooltip-placement', 'bottom'))
    const tooltip = page.locator('#one').locator('.tooltip')
    await tap(page, '#one', CHARTS[1].at)
    await expect(tooltip).toBeVisible()
    await page.evaluate((by) => window.scrollTo(0, by), scrolled)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrolled)
    const { y } = (await tooltip.boundingBox())!
    await page.setViewportSize({ width: 400, height: Math.round(y) + 20 })
    await expect(tooltip).toBeInViewport({ ratio: 1 })
    expect((await tooltip.boundingBox())!.y).toBeLessThan(y)
  })

test('the tooltip is at the mouse all over a plot drawn larger', async ({ page, scenario }) => {
  await page.setViewportSize({ width: 800, height: 900 })
  await scenario('empty')
  await mount(page, CHARTS[0])
  await page.locator('#one').evaluate((chart) => Object.assign(chart.style, { transform: 'scale(1.5)', transformOrigin: '0 0' }))
  const over = (await page.locator('#one').locator('.u-over').boundingBox())!
  const [x, y] = [Math.round(over.x + over.width * 0.95), Math.round(over.y + over.height * 0.5)]
  await page.mouse.move(x - 5, y)
  await page.mouse.move(x, y)
  const fromMouse = () =>
    page.locator('#one').evaluate((element, x) => {
      const chart = element as unknown as { getTooltipContext(): { px: number }; getPlotBounds(): DOMRect }
      return Math.abs(chart.getPlotBounds().left + chart.getTooltipContext().px - x)
    }, x)
  await expect.poll(fromMouse).toBeLessThanOrEqual(1)
  // Drawn again under the mouse, its crosshair is still on the plot and the tooltip still at the mouse.
  await page.locator('#one').evaluate(async (chart) => {
    Object.assign(chart, { yLabel: 'Value', grid: 'none' })
    await (chart as unknown as { updateComplete: Promise<unknown> }).updateComplete
  })
  await expect.poll(fromMouse).toBeLessThanOrEqual(1)
  await expect(page.locator('#one').locator('.u-cursor-x')).not.toHaveClass(/u-off/)
})

test('a tooltip that grows once it is open stays in the window', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.locator('#one').evaluate((chart) => {
    chart.style.width = '350px'
    chart.insertAdjacentHTML('beforeend', '<span slot="tooltip">…</span>')
  })
  // The empty chart of the page, and the other one, are as wide as they like.
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('main > :not(#one)').forEach((element) => (element.style.display = 'none')))
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.9, 0.6])
  await expect(tooltip).toBeVisible()
  await page.locator('#one > span').evaluate((text) => (text.textContent = 'What came from the server later'))
  await expect.poll(async () => (await tooltip.boundingBox())!.width).toBeGreaterThan(150)
  await expect(tooltip).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(400)
})

for (const linked of [false, true])
  test(`${linked ? 'a linked tooltip' : 'the tooltip'} is on its point in a browser that does not tell of the zoom`, async ({ page, scenario }) => {
    await page.addInitScript(() => delete (Element.prototype as { currentCSSZoom?: number }).currentCSSZoom)
    await scenario('empty')
    await mount(page, CHARTS[1])
    if (linked)
      await page.evaluate(async () => {
        await import('/packages/components/chart/src/chart-tooltip.ts' as string)
        document.querySelector('main')!.insertAdjacentHTML('beforeend', '<c2-chart-tooltip for="one" style="width: auto; height: auto"></c2-chart-tooltip>')
      })
    const tooltip = linked ? page.locator('c2-chart-tooltip').locator('.bubble') : page.locator('#one').locator('.tooltip')
    const box = (await page.locator('#one').locator('.plot').boundingBox())!
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.6)
    await expect(tooltip).toBeVisible()
    await expect
      .poll(async () => {
        const bubble = (await tooltip.boundingBox())!
        return Math.abs(box.y + box.height * 0.6 - bubble.y - bubble.height - 10)
      })
      .toBeLessThanOrEqual(2)
  })

for (const told of [true, false])
  test(`the tooltip is on its point in a page with a CSS zoom${told ? '' : ' that the browser does not tell'}`, async ({ page, scenario }) => {
    if (!told) await page.addInitScript(() => delete (Element.prototype as { currentCSSZoom?: number }).currentCSSZoom)
    await scenario('empty')
    await mount(page, CHARTS[1])
    await page.evaluate(() => {
      document.body.style.zoom = '0.8'
      document.body.style.padding = '2000px 24px 3000px'
    })
    await page.locator('#one').evaluate((chart) => chart.scrollIntoView({ block: 'center' }))
    const box = (await page.locator('#one').locator('.plot').boundingBox())!
    const y = Math.round(box.y + box.height * 0.6)
    await page.touchscreen.tap(Math.round(box.x + box.width * 0.5), y)
    const tooltip = page.locator('#one').locator('.tooltip')
    await expect(tooltip).toBeVisible()
    await expect
      .poll(async () => {
        const bubble = (await tooltip.boundingBox())!
        return Math.abs(y - bubble.y - bubble.height - 10)
      })
      .toBeLessThanOrEqual(2)
  })

test.describe('with a mouse', () => {
  test.use({ hasTouch: false })

  test('the tooltip goes out of sight with its point though the mouse is on another part of the plot', async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, CHARTS[0])
    await page.evaluate(() => {
      const main = document.querySelector('main')!
      main.querySelector<HTMLElement>(':scope > :first-child')!.style.display = 'none'
      main.style.cssText = 'height: 300px; margin-top: 200px; overflow: auto'
      main.insertAdjacentHTML('beforeend', '<div style="height: 2000px"></div>')
      document.querySelector<HTMLElement>('#one')!.style.height = '600px'
    })
    await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.height).toBeGreaterThan(500)
    const plot = (await page.locator('#one').locator('.plot').boundingBox())!
    await page.mouse.move(plot.x + plot.width / 2, plot.y + 40)
    const tooltip = page.locator('#one').locator('.tooltip')
    await expect(tooltip).toBeVisible()
    await page.evaluate(() => (document.querySelector('main')!.scrollTop = 200))
    await expect(tooltip).toBeHidden()
  })

  for (const linked of [false, true])
    test(`${linked ? 'a linked tooltip' : 'the tooltip'} a scroll took above the window comes back to a mouse that moves on the same cell`, async ({
      page,
      scenario,
    }) => {
      await scenario('empty')
      const data = ['a', 'b'].map((x) => ({ x, y: 'p', value: 5 }))
      await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
      await page.evaluate(async (linked) => {
        const main = document.querySelector('main')!
        main.style.padding = '100px 0 3000px'
        main.querySelector<HTMLElement>(':scope > :first-child')!.style.display = 'none'
        document.querySelector<HTMLElement>('#one')!.style.height = '500px'
        if (!linked) return
        await import('/packages/components/chart/src/chart-tooltip.ts' as string)
        document.querySelector('main')!.insertAdjacentHTML('beforeend', '<c2-chart-tooltip for="one" style="width: auto; height: auto"></c2-chart-tooltip>')
      }, linked)
      const tooltip = linked ? page.locator('c2-chart-tooltip').locator('.bubble') : page.locator('#one').locator('.tooltip')
      await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.height).toBeGreaterThan(400)
      const plot = (await page.locator('#one').locator('.plot').boundingBox())!
      const [x, y] = [plot.x + plot.width * 0.25, plot.y + plot.height / 2]
      await page.mouse.move(x, y)
      await expect(tooltip).toBeInViewport({ ratio: 1 })
      // Its cell is still in the window, and under the mouse.
      await page.evaluate((by) => window.scrollTo(0, by), Math.round(plot.y))
      await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.y).toBeLessThan(1)
      await page.mouse.move(x, y + 3)
      await page.mouse.move(x + 3, y + 3)
      await expect(tooltip).toBeInViewport({ ratio: 1 })
    })

  test('the tooltip of a small point goes when the wheel takes it away from the mouse', async ({ page, scenario }) => {
    await scenario('empty')
    const data = [1, 2, 3].map((x) => ({ x, y: x }))
    await mount(page, { tag: 'c2-scatter-chart', attributes: { 'x-field': 'x', 'y-field': 'y' }, data, at: [0, 0] })
    await inTallBox(page)
    const tooltip = page.locator('#one').locator('.tooltip')
    const plot = (await page.locator('#one').locator('.plot').boundingBox())!
    // Looks for a point where the box shows the plot.
    search: for (let y = 20; y < 280; y += 7)
      for (let x = 30; x < plot.width; x += 7) {
        await page.mouse.move(plot.x + x, plot.y + y)
        if (await tooltip.isVisible()) break search
      }
    await expect(tooltip).toBeVisible()
    await page.mouse.wheel(0, 260)
    await expect(tooltip).toBeHidden()
  })

  test('the tooltip of a cell reached by keyboard goes out of sight with it though the mouse rests on the plot', async ({ page, scenario }) => {
    await scenario('empty')
    const data = ['p', 'q', 'r'].map((y) => ({ x: 'a', y, value: 5 }))
    await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
    await page.evaluate(() => {
      const main = document.querySelector('main')!
      main.querySelector<HTMLElement>(':scope > :first-child')!.style.display = 'none'
      main.style.cssText = 'height: 300px; margin-top: 200px; overflow: auto'
      main.insertAdjacentHTML('beforeend', '<div style="height: 2000px"></div>')
      document.querySelector<HTMLElement>('#one')!.style.height = '600px'
    })
    await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.height).toBeGreaterThan(500)
    const plot = (await page.locator('#one').locator('.plot').boundingBox())!
    // On the axis, where there is no cell to hover.
    await page.mouse.move(plot.x + 3, plot.y + 200)
    await page.locator('#one').evaluate((chart) => chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!.focus({ preventScroll: true }))
    await page.keyboard.press('Home')
    const tooltip = page.locator('#one').locator('.tooltip')
    await expect(tooltip).toBeVisible()
    await page.evaluate(() => (document.querySelector('main')!.scrollTop = 250))
    await expect(tooltip).toBeHidden()
    // Nor does the mouse bring it back from where there is no cell.
    await page.mouse.move(plot.x + 4, plot.y + 190)
    await page.evaluate(async () => {
      for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
    })
    await expect(tooltip).toBeHidden()
  })

  test('the tooltip of a large tile stays while the mouse is on it, as its box scrolls', async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, { tag: 'c2-treemap-chart', attributes: { 'label-field': 'name' }, data: named([5]), at: [0, 0] })
    await inTallBox(page)
    const plot = (await page.locator('#one').locator('.plot').boundingBox())!
    const x = plot.x + plot.width / 2
    await page.mouse.move(x, plot.y + 50)
    const tooltip = page.locator('#one').locator('.tooltip')
    await expect(tooltip).toBeVisible()
    await page.mouse.move(x, plot.y + 220)
    // Where the mouse came to the tile is out of the box now.
    await page.evaluate(async () => {
      document.querySelector('main')!.scrollTop = 120
      for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
    })
    await expect(tooltip).toBeVisible()
  })
})

test('a scroll beside a chart drawn smaller does not hide its tooltip', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[2])
  await page.locator('#one').evaluate((chart) => Object.assign(chart.style, { transform: 'scale(0.5)', transformOrigin: '0 0' }))
  await page.evaluate(() =>
    document.body.insertAdjacentHTML('beforeend', '<div id="log" style="height: 40px; overflow: auto"><div style="height: 900px"></div></div>'),
  )
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.6, 0.5])
  await expect(tooltip).toBeVisible()
  await page.evaluate(async () => {
    document.querySelector('#log')!.scrollTop = 300
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeVisible()
})

test('a tooltip out of the window stays there when new rows put another point under the finger', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  const indexOf = () => page.locator('#one').evaluate((chart) => (chart as unknown as { getTooltipContext(): { index: number } }).getTooltipContext().index)
  const before = await indexOf()
  await page.evaluate(() => window.scrollTo(0, 900))
  await expect(tooltip).not.toBeInViewport()
  const rows = Array.from({ length: 9 }, (_, x) => ({ x, name: `n${x}`, value: 3_000_000 + x }))
  await page.locator('#one').evaluate((chart, data) => Object.assign(chart, { data }), rows)
  await expect.poll(indexOf).not.toBe(before)
  await expect(tooltip).not.toBeInViewport()
})

test('a cell of a chart drawn smaller keeps its tooltip while its box clips another part of the plot', async ({ page, scenario }) => {
  await scenario('empty')
  const data = ['p', 'q', 'r', 's'].map((y) => ({ x: 'a', y, value: 5 }))
  await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
  await page.evaluate(() => {
    const main = document.querySelector('main')!
    main.querySelector<HTMLElement>(':scope > :first-child')!.style.display = 'none'
    main.style.cssText = 'height: 260px; overflow: auto'
    main.insertAdjacentHTML('beforeend', '<div style="height: 2000px"></div>')
    Object.assign(document.querySelector<HTMLElement>('#one')!.style, { height: '440px', transform: 'scale(0.5)', transformOrigin: '0 0' })
  })
  await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.height).toBeGreaterThan(180)
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.6, 0.7])
  await expect(tooltip).toBeVisible()
  await page.evaluate(async () => {
    document.querySelector('main')!.scrollTop = 60
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeVisible()
})

test('a key that scrolls the page on leaves the tooltip of a cell with it', async ({ page, scenario }) => {
  await scenario('empty')
  const data = ['a', 'b'].map((x) => ({ x, y: 'p', value: 5 }))
  await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '4000px'))
  await page.locator('#one').evaluate((chart) => chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!.focus({ preventScroll: true }))
  await page.keyboard.press('ArrowRight')
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 900))
  await expect(tooltip).not.toBeInViewport()
  await page.keyboard.press('PageDown')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(1200)
  await expect(tooltip).not.toBeInViewport()
})

test('the tooltip of a level reached by keyboard is on it in a depth chart drawn smaller', async ({ page, scenario }) => {
  await scenario('empty')
  await page.evaluate(async () => {
    await import('/packages/components/chart/src/depth-chart.ts' as string)
    const side = (from: number, step: number) => Array.from({ length: 20 }, (_, index) => ({ price: from + step * index, size: 1 + index }))
    const chart = Object.assign(document.createElement('c2-depth-chart'), { id: 'one', bids: side(99, -0.1), asks: side(101, 0.1) })
    chart.style.cssText = 'display: flex; width: 340px; height: 260px; transform: scale(0.5); transform-origin: 0 0'
    const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
    document.querySelector('main')!.append(chart)
    await ready
    document.body.insertAdjacentHTML('beforeend', '<div id="log" style="height: 40px; overflow: auto"><div style="height: 900px"></div></div>')
  })
  await page.locator('#one').evaluate((chart) => chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!.focus({ preventScroll: true }))
  await page.keyboard.press('End')
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  const at = await page.locator('#one').evaluate((element) => {
    const chart = element as unknown as { getTooltipContext(): { px: number }; getPlotBounds(): DOMRect }
    return chart.getTooltipContext().px / chart.getPlotBounds().width
  })
  expect(at).toBeGreaterThan(0.5)
  expect(at).toBeLessThanOrEqual(1)
  await page.evaluate(async () => {
    document.querySelector('#log')!.scrollTop = 300
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeVisible()
})

/**
 * WebKit leaves a mouse where a finger tapped, and tells of it again as what is under it moves. A phone has none: from a tap to
 * the next one, nothing of a mouse is heard.
 */
const withoutMouse = (page: Page) =>
  page.evaluate(() => {
    let tapping = false
    const settle = (now: boolean) => () => {
      tapping = now
    }
    for (const type of ['touchstart', 'pointerdown']) window.addEventListener(type, settle(true), true)
    for (const type of ['scroll', 'resize']) window.addEventListener(type, settle(false), true)
    // That it left is told inside the chart only.
    const roots = [window, ...[...document.querySelectorAll('#one, #two')].map((chart) => chart.shadowRoot!)]
    for (const kind of ['move', 'over', 'out', 'enter', 'leave'])
      for (const type of [`pointer${kind}`, `mouse${kind}`])
        for (const root of roots)
          root.addEventListener(type, (event) => !tapping && (event as PointerEvent).pointerType !== 'touch' && event.stopImmediatePropagation(), true)
  })

/** The first chart, tall, in a box that scrolls. */
const inTallBox = async (page: Page) => {
  await page.evaluate(() => {
    const main = document.querySelector('main')!
    main.querySelector<HTMLElement>(':scope > :first-child')!.style.display = 'none'
    main.style.cssText = 'height: 300px; margin-top: 100px; overflow: auto'
    main.insertAdjacentHTML('beforeend', '<div style="height: 2000px"></div>')
    document.querySelector<HTMLElement>('#one')!.style.height = '500px'
  })
  await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.height).toBeGreaterThan(400)
}

test('another tap on a tile brings back the tooltip that a box hid', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, { tag: 'c2-treemap-chart', attributes: { 'label-field': 'name' }, data: named([5]), at: [0, 0] })
  await inTallBox(page)
  // A key that reaches no point, before.
  await page.locator('#one').evaluate((chart) => {
    const key = new KeyboardEvent('keydown', { key: 'Shift', bubbles: true, composed: true, cancelable: true })
    chart.shadowRoot!.querySelector('.plot')!.dispatchEvent(key)
  })
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.5, 0.15])
  await expect(tooltip).toBeVisible()
  await page.evaluate(() => (document.querySelector('main')!.scrollTop = 200))
  await expect(tooltip).toBeHidden()
  await tap(page, '#one', [0.5, 0.6])
  await expect(tooltip).toBeVisible()
})

test('a key of a control beside the plot leaves a tooltip that a box hid', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await inTallBox(page)
  await page.locator('#one').evaluate((chart) => {
    chart.insertAdjacentHTML('beforeend', '<button slot="actions">Menu</button>')
    chart.querySelector('button')!.addEventListener('keydown', (event) => event.preventDefault())
  })
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.5, 0.15])
  await expect(tooltip).toBeVisible()
  await withoutMouse(page)
  await page.evaluate(() => (document.querySelector('main')!.scrollTop = 250))
  await expect(tooltip).toBeHidden()
  await page.locator('#one button').evaluate((button: HTMLElement) => button.focus({ preventScroll: true }))
  await page.keyboard.press('ArrowDown')
  await page.evaluate(async () => {
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeHidden()
})

test('the tooltip of a cell below the window is beside it once the page scrolls there, after one for a cell in it', async ({ page, scenario }) => {
  await scenario('empty')
  const data = ['p', 'q'].map((y) => ({ x: 'a', y, value: 5 }))
  await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
  await page.evaluate(() => {
    document.querySelector('main')!.style.paddingBottom = '3000px'
    document.querySelector<HTMLElement>('#one')!.style.height = `${window.innerHeight * 2.4}px`
  })
  const tooltip = page.locator('#one').locator('.tooltip')
  const markOf = () =>
    page.locator('#one').evaluate((element) => {
      const chart = element as unknown as { getTooltipContext(): { mark: { y: number; height: number } }; getPlotBounds(): DOMRect }
      const { mark } = chart.getTooltipContext()
      return { top: chart.getPlotBounds().top + mark.y, height: mark.height }
    })
  await page.locator('#one').evaluate((chart) => chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!.focus({ preventScroll: true }))
  await page.keyboard.press('Home')
  await expect(tooltip).toBeVisible()
  const first = await markOf()
  await page.keyboard.press(first.top < 400 ? 'ArrowDown' : 'ArrowUp')
  await expect.poll(async () => (await markOf()).top).not.toBe(first.top)
  const far = await markOf()
  await page.evaluate((by) => window.scrollBy(0, by), Math.round(far.top - 300))
  await expect.poll(async () => Math.round((await markOf()).top)).toBe(300)
  await expect
    .poll(async () => {
      const bubble = (await tooltip.boundingBox())!
      return Math.round(300 - bubble.y - bubble.height)
    })
    .toBe(10)
})

test('the page does not widen for a tooltip that a box took past its edge', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.evaluate(() => {
    const main = document.querySelector('main')!
    main.querySelector<HTMLElement>(':scope > :first-child')!.style.display = 'none'
    main.style.cssText = 'width: 340px; overflow-x: auto; margin-bottom: 3000px; box-sizing: border-box'
    for (const chart of main.querySelectorAll<HTMLElement>('#one, #two')) chart.style.marginLeft = '500px'
    main.scrollLeft = 480
  })
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.5, 0.6])
  await expect(tooltip).toBeVisible()
  await page.evaluate(() => (document.querySelector('main')!.scrollLeft = 0))
  await expect(tooltip).toBeHidden()
  await page.evaluate(async () => {
    window.scrollTo(0, 50)
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(400)
})

test('a tap keeps its tooltip when the phone is turned and the chart gets narrower', async ({ page, scenario }) => {
  await page.setViewportSize({ width: 800, height: 600 })
  await scenario('empty')
  await mount(page, { tag: 'c2-treemap-chart', attributes: { 'label-field': 'name' }, data: named([5]), at: [0, 0] })
  await page.locator('#one').evaluate((chart) => (chart.style.width = '90vw'))
  await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.width).toBeGreaterThan(600)
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.9, 0.5])
  await expect(tooltip).toBeVisible()
  await page.setViewportSize({ width: 400, height: 800 })
  await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.width).toBeLessThan(400)
  await page.evaluate(async () => {
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeVisible()
})

for (const phone of [true, false])
  test(`a window a little shorter after a scroll ${phone ? 'leaves the tooltip of a phone in its place' : 'has the tooltip change sides'}`, async ({
    page,
    scenario,
  }) => {
    await page.addInitScript((phone) => {
      const { matchMedia } = window
      window.matchMedia = (query) => (query === '(pointer: coarse)' ? ({ matches: phone } as MediaQueryList) : matchMedia.call(window, query))
    }, phone)
    await scenario('empty')
    await mount(page, CHARTS[1])
    await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
    await page.locator('#one').evaluate((chart) => chart.setAttribute('tooltip-placement', 'bottom'))
    const tooltip = page.locator('#one').locator('.tooltip')
    await tap(page, '#one', CHARTS[1].at)
    await expect(tooltip).toBeVisible()
    const { y } = (await tooltip.boundingBox())!
    await page.setViewportSize({ width: 400, height: Math.round(y) + 120 })
    await page.evaluate(async () => {
      for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
    })
    await page.evaluate(() => window.scrollTo(0, 4))
    await expect.poll(async () => Math.round((await tooltip.boundingBox())!.y)).toBe(Math.round(y) - 4)
    await page.setViewportSize({ width: 400, height: Math.round(y) + 30 })
    if (!phone) return expect(tooltip).toBeInViewport({ ratio: 1 })
    await page.evaluate(async () => {
      for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
    })
    expect(Math.round((await tooltip.boundingBox())!.y)).toBe(Math.round(y) - 4)
  })

test('a key that goes to another node leaves the tooltip of the one that was tapped hidden', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, { tag: 'c2-sunburst-chart', attributes: { 'label-field': 'name' }, data: named([5, 5, 5]), at: [0, 0] })
  await inTallBox(page)
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', [0.5, 0.32])
  await expect(tooltip).toBeVisible()
  await withoutMouse(page)
  await page.evaluate(() => (document.querySelector('main')!.scrollTop = 300))
  await expect(tooltip).toBeHidden()
  await page.locator('#one').evaluate((chart) => chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!.focus({ preventScroll: true }))
  await page.keyboard.press('ArrowRight')
  await page.evaluate(async () => {
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeHidden()
})

test('a key brings back the tooltip that a box hid', async ({ page, scenario }) => {
  await scenario('empty')
  const data = ['p', 'q', 'r'].map((y) => ({ x: 'a', y, value: 5 }))
  await mount(page, { tag: 'c2-heatmap-chart', attributes: { 'x-field': 'x', 'y-field': 'y', 'value-field': 'value' }, data, at: [0, 0] })
  await inTallBox(page)
  await page.locator('#one').evaluate((chart) => chart.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]')!.focus({ preventScroll: true }))
  await page.keyboard.press('Home')
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  await page.evaluate(() => (document.querySelector('main')!.scrollTop = 700))
  await expect(tooltip).toBeHidden()
  // The same cell again.
  await page.keyboard.press('Home')
  await expect(tooltip).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(tooltip).toBeVisible()
  // Something else scrolls in the page.
  await page.evaluate(() =>
    document.body.insertAdjacentHTML('beforeend', '<div id="log" style="height: 40px; overflow: auto"><div style="height: 900px"></div></div>'),
  )
  await page.keyboard.press('ArrowDown')
  await page.evaluate(async () => {
    document.querySelector('#log')!.scrollTop = 300
    for (let frame = 0; frame < 5; frame += 1) await new Promise(requestAnimationFrame)
  })
  await expect(tooltip).toBeVisible()
})

test('a tooltip at the bottom of a phone without its toolbar is beside its point', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  const before = (await page.locator('#one').locator('.plot').boundingBox())!
  // The point is at the bottom of the window, and the page believes the toolbar is still there.
  await page.evaluate(
    (to) => {
      document.querySelector('main')!.style.paddingTop = '0'
      document.querySelector<HTMLElement>('#one')!.style.marginTop = `${window.innerHeight - 6 - to}px`
      const { innerHeight } = window
      Object.defineProperty(document.documentElement, 'clientHeight', { get: () => innerHeight - 56 })
    },
    before.y + before.height * 0.6,
  )
  const plot = (await page.locator('#one').locator('.plot').boundingBox())!
  const y = Math.round(plot.y + plot.height * 0.6)
  expect(y).toBeGreaterThan((await page.evaluate(() => window.innerHeight)) - 56)
  await page.touchscreen.tap(plot.x + plot.width / 2, y)
  const tooltip = page.locator('#one').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  const bubble = (await tooltip.boundingBox())!
  expect(Math.abs(y - 10 - bubble.y - bubble.height)).toBeLessThanOrEqual(1)
})

test('the tooltip is placed anew when it is turned off and on, after a scroll', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.evaluate(() => (document.querySelector('main')!.style.paddingBottom = '3000px'))
  const tooltip = page.locator('#one').locator('.tooltip')
  await tap(page, '#one', CHARTS[1].at)
  await expect(tooltip).toBeVisible()
  const set = (name: string, value: unknown) =>
    page.locator('#one').evaluate(
      async (chart, [name, value]) => {
        Object.assign(chart, { [name as string]: value })
        await (chart as unknown as { updateComplete: Promise<unknown> }).updateComplete
      },
      [name, value],
    )
  await set('tooltip', 'none')
  await expect(tooltip).toBeHidden()
  const plot = (await page.locator('#one').locator('.plot').boundingBox())!
  await page.evaluate((by) => window.scrollTo(0, by), Math.round(plot.y + plot.height * CHARTS[1].at[1] - 15))
  await set('tooltip', 'axis')
  await set('data', named([3, 5, 4]))
  await expect(tooltip).toBeInViewport({ ratio: 1 })
})

test('a tooltip out of the window does not widen the page when the phone is turned', async ({ page, scenario }) => {
  await page.setViewportSize({ width: 800, height: 400 })
  await scenario('empty')
  await mount(page, CHARTS[1])
  await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>('main > *').forEach((element) => (element.style.width = '100%'))
    document.querySelector('main')!.style.paddingBottom = '3000px'
  })
  await page.locator('#one').evaluate((chart) => chart.scrollIntoView({ block: 'center' }))
  await expect.poll(async () => (await page.locator('#one').locator('.plot').boundingBox())!.width).toBeGreaterThan(600)
  await tap(page, '#one', [0.94, 0.6])
  await expect(page.locator('#one').locator('.tooltip')).toBeVisible()
  await page.evaluate(() => window.scrollBy(0, 900))
  await page.setViewportSize({ width: 400, height: 800 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(400)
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
