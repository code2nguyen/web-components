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
