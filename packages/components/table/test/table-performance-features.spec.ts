import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'
import type { TableRow } from '../src/table-types'

const markup = `<c2-table row-key="id" style="width:540px;height:340px" aria-label="Wide table" virtual="always" virtual-columns></c2-table>`

test('column window keeps pinned cells, header groups, logical indices, slots and keyboard navigation', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.headerGroups = [{ id: 'months', label: 'Months' }]
    element.columns = [
      { field: 'id', width: '100px', pinned: 'start' },
      ...Array.from({ length: 60 }, (_, index) => ({ field: `m${index}`, width: '90px', headerGroup: 'months', cellSlot: true })),
      { field: 'total', width: '100px', pinned: 'end' },
    ]
    element.addEventListener('range-change', ({ detail }) => {
      element.replaceChildren(
        ...detail.rows.flatMap(({ line }) =>
          (detail.columnIds ?? [])
            .filter((id) => id.startsWith('m'))
            .map((id) => {
              const child = document.createElement('span')
              child.slot = `cell:${line}:${id}`
              child.textContent = `${line}/${id}`
              return child
            }),
        ),
      )
    })
    element.rows = Array.from({ length: 100 }, (_, id) => ({ id, total: id * 10 }))
  })
  const grid = table.getByRole('grid')
  const row = table.locator('.row--body').first()
  await expect(grid).toHaveAttribute('aria-colcount', '62')
  await expect(table.getByRole('columnheader', { name: 'Months' })).toBeVisible()
  await expect(row.locator('[aria-colindex="1"]')).toBeVisible()
  await expect(row.locator('[aria-colindex="62"]')).toBeVisible()
  await expect(row.locator('[aria-colindex="35"]')).toHaveCount(0)
  await expect(row.locator('[aria-colindex="2"]')).toHaveAccessibleName('0/m0')
  await table.locator('.viewport').evaluate((viewport) => {
    viewport.scrollLeft = 3000
  })
  await expect(row.locator('[aria-colindex="35"]')).toHaveAccessibleName('0/m33')
  await expect(row.locator('[aria-colindex="2"]')).toHaveCount(0)
  await expect(row.locator('[aria-colindex="1"]')).toBeVisible()
  await expect(row.locator('[aria-colindex="62"]')).toBeVisible()
  const geometry = await row
    .locator('[aria-colindex="35"]')
    .evaluate((cell) => ({ column: getComputedStyle(cell).gridColumnStart, left: cell.getBoundingClientRect().left }))
  expect(geometry.column).toBe('35')
  await row.locator('[aria-colindex="35"]').focus()
  await page.keyboard.press('End')
  await expect(row.locator('[aria-colindex="62"]')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(row.locator('[aria-colindex="61"]')).toBeFocused()
  await expect(row.locator('[aria-colindex="61"]')).toHaveAccessibleName('0/m59')
  await accessible(page)
  await table.evaluate((element: Table) => {
    // The full wrapped layout mounts every row and every framework cell slot. A small dataset
    // verifies that fallback without making the preceding wide-window interaction test a full-layout benchmark.
    element.rows = element.rows.slice(0, 8)
    element.wrap = true
  })
  await expect(table.locator('.row--body')).toHaveCount(8)
  await expect(row.getByRole('gridcell')).toHaveCount(62)
  await expect(row.locator('[aria-colindex="2"]')).toHaveAccessibleName('0/m0')
})

