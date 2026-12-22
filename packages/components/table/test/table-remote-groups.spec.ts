import { test, expect } from '../../../../tests/component-fixture'
import type { GroupTable } from '../src/group-table'
import type { TableRemoteGroupsResult } from '../src/table-types'

const markup = `<c2-group-table style="width:620px;height:340px" aria-label="Remote orders" row-key="id" group-by="region" selection="multiple" checkbox-selection bulk-select page-size="3" sortable>
  <c2-table-column field="name" width="2fr"></c2-table-column><c2-table-column field="region" hidden></c2-table-column><c2-table-column field="amount" format="number" summary="sum" width="120px"></c2-table-column>
</c2-group-table>`

test('server ranges, group counts and aggregates drive remote paging, selection and export', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    const rows = Array.from({ length: 7 }, (_, index) => ({ id: String(index), name: `Order ${index}`, region: index < 4 ? 'A' : 'B', amount: index + 1 }))
    const eligible = ['0', '2', '3', '4', '6']
    const groups: TableRemoteGroupsResult = {
      total: 7,
      summary: { amount: 28 },
      groups: [
        { key: 'a', field: 'region', value: 'A', start: 0, count: 4, selectableCount: 3, selectableKeys: ['0', '2', '3'], summary: { amount: 10 } },
        { key: 'b', field: 'region', value: 'B', start: 4, count: 3, selectableCount: 2, selectableKeys: ['4', '6'], summary: { amount: 18 } },
      ],
    }
    const requests: unknown[] = []
    element.dataSource = {
      getGroups: async (request) => {
        element.dataset.groupQuery = JSON.stringify({ ...request, signal: undefined })
        return groups
      },
      getRows: async (request) => {
        requests.push(request)
        element.dataset.requests = JSON.stringify(requests)
        const block = rows.slice(request.start, request.start + request.count)
        return { rows: block, total: rows.length, selectableKeys: block.map((row) => row.id).filter((key) => eligible.includes(key)) }
      },
      exportRows: async (request) => (request.scope === 'selected' ? rows.filter((row) => request.selectedKeys.includes(row.id)) : rows),
    }
  })
  await expect(table.locator('.row--body[data-row-key="0"]')).toBeVisible()
  await expect(table.locator('[part="group-count"]').first()).toHaveText('4')
  await expect(table.locator('[part~="summary-content-amount"]')).toHaveText('28')
  const metadata = await table.evaluate((element: GroupTable) => ({
    total: element.totalRows,
    pages: element.pageCount,
    groups: element.getGroups().map((group) => ({ key: group.key, count: group.count, complete: group.complete, sum: group.summary.amount })),
  }))
  expect(metadata).toEqual({
    total: 7,
    pages: 3,
    groups: [
      { key: 'a', count: 4, complete: false, sum: 10 },
      { key: 'b', count: 3, complete: false, sum: 18 },
    ],
  })
  expect(JSON.parse((await table.getAttribute('data-group-query'))!)).toMatchObject({
    groupBy: [{ field: 'region', sort: 'asc' }],
    aggregates: [{ id: 'amount', field: 'amount', aggregate: 'sum' }],
  })
  await expect(table.locator('.row--body[data-row-key="1"] c2-checkbox')).toHaveJSProperty('disabled', true)
  await table.locator('.row--group[data-group-key="a"] c2-checkbox').click()
  await expect(table).toHaveJSProperty('value', ['0', '2', '3'])
  expect(await table.evaluate((element: GroupTable) => element.getExportData({ scope: 'selected', columns: ['name'] }))).toMatchObject({
    rows: [['Order 0'], ['Order 2'], ['Order 3']],
  })
  await table.evaluate((element: GroupTable) => {
    element.page = 2
  })
  await expect(table.locator('.row--body[data-row-key="3"]')).toBeVisible()
  await expect(table.locator('.row--group:not(.row--group-echo)[data-group-key="b"]')).toBeVisible()
  expect(JSON.parse((await table.getAttribute('data-requests'))!).map((request: { start: number }) => request.start)).toEqual([0, 3])
  expect(await table.evaluate((element: GroupTable) => element.getExportData({ scope: 'page', columns: ['name'] }))).toMatchObject({
    rows: [['Order 2'], ['Order 3']],
  })
  await table.evaluate((element: GroupTable) => {
    element.selectAll()
  })
  await expect(table).toHaveJSProperty('value', ['0', '2', '3', '4', '6'])
  await expect(table).toHaveJSProperty('selectionScope', 'rows')
  await table.evaluate((element: GroupTable) => {
    element.collapseGroup('a')
    element.page = 1
  })
  await expect(table.locator('.row--group:not(.row--group-echo)[data-group-key="b"]')).toBeVisible()
  await expect(table.locator('.row--body[data-row-key="4"]')).toBeVisible()
  await expect.poll(() => table.evaluate((element: GroupTable) => element.pageCount)).toBe(2)
})

