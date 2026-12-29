import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect } from '../../../../tests/component-fixture'
import { test } from '../../../../tests/fixture'
// Pulls in the `window.heatmapScenario` declaration the scenario page installs.
import './heatmap-scenario-api'

async function open(page: Page, scenario = 'matrix', query = ''): Promise<void> {
  await page.goto(`/packages/components/chart/test/heatmap-scenarios.html?scenario=${scenario}${query}`)
  await expect(page.locator('main')).toHaveAttribute('data-ready', 'true')
}

/** Page errors, failed loads and console errors, collected for the whole test. */
function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
  })
  return errors
}

/** The members of the element the specs read; all of them are protected or internal on the class. */
interface HeatmapInternals {
  cells: { x: string; y: string; value: number | null; count: number; date?: string; group?: string }[]
}

for (const scenario of ['matrix', 'calendar', 'months', 'groups', 'hours']) {
  test(`draws the ${scenario} scenario without errors`, async ({ page }) => {
    const errors = watchErrors(page)
    await open(page, scenario, '&renderer=svg')
    const chart = page.locator('c2-heatmap-chart')
    await expect(chart).toHaveState('ready')
    const drawn = await chart.evaluate((element) => element.shadowRoot?.querySelectorAll('.plot svg path, .plot svg rect').length ?? 0)
    expect(drawn).toBeGreaterThan(3)
    expect(errors).toEqual([])
  })
}

/** Fills of the cells the engine drew, and how many of them are dimmed. Needs the SVG renderer. */
async function drawnCells(page: Page): Promise<{ fills: string[]; dimmed: number; texts: string[] }> {
  return page.locator('c2-heatmap-chart').evaluate((element) => {
    const svg = element.shadowRoot?.querySelector('.plot svg')
    // Cells and total bars are filled paths; the group rules are strokes.
    const paths = Array.from(svg?.querySelectorAll('path') ?? []).filter((path) => path.getAttribute('fill') !== 'none')
    return {
      fills: paths.map((path) => path.getAttribute('fill') ?? ''),
      dimmed: paths.filter((path) => path.getAttribute('fill-opacity') === '0.15').length,
      texts: Array.from(svg?.querySelectorAll('text') ?? []).map((text) => text.textContent ?? ''),
    }
  })
}

test('a currency matrix mirrors its axes, hides the diagonal and labels every cell', async ({ page }) => {
  await open(page, 'matrix', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const cells = await chart.evaluate((element) => (element as unknown as HeatmapInternals).cells)
  // Four currencies, sixteen pairs, the four x = x cells blanked.
  expect(cells).toHaveLength(12)
  expect(cells.some((cell) => cell.x === cell.y)).toBe(false)
  expect(cells.find((cell) => cell.y === 'EUR' && cell.x === 'JPY')?.value).toBe(1.27)
  const { texts } = await drawnCells(page)
  // Column heads in data order, the rows mirroring them, and every value written in its cell.
  expect(texts.slice(0, 4)).toEqual(['USD', 'EUR', 'JPY', 'GBP'])
  expect(texts).toContain('1.27%')
  expect(texts).toContain('-1.27%')
})

test('hovering a cell shows its tooltip, marks its value on the key and fires cell-hover', async ({ page }) => {
  await open(page)
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const index = await chart.evaluate((element) => (element as unknown as HeatmapInternals).cells.findIndex((cell) => cell.y === 'EUR' && cell.x === 'JPY'))
  // The model's cells include none on the diagonal, so the index of EUR/JPY is the same in the engine's data.
  await page.evaluate((cell) => window.heatmapScenario.hover({ index: cell, seriesIndex: 1, px: 10, py: 10 }), index)
  const tooltip = chart.locator('.tooltip')
  await expect(tooltip).toContainText('EUR · JPY')
  await expect(tooltip).toContainText('1.27%')
  await expect(chart.locator('.scale-key__marker')).toBeVisible()
  await expect(chart.locator('.scale-key__hover')).toContainText('1.27%')
  const hover = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'cell-hover').map((event) => event.detail))
  expect(hover).toEqual([expect.objectContaining({ x: 'JPY', y: 'EUR', value: 1.27, count: 1, rows: [{ base: 'EUR', quote: 'JPY', change: 1.27 }] })])

  await page.evaluate(() => window.heatmapScenario.hover(null))
  await expect(chart.locator('.scale-key__marker')).toBeHidden()
  await expect(chart.locator('.scale-key__readout')).toBeVisible()
  // Cells are not series points: no point event names one.
  const points = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type.startsWith('point-') && event.detail).length)
  expect(points).toBe(0)
})

