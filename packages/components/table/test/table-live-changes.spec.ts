import { test, expect } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type { Table } from '../src/table'
import type { Flowsheet } from '../src/flowsheet'
import type { TableColumnConfig, TableStateChangeEventDetail } from '../src/table-types'

/** What an application does to a table that is in use: new definitions, new rows, a restored view. */

const COLUMNS: TableColumnConfig[] = [
  { field: 'id', header: 'Id', width: '120px' },
  { field: 'name', header: 'Name', filterable: true, editor: 'text' },
  { field: 'total', header: 'Total', filterable: true, filterType: 'number', format: 'number', width: '120px' },
]
const ROWS = [
  { id: '1', name: 'Ada', total: 1.2 },
  { id: '2', name: 'Bob', total: 1.04 },
  { id: '3', name: 'Cid', total: 12 },
]
const table = (page: Page) => page.locator('c2-table')
const names = (page: Page) => table(page).locator('.row--body [data-column-id="name"]')
const order = (page: Page) =>
  page
    .locator('c2-table, c2-flowsheet')
    .evaluate((node) => [...node.shadowRoot!.querySelectorAll<HTMLElement>('.row--header [data-column-id]')].map((cell) => cell.dataset.columnId))

async function setup(page: Page, renderScenario: (html: string) => Promise<unknown>, attributes = '') {
  await renderScenario(`<c2-table style="width:700px;height:340px" row-key="id" aria-label="Orders" ${attributes}></c2-table>`)
  await table(page).evaluate((element: Table, [columns, rows]) => Object.assign(element, { columns, rows }), [COLUMNS, ROWS] as const)
  await expect(names(page)).toHaveCount(3)
}

async function resizeFirst(page: Page, by: number) {
  const box = (await page.locator('c2-table [part~="resizer"], c2-flowsheet [part~="resizer"]').first().boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  if (by) await page.mouse.move(x + by, y, { steps: 3 })
  await page.mouse.up()
}

test('sizing, hiding or pinning a column leaves the declared order to the application', async ({ page, renderScenario }) => {
  await setup(page, renderScenario)
  await resizeFirst(page, 40)
  await expect.poll(() => table(page).evaluate((element: Table) => element.getColumnState()[0].width)).toBe(160)
  await table(page).evaluate((element: Table) => {
    const [id, name, total] = element.columns!
    element.columns = [{ field: 'status' }, total, name, id]
  })
  await expect.poll(() => order(page)).toEqual(['status', 'total', 'name', 'id'])
  expect(await table(page).evaluate((element: Table) => element.getColumnState().at(-1))).toMatchObject({ id: 'id', width: 160 })
  // An order somebody chose is kept, and a column added later goes where it is declared.
  await table(page).evaluate((element: Table) => element.moveColumn('id', 0))
  await expect.poll(() => order(page)).toEqual(['id', 'status', 'total', 'name'])
  await table(page).evaluate((element: Table) => {
    const [status, total, ...rest] = element.columns!
    element.columns = [status, total, { field: 'due' }, ...rest]
  })
  await expect.poll(() => order(page)).toEqual(['id', 'status', 'total', 'due', 'name'])
})

test('a flowsheet stays in time order after a column was resized', async ({ page, renderScenario }) => {
  const rows = [{ id: 'hr', measure: 'Heart rate', readings: { '2026-11-14T08:00': 82, '2026-11-14T12:00': 90 } }]
  await renderScenario(`<c2-flowsheet style="height:200px;width:760px" row-key="id" aria-label="Vitals" rows='${JSON.stringify(rows)}'>
    <c2-table-column field="measure" header="Measure" width="140px"></c2-table-column>
    <c2-table-column field="readings" width="110px"></c2-table-column>
  </c2-flowsheet>`)
  await expect.poll(() => order(page)).toHaveLength(3)
  await resizeFirst(page, 30)
  await page.locator('c2-flowsheet').evaluate((element) => (element as Flowsheet).addTime('2026-11-14T06:00'))
  await expect
    .poll(async () => (await order(page)).map((id) => id?.replace('readings:', '')))
    .toEqual(['measure', '2026-11-14T06:00', '2026-11-14T08:00', '2026-11-14T12:00'])
})

test('pressing a divider without dragging, or a cancelled drag, sizes nothing', async ({ page, renderScenario }) => {
  await setup(page, renderScenario)
  await table(page).evaluate((element: Table) => {
    for (const type of ['column-state-change', 'column-resize']) element.addEventListener(type, () => element.setAttribute('data-changed', type))
  })
  await resizeFirst(page, 0)
  expect(await table(page).evaluate((element: Table) => element.columnState)).toEqual([])
  const width = () =>
    table(page)
      .locator('.cell--header')
      .first()
      .evaluate((cell) => cell.getBoundingClientRect().width)
  const before = await width()
  await table(page).evaluate((element: Table) => {
    const handle = element.shadowRoot!.querySelector<HTMLElement>('.resizer')!
    handle.setPointerCapture = () => {}
    for (const [type, clientX] of [
      ['pointerdown', 100],
      ['pointermove', 160],
      ['pointercancel', 160],
    ] as const)
      handle.dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX, bubbles: true }))
  })
  await expect.poll(width).toBe(before)
  await expect(table(page)).not.toHaveAttribute('data-changed')
})

