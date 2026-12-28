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