test('clicking a cell fires cell-click with the rows behind it', async ({ page }) => {
  await open(page, 'calendar')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  // The engine's cells are every weekday of the range in date order: Thursday 1, Friday 2, then Monday 5 January.
  await page.evaluate(() => window.heatmapScenario.click({ index: 2, seriesIndex: 1 }))
  const clicks = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'cell-click').map((event) => event.detail))
  expect(clicks).toEqual([
    expect.objectContaining({
      date: '2026-01-05',
      value: -70000,
      count: 2,
      rows: [
        { tradeDate: '2026-01-05', pnl: -30000 },
        { tradeDate: '2026-01-05', pnl: -40000 },
      ],
    }),
  ])
})

test('a trading calendar drops weekends, draws days without rows empty and aggregates fills', async ({ page }) => {
  await open(page, 'calendar', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const cells = await chart.evaluate((element) => (element as unknown as HeatmapInternals).cells)
  // Only the days with rows are reported; Monday 5 January sums its two fills.
  expect(cells.map((cell) => cell.date)).toEqual(['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09'])
  expect(cells[1]).toMatchObject({ value: -70000, count: 2, x: '2026-01-05', y: 'mon' })
  const { fills, texts } = await drawnCells(page)
  // The 22 weekdays of January 2026, the 16 without rows in the empty colour.
  expect(fills).toHaveLength(22)
  expect(fills.filter((fill) => fill === 'rgb(244, 244, 245)')).toHaveLength(16)
  expect(texts).toEqual(['Jan', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'])

  await page.evaluate(() => window.heatmapScenario.hover({ index: 0, seriesIndex: 1, px: 0, py: 0 }))
  // 1 January, a Thursday and a holiday: in the range, without rows.
  await expect(chart.locator('.tooltip')).toContainText('Thursday')
  await expect(chart.locator('.tooltip')).toContainText('No data')
})

test('a stepped key counts the days per class and keeps a class on click', async ({ page }) => {
  await open(page, 'calendar', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await expect(chart.locator('.scale-key__readout')).toHaveText('6 days · -120,000 to 150,000 · total 36,000')
  const bands = chart.locator('button.scale-key__band')
  await expect(bands).toHaveCount(7)
  await expect(chart.locator('.scale-key__tick')).toHaveText(['-100K', '-50K', '-10K', '10K', '50K', '100K'])
  await expect(chart.locator('.scale-key__poles')).toHaveText(/loss.*gain/)

  // Hovering previews the class: the other days are dimmed and the readout counts the class.
  await bands.first().hover()
  await expect(chart.locator('.scale-key__readout')).toHaveText('below -100K · 1 of 6 days · total -120,000')
  await expect.poll(async () => (await drawnCells(page)).dimmed).toBe(21)

  await bands.first().click()
  await expect(bands.first()).toHaveAttribute('aria-pressed', 'true')
  const filter = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'scale-filter-change').map((event) => event.detail))
  expect(filter).toEqual([{ range: [null, -100000], count: 1, sum: -120000 }])

  // Shift-click extends the kept range to the next class.
  await bands.nth(1).click({ modifiers: ['Shift'] })
  await expect(chart).toHaveJSProperty('scaleFilter', [null, -50000])

  await page.mouse.move(0, 0)
  await chart.getByRole('button', { name: 'Clear filter' }).click()
  await expect(chart).toHaveJSProperty('scaleFilter', null)
  await expect.poll(async () => (await drawnCells(page)).dimmed).toBe(0)
})

test('a continuous key keeps the band clicked, or the range dragged across', async ({ page }) => {
  await open(page, 'matrix', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await expect(chart.locator('.scale-key__readout')).toHaveText('12 cells · -1.27% to 1.27% · total 0%')
  await expect(chart.locator('.scale-key__tick')).toHaveText(['-1.5%', '-1%', '-0.5%', '0%', '0.5%', '1%', '1.5%'])
  const track = chart.locator('.scale-key__track')
  const box = await track.boundingBox()
  if (!box) throw new Error('The key has no box')

  // The last of twenty bands, open at the top: [1.35, ∞).
  await page.mouse.click(box.x + box.width - 2, box.y + box.height - 4)
  await expect(chart).toHaveJSProperty('scaleFilter', [1.35, null])
  // No pair moved that much.
  await expect(chart.locator('.scale-key__readout')).toContainText('0 of 12 cells')

  // A drag over the right half keeps everything from 0 up.
  await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height - 4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 2, box.y + box.height - 4, { steps: 4 })
  await page.mouse.up()
  await expect(chart).toHaveJSProperty('scaleFilter', [0, null])
  await expect(chart.locator('.scale-key__brush')).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(chart.locator('.scale-key__readout')).toContainText('6 of 12 cells')
  await expect.poll(async () => (await drawnCells(page)).dimmed).toBe(6)

  // Escape on the focused key clears the filter.
  await track.focus()
  await page.keyboard.press('Escape')
  await expect(chart).toHaveJSProperty('scaleFilter', null)
})

test('the key is reachable from the keyboard', async ({ page }) => {
  await open(page, 'matrix')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const track = chart.locator('.scale-key__track')
  await track.focus()
  await page.keyboard.press('End')
  await expect(chart.locator('.scale-key__readout')).toContainText('1.35% and above')
  await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.press('Enter')
  await expect(chart).toHaveJSProperty('scaleFilter', [1.2, null])
})

test('a filter set by the application dims the cells without firing an event', async ({ page }) => {
  await open(page, 'matrix', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await chart.evaluate((element) => element.setAttribute('scale-filter', '[null, 0]'))
  await expect.poll(async () => (await drawnCells(page)).dimmed).toBe(6)
  await expect(chart.locator('.scale-key__readout')).toContainText('below 0% · 6 of 12 cells')
  const events = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'scale-filter-change').length)
  expect(events).toBe(0)
})

test('legend-interaction="none" and legend-detail="simple" keep a plain key', async ({ page }) => {
  await open(page, 'calendar')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await chart.evaluate((element) => {
    element.setAttribute('legend-interaction', 'none')
    element.setAttribute('legend-detail', 'simple')
  })
  await expect(chart.locator('.scale-key--simple')).toBeVisible()
  await expect(chart.locator('button.scale-key__band')).toHaveCount(0)
  await expect(chart.locator('.scale-key__band')).toHaveCount(7)
  await expect(chart.locator('.scale-key__histogram')).toHaveCount(0)
  await expect(chart.locator('.scale-key__readout')).toHaveCount(0)
  // The ticks, the ends and the empty-day swatch stay.
  await expect(chart.locator('.scale-key__tick')).toHaveCount(6)
  await expect(chart.locator('.scale-key__poles')).toBeVisible()
  await expect(chart.locator('.scale-key__no-data')).toBeVisible()
})

test('rows are banded by group and tenors sorted by maturity', async ({ page }) => {
  await open(page, 'groups', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const cells = await chart.evaluate((element) => (element as unknown as HeatmapInternals).cells)
  expect([...new Set(cells.map((cell) => cell.y))]).toEqual(['EURUSD', 'GBPUSD', 'USDBRL'])
  expect([...new Set(cells.map((cell) => cell.x))]).toEqual(['ON', '1M', '1Y'])
  expect(cells.find((cell) => cell.y === 'USDBRL')?.group).toBe('EM')
  const { texts, fills } = await drawnCells(page)
  expect(texts).toEqual(expect.arrayContaining(['G10', 'EM', 'ON', '1M', '1Y', '7.6%', '16%']))
  // Nine positions, GBPUSD ON without a quote.
  expect(fills).toHaveLength(9)
})

test('one timestamp binned twice counts fills per hour and weekday, with total bars', async ({ page }) => {
  await open(page, 'hours', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const cells = await chart.evaluate((element) => (element as unknown as HeatmapInternals).cells)
  expect(cells.map((cell) => `${cell.y} ${cell.x} ${cell.value}`)).toEqual(['mon 08 2', 'tue 14 1'])
  // Two hours, two weekdays: four cells, plus one total bar per column and per row.
  const { fills } = await drawnCells(page)
  expect(fills).toHaveLength(8)
  await page.evaluate(() => window.heatmapScenario.hover({ index: 0, seriesIndex: 2, px: 0, py: 0 }))
  await expect(chart.locator('.tooltip')).toContainText('Total for 08')
  await expect(chart.locator('.tooltip')).toContainText('2')
  // The simple key has no histogram.
  await expect(chart.locator('.scale-key__histogram')).toHaveCount(0)
})

test('month grids carry day numbers', async ({ page }) => {
  await open(page, 'months', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const { texts, fills } = await drawnCells(page)
  expect(texts).toEqual(expect.arrayContaining(['Jan 2026', 'Feb 2026', '31', '28']))
  expect(fills).toHaveLength(31 + 28)
})

test('the plot is one tab stop whose arrow keys move from cell to cell', async ({ page }) => {
  await open(page, 'groups')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const plot = chart.locator('.plot')
  await expect(plot).toHaveAttribute('aria-roledescription', 'heatmap')
  await expect(plot).toHaveAttribute('aria-label', 'ATM vol')
  await plot.focus()
  const last = () => page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'cell-hover').at(-1)?.detail)
  await page.keyboard.press('ArrowRight')
  await expect.poll(last).toMatchObject({ y: 'EURUSD', x: 'ON' })
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  await expect.poll(last).toMatchObject({ y: 'GBPUSD', x: '1M' })
  await expect(chart.locator('[aria-live]').last()).toHaveText('GBPUSD · 1M · G10: 7.9%')
  // The empty cell is still a stop: GBPUSD has no overnight quote.
  await page.keyboard.press('Home')
  await expect.poll(last).toMatchObject({ y: 'GBPUSD', x: 'ON', value: null })
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  const clicks = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'cell-click').map((event) => event.detail))
  expect(clicks).toEqual([expect.objectContaining({ y: 'GBPUSD', x: '1Y', value: 8.3 })])
  await page.keyboard.press('Escape')
  await expect.poll(last).toBeNull()
})

