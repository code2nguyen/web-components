import { test, expect } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'
import type { TableColumn } from '../src/table-column'
import type { GroupTable } from '../src/group-table'
import type { TreeTable } from '../src/tree-table'

const markup = `<c2-table row-key="id" sortable filterable selection="multiple" page-size="2" style="width:600px;height:340px" rows='[{"id":"a","name":"Acme","price":10,"quantity":3},{"id":"b","name":"Brio","price":12,"quantity":2},{"id":"c","name":"Cedar","price":9,"quantity":7},{"id":"d","name":"Delta","price":15,"quantity":1}]'>
  <c2-table-column field="name"></c2-table-column>
  <c2-table-column field="price" format="number"></c2-table-column>
  <c2-table-column field="quantity" format="number"></c2-table-column>
  <c2-table-column column-id="total" header="Total" filter-type="number" format="number" summary="sum"></c2-table-column>
</c2-table>`

test('malformed persisted view state is rejected before changing the active view', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const result = await page.locator('c2-table').evaluate(async (table: Table) => {
    table.value = ['a']
    table.setColumnFilter('price', { conditions: [{ type: 'number', operator: 'gte', value: 9 }] })
    await table.updateComplete
    const before = table.getState()
    const invalid = [
      { filters: { price: { conditions: 'invalid' } } },
      { advancedFilter: { op: 'and', rules: [null] } },
      { collapsedHeaderGroups: 'invalid' },
      { selectionScope: 'invalid' },
    ]
    let rejected = 0
    let changed = 0
    table.addEventListener('state-change', () => changed++)
    for (const patch of invalid) {
      try {
        table.setState({ ...before, ...patch } as typeof before)
      } catch (error) {
        if (error instanceof TypeError) rejected++
      }
    }
    await table.updateComplete
    return { rejected, changed, intact: JSON.stringify(before) === JSON.stringify(table.getState()) }
  })
  expect(result).toEqual({ rejected: 4, changed: 0, intact: true })
})

test('state round trips after recreation and restores the page, selection and new column defaults', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const result = await page.locator('c2-table').evaluate(async (table: Table) => {
    await table.updateComplete
    table.setColumnVisibility('quantity', false)
    table.pinColumn('price', 'end')
    table.setColumnFilter('price', { conditions: [{ type: 'number', operator: 'gte', value: 9 }] })
    table.sortModel = [{ field: 'price', direction: 'desc' }]
    table.setColumnFilter('quantity', { conditions: [{ type: 'number', operator: 'gte', value: 1 }] })
    table.search = 'a'
    table.searchColumns = ['name', 'quantity', 'rawNote']
    table.advancedFilter = {
      op: 'and',
      rules: [
        { field: 'quantity', operator: 'gte', value: 1 },
        { field: 'price', operator: 'gte', value: 9 },
      ],
    }
    table.value = ['c']
    table.expandedDetails = ['c']
    await table.updateComplete
    table.page = 2
    await table.updateComplete
    const state = table.getState()
    const next = table.cloneNode(true) as Table
    next.querySelector('[field="quantity"]')?.remove()
    const extra = document.createElement('c2-table-column') as TableColumn
    extra.field = 'newField'
    next.append(extra)
    next.setState(JSON.parse(JSON.stringify(state)))
    table.replaceWith(next)
    await next.updateComplete
    const restored = next.getState()
    let events = 0
    next.addEventListener('state-change', () => events++)
    next.search = 'Cedar'
    await next.updateComplete
    state.value.push('detached')
    return { state, restored, events, current: next.getState() }
  })
  expect(result.restored.columns.map((column) => column.id)).not.toContain('quantity')
  expect(result.restored.columns.find((column) => column.id === 'newField')?.hidden).toBe(false)
  expect(result.restored.columns.find((column) => column.id === 'price')?.pinned).toBe('end')
  expect(result.restored.page).toBe(2)
  expect(result.restored.value).toEqual(['c'])
  expect(result.restored.expandedDetails).toEqual(['c'])
  expect(result.restored.sort).toEqual(result.state.sort)
  expect(result.restored.search).toBe('a')
  expect(result.restored.searchColumns).toEqual(['name', 'rawNote'])
  expect(result.restored.filters.quantity).toBeUndefined()
  expect(result.restored.advancedFilter?.rules).toEqual([{ field: 'price', operator: 'gte', value: 9 }])
  expect(result.events).toBe(1)
  expect(result.current.page).toBe(1)
  expect(result.current.value).toEqual(['c'])
})

