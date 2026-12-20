import { test, expect } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'
import type { GroupTable } from '../src/group-table'
import type { TreeTable } from '../src/tree-table'

const rows = [
  { id: 'a', name: 'Acme', amount: 10, locked: false, group: 'A' },
  { id: 'b', name: 'Brio', amount: 20, locked: true, group: 'A' },
  { id: 'c', name: 'Cedar', amount: 30, locked: false, group: 'B' },
  { id: 'd', name: 'Delta', amount: 40, locked: true, group: 'B' },
]
const columns =
  '<c2-table-column field="name" sort-cycle="asc;desc;none"></c2-table-column><c2-table-column field="amount" format="number"></c2-table-column><c2-table-column field="group" hidden></c2-table-column>'
const markup = (extra = '', tag = 'c2-table') =>
  `<${tag} aria-label="Orders" row-key="id" rows='${JSON.stringify(rows)}' sortable selection="multiple" checkbox-selection style="width:540px;height:340px" ${extra}>${columns}</${tag}>`

test('table and column sort cycles control pointer and keyboard sorting', async ({ page, renderScenario }) => {
  await renderScenario(markup('sort-cycle="desc;asc" multi-sort'))
  const table = page.locator('c2-table')
  const amount = table.locator('.row--header [data-column-id="amount"]')
  const name = table.locator('.row--header [data-column-id="name"]')
  await amount.click()
  await expect(amount).toHaveAttribute('aria-sort', 'descending')
  await page.keyboard.press('Enter')
  await expect(amount).toHaveAttribute('aria-sort', 'ascending')
  await amount.click()
  await expect(amount).toHaveAttribute('aria-sort', 'descending')
  await name.click({ modifiers: ['Shift'] })
  await expect(name).toHaveAttribute('aria-sort', 'ascending')
  await name.click({ modifiers: ['Shift'] })
  await name.click({ modifiers: ['Shift'] })
  await expect(name).toHaveAttribute('aria-sort', 'none')
  await expect(amount).toHaveAttribute('aria-sort', 'descending')
  await table.evaluate((element) => element.removeAttribute('sort-cycle'))
  await amount.click()
  await expect(amount).toHaveAttribute('aria-sort', 'none')
  await amount.click()
  await expect(amount).toHaveAttribute('aria-sort', 'ascending')
})

test('conditional selection covers pointer, keyboard, page, all, methods and state restoration', async ({ page, renderScenario }) => {
  await renderScenario(markup('page-size="2" bulk-select'))
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.isRowSelectable = ({ row }) => !row.locked
  })
  const header = table.locator('[part~="selection-header-cell"] c2-checkbox')
  const blocked = table.locator('.row--body[data-row-key="b"]')
  await expect(blocked.locator('c2-checkbox')).toHaveJSProperty('disabled', true)
  await blocked.locator('[data-column-id="name"]').click()
  await expect(table).toHaveJSProperty('value', [])
  await header.click()
  await expect(table).toHaveJSProperty('value', ['a'])
  await expect(header).toHaveAttribute('checked', '')
  await table.evaluate((element: Table) => {
    element.page = 2
  })
  await header.click()
  await expect(table).toHaveJSProperty('value', ['a', 'c'])
  await table.evaluate((element: Table) => {
    element.selectAll()
  })
  await expect(table).toHaveJSProperty('value', ['a', 'c'])
  await table.evaluate((element: Table) => {
    element.selectRows(element.rows)
  })
  await expect(table).toHaveJSProperty('value', ['a', 'c'])
  await table.evaluate((element: Table) => {
    const state = element.getState()
    state.value = ['b', 'c']
    element.setState(state)
  })
  await expect(table).toHaveJSProperty('value', ['c'])
})

test('group and tree cascade skip ineligible records', async ({ page, renderScenario }) => {
  await renderScenario(
    `${markup('group-by="group"', 'c2-group-table')}<c2-tree-table row-key="id" children-field="children" tree-expanded selection="multiple" checkbox-selection rows='[{"id":"parent","name":"Parent","children":[{"id":"allowed","name":"Allowed"},{"id":"blocked","name":"Blocked","locked":true}]}]' style="height:260px;width:420px"><c2-table-column field="name"></c2-table-column></c2-tree-table>`,
  )
  const group = page.locator('c2-group-table')
  await group.evaluate((element: GroupTable) => {
    element.isRowSelectable = ({ row }) => !row.locked
  })
  await group.locator('.row--group[data-group-key="group=A"] c2-checkbox').click()
  await expect(group).toHaveJSProperty('value', ['a'])
  const tree = page.locator('c2-tree-table')
  await tree.evaluate((element: TreeTable) => {
    element.isRowSelectable = ({ row }) => !row.locked
  })
  await tree.locator('.row--body[data-row-key="parent"] c2-checkbox').click()
  await expect(tree).toHaveJSProperty('value', ['parent', 'allowed'])
  await expect(tree.locator('.row--body[data-row-key="blocked"] c2-checkbox')).toHaveJSProperty('disabled', true)
})

test('remote select all with a client predicate selects only loaded eligible keys', async ({ page, renderScenario }) => {
  await renderScenario(markup('page-size="2" bulk-select'))
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    const rows = element.rows
    element.isRowSelectable = ({ row }) => !row.locked
    element.dataSource = { getRows: async ({ start, count }) => ({ rows: rows.slice(start, start + count), total: rows.length }) }
  })
  await expect(table.locator('.row--body[data-row-key="a"]')).toBeVisible()
  await table.evaluate((element: Table) => element.selectAll())
  await expect(table).toHaveJSProperty('value', ['a'])
  await expect(table).toHaveJSProperty('selectionScope', 'rows')
  await table.evaluate((element: Table) => {
    element.page = 2
  })
  await expect(table.locator('.row--body[data-row-key="c"]')).toBeVisible()
  await expect(table.locator('.row--body[data-row-key="c"] c2-checkbox')).not.toHaveAttribute('checked')
})