test('a grid without its fields shows why it cannot draw', async ({ page }) => {
  await open(page, 'invalid')
  await expect(page.locator('c2-heatmap-chart').locator('.state')).toHaveText('A heatmap grid needs x-field and y-field.')
})

test('has no detectable accessibility violations, and lists its cells for a screen reader', async ({ page }) => {
  await open(page, 'calendar')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const results = await new AxeBuilder({ page }).include('c2-heatmap-chart').analyze()
  expect(results.violations).toEqual([])
  await expect(chart.locator('table.data-table tbody tr')).toHaveCount(6)
  await expect(chart.locator('table.data-table tbody tr').first()).toContainText('2026-01-02')
})

test('layout helpers: tenors, ranges and ticks', async ({ page }) => {
  await open(page)
  const result = await page.evaluate(() => {
    const { tenorDays, parseRange, isoDate, niceTicks, orderCategories } = window.heatmapScenario.layout
    const tenors = ['10Y', 'ON', '1Y6M', '3M', 'TN', '1W', 'swap'].map((key) => ({ key, label: key }))
    return {
      days: ['ON', 'TN', '1W', '3M', '1Y6M'].map((tenor) => Math.round(tenorDays(tenor) ?? -1)),
      sorted: orderCategories(tenors, 'tenor', new Map()).map((item) => item.key),
      listed: orderCategories(tenors.slice(0, 2), ['2Y', '10Y'], new Map()).map((item) => item.key),
      year: parseRange('2026')?.map(isoDate),
      span: parseRange('2026-08/2026-10')?.map(isoDate),
      bad: parseRange('2026-10/2026-08') ?? null,
      ticks: niceTicks(4, 22),
    }
  })
  expect(result.days).toEqual([1, 2, 7, 91, 548])
  // A key that is not a tenor keeps its place after the tenors.
  expect(result.sorted).toEqual(['ON', 'TN', '1W', '3M', '1Y6M', '10Y', 'swap'])
  // Listed keys first, a listed key without rows included, the rest after.
  expect(result.listed).toEqual(['2Y', '10Y', 'ON'])
  expect(result.year).toEqual(['2026-01-01', '2026-12-31'])
  expect(result.span).toEqual(['2026-08-01', '2026-10-31'])
  expect(result.bad).toBeNull()
  expect(result.ticks).toEqual([5, 10, 15, 20])
})

