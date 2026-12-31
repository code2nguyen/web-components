import type { Page } from '@playwright/test'
import { test, expect } from './fixture'

type Placement = 'top' | 'bottom' | 'start' | 'end'

/** A chart with room for its tooltip on every side, unless `at` puts it elsewhere. `linked` gives it a `c2-chart-tooltip`. */
async function mount(page: Page, placement: Placement, { linked = false, dir = 'ltr', left = 250, width = 300 } = {}) {
  await page.evaluate(
    async ({ placement, linked, dir, left, width }) => {
      await import('/packages/components/chart/src/line-chart.ts' as string)
      await import('/packages/components/chart/src/chart-tooltip.ts' as string)
      document.documentElement.dir = dir
      const chart = document.createElement('c2-line-chart')
      chart.id = 'placed'
      Object.assign(chart, { animation: 'none', legend: 'none', labelField: 'name', data: ['a', 'b', 'c'].map((name, value) => ({ name, value })) })
      chart.style.cssText = `display:flex;position:absolute;top:200px;left:${left}px;width:${width}px;height:200px`
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')?.replaceChildren(chart)
      if (linked) {
        const tooltip = document.createElement('c2-chart-tooltip')
        Object.assign(tooltip, { for: 'placed', placement })
        // The page gives a size to whatever it shows.
        tooltip.style.cssText = 'width:auto;height:auto'
        chart.after(tooltip)
      } else chart.setAttribute('tooltip-placement', placement)
      await ready
    },
    { placement, linked, dir, left, width },
  )
}

/** Where the tooltip is, seen from the pointer in the middle of the plot: how far its box goes to each side. */
async function around(page: Page, linked = false) {
  const plot = (await page.locator('#placed').locator('.plot').boundingBox())!
  const [x, y] = [Math.round(plot.x + plot.width / 2), Math.round(plot.y + plot.height / 2)]
  await page.mouse.move(0, 0)
  await page.mouse.move(x, y)
  const tooltip = linked ? page.locator('c2-chart-tooltip').locator('.bubble') : page.locator('#placed').locator('.tooltip')
  await expect(tooltip).toBeVisible()
  const read = async () => {
    const box = (await tooltip.boundingBox())!
    if (box.y + box.height < y) return 'above'
    if (box.y > y) return 'below'
    if (box.x + box.width < x) return 'left'
    return box.x > x ? 'right' : 'over the point'
  }
  return { read, tooltip }
}

test.use({ viewport: { width: 800, height: 600 } })

for (const linked of [false, true]) {
  const name = linked ? 'a linked tooltip' : 'the tooltip of the chart'
  for (const [placement, side] of [
    ['top', 'above'],
    ['bottom', 'below'],
    ['start', 'left'],
    ['end', 'right'],
  ] as const)
    test(`${name} asked to the ${placement} is ${side} the point`, async ({ page, scenario }) => {
      await scenario('empty')
      await mount(page, placement, { linked })
      const { read } = await around(page, linked)
      await expect.poll(read).toBe(side)
    })

  test(`${name} at the start is on the right of the point where text runs from there`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, 'start', { linked, dir: 'rtl' })
    const { read } = await around(page, linked)
    await expect.poll(read).toBe('right')
  })

  test(`${name} takes another side where the window has no room`, async ({ page, scenario }) => {
    await scenario('empty')
    await mount(page, 'start', { linked, left: 0, width: 160 })
    await expect.poll((await around(page, linked)).read).toBe('right')
    // Neither side of the point has room.
    await page.setViewportSize({ width: 170, height: 600 })
    await expect.poll((await around(page, linked)).read).toBe('above')
  })
}

test('the tooltip is above the point by default, and moves while it is open', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'top')
  await page.locator('#placed').evaluate((chart) => chart.removeAttribute('tooltip-placement'))
  const { read, tooltip } = await around(page)
  await expect.poll(read).toBe('above')
  await page.locator('#placed').evaluate((chart) => chart.setAttribute('tooltip-placement', 'bottom'))
  await expect.poll(read).toBe('below')
  await expect(tooltip).toBeVisible()
})