test('remote metadata cancellation ignores superseded queries and reports missing selection membership honestly', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    const result = (value: string): TableRemoteGroupsResult => ({
      total: 2,
      groups: [{ key: value, field: 'region', value, start: 0, count: 2, selectableCount: 1, summary: { amount: 3 } }],
      summary: { amount: 3 },
    })
    element.dataSource = {
      getGroups: async ({ search, signal }) => {
        if (!search) {
          await new Promise<void>((resolve) =>
            signal.addEventListener('abort', () => {
              element.dataset.aborted = 'true'
              resolve()
            }),
          )
          return result('Stale')
        }
        return result('Current')
      },
      getRows: async () => ({
        total: 2,
        rows: [
          { id: 'a', name: 'Allowed', region: 'Current', amount: 1 },
          { id: 'b', name: 'Blocked', region: 'Current', amount: 2 },
        ],
        selectableKeys: ['a'],
      }),
    }
  })
  await expect(table.locator('c2-spinner')).toBeVisible()
  await table.evaluate((element: GroupTable) => element.setSearch('Current'))
  await expect(table).toHaveAttribute('data-aborted', 'true')
  await expect(table.locator('[part="group-label"]')).toHaveText('Current')
  await expect(table.locator('.row--body[data-row-key="a"]')).toBeVisible()
  await expect(table.locator('.row--group c2-checkbox')).toHaveJSProperty('disabled', true)
  await expect(table.locator('.row--body[data-row-key="b"] c2-checkbox')).toHaveJSProperty('disabled', true)
  await table.evaluate((element: GroupTable) => element.selectAll())
  await expect(table).toHaveJSProperty('value', ['a'])
})

test('query changes while a remote grouped table is detached wait for reconnection', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    element.dataSource = {
      getGroups: async ({ search }) => {
        element.dataset.requests = String(Number(element.dataset.requests ?? 0) + 1)
        const key = search || 'Initial'
        return { total: 1, groups: [{ key, field: 'region', value: key, start: 0, count: 1, selectableCount: 1, summary: { amount: 1 } }] }
      },
      getRows: async () => ({ total: 1, rows: [{ id: 'a', name: 'Order', amount: 1 }] }),
    }
  })
  await expect(table.locator('[part="group-label"]')).toHaveText('Initial')
  const whileDetached = await table.evaluate(async (element: GroupTable) => {
    const parent = element.parentElement!
    element.setSearch('Reconnected')
    element.remove()
    while (!(await element.updateComplete)) {
      /* settle the disconnected update */
    }
    const count = Number(element.dataset.requests)
    parent.append(element)
    return count
  })
  expect(whileDetached).toBe(1)
  await expect(table.locator('[part="group-label"]')).toHaveText('Reconnected')
  await expect(table).toHaveAttribute('data-requests', '2')
})