test('updateData() reshapes the axes and the key, as assigning data does', async ({ page }) => {
  await open(page, 'groups')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await chart.evaluate((element) => {
    ;(element as unknown as { updateData(rows: unknown[]): void }).updateData([
      { pair: 'USDJPY', region: 'G10', tenor: '3M', vol: 9.8 },
      { pair: 'USDJPY', region: 'G10', tenor: '1W', vol: 10.4 },
    ])
  })
  await expect
    .poll(() => chart.evaluate((element) => (element as unknown as HeatmapInternals).cells.map((cell) => `${cell.y} ${cell.x}`)))
    .toEqual(['USDJPY 1W', 'USDJPY 3M'])
  await expect(chart.locator('.scale-key__readout')).toContainText('2 cells')
})

test('a key beside the plot stands upright, its low end at the bottom', async ({ page }) => {
  await open(page, 'matrix')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await chart.evaluate((element) => element.setAttribute('legend', 'end'))
  const key = chart.locator('.scale-key--vertical')
  await expect(key).toBeVisible()
  const track = chart.locator('.scale-key__track')
  const box = await track.boundingBox()
  if (!box) throw new Error('The key has no box')
  // Taller than wide, and to the right of the plot.
  expect(box.height).toBeGreaterThan(box.width * 3)
  const plot = await chart.locator('.plot').boundingBox()
  expect(box.x).toBeGreaterThan((plot?.x ?? 0) + (plot?.width ?? 0) - 1)
  // The ends are named above and below the bar, the high one on top.
  await expect(chart.locator('.scale-key__pole')).toHaveText(['↑ base stronger', '↓ base weaker'])

  // The bottom band is the lowest values, open below: [−∞, −1.35).
  await page.mouse.click(box.x + box.width - 4, box.y + box.height - 2)
  await expect(chart).toHaveJSProperty('scaleFilter', [null, -1.35])
  // Up moves towards the high end.
  await track.focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowUp')
  await expect(chart.locator('.scale-key__readout')).toContainText('-1.35% to -1.2%')

  // Hovering a cell marks its value from the bottom of the bar.
  await page.evaluate(() => window.heatmapScenario.hover({ index: 0, seriesIndex: 1, px: 0, py: 0 }))
  const marker = await chart.locator('.scale-key__marker').evaluate((element) => (element as HTMLElement).style.insetBlockEnd)
  expect(marker).toMatch(/%$/)

  // Back on top, the key lies flat again.
  await chart.evaluate((element) => element.setAttribute('legend', 'top'))
  await expect(chart.locator('.scale-key--vertical')).toHaveCount(0)
  const flat = await chart.locator('.scale-key__track').boundingBox()
  expect(flat && flat.width > flat.height).toBe(true)
})

