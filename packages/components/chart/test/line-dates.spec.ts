import type { Page } from '@playwright/test'
import { expect, reportMouseMoves, test } from './fixture'

/** The date axis of line and area charts names each day once, under its point. */

const HOUR = 3_600_000
const START = Date.UTC(2026, 0, 5)
const dayRows = (count: number) =>
  Array.from({ length: count }, (_, day) => ({ at: new Date(START + day * 24 * HOUR).toISOString().slice(0, 10), a: 100 + (day % 5) }))
const hourRows = (count: number) => Array.from({ length: count }, (_, hour) => ({ at: START + hour * HOUR, a: 100 + (hour % 5) }))

/** Draws a chart, and notes the words of its x axis at each draw, with their place in the plot. */
async function drawn(page: Page, tag: string, data: unknown[], width = 820, attributes: Record<string, string> = {}) {
  await page.evaluate(
    async ({ tag, data, width, attributes }) => {
      const words: [string, number][] = []
      Object.assign(window, { words })
      const { fillText } = CanvasRenderingContext2D.prototype
      CanvasRenderingContext2D.prototype.fillText = function (text, x, ...rest) {
        // An axis is written from left to right: a word before the last starts another draw.
        if (/[A-Za-z:]/.test(text)) {
          if (words.length && x <= words[words.length - 1][1]) words.length = 0
          words.push([text, x])
        }
        return fillText.call(this, text, x, ...rest)
      }
      const chart = document.createElement(tag) as HTMLElement & { data: unknown; series: unknown }
      for (const [name, value] of Object.entries({ 'x-field': 'at', 'x-type': 'time', animation: 'none', legend: 'none', ...attributes }))
        chart.setAttribute(name, value)
      chart.style.width = `${width}px`
      Object.assign(chart, { series: [{ field: 'a', label: 'A' }], data })
      const ready = new Promise((resolve) => chart.addEventListener('chart-ready', resolve, { once: true }))
      document.querySelector('main')!.replaceChildren(chart)
      await ready
    },
    { tag, data, width, attributes },
  )
}

/** The words of the axis once two looks at it a frame apart are the same. */
const settled = async (page: Page) => {
  let last = ''
  await expect
    .poll(async () => {
      const [before, now] = [last, (await words(page)).join('|')]
      last = now
      return now !== '' && now === before
    })
    .toBe(true)
  return last.split('|')
}

/** The words of the axis that reach past an edge of the chart. */
const cutOff = (page: Page) =>
  page.locator('c2-line-chart').evaluate((element) => {
    const { words } = window as unknown as { words: [string, number][] }
    const canvas = element.shadowRoot!.querySelector('.plot canvas') as HTMLCanvasElement
    const context = canvas.getContext('2d')!
    return words.filter(([word, x]) => x + context.measureText(word).width / 2 > canvas.width + 1 || x - context.measureText(word).width / 2 < -1)
  })

const words = (page: Page) => page.evaluate(() => (window as unknown as { words: [string, number][] }).words.map(([text]) => text))

for (const timezoneId of ['America/New_York', 'Pacific/Auckland'])
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId })

    for (const tag of ['c2-line-chart', 'c2-area-chart'])
      test(`${tag} has each day once, under its point`, async ({ page, scenario }) => {
        await scenario('empty')
        await drawn(page, tag, dayRows(7))
        await expect.poll(() => words(page)).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'Jan 8', 'Jan 9', 'Jan 10', 'Jan 11'])
        const off = await page.locator(tag).evaluate((element, start) => {
          const { words } = window as unknown as { words: [string, number][] }
          const { adapter } = element as unknown as { adapter: { xGeometry(xs: number[]): { plot: { left: number }; offsets: number[] } } }
          const { plot, offsets } = adapter.xGeometry(words.map((_, day) => start + day * 86_400_000))
          return Math.max(...words.map(([, x], day) => Math.abs(x / devicePixelRatio - plot.left - offsets[day])))
        }, START)
        expect(off).toBeLessThanOrEqual(1)
      })

    test('days are left out evenly where there is no room, and months take their place', async ({ page, scenario }) => {
      await scenario('empty')
      await drawn(page, 'c2-line-chart', dayRows(7), 250)
      // How many have room depends on the font.
      const few = (await settled(page)).map((word) => Number(word.replace('Jan ', '')))
      expect(few.length).toBeGreaterThan(1)
      expect(few.length).toBeLessThan(7)
      expect(new Set(few.slice(1).map((day, index) => day - few[index])).size).toBe(1)
      await drawn(page, 'c2-line-chart', dayRows(300))
      await expect.poll(() => words(page)).toEqual(['Feb 1', 'Mar 1', 'Apr 1', 'May 1', 'Jun 1', 'Jul 1', 'Aug 1', 'Sep 1', 'Oct 1'])
      await drawn(page, 'c2-line-chart', dayRows(1500))
      const months = await settled(page)
      expect(new Set(months).size).toBe(months.length)
      expect(months[0]).toBe('Jul 2026')
    })

    test('a small chart has a date', async ({ page, scenario }) => {
      await scenario('empty')
      const cases: [number, number[]][] = [
        [30, [160, 200, 320]],
        [3, [150]],
        [1400, [160, 260, 320]],
      ]
      for (const [count, widths] of cases)
        for (const width of widths) {
          // From Jan 6: no first of a month in the first weeks.
          await drawn(page, 'c2-line-chart', dayRows(count + 1).slice(1), width)
          expect((await settled(page)).every((word) => /^[A-Z][a-z]{2} \d+$/.test(word))).toBe(true)
        }
    })

    test('a single day has its name', async ({ page, scenario }) => {
      await scenario('empty')
      await drawn(page, 'c2-line-chart', dayRows(1))
      await expect.poll(() => words(page)).toEqual(['Jan 5'])
    })
  })