test('remote grouping windows a very large group without materializing its record indices', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('page-size="3"', 'virtual="always" block-size="25"'))
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    const count = 1_000_000
    element.dataSource = {
      getGroups: async () => ({
        total: count,
        groups: [{ key: 'large', field: 'region', value: 'Large', start: 0, count, selectableCount: count, summary: { amount: count } }],
      }),
      getRows: async ({ start, count: size }) => ({
        total: count,
        rows: Array.from({ length: Math.min(size, count - start) }, (_, offset) => ({
          id: String(start + offset),
          name: `Order ${start + offset}`,
          amount: 1,
        })),
      }),
    }
  })
  await expect(table.locator('.row--body[data-row-key="0"]')).toBeVisible()
  expect(await table.evaluate((element: GroupTable) => element.rowCount)).toBe(1_000_001)
  expect(await table.locator('.row--body').count()).toBeLessThan(80)
  await table.evaluate((element: GroupTable) => element.collapseGroup('large'))
  await expect.poll(() => table.evaluate((element: GroupTable) => element.rowCount)).toBe(1)
})

test('nested remote groups derive parent selection from complete child keys', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('group-by="region"', 'group-by="region;status"'))
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    const rows = [
      { id: 'a', name: 'Acme', region: 'A', status: 'Open', amount: 10 },
      { id: 'b', name: 'Brio', region: 'A', status: 'Paid', amount: 20 },
    ]
    element.dataSource = {
      getGroups: async () => ({
        total: 2,
        summary: { amount: 30 },
        groups: [
          {
            key: 'A',
            field: 'region',
            value: 'A',
            start: 0,
            count: 2,
            selectableCount: 2,
            summary: { amount: 30 },
            children: [
              { key: 'A/Open', field: 'status', value: 'Open', start: 0, count: 1, selectableCount: 1, selectableKeys: ['a'], summary: { amount: 10 } },
              { key: 'A/Paid', field: 'status', value: 'Paid', start: 1, count: 1, selectableCount: 1, selectableKeys: ['b'], summary: { amount: 20 } },
            ],
          },
        ],
      }),
      getRows: async ({ start, count }) => ({ total: 2, rows: rows.slice(start, start + count) }),
    }
  })
  await expect(table.locator('.row--body[data-row-key="a"]')).toBeVisible()
  await table.locator('.row--group[data-group-key="A"] c2-checkbox').click()
  await expect(table).toHaveJSProperty('value', ['a', 'b'])
  await expect(table.locator('.row--group[data-group-key="A/Open"] c2-checkbox')).toHaveAttribute('checked', '')
  await table.evaluate((element: GroupTable) => element.collapseGroup('A'))
  await expect.poll(() => table.evaluate((element: GroupTable) => element.rowCount)).toBe(1)
})

test('invalid remote ranges and duplicate eligible keys are rejected before requesting rows', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    element.dataSource = {
      getGroups: async () => ({
        total: 2,
        groups: [
          { key: 'a', field: 'region', value: 'A', start: 0, count: 1, selectableCount: 1, selectableKeys: ['same'], summary: {} },
          { key: 'b', field: 'region', value: 'B', start: 1, count: 1, selectableCount: 1, selectableKeys: ['same'], summary: {} },
        ],
      }),
      getRows: async () => {
        element.dataset.fetched = 'true'
        return { rows: [] }
      },
    }
  })
  await expect(table.locator('[part="state"]')).toContainText('Invalid remote group metadata')
  await expect(table).not.toHaveAttribute('data-fetched')
})

test('remote computed column groups inherit sorting by stable column ID', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    const column = element.querySelector<HTMLElementTagNameMap['c2-table-column']>('[field="region"]')!
    column.columnId = 'region-display'
    element.groupBy = ['region-display']
    element.sortModel = [{ field: 'region', columnId: 'region-display', direction: 'desc' }]
    element.dataSource = {
      getGroups: async (request) => {
        element.dataset.groupQuery = JSON.stringify(request.groupBy)
        return { total: 1, groups: [{ key: 'a', field: 'region-display', value: 'A', start: 0, count: 1, selectableCount: 1, summary: {} }] }
      },
      getRows: async () => ({ total: 1, rows: [{ id: 'a', name: 'Acme', region: 'A', amount: 1 }] }),
    }
  })
  await expect(table.locator('.row--body[data-row-key="a"]')).toBeVisible()
  expect(JSON.parse((await table.getAttribute('data-group-query'))!)).toEqual([{ field: 'region-display', sort: 'desc' }])
})