test('new column definitions keep an open filter open, until its column is gone', async ({ page, renderScenario }) => {
  await setup(page, renderScenario)
  // What a framework does on each render: the same columns in a new array, here after every filter change.
  await table(page).evaluate((element: Table) =>
    element.addEventListener('filter-change', () => (element.columns = element.columns!.map((column) => ({ ...column })))),
  )
  await table(page).getByRole('button', { name: 'Filter Name' }).click()
  const popover = table(page).locator('[part="filter"]')
  await popover.getByRole('checkbox', { name: /Ada/ }).click()
  await expect(names(page)).toHaveText(['Ada'])
  await popover.getByRole('checkbox', { name: /Bob/ }).click()
  await expect(names(page)).toHaveText(['Ada', 'Bob'])
  await expect(popover).toBeVisible()
  await table(page).evaluate((element: Table) => (element.columns = element.columns!.filter((column) => column.field !== 'name')))
  await expect(popover).toHaveCount(0)
})

test('decimals can be typed in the inline and the popover number filter', async ({ page, renderScenario }) => {
  await setup(page, renderScenario, 'inline-filters')
  const inline = table(page).locator('[part="inline-filter-row"]').getByRole('spinbutton')
  await inline.pressSequentially('1.05')
  await expect(inline).toHaveValue('1.05')
  await expect(names(page)).toHaveText(['Ada', 'Cid'])
  await table(page).evaluate((element: Table) => {
    element.inlineFilters = false
    element.clearFilters()
  })
  await table(page).getByRole('button', { name: 'Filter Total' }).click()
  const value = table(page).locator('[part="filter"]').getByRole('spinbutton')
  await value.pressSequentially('1.04')
  await expect(value).toHaveValue('1.04')
  await table(page).locator('[part="filter"]').getByRole('button', { name: 'Apply' }).click()
  await expect(names(page)).toHaveText(['Bob'])
})