test('each line of the key can be hidden through its display variable', async ({ page }) => {
  await open(page, 'calendar')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await expect(chart.locator('.scale-key__readout')).toHaveText('6 days · -120,000 to 150,000 · total 36,000')
  await chart.evaluate((element) => {
    element.style.setProperty('--c2-chart__scale-key-total--display', 'none')
    element.style.setProperty('--c2-chart__scale-key-hint--display', 'none')
    element.style.setProperty('--c2-chart__scale-key-poles--display', 'none')
  })
  await expect(chart.locator('.scale-key__readout-total')).toBeHidden()
  // The separator before the total goes with it.
  await expect(chart.locator('.scale-key__readout')).toHaveJSProperty('innerText', '6 days · -120,000 to 150,000')
  await expect(chart.locator('.scale-key__hint')).toBeHidden()
  await expect(chart.locator('.scale-key__poles')).toBeHidden()
  await chart.evaluate((element) => {
    element.style.setProperty('--c2-chart__scale-key-title--display', 'none')
    element.style.setProperty('--c2-chart__scale-key-readout--display', 'none')
  })
  await expect(chart.locator('.scale-key__title')).toBeHidden()
  await expect(chart.locator('.scale-key__status')).toBeHidden()
  // The bar itself stays.
  await expect(chart.locator('button.scale-key__band').first()).toBeVisible()
})

