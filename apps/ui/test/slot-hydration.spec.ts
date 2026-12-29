import { expect, test } from '@playwright/test'

test('hard reload keeps the server-rendered pie gallery visible through hydration', async ({ page }) => {
  await page.goto('./components/pie-chart/gallery/')
  await page.reload()

  const charts = page.locator('c2-pie-chart')
  // The last three cards show the loading, empty and error states, which have no plot.
  const plotted = (await charts.count()) - 3
  expect(plotted).toBeGreaterThan(5)
  await expect.poll(() => charts.evaluateAll((elements) => elements.filter((element) => element.matches(':state(ready)')).length)).toBe(plotted)
  await expect
    .poll(() =>
      charts.evaluateAll((elements) =>
        elements
          .filter((element) => element.matches(':state(ready)'))
          .every((element) => {
            const chart = element.getBoundingClientRect()
            const canvas = element.shadowRoot?.querySelector('canvas')?.getBoundingClientRect()
            return chart.width > 0 && chart.height > 0 && !!canvas && canvas.width > 0 && canvas.height > 0
          }),
      ),
    )
    .toBe(true)
})

test('scatter chart collects its declarative series before the hydrated chart settles', async ({ page }) => {
  await page.goto('./components/scatter-chart/gallery/')
  await page.reload()

  const chart = page.locator('#scatter-linked-chart')
  await expect.poll(() => chart.evaluate((element) => element.matches(':state(ready)'))).toBe(true)
  await expect
    .poll(() => chart.evaluate((element) => (element as HTMLElement & { getLegendItems(): { label: string }[] }).getLegendItems().map((item) => item.label)))
    .toEqual(['Old runner, minutes', 'New runner, minutes'])

  const legend = page.locator('c2-chart-legend[for="scatter-linked-chart"]')
  await expect.poll(() => legend.evaluate((element) => element.shadowRoot?.querySelectorAll('.item').length ?? 0)).toBe(2)
  await expect(legend.locator('.item').first()).toContainText('Old runner')
})

test('server-rendered charts keep their declared series', async ({ page }) => {
  await page.goto('./components/overlap-chart/gallery/')
  await page.reload()

  const chart = page.locator('c2-overlap-chart').first()
  await expect.poll(() => chart.evaluate((element) => element.matches(':state(ready)'))).toBe(true)
  // The server cannot see the chart's children, so the definitions have to be read on the client. Inferred from the data
  // alone, the sets would be named by their keys (`web`); the declared labels prove the children were read.
  await expect
    .poll(() => chart.evaluate((element) => (element as HTMLElement & { getLegendItems(): { label: string }[] }).getLegendItems().map((item) => item.label)))
    .toEqual(['Web', 'Mobile', 'API'])
  await expect(chart.locator('table.overlap-a11y tbody tr').first()).toContainText('Web only')
})

test('card conditional regions survive hydration and reconcile later mutations', async ({ page }) => {
  await page.goto('./components/card/gallery/')
  await page.reload()

  const authoredCard = page.locator('c2-card:has(> [slot="media"]):has(> [slot="footer"])').first()
  await authoredCard.evaluate((host) => (host.id = 'hydration-card'))
  const card = page.locator('#hydration-card')
  for (const part of ['media', 'header', 'body', 'footer']) await expect(card.locator(`[part="${part}"]`)).toBeVisible()

  await card.evaluate((host) => {
    for (const child of [...host.children]) child.remove()
  })
  for (const part of ['media', 'header', 'body', 'footer']) await expect(card.locator(`[part="${part}"]`)).toBeHidden()

  await card.evaluate((host) => {
    for (const slot of ['media', 'header', '', 'footer']) {
      const child = document.createElement(slot === 'footer' ? 'button' : 'div')
      if (slot) child.slot = slot
      child.textContent = `${slot || 'body'} restored after hydration`
      host.append(child)
    }
  })
  for (const part of ['media', 'header', 'body', 'footer']) await expect(card.locator(`[part="${part}"]`)).toBeVisible()
})