test('transactions preserve source order, sort ties, filter membership, immutable records and selected keys', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" selection="multiple" style="width:480px;height:340px"><c2-table-column field="id"></c2-table-column><c2-table-column field="score" summary="sum"></c2-table-column></c2-table>`,
  )
  const result = await page.locator('c2-table').evaluate(async (table: Table) => {
    const original: TableRow[] = [
      { id: 'a', score: 9 },
      { id: 'b', score: 3 },
      { id: 'c', score: 3 },
      { id: 'd', score: 1 },
    ]
    table.rows = original
    table.value = ['a', 'c', 'd']
    table.sortModel = [{ field: 'score', direction: 'asc' }]
    table.setColumnFilter('score', { conditions: [{ type: 'number', operator: 'gte', value: 3 }] })
    await table.updateComplete
    const events: string[] = []
    const selections: TableRow[][] = []
    table.addEventListener('rows-change', ({ detail }) => events.push(detail.reason))
    table.addEventListener('selection-change', ({ detail }) => selections.push(detail.rows))
    const after = table.applyRowTransaction({
      update: [
        { id: 'a', score: 3 },
        { id: 'd', score: 8 },
      ],
      remove: ['c'],
      add: [{ id: 'e', score: 4 }],
    })
    const filtered = await table.getExportData({ columns: ['id', 'score'] })
    const beforeInvalid = table.rows
    let rejected = false
    try {
      table.applyRowTransaction({ update: [{ id: 'a', score: 2 }], add: [{ id: 'b', score: 5 }] })
    } catch {
      rejected = true
    }
    const atomic = table.rows === beforeInvalid
    table.applyRowTransaction({ update: [{ id: 'a', score: 0 }] })
    table.applyRowTransaction({ remove: ['d'] })
    const later = await table.getExportData({ columns: ['id'] })
    return {
      original,
      sourceIds: after.map((row) => row.id),
      reused: original[1] === after[1],
      filtered: filtered.rows,
      selected: table.value,
      later: later.rows,
      atomic,
      rejected,
      events,
      selections,
    }
  })
  expect(result).toEqual({
    original: [
      { id: 'a', score: 9 },
      { id: 'b', score: 3 },
      { id: 'c', score: 3 },
      { id: 'd', score: 1 },
    ],
    sourceIds: ['a', 'b', 'd', 'e'],
    reused: true,
    filtered: [
      ['a', 3],
      ['b', 3],
      ['e', 4],
      ['d', 8],
    ],
    selected: ['a'],
    later: [['b'], ['e']],
    atomic: true,
    rejected: true,
    events: ['transaction', 'transaction', 'transaction'],
    selections: [
      [
        { id: 'a', score: 3 },
        { id: 'd', score: 8 },
      ],
      [{ id: 'a', score: 0 }],
    ],
  })
})
test('running totals are cached while scrolling columns restored from saved state', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" virtual="always" style="width:480px;height:340px"><c2-table-column field="id" width="1fr"></c2-table-column><c2-table-column field="balance" running="credit" width="120px"></c2-table-column></c2-table>`,
  )
  const table = page.locator('c2-table')
  const before = await table.evaluate(async (element: Table & { testReads?: number }) => {
    element.testReads = 0
    element.rows = Array.from({ length: 10_000 }, (_, index) => ({
      id: String(index),
      get credit() {
        element.testReads = (element.testReads ?? 0) + 1
        return 1
      },
    }))
    element.setColumnState([{ id: 'balance', hidden: false, pinned: 'end' }])
    while (!(await element.updateComplete)) {
      /* wait for the full initial window */
    }
    return element.testReads
  })
  await table.evaluate((element: Table) => element.scrollToIndex(5000))
  await expect(table.locator('.row--body[data-line="5000"]')).toBeVisible()
  await expect(table.locator('.row--body[data-line="5000"]')).toContainText('5001')
  const after = await table.evaluate((element: Table & { testReads?: number }) => element.testReads ?? 0)
  expect(after - (before ?? 0)).toBeLessThan(100)
  const afterLayout = await table.evaluate(async (element: Table & { testReads?: number }) => {
    element.pinColumn('balance', null)
    while (!(await element.updateComplete)) {
      /* settle the changed column layout */
    }
    return element.testReads ?? 0
  })
  expect(afterLayout - after).toBeLessThan(100)
  await table.evaluate(async (element: Table) => {
    element.setColumnVisibility('balance', false)
    await element.updateComplete
    element.rows = [{ id: 'new', credit: 42 }]
    await element.updateComplete
    element.setColumnVisibility('balance', true)
  })
  await expect(table.locator('.row--body').getByRole('gridcell')).toHaveText(['new', '42'])
  await table.evaluate((element: Table) => {
    element.rows[0].credit = 43
    element.requestUpdate('rows')
  })
  await expect(table.locator('.row--body').getByRole('gridcell')).toHaveText(['new', '43'])
})