test('--c2-chart__axis-label--display: none leaves the cells alone, filling the plot', async ({ page }) => {
  await open(page, 'groups', '&renderer=svg')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await chart.evaluate((element) => {
    element.style.setProperty('--c2-chart__axis-label--display', 'none')
    element.setAttribute('legend', 'none')
    element.setAttribute('cell-labels', 'none')
  })
  await expect.poll(async () => (await drawnCells(page)).texts).toEqual([])
  await expect(chart.locator('.scale-key')).toHaveCount(0)
  // With no label gutter, the first column starts at the plot's edge.
  const left = await chart.evaluate((element) => {
    const path = element.shadowRoot?.querySelector('.plot svg path[fill]:not([fill="none"])')
    return path?.getBoundingClientRect().left ?? -1
  })
  const plot = await chart.locator('.plot').boundingBox()
  expect(Math.abs(left - (plot?.x ?? 0))).toBeLessThan(2)
})

test('a time without an offset is read as written, in either time zone', async ({ page }) => {
  await open(page)
  const result = await page.evaluate(() => {
    const { parseInstant } = window.heatmapScenario.layout
    return {
      utc: parseInstant('2026-07-01T01:00', 'utc'),
      local: parseInstant('2026-07-01 23:30:00', 'local'),
      offset: parseInstant('2026-07-01T01:00:00Z', 'utc'),
    }
  })
  expect(result.utc).toMatchObject({ year: 2026, month: 7, day: 1, hour: 1 })
  expect(result.local).toMatchObject({ day: 1, hour: 23 })
  expect(result.offset).toMatchObject({ day: 1, hour: 1 })
})

test('a listed row without data keeps its place when rows are grouped', async ({ page }) => {
  await open(page)
  const keys = await page.evaluate(() => {
    const { buildHeatmapModel } = window.heatmapScenario.layout
    const model = buildHeatmapModel(
      [
        { pair: 'EURUSD', region: 'G10', tenor: '1M', vol: 7 },
        { pair: 'USDBRL', region: 'EM', tenor: '1M', vol: 14 },
      ],
      {
        layout: 'grid',
        xField: 'tenor',
        yField: 'pair',
        valueField: 'vol',
        dateField: '',
        groupField: 'region',
        yOrder: ['EURUSD', 'USDBRL', 'USDNEW'],
        aggregate: 'sum',
        diagonal: 'show',
        weekdays: 'all',
        weekStart: 'monday',
        timeZone: 'utc',
      },
    )
    return { rows: model.ys.map((item) => item.key), bands: model.groups.map((group) => [group.key, group.from, group.to]) }
  })
  expect(keys.rows).toEqual(['EURUSD', 'USDBRL', 'USDNEW'])
  expect(keys.bands).toEqual([
    ['G10', 0, 0],
    ['EM', 1, 1],
    ['', 2, 2],
  ])
})

test('changing the span clears the keyboard focus, which would name another day', async ({ page }) => {
  await open(page, 'calendar')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await chart.locator('.plot').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await chart.evaluate((element) => element.setAttribute('range', '2026-01-05/2026-01-31'))
  await page.keyboard.press('Enter')
  // Nothing is focused any more, so Enter clicks nothing.
  const clicks = await page.evaluate(() => window.heatmapScenario.events.filter((event) => event.type === 'cell-click').length)
  expect(clicks).toBe(0)
})

test('a linked c2-chart-legend leaves the colour key in the chart', async ({ page }) => {
  await open(page)
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  await expect(chart.locator('[part~="scale-key"]')).toBeVisible()
  // The module path goes in as an argument: the page's Vite server resolves it, not the spec's type-check.
  await page.evaluate(async (module) => {
    await import(/* @vite-ignore */ module)
    const chart = document.querySelector('c2-heatmap-chart')!
    chart.id ||= 'linked-heatmap'
    const legend = document.createElement('c2-chart-legend')
    legend.setAttribute('for', chart.id)
    chart.after(legend)
  }, '/packages/components/chart/src/chart-legend.ts')
  await expect.poll(() => chart.evaluate((element) => (element as unknown as { hasLinkedLegend: boolean }).hasLinkedLegend)).toBe(true)
  // The linked legend lists series, and a heatmap has none: the key is the chart's own to draw.
  await expect(chart.locator('[part~="scale-key"]')).toBeVisible()
  // The series entries moved out: the chart keeps no legend slot of its own beside the linked one.
  await expect(chart.locator('.legend > slot[name="legend"]')).toHaveCount(0)
})

