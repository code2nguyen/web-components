import { test, expect } from '../../../../tests/component-fixture'
import type { GroupTable } from '../src/group-table'

const markup = `<c2-group-table style="height:500px;width:620px" aria-label="Sales" group-display="report" group-by="region,status" subtotal-label="{value} ({count})" rows='[{"region":"West","status":"Paid","name":"First","amount":7},{"region":"West","status":"Due","name":"Second","amount":5}]'>
<c2-table-column field="name" summary-label="Total" summary-span="2"></c2-table-column>
<c2-table-column field="status"></c2-table-column>
<c2-table-column field="amount" format="currency" summary="sum" align="end"></c2-table-column>
</c2-group-table>`

test('report closes inner groups first and preserves subtotals on collapse', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  const totals = table.locator('[part="subtotal-row"]')
  await expect(totals).toHaveCount(3)
  await expect(totals.locator('[part~="group-cell-name"]')).toHaveText(['Due (1)', 'Paid (1)', 'West (2)'])
  await expect(totals.locator('[part~="group-cell-amount"]')).toHaveText(['$5.00', '$7.00', '$12.00'])
  await table.locator('[data-group-key="region=West"]').first().click()
  await expect(totals).toHaveCount(1)
  await expect(totals).toContainText('West (2)')
  await totals.click()
  await expect(table.locator('.row--body')).toHaveCount(0)
  const rows = await table.evaluate(async (el: GroupTable) => (await el.getExportData()).rows)
  expect(rows).toEqual([
    ['West', '', ''],
    ['Due', '', ''],
    ['Second', 'Due', 5],
    ['Due (1)', '', 5],
    ['Paid', '', ''],
    ['First', 'Paid', 7],
    ['Paid (1)', '', 7],
    ['West (2)', '', 12],
    ['Total', '', 12],
  ])
  await table.evaluate((el: GroupTable) => {
    el.hideGrandTotal = true
  })
  await expect(table.locator('[part="summary-row"]')).toHaveCount(0)
  await table.evaluate((el: GroupTable) => {
    el.groupDisplay = 'row'
  })
  await expect(totals).toHaveCount(0)
  await expect(table.locator('[part="summary-row"]')).toHaveCount(1)
})

test('print includes all pages and collapsed records and restores the grid', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('group-display=', 'page-size="1" groups-collapsed group-display='))
  const table = page.locator('c2-group-table')
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(table.locator('.viewport')).toBeHidden()
  await expect(table.locator('thead')).toBeVisible()
  await expect(table.locator('tr.detail')).toHaveCount(2)
  await expect(table.locator('tr.total td')).toHaveText(['Total', '$12.00'])
  await expect(table.locator('tr.total td').first()).toHaveAttribute('colspan', '2')
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(table.locator('.viewport')).toBeVisible()
  await expect(table.locator('table')).toHaveCount(0)
})

test('remote reports use server totals and export unloaded rows', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('region,status', 'region').replace('group-display=', 'groups-collapsed group-display='))
  const table = page.locator('c2-group-table')
  await table.evaluate((el: GroupTable) => {
    const rows = [
      { name: 'One', amount: 2 },
      { name: 'Two', amount: 3 },
    ]
    el.dataSource = {
      getGroups: async () => ({
        total: 2,
        summary: { amount: 5 },
        groups: [{ key: 'a', field: 'region', value: 'North', start: 0, count: 2, selectableCount: 2, summary: { amount: 5 } }],
      }),
      getRows: async () => ({ rows, total: 2 }),
      exportRows: async () => rows,
    }
  })
  await expect(table.locator('[part="subtotal-row"]')).toContainText('North (2)')
  await expect(table.locator('[part="subtotal-row"]')).toContainText('$5.00')
  expect(await table.evaluate((el: GroupTable) => el.toCSV())).toContain('Two,,3')
  await table.evaluate(async (el: GroupTable) => {
    window.print = () => {}
    await el.printReport()
  })
  await expect(table.locator('tr.detail')).toHaveCount(2)
})

const records = [
  { id: '1', region: 'West', status: 'Paid', name: 'A', amount: 7, cost: 1 },
  { id: '2', region: 'West', status: 'Due', name: 'B', amount: 5, cost: 2 },
  { id: '3', region: 'East', status: 'Due', name: 'C', amount: 4, cost: 3 },
]
const report = (
  attributes = '',
) => `<c2-group-table ${attributes} style="height:500px" aria-label="Sales" group-display="report" group-by="region" row-key="id" subtotal-label="{value} ({count})" rows='${JSON.stringify(records)}'>
<c2-table-column field="name" summary-label="Total"></c2-table-column>
<c2-table-column field="status" summary="tally"></c2-table-column>
<c2-table-column field="amount" format="currency" summary="sum"></c2-table-column>
<c2-table-column field="cost" summary="sum" hidden></c2-table-column>
</c2-group-table>`

test('a tally subtotal exports as text', async ({ page, renderScenario }) => {
  await renderScenario(report())
  const table = page.locator('c2-group-table')
  await expect(table.locator('[part="subtotal-row"]')).toHaveCount(2)
  const [raw, formatted] = await table.evaluate(async (el: GroupTable) => [await el.toCSV(), await el.toCSV({ formatted: true })])
  expect(raw.split('\r\n').slice(3)).toEqual([
    'East (1),Due: 1,4',
    'West,,',
    'A,Paid,7',
    'B,Due,5',
    'West (2),"Paid: 1, Due: 1",12',
    'Total,"Due: 2, Paid: 1",16',
  ])
  expect(formatted).toContain('West (2),"Paid: 1, Due: 1",$12.00')
})