test.describe('with hours', () => {
  test.use({ timezoneId: 'America/New_York' })

  test('days are those of the reader, and a zoom into one shows its hours', async ({ page, scenario }) => {
    await scenario('empty')
    await reportMouseMoves(page)
    // From 7 PM on Jan 4 to 7 PM on Jan 8, in New York.
    await drawn(page, 'c2-line-chart', hourRows(97), 820, { zoom: '' })
    await expect.poll(() => words(page)).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'Jan 8'])
    const plot = (await page.locator('c2-line-chart .plot').boundingBox())!
    const at = async (share: number) => page.mouse.move(plot.x + plot.width * share, plot.y + plot.height / 2, { steps: 4 })
    await at(0.45)
    await page.mouse.down()
    await at(0.55)
    await page.mouse.up()
    await expect.poll(async () => (await words(page)).join()).toMatch(/^\d+:\d\d\s[AP]M(,\d+:\d\d\s[AP]M)+$/)
    await page.mouse.dblclick(plot.x + plot.width / 2, plot.y + plot.height / 2)
    await expect.poll(() => words(page)).toEqual(['Jan 5', 'Jan 6', 'Jan 7', 'Jan 8'])
  })

  test('up to two days have hours too, and the date at midnight', async ({ page, scenario }) => {
    await scenario('empty')
    // From 7 PM on Jan 4 to 7 AM on Jan 6, then two rows a day apart.
    for (const data of [hourRows(37), [hourRows(25)[0], hourRows(25)[24]]]) {
      await drawn(page, 'c2-line-chart', data)
      const told = (await settled(page)).map((word) => word.replace(/\s/g, ' '))
      expect(told).toContain('Jan 5')
      expect(told).toContain('12:00 PM')
      expect(told).not.toContain('12:00 AM')
      expect(told.every((word) => /^(Jan \d|\d+:00 [AP]M)$/.test(word))).toBe(true)
    }
  })

  test('less than a day has round times, down to a part of a second', async ({ page, scenario }) => {
    await scenario('empty')
    // From 7:13 PM on Jan 4.
    const from = START + 13 * 60_000
    const cases: [number, number, RegExp][] = [
      [60 * 60_000, 11, /^(Jan 5|\d+:00 [AP]M)$/],
      [60_000, 40, /^7:[0-5][05] PM$/],
      [1000, 60, /^7:1[34](:[0-5][05])? PM$/],
      [10, 60, /^(13:00\.\d{3}|7:13 PM)$/],
    ]
    for (const width of [820, 320, 160])
      for (const [step, count, round] of cases) {
        await drawn(
          page,
          'c2-line-chart',
          Array.from({ length: count }, (_, index) => ({ at: from + index * step, a: 100 + (index % 5) })),
          width,
        )
        const told = (await settled(page)).map((word) => word.replace(/\s/g, ' '))
        for (const word of told) expect(word).toMatch(round)
        expect(new Set(told).size).toBe(told.length)
      }
  })

  test('seconds are written where whole minutes leave the axis empty, and only there', async ({ page, scenario }) => {
    await scenario('empty')
    const seconds = (count: number) => Array.from({ length: count }, (_, index) => ({ at: START + index * 1000, a: 100 + (index % 5) }))
    await drawn(page, 'c2-line-chart', seconds(61), 600)
    const minute = await settled(page)
    expect(minute.length).toBeGreaterThan(3)
    for (const word of minute) expect(word).toMatch(/^7:0\d:\d[05]\sPM$/)
    await drawn(page, 'c2-line-chart', seconds(601), 600)
    for (const word of await settled(page)) expect(word).toMatch(/^7:\d\d\sPM$/)
  })

  test('the last time is not cut off at the edge', async ({ page, scenario }) => {
    await scenario('empty')
    for (const [step, count, style] of [
      [1000, 61, ''],
      [100, 51, ''],
      [10, 51, ''],
      [1000, 61, '--c2-chart__axis--font-size: 20px'],
    ] as [number, number, string][])
      for (const width of [200, 320, 600]) {
        await drawn(
          page,
          'c2-line-chart',
          Array.from({ length: count }, (_, index) => ({ at: START + index * step, a: 100 + (index % 5) })),
          width,
          { style },
        )
        await settled(page)
        expect(await cutOff(page)).toEqual([])
      }
  })

  test('midnight is at the edge as the day it starts, and two days keep both names', async ({ page, scenario }) => {
    await scenario('empty')
    const midnight = Date.parse('2026-01-06T05:00:00Z')
    const last = Array.from({ length: 61 }, (_, index) => ({ at: midnight - (60 - index) * 1000, a: 100 + (index % 5) }))
    await drawn(page, 'c2-line-chart', last, 600)
    expect((await settled(page)).at(-1)).toBe('Jan 6')
    // In Portuguese a date is wider than the room a chart leaves beside its plot by itself.
    for (const attributes of [{}, { axes: 'x' }, { axes: 'x', style: '--c2-chart__axis--font-size: 18px' }] as Record<string, string>[]) {
      await drawn(page, 'c2-line-chart', dayRows(2), 600, { locale: 'pt-BR', ...attributes })
      expect(await settled(page)).toEqual(['5 de jan.', '6 de jan.'])
      expect(await cutOff(page)).toEqual([])
    }
  })

  test('a live chart keeps one way to write its times', async ({ page, scenario }) => {
    await scenario('empty')
    // The seconds it shows, and its width, as it moves on.
    for (const [seconds, width] of [
      [210, 700],
      [90, 400],
      [90, 180],
      [45, 180],
    ]) {
      const kinds = new Set<boolean>()
      for (let shift = 0; shift < 60; shift += 7) {
        const data = Array.from({ length: seconds + 1 }, (_, index) => ({ at: START + (shift + index) * 1000, a: 100 + (index % 5) }))
        await drawn(page, 'c2-line-chart', data, width)
        for (const word of await settled(page)) kinds.add(/^\d+:\d\d:\d\d/.test(word))
      }
      expect(kinds.size).toBe(1)
    }
  })

  test('some milliseconds more or less do not change how a live chart writes its times', async ({ page, scenario }) => {
    await scenario('empty')
    const rowsOf = (span: number) => Array.from({ length: 241 }, (_, index) => ({ at: START + (index * span) / 240, a: 100 + (index % 5) }))
    const withSeconds = async () => (await settled(page)).every((word) => /^\d+:\d\d:\d\d/.test(word))
    await drawn(page, 'c2-line-chart', rowsOf(239_950), 1000)
    expect(await withSeconds()).toBe(true)
    for (const span of [240_040, 239_900, 240_100]) {
      // New words, or the ones before would do.
      await page.locator('c2-line-chart').evaluate((element, data) => {
        ;(window as unknown as { words: unknown[] }).words.length = 0
        Object.assign(element, { data })
      }, rowsOf(span))
      expect(await withSeconds()).toBe(true)
    }
  })

  test('a chart with its own way to write dates writes its hours so', async ({ page, scenario }) => {
    await scenario('empty')
    await page.evaluate(() => {
      const Line = customElements.get('c2-line-chart')!
      customElements.define(
        'own-dates',
        class extends Line {
          get axisDates() {
            return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
          }
        },
      )
    })
    // Midnight in New York is 05:00 there.
    await drawn(page, 'own-dates', hourRows(8))
    const told = await settled(page)
    expect(told).toEqual(expect.arrayContaining(['01:00', '05:00', '07:00']))
    for (const word of told) expect(word).toMatch(/^0\d:\d\d$/)
    // Less than a minute, and no whole one in it.
    const seconds = Array.from({ length: 41 }, (_, index) => ({ at: START + (10 + index) * 1000, a: 100 + (index % 5) }))
    await drawn(page, 'own-dates', seconds)
    for (const word of await settled(page)) expect(word).toBe('00:00')
  })

  test('names of the rows do not crowd the axis', async ({ page, scenario }) => {
    await scenario('empty')
    const named = dayRows(10).map((row, index) => ({ ...row, name: `Release candidate ${index}` }))
    await drawn(page, 'c2-line-chart', named, 600, { 'label-field': 'name' })
    await expect(page.locator('c2-line-chart .a11y-table tbody th').first()).toHaveText('Release candidate 0')
    const crowded = await page.evaluate(() => {
      const { words } = window as unknown as { words: [string, number][] }
      return words.filter(([, x], index) => index > 0 && x - words[index - 1][1] < 90 * devicePixelRatio)
    })
    expect(crowded).toEqual([])
  })
})