for (const linked of [false, true])
  test(`${linked ? 'a linked tooltip' : 'the tooltip'} of a heatmap stays off the cell it tells of, on every side`, async ({ page, scenario }) => {
    await scenario('empty')
    await page.evaluate(async (linked) => {
      await import('/packages/components/chart/src/heatmap-chart.ts' as string)
      await import('/packages/components/chart/src/chart-tooltip.ts' as string)
      const chart = document.createElement('c2-heatmap-chart')
      const data = ['a', 'b', 'c'].flatMap((x) => ['p', 'q', 'r'].map((y) => ({ x, y, value: 5 })))
      Object.assign(chart, { id: 'placed', animation: 'none', legend: 'none', xField: 'x', yField: 'y', valueField: 'value', data })
      chart.style.cssText = 'display:flex;position:absolute;top:150px;left:200px;width:400px;height:300px'
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')?.replaceChildren(chart)
      if (linked) chart.insertAdjacentHTML('afterend', '<c2-chart-tooltip for="placed" style="width: auto; height: auto"></c2-chart-tooltip>')
      await ready
    }, linked)
    const plot = (await page.locator('#placed').locator('.plot').boundingBox())!
    const tooltip = linked ? page.locator('c2-chart-tooltip').locator('.bubble') : page.locator('#placed').locator('.tooltip')
    await page.mouse.move(plot.x + plot.width / 2, plot.y + plot.height / 2)
    await expect(tooltip).toBeVisible()
    for (const side of ['top', 'bottom', 'start', 'end'] as const) {
      await page.evaluate(
        ([side, linked]) => document.querySelector(linked ? 'c2-chart-tooltip' : '#placed')!.setAttribute(linked ? 'placement' : 'tooltip-placement', side),
        [side, linked] as const,
      )
      const gap = async () => {
        const box = (await tooltip.boundingBox())!
        const { px, py, mark } = await page.locator('#placed').evaluate((chart) => {
          return (
            chart as unknown as { getTooltipContext(): { px: number; py: number; mark: { x: number; y: number; width: number; height: number } } }
          ).getTooltipContext()
        })
        expect([px, py]).toEqual([mark.x + mark.width / 2, mark.y])
        const [left, top] = [plot.x + mark.x, plot.y + mark.y]
        const gaps = { top: top - box.y - box.height, bottom: box.y - top - mark.height, start: left - box.x - box.width, end: box.x - left - mark.width }
        return Math.round(gaps[side])
      }
      await expect.poll(gap).toBe(10)
    }
  })

test('a linked tooltip takes the row of a map whatever the application keeps in it', async ({ page, scenario }) => {
  await scenario('empty')
  await mount(page, 'top', { linked: true })
  const bubble = page.locator('c2-chart-tooltip').locator('.bubble')
  for (const name of ['France', 'Spain']) {
    await page.locator('#placed').evaluate((chart, name) => {
      const row: Record<string, unknown> = { id: 10n, series: null }
      row.parent = row
      const detail = { index: 0, x: 0, formattedX: name, entries: [], px: 10, py: 10, row }
      chart.dispatchEvent(new CustomEvent('tooltip-change', { detail }))
    }, name)
    await expect(bubble).toContainText(name)
  }
})

for (const linked of [false, true])
  test(`${linked ? 'a linked tooltip' : 'the tooltip'} at a side clears the point as well as the pointer`, async ({ page, scenario }) => {
    await scenario('empty')
    for (const [placement, share] of [
      ['end', 0.44],
      ['start', 0.56],
    ] as const) {
      await mount(page, placement, { linked })
      const plot = (await page.locator('#placed').locator('.u-over').boundingBox())!
      await page.mouse.move(0, 0)
      await page.mouse.move(plot.x + plot.width * share, plot.y + plot.height / 2)
      const tooltip = linked ? page.locator('c2-chart-tooltip').locator('.bubble') : page.locator('#placed').locator('.tooltip')
      await expect(tooltip).toBeVisible()
      // The middle one of three rows, whichever side of it the pointer is on.
      const row = plot.x + plot.width / 2
      const gap = async () => {
        const box = (await tooltip.boundingBox())!
        return Math.round(placement === 'end' ? box.x - row : row - box.x - box.width)
      }
      await expect.poll(gap).toBeGreaterThanOrEqual(9)
      expect(await gap()).toBeLessThanOrEqual(11)
    }
  })

for (const [what, seriesIndex] of [
  ['the name of the set', 2],
  ['the number of the region', 1],
] as const)
  test(`the tooltip of an overlap chart stays off ${what} it tells of, on every side`, async ({ page, scenario }) => {
    await scenario('overlap')
    const chart = page.locator('c2-overlap-chart')
    await expect(chart).toHaveState('ready')
    await chart.evaluate((element) => (element.style.cssText = 'display:flex;position:absolute;top:120px;left:200px;width:400px;height:340px'))
    const tooltip = chart.locator('.tooltip')
    // The engine tells the set again once it has drawn at the new size.
    const read = () =>
      chart.evaluate((element, seriesIndex) => {
        window.chartScenario.hover({ index: 0, seriesIndex, px: 0, py: 0 })
        return (element as unknown as { getTooltipContext(): { mark?: { x: number; y: number; width: number; height: number } } }).getTooltipContext().mark
      }, seriesIndex)
    await expect.poll(async () => (await read())?.width ?? 0).toBeGreaterThan(20)
    await expect(tooltip).toBeVisible()
    for (const side of ['top', 'bottom', 'start', 'end'] as const) {
      await chart.evaluate((element, side) => element.setAttribute('tooltip-placement', side), side)
      const gap = async () => {
        const mark = (await read())!
        const plot = (await chart.locator('.plot').boundingBox())!
        const box = (await tooltip.boundingBox())!
        const [left, top] = [plot.x + mark.x, plot.y + mark.y]
        const gaps = { top: top - box.y - box.height, bottom: box.y - top - mark.height, start: left - box.x - box.width, end: box.x - left - mark.width }
        return Math.round(gaps[side])
      }
      await expect.poll(gap).toBe(10)
    }
  })