test('a row transaction keeps the unsaved changes of the other rows', async ({ page, renderScenario }) => {
  await setup(page, renderScenario, 'editable')
  for (const [from, to] of [
    ['Ada', 'Zed'],
    ['Bob', 'Yan'],
  ]) {
    await table(page).getByRole('gridcell', { name: from }).dblclick()
    const input = table(page).locator('.row--body').getByRole('textbox')
    await expect(input).toBeFocused()
    await input.fill(to)
    await input.press('Enter')
    await expect(table(page).getByRole('gridcell', { name: to })).toBeVisible()
  }
  const result = await table(page).evaluate(async (element: Table) => {
    const added = await element.addRow({ id: 'new', name: 'New', total: 0 })
    element.applyRowTransaction({ add: [{ id: '4', name: 'Dee', total: 4 }], update: [{ id: '2', name: 'Bob', total: 99 }], remove: ['3'] })
    await element.updateComplete
    const changes = element.getChanges()
    element.revertChanges()
    return { changes, isAdded: changes.added[0] === added, reverted: element.rows }
  })
  expect(result.changes.updated).toEqual([{ row: { ...ROWS[0], name: 'Zed' }, original: ROWS[0] }])
  expect(result.isAdded).toBe(true)
  expect(result.changes.removed).toEqual([])
  expect(result.reverted).toEqual([ROWS[0], { id: '2', name: 'Bob', total: 99 }, { id: '4', name: 'Dee', total: 4 }])
})

test('a view restored before the rows arrive opens on its page, and is never reported cut short', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table style="height:300px;width:500px" row-key="id" page-size="10" aria-label="Orders"></c2-table>')
  const result = await table(page).evaluate(async (element: Table) => {
    const rows = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }))
    element.rows = rows
    await element.updateComplete
    element.goToPage(5)
    await element.updateComplete
    const saved = element.getState()
    element.rows = []
    element.page = 1
    await element.updateComplete
    const reported: unknown[] = []
    element.addEventListener('state-change', (event) => {
      const { state } = (event as CustomEvent<TableStateChangeEventDetail>).detail
      reported.push([state.page, state.columns.length])
    })
    element.setState(saved)
    await element.updateComplete
    const waiting = element.getState()
    element.rows = rows
    await element.updateComplete
    return { saved, waiting, page: element.page, reported }
  })
  expect(result.saved.page).toBe(5)
  expect(result.waiting).toEqual(result.saved)
  expect(result.page).toBe(5)
  for (const entry of result.reported) expect(entry).toEqual([5, 1])
})

test('a filter whose code is still loading does not open over what the user pressed next', async ({ page, renderScenario }) => {
  let load = () => {}
  const held = new Promise<void>((resolve) => (load = resolve))
  await page.route(/table-filter/, async (route) => {
    await held
    await route.continue()
  })
  await renderScenario('<input aria-label="Elsewhere"><c2-table style="width:700px;height:300px" row-key="id" aria-label="Orders"></c2-table>')
  await table(page).evaluate((element: Table, [columns, rows]) => Object.assign(element, { columns, rows }), [COLUMNS, ROWS] as const)
  await table(page).getByRole('button', { name: 'Filter Name' }).click()
  await page.getByRole('textbox', { name: 'Elsewhere' }).click()
  const loaded = page.waitForResponse(/table-filter/)
  load()
  await loaded
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('textbox', { name: 'Elsewhere' })).toBeFocused()
  await expect(table(page).locator('[part="filter"]')).toHaveCount(0)
  await table(page).getByRole('button', { name: 'Filter Name' }).click()
  await expect(table(page).locator('[part="filter"]')).toBeVisible()
})

test('an open filter follows its column when another one is added in front', async ({ page, renderScenario }) => {
  await setup(page, renderScenario)
  await table(page).getByRole('button', { name: 'Filter Name' }).click()
  const popover = table(page).locator('[part="filter"]')
  await expect(popover).toBeVisible()
  await table(page).evaluate((element: Table) => (element.columns = [{ field: 'status', header: 'Status', width: '150px' }, ...element.columns!]))
  await expect.poll(() => order(page)).toEqual(['status', 'id', 'name', 'total'])
  await expect(popover).toBeVisible()
  expect(
    await popover.evaluate((node) => (node as HTMLElement & { anchor?: HTMLElement }).anchor?.closest<HTMLElement>('.cell--header')?.dataset.columnId),
  ).toBe('name')
  const gap = () =>
    table(page).evaluate((element) => {
      const left = (selector: string) => element.shadowRoot!.querySelector(selector)!.getBoundingClientRect().left
      return Math.round(left('.filter-popover') - left('[data-column-id="name"] .filter-button'))
    })
  await expect.poll(async () => Math.abs(await gap())).toBeLessThan(3)
})