test('computed values participate in sorting, filtering, summaries and exports', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    element.querySelector<TableColumn>('[column-id="total"]')!.valueGetter = ({ row }) => Number(row.price) * Number(row.quantity)
    element.pageSize = 0
  })
  await table.locator('.row--header [data-column-id="total"]').click()
  await expect(table.locator('.row--body [data-column-id="total"]')).toHaveText(['15', '24', '30', '63'])
  await expect(table.locator('[part~="summary-content-total"]')).toContainText('132')
  const data = await table.evaluate(async (element: Table) => {
    element.setColumnFilter('total', { conditions: [{ type: 'number', operator: 'gt', value: 25 }] })
    return element.getExportData({ columns: ['name', 'total'] })
  })
  expect(data.rows).toEqual([
    ['Acme', 30],
    ['Cedar', 63],
  ])
  await expect(table.locator('.row--body [data-column-id="total"]')).toHaveText(['30', '63'])
})

test('exports cover filtered, selected and page scopes and escape formula-like cell text', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const result = await page.locator('c2-table').evaluate(async (table: Table) => {
    table.value = ['a', 'd']
    table.setColumnFilter('price', { conditions: [{ type: 'number', operator: 'lt', value: 15 }] })
    table.sortModel = [{ field: 'price', direction: 'asc' }]
    table.setColumnVisibility('quantity', false)
    const filtered = await table.getExportData()
    const selected = await table.getExportData({ scope: 'selected', columns: ['name'] })
    const currentPage = await table.getExportData({ scope: 'page', columns: ['name'] })
    const csv = await table.toCSV({ columns: ['name', 'price'], formatCell: ({ column }) => (column.field === 'name' ? '=SUM(1,2)' : -12) })
    const tsv = await table.toTSV({ columns: ['name'], includeHeaders: false, formatCell: () => 'a\tb' })
    return { filtered, selected, currentPage, csv, tsv }
  })
  expect(result.filtered.columns.map((column) => column.id)).toEqual(['name', 'price', 'total'])
  expect(result.filtered.rows.map((row) => row[0])).toEqual(['Cedar', 'Acme', 'Brio'])
  expect(result.selected.rows).toEqual([['Acme'], ['Delta']])
  expect(result.currentPage.rows).toEqual([['Cedar'], ['Acme']])
  expect(result.csv).toContain(`"'=SUM(1,2)",-12`)
  expect(result.tsv).toBe('"a\tb"\r\n"a\tb"\r\n"a\tb"')
})

test('complete remote exports delegate and a current page uses its own block', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const result = await page.locator('c2-table').evaluate(async (table: Table) => {
    const rows = table.rows
    table.dataSource = { getRows: async ({ start, count }) => ({ rows: rows.slice(start, start + count), total: rows.length }) }
    await table.updateComplete
    try {
      await table.toCSV()
    } catch (error) {
      if (!(error as Error).message.includes('unloaded rows')) throw error
    }
    let requested = ''
    table.dataSource.exportRows = async (request) => {
      requested = JSON.stringify(request)
      return rows
    }
    const all = await table.getExportData({ columns: ['name'] })
    table.page = 2
    const current = await table.getExportData({ scope: 'page', columns: ['name'] })
    return { current, all, requested }
  })
  expect(result.current.rows).toEqual([['Cedar'], ['Delta']])
  expect(result.all.rows).toHaveLength(4)
  expect(JSON.parse(result.requested)).toMatchObject({ scope: 'filtered', columns: [{ id: 'name' }] })
})