test('a chosen set of columns keeps every subtotal figure', async ({ page, renderScenario }) => {
  await renderScenario(report())
  const table = page.locator('c2-group-table')
  await expect(table.locator('[part="subtotal-row"]')).toHaveCount(2)
  const [amount, cost] = await table.evaluate(async (el: GroupTable) => [
    (await el.getExportData({ columns: ['amount'] })).rows,
    (await el.getExportData({ columns: ['name', 'cost'] })).rows,
  ])
  expect(amount).toEqual([['East'], [4], [4], ['West'], [7], [5], [12], [16]])
  expect(cost).toEqual([
    ['East', ''],
    ['C', 3],
    ['East (1)', 3],
    ['West', ''],
    ['A', 1],
    ['B', 2],
    ['West (2)', 3],
    ['Total', 6],
  ])
})

test('a report leaves out rows an animated update is removing', async ({ page, renderScenario }) => {
  await renderScenario(report('animate-updates update-duration="60000"'))
  const table = page.locator('c2-group-table')
  await expect(table.locator('[part="subtotal-row"]')).toHaveCount(2)
  const rows = await table.evaluate(async (el: GroupTable) => {
    el.rows = el.rows.slice(1)
    return (await el.getExportData({ columns: ['name', 'amount'] })).rows
  })
  // The grid still draws the removed row, so the animation is running.
  await expect(table.locator('.row--body')).toHaveCount(3)
  expect(rows).toEqual([
    ['East', ''],
    ['C', 4],
    ['East (1)', 4],
    ['West', ''],
    ['B', 5],
    ['West (1)', 5],
    ['Total', 9],
  ])
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(table.locator('tr.detail td:first-child')).toHaveText(['C', 'B'])
  await expect(table.locator('tr.subtotal td:last-child')).toHaveText(['$4.00', '$5.00'])
  await expect(table.locator('tr.total td:last-child')).toHaveText('$9.00')
})

test('print and subtotals use the custom group label and summary', async ({ page, renderScenario }) => {
  await renderScenario(report())
  const table = page.locator('c2-group-table')
  await table.evaluate((el: GroupTable) => {
    el.renderGroup = ({ value }) => `Team ${value}`
    el.querySelectorAll('c2-table-column')[2].renderSummary = ({ rows, value }) => `${rows.length} for ${value}`
  })
  await expect(table.locator('[part="subtotal-row"] [part~="group-cell-name"]')).toHaveText(['Team East (1)', 'Team West (2)'])
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(table.locator('tr.caption')).toHaveText(['Team East', 'Team West'])
  await expect(table.locator('tr.subtotal td:first-child')).toHaveText(['Team East (1)', 'Team West (2)'])
  await expect(table.locator('tr.total td:last-child')).toHaveText('3 for 16')
  const [raw, formatted] = await table.evaluate(async (el: GroupTable) => [await el.toCSV(), await el.toCSV({ formatted: true })])
  expect(raw).toContain('Team West (2),"Paid: 1, Due: 1",12')
  expect(raw).toMatch(/,16$/)
  expect(formatted).toMatch(/,3 for 16$/)
})

for (const change of ['open a group', 'hide a column', 'refresh'] as const) {
  test(`a remote report being fetched while the user acts: ${change}`, async ({ page, renderScenario }) => {
    await renderScenario(report('groups-collapsed'))
    const table = page.locator('c2-group-table')
    await table.evaluate((el: GroupTable) => {
      const rows = [
        { name: 'A', status: 'Paid', amount: 7 },
        { name: 'B', status: 'Due', amount: 5 },
      ]
      window.print = () => {}
      el.dataSource = {
        getGroups: async () => ({
          total: 2,
          summary: { amount: 12 },
          groups: [{ key: 'a', field: 'region', value: 'North', start: 0, count: 2, selectableCount: 2, summary: { amount: 12 } }],
        }),
        getRows: async () => ({ rows, total: 2 }),
        exportRows: () => new Promise((resolve) => el.addEventListener('release', () => resolve(rows), { once: true })),
      }
    })
    await expect(table.locator('[part="subtotal-row"]')).toContainText('North (2)')
    const result = await table.evaluate(async (el: GroupTable, action) => {
      const printed = el.printReport().then(
        () => 'printed',
        (error: Error) => error.message,
      )
      // The request goes out a few microtasks after the call.
      await new Promise((resolve) => setTimeout(resolve))
      if (action === 'open a group') el.expandAll()
      else if (action === 'hide a column') el.columnState = [{ id: 'status', hidden: true }]
      else el.refresh()
      await el.updateComplete
      el.dispatchEvent(new Event('release'))
      return printed
    }, change)
    if (change === 'refresh') {
      expect(result).toContain('Refresh the table')
      return
    }
    expect(result).toBe('printed')
    await expect(table.locator('.print-report th[scope="col"]')).toHaveText(['Name', 'Status', 'Amount'])
    await expect(table.locator('tr.detail').first().locator('td')).toHaveText(['A', 'Paid', '$7.00'])
    await expect(table.locator('tr.total td')).toHaveText(['Total', '', '$12.00'])
  })
}
