import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'
import type { TableRow } from '../src/table-types'

const markup = `<c2-table row-key="id" style="width:540px;height:340px" aria-label="Wide table" virtual="always" virtual-columns></c2-table>`

test('pixel-width headers and rows respect column gaps on the exported grid part', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.addStyleTag({ content: 'c2-table::part(grid) { column-gap: 8px; }' })
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = [
      { field: 'id', width: '100px' },
      { field: 'name', width: '120px' },
      { field: 'score', width: '90px' },
    ]
    element.rows = [{ id: '1', name: 'Ada', score: 42 }]
  })
  await expect(table.locator('.row--body')).toHaveCount(1)
  const gaps = await table.evaluate((element: Table) => {
    const root = element.shadowRoot!
    return ['.row--header', '.row--body'].map((selector) => {
      const cells = root.querySelector(selector)!.querySelectorAll('[data-column-id]')
      return cells[1].getBoundingClientRect().left - cells[0].getBoundingClientRect().right
    })
  })
  expect(gaps).toEqual([8, 8])
})

test('virtual columns follow actual widths when an application styles the grid part', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.addStyleTag({ content: 'c2-table::part(grid) { grid-template-columns: repeat(60, 200px); }' })
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = Array.from({ length: 60 }, (_, index) => ({ field: `m${index}`, width: '100px' }))
    element.rows = [{ m30: 'visible', m40: 'resized' }]
  })
  const viewport = table.locator('.viewport')
  await expect(table.locator('.cell--header[data-column-id="m0"]')).toBeVisible()
  await viewport.evaluate((element) => (element.scrollLeft = 6000))
  await expect(table.locator('.row--body [data-column-id="m30"]')).toBeInViewport()
  await page.addStyleTag({ content: 'c2-table::part(grid) { grid-template-columns: repeat(60, 150px); column-gap: 50px; }' })
  await viewport.evaluate((element) => (element.scrollLeft = 8000))
  await expect(table.locator('.row--body [data-column-id="m40"]')).toBeInViewport()
  await page.addStyleTag({ content: 'c2-table::part(grid) { grid-template-columns: repeat(60, 150px); column-gap: 0; }' })
  await viewport.evaluate((element) => (element.scrollLeft = 6000))
  await expect(table.locator('.row--body [data-column-id="m40"]')).toBeInViewport()
})

test('percentage grid gaps align grouped headers with the body', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.addStyleTag({ content: 'c2-table::part(grid) { column-gap: 5%; }' })
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.headerGroups = [{ id: 'group', label: 'Grouped columns' }]
    element.columns = Array.from({ length: 10 }, (_, index) => ({ field: `m${index}`, width: '100px', headerGroup: 'group' }))
    element.rows = [{ m0: 'first', m1: 'second' }]
  })
  await expect.poll(() => table.locator('.row--header').evaluate((row) => getComputedStyle(row).gridTemplateColumns)).toContain('subgrid')
  const offsets = await table.evaluate((element: Table) => {
    const root = element.shadowRoot!
    return ['.cell--header[data-column-id="m1"]', '.row--body [data-column-id="m1"]'].map(
      (selector) => root.querySelector(selector)!.getBoundingClientRect().left,
    )
  })
  expect(Math.abs(offsets[0] - offsets[1])).toBeLessThan(0.5)
})

test('pixel-width headers stay aligned when an application styles row padding', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await page.addStyleTag({ content: 'c2-table::part(row) { padding-inline-start: 12px; }' })
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = Array.from({ length: 10 }, (_, index) => ({ field: `m${index}`, width: '100px' }))
    element.rows = [{ m1: 'second column' }]
  })
  await expect(table.locator('.row--body')).toHaveCount(1)
  const offsets = await table.evaluate((element: Table) => {
    const root = element.shadowRoot!
    return ['.cell--header[data-column-id="m1"]', '.row--body [data-column-id="m1"]'].map(
      (selector) => root.querySelector(selector)!.getBoundingClientRect().left,
    )
  })
  expect(Math.abs(offsets[0] - offsets[1])).toBeLessThan(0.5)
})

test('scrollToIndex uses the latest uniform row height straight after updateComplete', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = [{ field: 'id', width: '100px' }]
    element.rows = Array.from({ length: 500 }, (_, id) => ({ id }))
  })
  await expect(table.locator('.row--body[data-line="0"]')).toBeVisible()
  await table.evaluate(async (element: Table) => {
    element.rowStyle = () => ({ height: '60px' })
    await element.updateComplete
    element.scrollToIndex(300)
  })
  await expect(table.locator('.row--body[data-line="300"]')).toBeInViewport()
  await table.evaluate(async (element: Table) => {
    element.rowStyle = () => ({ height: '90px' })
    await element.updateComplete
    element.scrollToIndex(499)
  })
  await expect(table.locator('.row--body[data-line="499"]')).toBeInViewport()
  await table.evaluate(async (element: Table) => {
    element.rowStyle = () => ({ height: '70px' })
    await element.updateComplete
    element.scrollToIndex(300)
    element.setColumnFilter('id', { conditions: [{ type: 'number', operator: 'gte', value: 100 }] })
  })
  await expect(table.locator('.row--body[data-line="0"]')).toContainText('100')
  await expect.poll(() => table.locator('.viewport').evaluate((viewport) => viewport.scrollTop)).toBe(0)
})

