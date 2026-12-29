import { expect, test } from './fixture'

interface Placed {
  actions: DOMRect
  plot: DOMRect
  buttons: DOMRect[]
  legend: DOMRect | null
  host: DOMRect
}

/** Draws a chart with one button in `actions` and returns where its parts are. */
const place = (
  page: import('@playwright/test').Page,
  tag: string,
  attributes: Record<string, string>,
  width = 480,
  buttons: number[] = [80],
  height: number | null = 280,
): Promise<Placed> =>
  page.evaluate(
    async ({ tag, attributes, width, buttons, height }) => {
      const chart = document.createElement(tag) as HTMLElement & { data: unknown; series: unknown }
      for (const [name, value] of Object.entries({ 'label-field': 'm', animation: 'none', ...attributes })) chart.setAttribute(name, value)
      for (const [name, size] of Object.entries({ width, height })) {
        // The height the chart gives itself, which the test page overrides.
        if (size === null) {
          chart.style.setProperty(name, tag === 'c2-bullet-chart' ? 'auto' : '32px', 'important')
          continue
        }
        chart.style.setProperty(`--c2-chart--${name}`, `${size}px`)
        chart.style.setProperty(name, `${size}px`, 'important')
      }
      for (const button of buttons) {
        const action = document.createElement('button')
        action.slot = 'actions'
        action.style.cssText = `width: ${button}px; height: 32px; padding: 0`
        chart.append(action)
      }
      chart.series = [
        { field: 'a', label: 'Desktop' },
        { field: 'b', label: 'Mobile' },
      ]
      chart.data = [
        { m: 'Jan', a: 186, b: 80 },
        { m: 'Feb', a: 305, b: 200 },
      ]
      document.querySelector('main')!.replaceChildren(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const box = (part: string) => chart.shadowRoot!.querySelector(`[part='${part}']:not(.plot-controls)`)?.getBoundingClientRect().toJSON() ?? null
      return {
        buttons: [...chart.querySelectorAll('button')].map((button) => button.getBoundingClientRect().toJSON()),
        actions: box('actions'),
        plot: box('plot'),
        legend: box('legend'),
        host: chart.getBoundingClientRect().toJSON(),
      }
    },
    { tag, attributes, width, buttons, height },
  )

for (const tag of ['c2-line-chart', 'c2-pie-chart']) {
  test(`${tag}: actions stand clear of the plot, beside the legend when it is above or below`, async ({ page, scenario }) => {
    await scenario('family')
    for (const legend of ['top', 'bottom', 'start', 'end', 'none']) {
      const { actions, plot, legend: entries, host } = await place(page, tag, { legend })
      expect(actions.width, legend).toBeGreaterThanOrEqual(80)
      expect(actions.bottom <= plot.top || actions.top >= plot.bottom, `${legend}: clear of the plot`).toBe(true)
      expect(actions.right, legend).toBeLessThanOrEqual(host.right)
      if (legend === 'top' || legend === 'bottom')
        expect(actions.top < entries!.bottom && actions.bottom > entries!.top, `${legend}: on the row of the legend`).toBe(true)
      else expect(actions.bottom, legend).toBeLessThanOrEqual(plot.top)
    }
  })
}

test('no actions take no room', async ({ page, scenario }) => {
  await scenario('family')
  for (const legend of ['top', 'bottom', 'end', 'none']) {
    const { actions, plot, legend: entries, host } = await place(page, 'c2-line-chart', { legend }, 480, [])
    const beside = legend === 'top' || legend === 'bottom' ? entries!.height : 0
    // The plot has all but the legend, the padding and the border of the chart.
    expect(host.height - plot.height - beside, legend).toBeLessThanOrEqual(26)
    // (On a row of its own an empty box is as wide as the chart, and has no height.)
    expect(actions.width * actions.height, legend).toBe(0)
  }
})

test('no actions leave the legend where the frame puts it, and none hidden with it', async ({ page, scenario }) => {
  await scenario('family')
  // A legend an app lays out as a child of the column, and one it takes out: no box of ours is left in either.
  await page.addStyleTag({ content: '.centred::part(legend) { align-self: center } .without::part(legend) { display: none }' })
  const centred = await place(page, 'c2-line-chart', { class: 'centred' }, 480, [])
  expect(centred.legend!.width).toBeLessThan(200)
  expect(Math.abs(centred.legend!.x + centred.legend!.width / 2 - (centred.host.x + centred.host.width / 2))).toBeLessThanOrEqual(1)
  const without = await place(page, 'c2-line-chart', { class: 'without' }, 480, [])
  expect(without.host.height - without.plot.height).toBeLessThanOrEqual(26)
})

test('a chart whose single series needs no legend has its actions above the plot', async ({ page, scenario }) => {
  await scenario('family')
  await page.evaluate(() =>
    Promise.all(['histogram', 'boxplot'].map((name) => import(/* @vite-ignore */ `/packages/components/chart/src/${name}-chart.ts` as string))),
  )
  for (const tag of ['c2-histogram-chart', 'c2-boxplot-chart']) {
    const several = await place(page, tag, {})
    expect(several.actions.top, `${tag}: two series`).toBeGreaterThanOrEqual(several.plot.bottom)
    const chart = page.locator(tag)
    await chart.evaluate((element) => ((element as HTMLElement & { series: unknown }).series = [{ field: 'a', label: 'Desktop' }]))
    await expect
      .poll(() =>
        chart.evaluate((element) => {
          const box = (part: string) => element.shadowRoot!.querySelector(`[part='${part}']`)!.getBoundingClientRect()
          return box('plot').top - box('actions').bottom
        }),
      )
      .toBeGreaterThanOrEqual(0)
    // A legend of the app's own brings the row back.
    await chart.evaluate((element) => element.append(Object.assign(document.createElement('span'), { slot: 'legend', textContent: 'All orders' })))
    await expect(chart.locator(".legend-row > [part='actions']")).toBeVisible()
  }
})

test('a legend kept on one scrolling line still scrolls beside actions', async ({ page, scenario }) => {
  await scenario('family')
  await page.addStyleTag({ content: '.one-line::part(legend) { flex-wrap: nowrap; overflow-x: auto }' })
  await place(page, 'c2-line-chart', { class: 'one-line' }, 320)
  const chart = page.locator('c2-line-chart')
  await chart.evaluate((element) => {
    const labels = ['Desktop computers', 'Mobile phones', 'Tablets', 'Televisions', 'Game consoles', 'Watches']
    ;(element as HTMLElement & { series: unknown }).series = labels.map((label) => ({ field: 'a', label }))
  })
  await expect(chart.locator('.legend-item')).toHaveCount(6)
  const { legend, host } = await chart.evaluate((element) => ({
    legend: element.shadowRoot!.querySelector("[part='legend']")!.getBoundingClientRect().right,
    host: element.getBoundingClientRect().right,
  }))
  expect(legend).toBeLessThanOrEqual(host)
})

test('a colour key that cannot shrink sends wide actions to the next line', async ({ page, scenario }) => {
  await scenario('family')
  await page.evaluate(() => import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string))
  await place(page, 'c2-map-chart', { 'region-field': 'm', 'value-field': 'a', thresholds: '[10,20,30,40,50,60]' }, 480, [260])
  const chart = page.locator('c2-map-chart')
  await chart.evaluate((element) => {
    ;(element as HTMLElement & { data: unknown }).data = ['FRA', 'USA', 'BRA', 'CHN', 'IND', 'AUS', 'CAN', 'ZAF'].map((m, i) => ({ m, a: i * 10 }))
  })
  await expect(chart.locator('.scale-step')).toHaveCount(7)
  const [key, button] = [(await chart.locator('.scale-step').last().boundingBox())!, (await chart.locator('button').first().boundingBox())!]
  expect(key.y + key.height <= button.y || key.x + key.width <= button.x).toBe(true)

  // Beside a key of several lines, a small button stays at the top of the row.
  await chart.evaluate((element) => {
    element.querySelector('button')!.style.width = '60px'
    element.append(Object.assign(document.createElement('span'), { slot: 'legend', textContent: 'Orders', style: 'display: block; height: 80px' }))
  })
  await expect
    .poll(async () => {
      const row = (await chart.locator('.legend-row').boundingBox())!
      const small = (await chart.locator('button').first().boundingBox())!
      return row.height > 80 && small.y - row.y <= 8
    })
    .toBe(true)
})