test('the orders read a JSON list of keys or a keyword assigned to the property', async ({ page }) => {
  await open(page, 'groups')
  const chart = page.locator('c2-heatmap-chart')
  await expect(chart).toHaveState('ready')
  const keys = (axis: 'x' | 'y') =>
    chart.evaluate((element, name) => [...new Set((element as unknown as HeatmapInternals).cells.map((cell) => cell[name]))], axis)
  await chart.evaluate((element) => Object.assign(element, { xOrder: '["1Y","ON","1M"]', groupOrder: '["EM","G10"]', yOrder: '["GBPUSD","EURUSD"]' }))
  await expect.poll(() => keys('x')).toEqual(['1Y', 'ON', '1M'])
  await expect.poll(() => keys('y')).toEqual(['USDBRL', 'GBPUSD', 'EURUSD'])
  await chart.evaluate((element) => Object.assign(element, { xOrder: 'tenor' }))
  await expect.poll(() => keys('x')).toEqual(['ON', '1M', '1Y'])
})

test('the table for screen readers takes no room under the chart, however many cells it lists', async ({ page }) => {
  await page.goto('/packages/components/chart/test/heatmap-scenarios.html')
  await page.waitForFunction(() => customElements.get('c2-heatmap-chart'))
  for (const tag of ['c2-heatmap-chart', 'c2-map-chart']) {
    const past = await page.evaluate(async (name) => {
      if (name === 'c2-map-chart') await import(/* @vite-ignore */ '/packages/components/chart/src/map-chart.ts' as string)
      const chart = document.createElement(name) as HTMLElement & { data: unknown }
      const map = name === 'c2-map-chart'
      for (const [key, value] of Object.entries(map ? { map: 'us-states', 'region-field': 'k' } : { 'x-field': 'x', 'y-field': 'y' }))
        chart.setAttribute(key, value)
      chart.setAttribute('value-field', 'v')
      const states =
        'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'
      chart.data = map
        ? states.split(' ').map((k, v) => ({ k, v }))
        : Array.from({ length: 24 * 7 }, (_, i) => ({ x: `${i % 24}`, y: `${Math.floor(i / 24)}`, v: i }))
      document.body.replaceChildren(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      while (!chart.shadowRoot!.querySelector('table tbody tr')) await new Promise((resolve) => requestAnimationFrame(resolve))
      return document.documentElement.scrollHeight - Math.max(innerHeight, chart.getBoundingClientRect().bottom + scrollY)
    }, tag)
    expect(past, tag).toBeLessThanOrEqual(24)
  }
})

test('the value of a cell is written in the colour that reads best on it, in light and in dark', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/packages/components/chart/test/heatmap-scenarios.html')
    await page.waitForFunction(() => customElements.get('c2-heatmap-chart'))
    const worst = await page.evaluate(async (dark) => {
      const chart = document.createElement('c2-heatmap-chart') as HTMLElement & { data: unknown }
      for (const [key, value] of Object.entries({
        'x-field': 'x',
        'y-field': 'y',
        'value-field': 'v',
        renderer: 'svg',
        'cell-labels': 'always',
        animation: 'none',
      }))
        chart.setAttribute(key, value)
      chart.style.cssText = 'display: flex; width: 900px; --c2-chart--height: 400px'
      if (dark) {
        // The ramp of the dark theme, with the light text as the first colour.
        const theme = {
          'scale-start--color': '#172333',
          'scale-end--color': '#8bbdff',
          'cell-label--color': '#ffffff',
          'cell-label__inverse--color': '#000000',
        }
        for (const [name, value] of Object.entries(theme)) chart.style.setProperty(`--c2-chart__${name}`, value)
      }
      chart.data = Array.from({ length: 100 }, (_, i) => ({ x: `${i % 10}`, y: `${Math.floor(i / 10)}`, v: i }))
      document.body.replaceChildren(chart)
      await new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      const values = () => [...chart.shadowRoot!.querySelectorAll('.plot svg text')].filter((text) => /^\d+$/.test(text.textContent!))
      // The 100 cells, and the names of 10 columns and 10 rows.
      while (values().length < 120) await new Promise((resolve) => requestAnimationFrame(resolve))
      const luminance = (color: string) => {
        const probe = Object.assign(document.createElement('i'), { style: `color: ${color}` })
        document.body.append(probe)
        const canvas = document.createElement('canvas').getContext('2d')!
        canvas.fillStyle = getComputedStyle(probe).color
        canvas.fillRect(0, 0, 1, 1)
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((channel) => {
          const value = channel / 255
          return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
        })
        probe.remove()
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
      const svg = chart.shadowRoot!.querySelector('.plot svg')!
      const inks = dark ? ['#ffffff', '#000000'] : ['#000000', '#ffffff']
      const cells = [...svg.querySelectorAll('path')].filter((path) => path.getBoundingClientRect().width > 40)
      let lost = 0
      let least = Infinity
      let compared = 0
      for (const text of values()) {
        const box = text.getBoundingClientRect()
        const cell = cells.find((path) => {
          const rect = path.getBoundingClientRect()
          return rect.left < box.left && rect.right > box.right && rect.top < box.top && rect.bottom > box.bottom && rect.width < 120
        })
        if (!cell) continue
        compared++
        const fill = luminance(cell.getAttribute('fill')!)
        const seen = contrast(fill, luminance(text.getAttribute('fill')!))
        least = Math.min(least, seen)
        lost = Math.max(lost, Math.max(...inks.map((ink) => contrast(fill, luminance(ink)))) - seen)
      }
      return { compared, lost, least }
    }, scheme === 'dark')
    expect(worst.compared, scheme).toBeGreaterThan(80)
    expect(worst.lost, scheme).toBeLessThan(0.01)
    // Black or white reaches 4.5:1 on any solid colour.
    expect(worst.least, scheme).toBeGreaterThanOrEqual(4.5)
  }
})