test('page exports wait for group metadata and metadata errors survive page changes', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  const pending = await table.evaluate(async (element: GroupTable) => {
    element.dataSource = {
      getGroups: () => new Promise(() => {}),
      getRows: async () => {
        element.dataset.fetched = 'true'
        return { rows: [] }
      },
    }
    return element.getExportData({ scope: 'page' }).then(
      () => '',
      (error: Error) => error.message,
    )
  })
  expect(pending).toContain('Wait for the groups')
  await expect(table).not.toHaveAttribute('data-fetched')
  await table.evaluate((element: GroupTable) => {
    element.dataSource = {
      getGroups: async () => {
        throw new Error('Grouping unavailable')
      },
      getRows: async () => ({ rows: [] }),
    }
  })
  await expect(table.locator('[part="state"]')).toHaveText('Grouping unavailable')
  await table.evaluate((element: GroupTable) => {
    element.page = 2
  })
  await expect(table.locator('[part="state"]')).toHaveText('Grouping unavailable')
})

test('an unpaged group export omits collapsed records, including when expanded records are unloaded', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    element.pageSize = 0
    element.blockSize = 10
    element.virtual = 'always'
    const rows = Array.from({ length: 100 }, (_, index) => ({ id: String(index), name: `Order ${index}`, region: index < 40 ? 'A' : 'B', amount: index }))
    element.dataSource = {
      getGroups: async () => ({
        total: 100,
        groups: [
          { key: 'a', field: 'region', value: 'A', start: 0, count: 40, selectableCount: 40, summary: {} },
          { key: 'b', field: 'region', value: 'B', start: 40, count: 60, selectableCount: 60, summary: {} },
        ],
      }),
      getRows: async ({ start, count }) => ({ total: 100, rows: rows.slice(start, start + count) }),
      exportRows: async ({ scope }) => {
        element.dataset.exportScope = scope
        return rows
      },
    }
  })
  await expect(table.locator('.row--body[data-row-key="0"]')).toBeVisible()
  const result = await table.evaluate(async (element: GroupTable) => {
    element.collapseGroup('a')
    return element.getExportData({ scope: 'page', columns: ['name'] })
  })
  expect(result.rows).toEqual(Array.from({ length: 60 }, (_, index) => [`Order ${index + 40}`]))
  await expect(table).toHaveAttribute('data-export-scope', 'filtered')
})