test('several actions stay together, and come and go with the slot', async ({ page, scenario }) => {
  await scenario('family')
  for (const legend of ['bottom', 'none']) {
    const { buttons } = await place(page, 'c2-line-chart', { legend }, 480, [60, 60])
    expect(buttons[1].x - buttons[0].x - buttons[0].width, legend).toBe(4)
    const chart = page.locator('c2-line-chart')
    await chart.evaluate((element) => element.replaceChildren())
    await expect(chart.locator("[part='actions']")).toBeHidden()
    await chart.evaluate((element) => {
      const button = document.createElement('button')
      button.slot = 'actions'
      button.textContent = 'Export'
      element.append(button)
    })
    await expect(chart.locator("[part='actions']")).toBeVisible()
  }
})

test('actions stay when the legend moves, and one added or removed with new data is seen', async ({ page, scenario }) => {
  await scenario('family')
  await place(page, 'c2-line-chart', { legend: 'bottom' })
  const chart = page.locator('c2-line-chart')
  const actions = chart.locator("[part='actions']")
  for (const legend of ['top', 'none', 'bottom', 'end', 'top', 'start', 'bottom', 'none']) {
    await chart.evaluate(async (element, value) => {
      const live = element as HTMLElement & { legend: string; updateComplete: Promise<boolean> }
      live.legend = value
      // The slots report after the update, and the presence they report may ask for another.
      await live.updateComplete
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    }, legend)
    await expect(actions, legend).toBeVisible()
  }
  const change = (present: boolean) =>
    chart.evaluate((element, add) => {
      const live = element as HTMLElement & { data: unknown[] }
      if (add) live.append(Object.assign(document.createElement('button'), { slot: 'actions', textContent: 'Export' }))
      else live.querySelector('button')!.remove()
      live.data = [...live.data, { m: 'Mar', a: 237, b: 120 }]
    }, present)
  await change(false)
  await expect(actions).toBeHidden()
  await change(true)
  await expect(actions).toBeVisible()
})

