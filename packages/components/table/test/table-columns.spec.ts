import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'

const markup = `<c2-table aria-label="Orders" row-key="id" reorderable header-groups='[{"id":"customer","label":"Customer","collapsible":true},{"id":"sales","label":"Sales","parent":"customer","collapsible":true}]' rows='[{"id":"O1","name":"A long customer name","status":"Paid","amount":120},{"id":"O2","name":"Brio","status":"Open","amount":800}]' style="width:560px;height:300px">
  <c2-table-column field="id" header="Order" pinned="start" width="80px"></c2-table-column>
  <c2-table-column field="name" header="Name" header-group="customer" width="90px" max-width="220"></c2-table-column>
  <c2-table-column field="status" header="Status" header-group="sales" width="100px"></c2-table-column>
  <c2-table-column field="amount" header="Amount" header-group="sales" width="100px"></c2-table-column>
</c2-table>`

test('column state reorders, hides, pins and resets child definitions without mutating them', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  const headers = table.locator('.row--header .cell-content')
  await expect(headers).toHaveText(['Order', 'Name', 'Status', 'Amount'])
  await table.getByRole('columnheader', { name: 'Name' }).focus()
  await page.keyboard.press('Alt+ArrowRight')
  await expect(headers).toHaveText(['Order', 'Status', 'Name', 'Amount'])
  await expect(table.getByRole('columnheader', { name: 'Name' })).toBeFocused()
  await table.evaluate((element: Table) => {
    element.setColumnVisibility('status', false)
    element.pinColumn('amount', 'start')
    element.autoSizeColumn('name')
  })
  await expect(headers).toHaveText(['Order', 'Amount', 'Name'])
  const state = await table.evaluate((element: Table) => element.getColumnState())
  expect(state.find((column) => column.id === 'name')?.width).toBeGreaterThan(90)
  await expect(table.locator('c2-table-column[field="amount"]')).not.toHaveAttribute('pinned')
  await table.evaluate((element: Table) => element.resetColumns())
  await expect(headers).toHaveText(['Order', 'Name', 'Status', 'Amount'])
})

test('nested header groups collapse and restore their child columns', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  const headers = table.locator('.row--header .cell-content')
  await expect(table.locator('[part="header-group-row"]')).toHaveCount(2)
  await table.getByRole('button', { name: 'Collapse Sales' }).click()
  await expect(headers).toHaveText(['Order', 'Name', 'Status'])
  await table.getByRole('button', { name: 'Expand Sales' }).click()
  await expect(headers).toHaveText(['Order', 'Name', 'Status', 'Amount'])
  await accessible(page)
})

test('dragging a column header reorders its cells and double-clicking its resizer fits content', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('reorderable', 'reorderable sortable'))
  const table = page.locator('c2-table')
  const header = (name: string) => table.locator('.row--header').getByRole('columnheader', { name, exact: true })
  await header('Name').dragTo(header('Amount'))
  await expect(table.locator('.row--header .cell-content')).toHaveText(['Order', 'Status', 'Amount', 'Name'])
  await expect(table.locator('.row--body').first().getByRole('gridcell').last()).toHaveText('A long customer name')
  await header('Name').locator('[part="resizer"]').dblclick()
  await expect(table).toHaveJSProperty('sortModel', [])
  const width = await table.evaluate((element: Table) => element.getColumnState().find((state) => state.id === 'name')?.width)
  expect(width).toBeGreaterThan(90)
})

test('restoring column widths respects the current definition bounds', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => element.setColumnState([{ id: 'name', width: 900 }]))
  const name = table.locator('.row--header [data-column-id="name"]')
  await expect.poll(async () => (await name.boundingBox())?.width).toBe(220)
  expect(await table.evaluate((element: Table) => element.getColumnState().find((state) => state.id === 'name')?.width)).toBe(220)
})
