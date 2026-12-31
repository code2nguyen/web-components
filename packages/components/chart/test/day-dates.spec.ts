import type { Page } from '@playwright/test'
import { engineState, expect, test } from './fixture'

/**
 * Days written without an hour, such as "2026-01-05", are the same day for every reader. JavaScript reads them as midnight
 * UTC, which is the evening before in America.
 */

const DAYS = ['2026-01-05', '2026-01-06', '2026-01-07']
/** Enough for an axis to have a tick for a day, and none for an hour. */
const TEN = Array.from({ length: 10 }, (_, day) => `2026-01-${String(day + 5).padStart(2, '0')}`)

/** Draws one chart, and returns what its axes write, and its table names. */
const drawn = (page: Page, tag: string, attributes: Record<string, string>, data: unknown[]) =>
  page.evaluate(
    async ({ tag, attributes, data }) => {
      const texts: string[] = []
      const { fillText } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
        texts.push(text)
        return fillText.call(this, text, ...rest)
      }
      const main = document.querySelector('main')!
      main.innerHTML = ''
      const chart = document.createElement(tag) as HTMLElement & { data: unknown; series: unknown }
      for (const [name, value] of Object.entries({ 'x-field': 'at', 'x-type': 'time', animation: 'none', legend: 'none', renderer: 'svg', ...attributes }))
        chart.setAttribute(name, value)
      if (!attributes['y-field']) chart.series = [{ field: 'a', label: 'A' }]
      chart.data = data
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      main.append(chart)
      await ready
      for (let frame = 0; frame < 4; frame += 1) await new Promise(requestAnimationFrame)
      CanvasRenderingContext2D.prototype.fillText = fillText
      const root = chart.shadowRoot!
      texts.push(...[...root.querySelectorAll('.plot text')].map((text) => text.textContent ?? ''))
      return { texts: texts.join(' '), table: [...root.querySelectorAll('.a11y-table tbody th')].map((cell) => cell.textContent!.trim()) }
    },
    { tag, attributes, data },
  )

const rows = (days: string[]) => days.map((at, index) => ({ at, a: 100 + index, size: 5 }))

for (const timezoneId of ['America/Los_Angeles', 'America/New_York', 'UTC', 'Europe/Paris', 'Pacific/Auckland'])
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId })

    for (const [tag, attributes] of [
      ['c2-line-chart', {}],
      ['c2-area-chart', {}],
      ['c2-bar-chart', {}],
      ['c2-scatter-chart', {}],
      ['c2-bubble-chart', { 'y-field': 'a', 'size-field': 'size' }],
    ] as [string, Record<string, string>][])
      test(`${tag} writes days as they were given`, async ({ page, scenario }) => {
        await scenario('empty')
        const { texts, table } = await drawn(page, tag, attributes, rows(TEN))
        expect(table).toEqual(TEN.map((_, index) => `Jan ${index + 5}, 2026`))
        // ECharts writes the day alone. The values are above 100.
        expect(texts).toMatch(/Jan 5\b|(^| )5( |$)/)
        expect(texts).not.toMatch(/Jan 4|(^| )4( |$)|PM|AM|:00/)
      })

    test('a scatter of few days has no hours', async ({ page, scenario }) => {
      await scenario('empty')
      for (const days of [DAYS, DAYS.slice(0, 1)]) {
        const { texts } = await drawn(page, 'c2-scatter-chart', {}, rows(days))
        expect(texts).toMatch(/Jan 5\b|(^| )5( |$)/)
        expect(texts).not.toMatch(/PM|AM|:00/)
      }
    })

    test('a row without a date stands between two days as a day', async ({ page, scenario }) => {
      await scenario('empty')
      const { table } = await drawn(page, 'c2-line-chart', {}, [{ at: DAYS[0], a: 1 }, { a: 2 }, { a: 3 }, { at: DAYS[1], a: 4 }])
      expect(table).toEqual(['Jan 5, 2026', 'Jan 5, 2026', 'Jan 5, 2026', 'Jan 6, 2026'])
    })

    test('the months of a year are its own', async ({ page, scenario }) => {
      await scenario('empty')
      const months = Array.from({ length: 12 }, (_, month) => `2026-${String(month + 1).padStart(2, '0')}`)
      const { texts, table } = await drawn(page, 'c2-bar-chart', {}, rows(months))
      expect(table[0]).toBe('Jan 1, 2026')
      expect(texts).toContain('Jan 1')
      expect(texts).not.toContain('31')
    })

    test('several names on a day stand over it', async ({ page, scenario }) => {
      await scenario('empty')
      const { texts, table } = await drawn(page, 'c2-bar-chart', { 'label-field': 'name' }, [
        { at: DAYS[0], name: 'Acme', a: 10 },
        { at: DAYS[0], name: 'Globex', a: 24 },
        { at: DAYS[1], name: 'Acme', a: 13 },
      ])
      expect(table).toEqual(['Acme, Jan 5, 2026', 'Globex, Jan 5, 2026', 'Acme, Jan 6, 2026'])
      expect(texts).toContain('Jan 5')
      expect(texts).not.toContain('Jan 4')
    })
  })