test('a colour whose contrast cannot be known leaves dark text on a light cell and light text on a dark one', async ({ page }) => {
  await page.goto('/packages/components/chart/test/heatmap-scenarios.html')
  await page.waitForFunction(() => customElements.get('c2-heatmap-chart'))
  const dark = /#000|rgb\(0, ?0, ?0\)|oklch\(0\.2/
  const light = /#fff|rgb\(255, ?255, ?255\)/
  // The cell of 5, the cell of 15, the style, and the colours of their texts (none for a text that is see-through).
  const cases: [string, string, string, RegExp, RegExp | undefined][] = [
    ['var(--pale)', '#123456', '', dark, light],
    ['#eef4ff', '#123456', '--c2-chart__cell-label__inverse--color: transparent', dark, undefined],
    ['#eef4ff', '#123456', '--c2-chart__cell-label--color: oklch(0.2 0 0)', dark, light],
    // Mid-tone, where the solid colour would take the dark text: what is behind it is not known.
    ['#eef4ff', 'rgba(59, 130, 246, 0.15)', '', dark, light],
  ]
  for (const [low, high, style, lowText, highText] of cases) {
    await page.evaluate(
      ([low, high, style]) => {
        document.body.innerHTML = `<c2-heatmap-chart style="--pale: #eef4ff; --c2-chart--width: 300px; --c2-chart--height: 240px; ${style}" renderer="svg" cell-labels="always"
          x-field="x" y-field="y" value-field="v" thresholds="[10]" scale-colors='["${low}", "${high}"]'
          data='[{ "x": "a", "y": "b", "v": 5 }, { "x": "c", "y": "b", "v": 15 }]'></c2-heatmap-chart>`
      },
      [low, high, style],
    )
    const text = (value: string) => page.locator('c2-heatmap-chart .plot svg text', { hasText: new RegExp(`^${value}$`) })
    await expect(text('5'), `${low} ${style}`).toHaveAttribute('fill', lowText)
    if (highText) await expect(text('15'), `${high} ${style}`).toHaveAttribute('fill', highText)
  }
})