test('wide remote grouped results keep row and column windows bounded across filtering, refresh and view restoration', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-group-table row-key="id" group-by="region" selection="multiple" checkbox-selection virtual="always" virtual-columns style="width:680px;height:340px" aria-label="Remote metrics"></c2-group-table>`,
  )
  const table = page.locator('c2-group-table')
  await table.evaluate((element: GroupTable) => {
    element.blockSize = 100
    element.headerGroups = [{ id: 'metrics', label: 'Metrics' }]
    element.columns = [
      { field: 'id', width: '100px', pinned: 'start' },
      { field: 'region', hidden: true },
      { field: 'status', width: '120px', filterable: true },
      ...Array.from({ length: 80 }, (_, index) => ({ id: `metric${index}`, field: 'amount', width: '90px', headerGroup: 'metrics' })),
      { id: 'total', field: 'amount', width: '110px', pinned: 'end', summary: 'sum' },
    ]
    const groupCount = 100
    let revision = 0
    let requests = 0
    const groupSize = (filters?: Record<string, { include?: string[] }>) => (filters?.status?.include?.includes('Open') ? 500 : 1000)
    element.dataSource = {
      getGroups: async ({ filters }) => {
        revision++
        const count = groupSize(filters)
        return {
          total: groupCount * count,
          groups: Array.from({ length: groupCount }, (_, index) => ({
            key: `region-${index}`,
            field: 'region',
            value: `Region ${index}`,
            start: index * count,
            count,
            selectableCount: count,
            summary: { total: count * revision },
          })),
          summary: { total: groupCount * count * revision },
        }
      },
      getRows: async ({ start, count, filters }) => {
        element.dataset.requests = String(++requests)
        const perGroup = groupSize(filters)
        const total = groupCount * perGroup
        return {
          total,
          rows: Array.from({ length: Math.min(count, total - start) }, (_, index) => {
            const position = start + index
            const group = Math.floor(position / perGroup)
            const offset = (position % perGroup) * (perGroup === 500 ? 2 : 1)
            return { id: String(group * 1000 + offset), region: `Region ${group}`, status: offset % 2 ? 'Closed' : 'Open', amount: revision }
          }),
        }
      },
    }
  })
  await expect(table.locator('.row--body[data-row-key="0"]')).toBeVisible()
  await expect(table.getByRole('treegrid')).toHaveAttribute('aria-rowcount', '100103')
  await table.evaluate((element: GroupTable) => element.scrollToIndex(75000))
  await expect(table.locator('.row--body[data-row-key="75000"]')).toBeVisible()
  await table.locator('.viewport').evaluate((viewport) => {
    viewport.scrollLeft = 4000
  })
  await expect(table.locator('.row--body[data-row-key="75000"] [data-column-id="metric45"]')).toBeVisible()
  const bounded = await table.evaluate((element: GroupTable) => ({
    rows: element.shadowRoot!.querySelectorAll('.row--body').length,
    cells: element.shadowRoot!.querySelectorAll('.row--body .cell').length,
    requests: Number(element.dataset.requests),
  }))
  expect(bounded.rows).toBeLessThan(45)
  expect(bounded.cells).toBeLessThan(700)
  expect(bounded.requests).toBeLessThan(10)
  await table.evaluate((element: GroupTable) => {
    element.setColumnFilter('status', { include: ['Open'] })
    element.value = ['0']
  })
  await expect(table.locator('.row--body[data-row-key="0"]')).toBeVisible()
  await expect(table).toHaveJSProperty('totalRows', 50000)
  await expect(table.locator('.row--body[data-row-key="0"] c2-checkbox')).toHaveAttribute('checked', '')
  const saved = await table.evaluate(async (element: GroupTable) => {
    const state = element.getState()
    element.collapseGroup('region-0')
    await element.updateComplete
    element.setState(state)
    element.refresh()
    return state
  })
  await expect(table.locator('.row--body[data-row-key="0"]')).toBeVisible()
  await expect(table.locator('.row--body[data-row-key="0"] [data-column-id="total"]')).toHaveText('3')
  await expect(table).toHaveJSProperty('value', saved.value)
  expect(await table.evaluate((element: GroupTable) => element.getState().filters)).toEqual(saved.filters)
})

test('cancelLoad stops group metadata until refresh', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  const host = page.locator('c2-group-table')
  await host.evaluate((table: GroupTable) => {
    let calls = 0
    table.dataSource = {
      async getGroups({ signal }) {
        table.dataset.calls = String(++calls)
        if (calls === 1)
          await new Promise<void>((resolve) =>
            signal.addEventListener('abort', () => {
              table.dataset.aborted = 'yes'
              resolve()
            }),
          )
        return { total: 0, groups: [], summary: { amount: 0 } }
      },
      async getRows() {
        return { total: 0, rows: [] }
      },
    }
  })
  await expect(host).toHaveAttribute('data-calls', '1')
  await host.evaluate((table: GroupTable) => table.cancelLoad())
  await expect(host).toHaveAttribute('data-aborted', 'yes')
  await expect(host).toHaveJSProperty('dataState', 'empty')
  await expect(host).toHaveAttribute('data-calls', '1')
  await host.evaluate((table: GroupTable) => table.refresh())
  await expect(host).toHaveAttribute('data-calls', '2')
  await expect(host).toHaveJSProperty('dataState', 'empty')
})