test.describe('beside other dates', () => {
  test.use({ timezoneId: 'America/New_York' })

  test('a date with an hour, a number and a Date are those of the reader', async ({ page, scenario }) => {
    await scenario('empty')
    for (const at of ['2026-01-05T00:00:00Z', Date.UTC(2026, 0, 5)]) {
      const { table } = await drawn(page, 'c2-line-chart', {}, [
        { at, a: 1 },
        { at: Date.UTC(2026, 0, 6), a: 2 },
      ])
      expect(table[0]).toMatch(/^Jan 4, 2026, 7:00\sPM$/)
    }
  })

  test('new rows are written as they were given, whatever the ones before', async ({ page, scenario }) => {
    await scenario('empty')
    for (const [tag, attributes] of [
      ['c2-bar-chart', {}],
      ['c2-scatter-chart', { renderer: 'svg' }],
    ] as [string, Record<string, string>][]) {
      await drawn(page, tag, attributes, [
        { at: '2026-01-05T17:00:00Z', a: 1 },
        { at: '2026-01-07T17:00:00Z', a: 2 },
      ])
      const chart = page.locator(tag)
      await chart.evaluate((element, data) => Object.assign(element, { data }), rows(TEN))
      await expect(chart.locator('.a11y-table tbody th').first()).toHaveText('Jan 5, 2026')
      if (tag === 'c2-scatter-chart') await expect(chart.locator('.plot text').filter({ hasText: /PM|AM|:00|^4$|Jan 4/ })).toHaveCount(0)
    }
  })

  test('the x of an event is what the row holds, and a point goes to its day', async ({ page, scenario }) => {
    await scenario('empty')
    await drawn(page, 'c2-bar-chart', {}, rows(DAYS))
    const told = await page.locator('c2-bar-chart').evaluate((element) => {
      type Point = { x: number; y: number }
      const chart = element as unknown as {
        appendPoint(x: number, values: number[]): void
        pointAt(index: number, series: number): Point
        formatX(x: number): string
      }
      chart.appendPoint(Date.parse('2026-01-07'), [5])
      chart.appendPoint(Date.parse('2026-01-08'), [7])
      return [0, 2, 3].map((index) => {
        const { x, y } = chart.pointAt(index, 0)
        return [x, y, chart.formatX(x)]
      })
    })
    expect(told).toEqual([
      [Date.parse('2026-01-05'), 100, 'Jan 5, 2026'],
      [Date.parse('2026-01-07'), 107, 'Jan 7, 2026'],
      [Date.parse('2026-01-08'), 7, 'Jan 8, 2026'],
    ])
  })

  test('a point with an hour gives the days theirs', async ({ page, scenario }) => {
    await scenario('empty')
    for (const tag of ['c2-line-chart', 'c2-scatter-chart']) {
      await drawn(page, tag, {}, rows(DAYS))
      const told = await page.locator(tag).evaluate((element) => {
        const chart = element as unknown as { appendPoint(x: number, values: number[]): void; formatX(x: number): string }
        chart.appendPoint(Date.parse('2026-01-08T17:00:00Z'), [5])
        return chart.formatX(Date.parse('2026-01-08T17:00:00Z'))
      })
      expect(told).toMatch(/^Jan 8, 2026, 12:00\sPM$/)
    }
  })

  test('an annotation with an hour keeps it among days', async ({ page, scenario }) => {
    await scenario('empty')
    await drawn(page, 'c2-line-chart', {}, rows(TEN))
    const chart = page.locator('c2-line-chart')
    await chart.evaluate((element) => {
      const at = ['2026-01-06', '2026-01-06T01:00:00Z', '2026-01-07T05:00:00Z'].map((day) => Date.parse(day))
      Object.assign(element, { annotations: at.map((x, index) => ({ x, label: `Note ${index}` })) })
    })
    const names = chart.locator('button[aria-label*="Note"]')
    await expect(names).toHaveCount(3)
    const told = await names.evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')!.replace(/\s/g, ' ')))
    expect(told.sort()).toEqual([
      expect.stringContaining('Note 0, Jan 6, 2026'),
      expect.stringContaining('Note 1, Jan 5, 2026, 8:00 PM'),
      expect.stringContaining('Note 2, Jan 7, 2026, 12:00 AM'),
    ])
  })

  test('a chart with its own way to write dates names its annotations so', async ({ page, scenario }) => {
    await scenario('empty')
    await drawn(page, 'c2-line-chart', {}, rows(TEN))
    const chart = page.locator('c2-line-chart')
    await chart.evaluate((element) =>
      Object.assign(element, { formatX: (x: number) => new Date(x).toISOString(), annotations: [{ x: Date.parse('2026-01-06T14:30:00Z'), label: 'Deploy' }] }),
    )
    await expect(chart.locator('.annotation-marker')).toHaveAttribute('aria-label', 'Deploy, 2026-01-06T14:30:00.000Z')
  })

  test('an annotation in markup with the text of a day does not fail', async ({ page, scenario }) => {
    await scenario('empty')
    const annotations = JSON.stringify([
      { x: '2026-01-06', label: 'Launch' },
      { x: '2026-01-07T01:00:00Z', label: 'Night' },
    ])
    for (const { at, name } of [
      { at: rows(TEN), name: 'Launch, Jan 6, 2026' },
      { at: rows(TEN.map((day) => `${day}T12:00:00Z`)), name: 'Launch, Jan 5, 2026, 7:00 PM' },
    ]) {
      await drawn(page, 'c2-scatter-chart', { annotations }, at)
      const names = page.locator('c2-scatter-chart .annotation-marker')
      // The built-in engine places numbers alone, and keeps these hidden: it must not fail either.
      if (engineState('echarts') === 'engine-native') continue
      await expect
        .poll(async () => (await names.evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.replace(/\s/g, ' ')))).sort())
        .toEqual([name, 'Night, Jan 6, 2026, 8:00 PM'])
    }
  })
})

test('numbers that come after rows without any have their own axis', async ({ page, scenario }) => {
  await scenario('empty')
  await drawn(page, 'c2-scatter-chart', { 'x-type': 'linear' }, [{ a: 100 }, { a: 101 }])
  const chart = page.locator('c2-scatter-chart')
  await chart.evaluate((element) => Object.assign(element, { data: Array.from({ length: 50 }, (_, index) => ({ at: index + 1, a: 100 + index })) }))
  await expect(chart.locator('.a11y-table tbody tr')).toHaveCount(50)
  await expect(chart.locator('.plot text').filter({ hasText: /^50$/ })).toHaveCount(1)
  await expect(chart.locator('.plot text').filter({ hasText: /000/ })).toHaveCount(0)
})