test('group and tree expansion is included in the saved view', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-group-table group-by="status" row-key="id" rows='[{"id":"a","status":"Open"}]'><c2-table-column field="status"></c2-table-column></c2-group-table>
    <c2-tree-table children-field="children" row-key="id" rows='[{"id":"p","children":[{"id":"c"}]}]'><c2-table-column field="id"></c2-table-column></c2-tree-table>`)
  const group = await page.locator('c2-group-table').evaluate(async (table: GroupTable) => {
    table.groupsCollapsed = true
    table.expandedGroups = []
    const state = table.getState()
    table.groupsCollapsed = false
    table.expandedGroups = undefined
    table.setState(state)
    await table.updateComplete
    return table.getState()
  })
  expect(group.groupsCollapsed).toBe(true)
  expect(group.expandedGroups).toEqual([])
  const tree = await page.locator('c2-tree-table').evaluate(async (table: TreeTable) => {
    table.expandedRows = ['p']
    const state = table.getState()
    table.expandedRows = []
    table.setState(state)
    await table.updateComplete
    return table.getState()
  })
  expect(tree.expandedRows).toEqual(['p'])
})

test('sorts two columns backed by the same field independently after reordering', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate(async (element: Table) => {
    const computed = element.querySelector<TableColumn>('[column-id="total"]')!
    computed.field = 'price'
    computed.valueGetter = ({ value }) => -Number(value)
    element.pageSize = 0
    element.setColumnState([{ id: 'total' }, { id: 'price' }])
    await element.updateComplete
  })
  await table.locator('.row--header [data-column-id="price"]').click()
  await expect(table.locator('.row--body [data-column-id="price"]')).toHaveText(['9', '10', '12', '15'])
  expect(await table.evaluate((element: Table) => element.sortModel)).toEqual([{ columnId: 'price', field: 'price', direction: 'asc' }])
  await table.locator('.row--header [data-column-id="total"]').click()
  await expect(table.locator('.row--body [data-column-id="price"]')).toHaveText(['15', '12', '10', '9'])
  expect(await table.evaluate((element: Table) => element.sortModel)).toEqual([{ columnId: 'total', field: 'price', direction: 'asc' }])
})

test('remote select all delegates unloaded records even with an explicit loaded selection', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const result = await page.locator('c2-table').evaluate(async (table: Table) => {
    const rows = table.rows
    let requested = ''
    table.dataSource = {
      getRows: async ({ start, count }) => ({ rows: rows.slice(start, start + count), total: rows.length }),
      exportRows: async (request) => {
        requested = JSON.stringify(request)
        return rows
      },
    }
    table.value = ['a', 'b']
    table.selectionScope = 'all'
    const data = await table.getExportData({ scope: 'selected', columns: ['name'] })
    return { requested, data }
  })
  expect(result.data.rows).toHaveLength(4)
  expect(JSON.parse(result.requested)).toMatchObject({ scope: 'selected', selectionScope: 'all', selectedKeys: ['a', 'b'] })
})

test('export does not treat an unconfirmed full remote block as a complete result', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-table')
  await table.evaluate(async (element: Table) => {
    const rows = element.rows
    element.dataSource = { getRows: async ({ start, count }) => ({ rows: rows.slice(start, start + count) }) }
    await element.updateComplete
  })
  await expect(table.locator('.row--body')).toHaveCount(2)
  const error = await table.evaluate(async (element: Table) => {
    try {
      await element.toCSV()
      return ''
    } catch (error) {
      return String(error)
    }
  })
  expect(error).toContain('unloaded rows')
})

test('selection consumers retain selected records hidden by a filter', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const result = await page.locator('c2-table').evaluate(async (element: Table) => {
    element.value = ['a', 'd']
    element.setSearch('Acme')
    await element.updateComplete
    return element.getSelectedRows().map((row) => row.id)
  })
  expect(result).toEqual(['a', 'd'])
})

test('selected tree exports retain the rollups of parents hidden by a filter', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-tree-table row-key="id" children-field="children" tree-expanded selection="multiple" style="height:240px" rows='[{"id":"a","name":"Parent A","children":[{"id":"a1","name":"First","amount":10},{"id":"a2","name":"Second","amount":20}]},{"id":"b","name":"Parent B","amount":5}]'><c2-table-column field="name"></c2-table-column><c2-table-column field="amount" rollup="sum"></c2-table-column></c2-tree-table>`,
  )
  const result = await page.locator('c2-tree-table').evaluate(async (element: TreeTable) => {
    element.value = ['a']
    element.setSearch('Parent B')
    await element.updateComplete
    return element.getExportData({ scope: 'selected', columns: ['name', 'amount'] })
  })
  expect(result.rows).toEqual([['Parent A', 30]])
})

test('changing a remote query never implicitly selects an unrelated result for export', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('selection="multiple"', 'selection="multiple" bulk-select'))
  const table = page.locator('c2-table')
  await table.evaluate((element: Table) => {
    const rows = element.rows
    element.dataSource = {
      getRows: async ({ start, count, search }) => {
        const filtered = search ? rows.filter((row) => String(row.name).includes(search)) : rows
        return { rows: filtered.slice(start, start + count), total: filtered.length }
      },
      exportRows: async (request) => {
        if (request.scope !== 'selected' || request.selectionScope !== 'rows') throw new Error('Unrelated result selected')
        return rows.filter((row) => request.selectedKeys.includes(String(row.id)))
      },
    }
  })
  await expect(table.locator('.row--body[data-row-key="a"]')).toBeVisible()
  await table.evaluate((element: Table) => element.selectAll())
  await expect(table).toHaveJSProperty('selectionScope', 'all')
  await table.evaluate((element: Table) => element.setSearch('Cedar'))
  await expect(table.locator('.row--body[data-row-key="c"]')).toBeVisible()
  await expect(table).toHaveJSProperty('selectionScope', 'rows')
  await expect(table.locator('.row--body[data-row-key="c"]')).toHaveAttribute('aria-selected', 'false')
  const selected = await table.evaluate((element: Table) => element.getExportData({ scope: 'selected', columns: ['name'] }))
  expect(selected.rows).toEqual([['Acme'], ['Brio']])
})