test('pixel tracks stay aligned after visibility, schema, resize and flexible track changes', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = [
      { field: 'id', width: '100px', pinned: 'start' },
      ...Array.from({ length: 20 }, (_, index) => ({ field: `m${index}`, width: '90px' })),
      { field: 'total', width: '100px', pinned: 'end' },
    ]
    element.rows = Array.from({ length: 100 }, (_, id) => ({ id, total: id * 10 }))
  })
  const aligned = () =>
    table.evaluate((element: Table) => {
      const root = element.shadowRoot!
      const headers = root.querySelectorAll<HTMLElement>('.cell--header[data-column-id]')
      const rects = new Map(Array.from(headers, (header) => [header.dataset.columnId, header.getBoundingClientRect()]))
      const row = root.querySelector('.row--body')!
      return Array.from(row.querySelectorAll<HTMLElement>('[data-column-id]')).every((cell) => {
        const header = rects.get(cell.dataset.columnId)!
        const body = cell.getBoundingClientRect()
        return Math.abs(header.left - body.left) < 0.5 && Math.abs(header.width - body.width) < 0.5
      })
    })
  const header = (id: string) => table.locator(`.cell--header[data-column-id="${id}"]`)
  await expect(header('m0')).toBeVisible()
  await expect.poll(aligned).toBe(true)
  await table.evaluate((element: Table) => element.setColumnVisibility('m0', false))
  await expect(header('m0')).toHaveCount(0)
  await expect.poll(aligned).toBe(true)
  await table.evaluate((element: Table) => {
    element.setColumnVisibility('m0', true)
    element.columns = [...element.columns!, { field: 'added', width: '110px' }]
    element.setColumnState(element.getColumnState().map((state) => (state.id === 'id' ? { ...state, width: 140 } : state)))
  })
  await expect(header('m0')).toBeVisible()
  await expect(header('added')).toHaveCount(1)
  await expect.poll(async () => (await header('id').boundingBox())?.width).toBe(140)
  await expect.poll(aligned).toBe(true)
  await table.locator('.viewport').evaluate((viewport) => (viewport.scrollLeft = 1200))
  await expect(table.locator('.row--body').first().locator('[data-column-id="m13"]')).toBeVisible()
  await expect.poll(aligned).toBe(true)
  await table.evaluate((element: Table) => {
    element.columns = element
      .columns!.filter((column) => column.field !== 'added')
      .map((column) => (column.field === 'm13' ? { ...column, width: '1fr' } : column))
  })
  await expect(header('added')).toHaveCount(0)
  await expect.poll(aligned).toBe(true)
})

test('small scrolls reuse a buffered window and jumps mount the visible rows and columns', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = Array.from({ length: 60 }, (_, index) => ({ field: `m${index}`, width: '100px' }))
    element.rows = Array.from({ length: 500 }, (_, id) => ({ id }))
  })
  const viewport = table.locator('.viewport')
  await expect(table.locator('.row--body[data-line="0"]')).toBeVisible()
  const range = () =>
    table.evaluate((element: Table) => ({ start: element.renderedRange.start, end: element.renderedRange.end, columns: element.renderedRange.columnIds }))
  const before = await range()
  await viewport.evaluate(async (element) => {
    element.scrollTop = 18
    element.scrollLeft = 20
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  expect(await range()).toEqual(before)
  await viewport.evaluate((element) => {
    element.scrollTop = 3600
    element.scrollLeft = 3000
  })
  await expect(table.locator('.row--body[data-line="102"] [data-column-id="m32"]')).toBeVisible()
  await expect.poll(async () => (await range()).start).toBeGreaterThan(0)
  await table.evaluate((element: Table) => {
    element.style.setProperty('--c2-table__row--height', '60px')
  })
  // The border may add a pixel to the CSS row height. The scrollbar proves the observer updated the spacers.
  await expect.poll(() => viewport.evaluate((element) => element.scrollHeight)).toBeGreaterThan(30_000)
  await table.evaluate((element: Table) => element.scrollToIndex(300))
  await expect(table.locator('.row--body[data-line="300"]')).toBeInViewport()
})

test('scaled scrolling adjusts spacers without replacing a buffered window and filters from the first row', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.columns = [
      { field: 'id', width: '100px' },
      { field: 'score', width: '100px', filterType: 'number' },
    ]
    element.rows = Array.from({ length: 250_000 }, (_, id) => ({ id, score: id }))
  })
  await table.evaluate((element: Table) => element.scrollToIndex(125_000))
  await expect(table.locator('.row--body[data-line="125000"]')).toBeInViewport()
  const snapshot = () =>
    table.evaluate((element: Table) => {
      const root = element.shadowRoot!
      const viewport = root.querySelector<HTMLElement>('.viewport')!
      return {
        start: element.renderedRange.start,
        end: element.renderedRange.end,
        top: root.querySelector<HTMLElement>('.spacer--top')!.getBoundingClientRect().height,
        height: viewport.scrollHeight,
      }
    })
  const before = await snapshot()
  await table.locator('.viewport').evaluate((viewport) => (viewport.scrollTop += 60))
  await expect.poll(async () => (await snapshot()).top).toBeLessThan(before.top)
  const after = await snapshot()
  expect(after.start).toBe(before.start)
  expect(after.end).toBe(before.end)
  expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1)
  await table.evaluate(async (element: Table) => {
    element.requestUpdate()
    await element.updateComplete
  })
  expect(await snapshot()).toEqual(after)
  await table.evaluate((element: Table) => {
    element.setColumnFilter('score', { conditions: [{ type: 'number', operator: 'gte', value: 249_980 }] })
  })
  await expect(table.locator('.row--body[data-line="0"]')).toContainText('249980')
  await expect(table).toHaveJSProperty('rowCount', 20)
  await expect.poll(() => table.locator('.viewport').evaluate((viewport) => viewport.scrollTop)).toBe(0)
})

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