test('a transaction settles the added and deleted rows it names', async ({ page, renderScenario }) => {
  await setup(page, renderScenario, 'editable')
  const result = await table(page).evaluate(async (element: Table) => {
    await element.addRow({ id: 'new', name: 'New', total: 0 })
    await element.deleteRows([element.rows[2]])
    element.applyRowTransaction({ add: [{ id: '3', name: 'Cid', total: 13 }], update: [{ id: 'new', name: 'Saved', total: 0 }] })
    await element.updateComplete
    const changes = element.getChanges()
    element.revertChanges()
    return { changes, ids: element.rows.map((row) => String(row.id)).sort() }
  })
  expect(result.changes).toEqual({ added: [], updated: [], removed: [] })
  expect(result.ids).toEqual(['1', '2', '3', 'new'])
})

test('columnState from the application still puts the columns it lists first', async ({ page, renderScenario }) => {
  await setup(page, renderScenario)
  await table(page).evaluate((element: Table) => (element.columnState = [{ id: 'total' }]))
  await expect.poll(() => order(page)).toEqual(['total', 'id', 'name'])
  await table(page).evaluate((element: Table) => {
    const columns = element.columns
    element.columns = []
    element.setColumnState([{ id: 'name' }])
    element.columns = columns
  })
  await expect.poll(() => order(page)).toEqual(['name', 'id', 'total'])
  // Assigning back what the table reports, as a controlled column state does, does not fix the order either.
  await table(page).evaluate((element: Table) => {
    element.columnState = []
    element.addEventListener('column-state-change', (event) => (element.columnState = structuredClone((event as CustomEvent).detail.columns)))
    element.setColumnVisibility('id', false)
    element.columns = [...element.columns!].reverse()
  })
  await expect.poll(() => order(page)).toEqual(['total', 'name'])
})

test('a view restored together with its rows reports the page it is on', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table style="height:300px;width:500px" row-key="id" page-size="10" aria-label="Orders"></c2-table>')
  const pages = await table(page).evaluate(async (element: Table) => {
    const rows = Array.from({ length: 30 }, (_, index) => ({ id: String(index) }))
    element.setState({ ...element.getState(), page: 5 })
    element.rows = rows
    await element.updateComplete
    const clamped = [element.page, element.getState().page]
    element.goToPage(2)
    return [...clamped, element.getState().page]
  })
  expect(pages).toEqual([3, 3, 2])
})

test('a page or a search set right after restoring a view wins over the saved page', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table style="height:300px;width:500px" row-key="id" page-size="10" aria-label="Orders"></c2-table>')
  const pages = await table(page).evaluate(async (element: Table) => {
    const rows = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }))
    const pages: number[] = []
    for (const next of [{ page: 1 }, { search: '1' }, {}]) {
      element.rows = []
      await element.updateComplete
      element.setState({ ...element.getState(), search: '', page: 2 })
      Object.assign(element, next)
      await element.updateComplete
      element.rows = rows
      await element.updateComplete
      pages.push(element.page)
    }
    return pages
  })
  expect(pages).toEqual([1, 1, 2])
})

test('a live update of the cell being edited is not written back by leaving it', async ({ page, renderScenario }) => {
  await setup(page, renderScenario, 'editable')
  await table(page).getByRole('gridcell', { name: 'Bob' }).dblclick()
  const input = table(page).locator('.row--body').getByRole('textbox')
  await expect(input).toHaveValue('Bob')
  await table(page).evaluate((element: Table) => void element.applyRowTransaction({ update: [{ id: '2', name: 'Rob', total: 1 }] }))
  await expect(input).toHaveValue('Rob')
  await page.keyboard.press('Tab')
  await expect(names(page)).toHaveText(['Ada', 'Rob', 'Cid'])
  expect(await table(page).evaluate((element: Table) => element.getChanges().updated)).toEqual([])
})