test('actions forwarded through the slot of a wrapper are seen when they come and go', async ({ page, scenario }) => {
  await scenario('family')
  await page.evaluate(() => {
    const wrapper = document.createElement('div')
    wrapper.id = 'wrapper'
    wrapper.attachShadow({
      mode: 'open',
    }).innerHTML = `<c2-line-chart label-field="m" data='[{"m":"Jan","a":1},{"m":"Feb","a":2}]'><slot name="chart-actions" slot="actions"></slot></c2-line-chart>`
    document.querySelector('main')!.replaceChildren(wrapper)
  })
  const actions = page.locator("#wrapper c2-line-chart [part='actions']")
  await expect(actions).toBeHidden()
  // Moved in the page, it is still empty.
  await page.evaluate(async () => {
    const wrapper = document.querySelector('#wrapper')!
    document.querySelector('main')!.prepend(document.createElement('p'))
    document.querySelector('main')!.append(wrapper)
    document.querySelector('p')!.before(wrapper)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  await expect(actions).toBeHidden()
  await page.evaluate(() =>
    document.querySelector('#wrapper')!.append(Object.assign(document.createElement('button'), { slot: 'chart-actions', textContent: 'Export' })),
  )
  await expect(actions).toBeVisible()
  await page.evaluate(() => document.querySelector('#wrapper')!.replaceChildren())
  await expect(actions).toBeHidden()
  // Text counts too, such as the fallback of the wrapper's slot.
  await page.evaluate(() => (document.querySelector('#wrapper')!.shadowRoot!.querySelector('slot')!.textContent = 'Updated hourly'))
  await expect(actions).toBeVisible()
})

test('the actions of a bullet chart stand above its rows, which keep their height', async ({ page, scenario }) => {
  await scenario('family')
  await page.evaluate(() => import(/* @vite-ignore */ '/packages/components/chart/src/bullet-chart.ts' as string))
  for (const legend of ['none', 'bottom']) {
    const attributes = { legend, 'value-field': 'a', 'target-field': 'b' }
    const alone = await place(page, 'c2-bullet-chart', attributes, 480, [], null)
    const { actions, plot } = await place(page, 'c2-bullet-chart', attributes, 480, [80], null)
    expect(actions.bottom, legend).toBeLessThanOrEqual(plot.top)
    expect(plot.height, legend).toBeCloseTo(alone.plot.height, 0)
  }
  // Set very low, it still draws.
  const low = await place(page, 'c2-bullet-chart', { 'value-field': 'a', 'target-field': 'b' }, 480, [80], 64)
  expect(low.plot.height).toBeGreaterThanOrEqual(24)
})

test('a sparkline keeps its line beside an action', async ({ page, scenario }) => {
  await scenario('family')
  const { actions, plot } = await place(page, 'c2-sparkline', {}, 200, [80], null)
  expect(plot.height).toBe(32)
  expect(plot.width).toBeGreaterThan(100)
  expect(actions.left).toBeGreaterThanOrEqual(plot.right)

  // At its own width of 120px, three small buttons would take all of it.
  const small = await place(page, 'c2-sparkline', {}, 120, [36, 36, 36], null)
  expect(small.plot.width).toBeGreaterThanOrEqual(64)
  expect(small.host.right).toBeGreaterThanOrEqual(small.actions.right)
  // Without actions, and with a legend wider than it, the width is the one that was set.
  for (const legend of ['none', 'bottom']) {
    const { host } = await place(page, 'c2-sparkline', { legend }, 40, [], 60)
    expect(host.width, legend).toBe(40)
  }
})

test('page CSS on the actions part still moves the zoom buttons of a map', async ({ page, scenario }) => {
  await scenario('family')
  await page.addStyleTag({ content: '.low::part(actions) { top: auto; bottom: 8px }' })
  await page.evaluate(() => import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string))
  const { plot } = await place(page, 'c2-map-chart', { class: 'low', roam: 'zoom', 'region-field': 'm', 'value-field': 'a' })
  const zoom = (await page.locator("c2-map-chart [part='zoom-controls']").boundingBox())!
  expect(zoom.y + zoom.height).toBeCloseTo(plot.y + plot.height - 8, 0)
})

test('actions too wide for the row of the legend go to the next line', async ({ page, scenario }) => {
  await scenario('family')
  const { actions, plot, legend, host } = await place(page, 'c2-line-chart', { legend: 'bottom' }, 280, [200])
  expect(legend!.width).toBeGreaterThan(150)
  expect(actions.top).toBeGreaterThanOrEqual(legend!.bottom - 1)
  expect(plot.bottom).toBeLessThanOrEqual(legend!.top)
  expect(actions.right).toBeLessThanOrEqual(host.right)
})

test('the x axis is as high as its labels', async ({ page, scenario }) => {
  await scenario('family')
  for (const [tag, attributes] of [
    ['c2-line-chart', {}],
    ['c2-area-chart', {}],
    ['c2-bar-chart', {}],
    ['c2-bar-chart', { orientation: 'horizontal' }],
  ] as const) {
    await place(page, tag, { legend: 'none', ...attributes }, 480, [])
    const below = await page.locator(tag).evaluate((chart) => {
      const plot = chart.shadowRoot!.querySelector('.plot')!.getBoundingClientRect()
      return plot.bottom - chart.shadowRoot!.querySelector('.u-over')!.getBoundingClientRect().bottom
    })
    // Ticks, gap and one line of 12px text: enough for the label, and no hole under it.
    expect(below, `${tag} ${JSON.stringify(attributes)}`).toBeGreaterThanOrEqual(30)
    expect(below, `${tag} ${JSON.stringify(attributes)}`).toBeLessThanOrEqual(40)
  }
})

test('bars have no hover points between them, which lines keep', async ({ page, scenario }) => {
  await scenario('family')
  for (const [tag, points] of [
    ['c2-bar-chart', 0],
    ['c2-line-chart', 2],
  ] as const) {
    await place(page, tag, {}, 480, [])
    const box = (await page.locator(tag).boundingBox())!
    await page.mouse.move(box.x + 200, box.y + 100)
    await expect(page.locator(`${tag} [part='tooltip']`)).toContainText('Desktop')
    await expect(page.locator(`${tag} .u-cursor-pt`)).toHaveCount(points)
  }
})
