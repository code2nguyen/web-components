import type { Page } from '@playwright/test'
import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'
import type { TableColumn } from '../src/table-column'

const ORDERS = [
  { id: 'O1', customer: 'Acme', status: 'Paid', total: 120 },
  { id: 'O2', customer: 'Nordlys', status: 'Open', total: 80 },
  { id: 'O3', customer: 'Brio', status: 'Paid', total: 310 },
  { id: 'O4', customer: 'Kiwi', status: 'Overdue', total: 45 },
  { id: 'O5', customer: 'Halcyon', status: '', total: 60 },
]

const orders = (attributes = '') =>
  `<c2-table style="height:340px;width:560px" row-key="id" aria-label="Orders" rows='${JSON.stringify(ORDERS)}' ${attributes}>
  <c2-table-column field="customer" header="Customer" width="160px"></c2-table-column>
  <c2-table-column field="status" header="Status" width="160px" filterable></c2-table-column>
  <c2-table-column field="total" header="Total" width="120px" align="end" format="number"></c2-table-column>
</c2-table>`

const table = (page: Page) => page.locator('c2-table')
const customers = (page: Page) => table(page).locator('[part~="cell-customer"]')
const filterButton = (page: Page) => table(page).getByRole('button', { name: 'Filter Status' })
const popover = (page: Page) => table(page).locator('[part="filter"]')

async function pauseFilterClock(page: Page) {
  const time = new Date('2026-12-20T12:00:00Z')
  await page.clock.install({ time: time.getTime() - 1000 })
  await page.clock.pauseAt(time)
}

test('typed filters, global search and an advanced condition tree share one row model', async ({ page, renderScenario }) => {
  await renderScenario(orders(`search="acme" filters='{"total":{"conditions":[{"operator":"gte","type":"number","value":100}]}}'`))
  await expect(customers(page)).toHaveText(['Acme'])
  await table(page).evaluate((element: Table) => {
    element.setSearch('')
    element.setAdvancedFilter({
      op: 'or',
      rules: [
        { field: 'customer', operator: 'eq', value: 'Brio' },
        { field: 'customer', operator: 'eq', value: 'Kiwi' },
      ],
    })
  })
  await expect(customers(page)).toHaveText(['Brio'])
  await table(page).evaluate((element: Table) => element.clearFilters())
  await expect(customers(page)).toHaveCount(5)
})

test('numeric popover applies a range and inline filters are opt-in and synchronized', async ({ page, renderScenario }) => {
  await renderScenario(orders().replace('format="number"', 'format="number" filter-type="number"'))
  await expect(table(page).locator('[part="inline-filter-row"]')).toHaveCount(0)
  await table(page).getByRole('button', { name: 'Filter Total' }).click()
  await popover(page).getByRole('combobox', { name: 'Condition', exact: true }).selectOption('between')
  await popover(page).getByRole('spinbutton', { name: 'From', exact: true }).fill('100')
  await popover(page).getByRole('spinbutton', { name: 'To', exact: true }).fill('200')
  await popover(page).getByRole('button', { name: 'Apply' }).click()
  await expect(customers(page)).toHaveText(['Acme'])
  await table(page).evaluate((element: Table) => {
    element.inlineFilters = true
  })
  await expect(table(page).locator('[part="inline-filter-row"]')).toBeVisible()
  await expect(table(page).locator('[part="inline-filter-row"]').getByRole('button', { name: 'Filter Total' })).toContainText('Between 100 – 200')
  await table(page).evaluate((element: Table) => element.clearColumnFilter('total'))
  await table(page).locator('[part="inline-filter-row"]').getByRole('spinbutton', { name: 'Filter Total' }).fill('100')
  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
  await accessible(page)
})

test('custom filter and inline slots can drive the same applied column filter', async ({ page, renderScenario }) => {
  await renderScenario(
    orders('inline-filters').replace(
      '</c2-table>',
      '<button slot="filter:status">Paid only</button><button slot="inline-filter:status">Overdue only</button></c2-table>',
    ),
  )
  await table(page).evaluate((element: Table) => {
    element.querySelector('[slot="filter:status"]')?.addEventListener('click', () => element.setColumnFilter('status', { include: ['Paid'] }))
    element.querySelector('[slot="inline-filter:status"]')?.addEventListener('click', () => element.setColumnFilter('status', { include: ['Overdue'] }))
  })
  await table(page)
    .getByRole('columnheader', { name: /Status/ })
    .focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect(table(page).getByRole('button', { name: 'Paid only' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
  await page.keyboard.press('Escape')
  await table(page).getByRole('button', { name: 'Overdue only' }).click()
  await expect(customers(page)).toHaveText(['Kiwi'])
})

test('typed popover and inline filter controls use the application language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${orders('inline-filters').replace('header="Customer"', 'header="Customer" filter-type="text"')}</div>`)
  await expect(table(page).getByRole('searchbox', { name: 'Filtrer Customer' })).toHaveAttribute('placeholder', 'Contient…')
  await table(page).getByRole('button', { name: 'Filtrer Customer' }).click()
  await expect(popover(page).getByRole('option', { name: 'Contient', exact: true })).toBeAttached()
  await expect(popover(page).getByRole('button', { name: 'Appliquer', exact: true })).toBeVisible()
  await expect(popover(page).getByRole('button', { name: 'Ajouter une condition' })).toBeVisible()
})

test('a custom column predicate participates in inline conditions and facet counts', async ({ page, renderScenario }) => {
  await renderScenario(orders('inline-filters').replace('header="Customer"', 'header="Customer" filter-type="text"').replace('Brio', 'Brío'))
  await table(page).evaluate((element: Table) => {
    const column = element.querySelector<TableColumn>('[field="customer"]')!
    const normalize = (value: unknown) =>
      String(value ?? '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
    column.filterPredicate = ({ value, condition }) => (condition.operator === 'contains' ? normalize(value).includes(normalize(condition.value)) : undefined)
  })
  await table(page).getByRole('searchbox', { name: 'Filter Customer' }).fill('brio')
  await expect(customers(page)).toHaveText(['Brío'])
  await filterButton(page).click()
  await expect(popover(page).getByRole('checkbox', { name: /Paid/ })).toHaveCount(1)
  await expect(popover(page).getByRole('checkbox')).toHaveCount(1)
})

test('custom valueless operators work in column conditions and the advanced tree', async ({ page, renderScenario }) => {
  await renderScenario(orders())
  await table(page).evaluate((element: Table) => {
    const column = element.querySelector<TableColumn>('[field="customer"]')!
    column.filterPredicate = ({ row, condition }) => (condition.operator === 'paid_customer' ? row.status === 'Paid' : undefined)
    element.setColumnFilter('customer', { conditions: [{ operator: 'paid_customer' }] })
  })
  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
  await table(page).evaluate((element: Table) => {
    element.clearFilters()
    element.setAdvancedFilter({ op: 'and', rules: [{ field: 'customer', operator: 'paid_customer' }] })
  })
  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
})

test('advanced rules infer numeric operands when a column has no format hint', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" rows='[{"id":"a","amount":2},{"id":"b","amount":10},{"id":"c","amount":100}]'><c2-table-column field="amount"></c2-table-column></c2-table>`,
  )
  await table(page).evaluate((element: Table) => element.setAdvancedFilter({ op: 'and', rules: [{ field: 'amount', operator: 'gt', value: 9 }] }))
  await expect(table(page).locator('.row--body')).toHaveText(['10', '100'])
})

test('untyped timestamp equality preserves the time component', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" rows='[{"id":"a","timestamp":"2026-12-20T08:00:00Z"},{"id":"b","timestamp":"2026-12-20T10:00:00Z"}]'><c2-table-column field="timestamp"></c2-table-column></c2-table>`,
  )
  await table(page).evaluate((element: Table) => element.setColumnFilter('timestamp', { conditions: [{ operator: 'eq', value: '2026-12-20T08:00:00Z' }] }))
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-20T08:00:00Z'])
  await table(page).evaluate((element: Table) => {
    element.clearFilters()
    element.setAdvancedFilter({ op: 'and', rules: [{ field: 'timestamp', operator: 'eq', value: '2026-12-20T10:00:00Z' }] })
  })
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-20T10:00:00Z'])
  await table(page).evaluate((element: Table) => {
    element.querySelector<TableColumn>('c2-table-column')!.filterType = 'date'
    element.setAdvancedFilter({ op: 'and', rules: [{ field: 'timestamp', operator: 'eq', value: '2026-12-20' }] })
  })
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-20T08:00:00Z', '2026-12-20T10:00:00Z'])
})

test('a date editor displays the calendar day of a restored timestamp operand', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" filters='{"timestamp":{"conditions":[{"operator":"before","value":"2026-12-20T08:00:00Z"}]}}' rows='[{"id":"a","timestamp":"2026-12-19T08:00:00Z"},{"id":"b","timestamp":"2026-12-20T10:00:00Z"}]'><c2-table-column field="timestamp" filter-type="auto"></c2-table-column></c2-table>`,
  )
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-19T08:00:00Z'])
  await table(page).getByRole('button', { name: 'Filter Timestamp' }).click()
  await expect(popover(page).getByLabel('Value', { exact: true })).toHaveValue('2026-12-20')
  await expect(popover(page).getByRole('combobox', { name: 'Condition' })).toHaveValue('before')
})

test('ordered date-only rules compare unformatted timestamps by calendar day', async ({ page, renderScenario }) => {
  const dates = ['2026-12-19T08:00:00Z', '2026-12-20T08:00:00Z', '2026-12-21T08:00:00Z']
  await renderScenario(
    `<c2-table row-key="id" rows='${JSON.stringify(dates.map((timestamp, id) => ({ id, timestamp })))}'><c2-table-column field="timestamp"></c2-table-column></c2-table>`,
  )
  for (const [operator, expected] of [
    ['lt', [dates[0]]],
    ['lte', dates.slice(0, 2)],
    ['gt', [dates[2]]],
    ['gte', dates.slice(1)],
  ] as const) {
    await table(page).evaluate(
      (element: Table, operator) => element.setAdvancedFilter({ op: 'and', rules: [{ field: 'timestamp', operator, value: '2026-12-20' }] }),
      operator,
    )
    await expect(table(page).locator('.row--body')).toHaveText([...expected])
  }
  await table(page).evaluate((element: Table) =>
    element.setAdvancedFilter({ op: 'and', rules: [{ field: 'timestamp', operator: 'between', value: ['2026-12-20', '2026-12-21'] }] }),
  )
  await expect(table(page).locator('.row--body')).toHaveText(dates.slice(1))
})

test('date-like choices are matched as literal IDs in an untyped advanced filter', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" rows='[{"id":"a","choice":"2026-12-20"},{"id":"b","choice":"2026-12-20T08:00:00Z"},{"id":"c","choice":"2026-12-21"}]'><c2-table-column field="choice"></c2-table-column></c2-table>`,
  )
  await table(page).evaluate((element: Table) => element.setAdvancedFilter({ op: 'and', rules: [{ field: 'choice', operator: 'eq', value: '2026-12-20' }] }))
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-20'])
  await table(page).evaluate((element: Table) =>
    element.setAdvancedFilter({ op: 'and', rules: [{ field: 'choice', operator: 'in', value: ['2026-12-20', '2026-12-21'] }] }),
  )
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-20', '2026-12-21'])
  await table(page).evaluate((element: Table) =>
    element.setAdvancedFilter({ op: 'and', rules: [{ field: 'choice', operator: 'not_in', value: ['2026-12-20', '2026-12-21'] }] }),
  )
  await expect(table(page).locator('.row--body')).toHaveText(['2026-12-20T08:00:00Z'])
})

test('editing an inferred numeric condition keeps its numeric editor and comparison', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" filters='{"amount":{"conditions":[{"operator":"gt","value":9}]}}' rows='[{"id":"a","amount":2},{"id":"b","amount":10},{"id":"c","amount":100}]'><c2-table-column field="amount" filter-type="auto"></c2-table-column></c2-table>`,
  )
  await expect(table(page).locator('.row--body')).toHaveText(['10', '100'])
  await table(page).getByRole('button', { name: 'Filter Amount' }).click()
  await expect(popover(page).getByRole('combobox', { name: 'Condition' })).toHaveValue('gt')
  await popover(page).getByRole('spinbutton', { name: 'Value' }).fill('10')
  await popover(page).getByRole('button', { name: 'Apply' }).click()
  await expect(table(page).locator('.row--body')).toHaveText(['100'])
})

test('custom predicates receive the original untyped condition', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" rows='[{"id":"a","amount":2},{"id":"b","amount":100}]'><c2-table-column field="amount"></c2-table-column></c2-table>`,
  )
  await table(page).evaluate((element: Table) => {
    element.querySelector<TableColumn>('c2-table-column')!.filterPredicate = ({ value, condition }) =>
      condition.type === undefined ? value === 100 : undefined
    element.setColumnFilter('amount', { conditions: [{ operator: 'eq', value: 2 }] })
  })
  await expect(table(page).locator('.row--body')).toHaveText(['100'])
})

test('restored inline and popover selects show the applied condition', async ({ page, renderScenario }) => {
  await renderScenario(
    orders(
      `inline-filters filters='{"status":{"include":["Paid"]},"total":{"op":"or","conditions":[{"type":"number","operator":"between","value":[100,200]},{"type":"number","operator":"gt","value":300}]}}'`,
    ).replace('header="Total"', 'header="Total" filter-type="number"'),
  )
  const inlineStatus = table(page).locator('[part="inline-filter-row"]').getByRole('combobox', { name: 'Filter Status' })
  await expect(inlineStatus).toHaveValue('Paid')
  await table(page).getByRole('button', { name: 'Filter Total' }).first().click()
  await expect(popover(page).locator('select')).toHaveCount(3)
  await expect(popover(page).locator('select').nth(0)).toHaveValue('between')
  await expect(popover(page).locator('select').nth(1)).toHaveValue('or')
  await expect(popover(page).locator('select').nth(2)).toHaveValue('gt')
  await page.keyboard.press('Escape')
  await table(page).evaluate((element: Table) => element.setColumnFilter('status', { include: ['Overdue'] }))
  await expect(inlineStatus).toHaveValue('Overdue')
})

test('searching formatted values shares one formatter across the dataset', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table row-key="id" virtual="always" style="height:240px"><c2-table-column field="amount" format="currency" locale="en-US" width="140px"></c2-table-column></c2-table>`,
  )
  const constructors = await table(page).evaluate(async (element: Table) => {
    element.rows = Array.from({ length: 5000 }, (_, index) => ({ id: String(index), amount: index }))
    await element.updateComplete
    const original = Intl.NumberFormat
    let calls = 0
    Intl.NumberFormat = new Proxy(original, {
      construct(target, args) {
        calls++
        return Reflect.construct(target, args)
      },
    })
    try {
      element.setSearch('$1,234.00')
      await element.updateComplete
      return calls
    } finally {
      Intl.NumberFormat = original
    }
  })
  await expect(table(page).locator('.row--body')).toHaveCount(1)
  await expect(table(page).locator('.row--body')).toContainText('$1,234.00')
  expect(constructors).toBeLessThan(100)
})

test('a late custom filter slot enables its header and removing it closes the popover', async ({ page, renderScenario }) => {
  await renderScenario(orders('inline-filters').replace('width="160px" filterable', 'width="160px"'))
  await expect(filterButton(page)).toHaveCount(0)
  await table(page).evaluate((element: Table) => {
    const popup = document.createElement('button')
    popup.slot = 'filter:status'
    popup.textContent = 'Choose paid preset'
    popup.addEventListener('click', () => element.setColumnFilter('status', { include: ['Paid'] }))
    const inline = document.createElement('button')
    inline.slot = 'inline-filter:status'
    inline.textContent = 'Choose overdue preset'
    inline.addEventListener('click', () => element.setColumnFilter('status', { include: ['Overdue'] }))
    element.append(popup, inline)
  })
  await filterButton(page).click()
  await table(page).getByRole('button', { name: 'Choose paid preset' }).click()
  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
  await table(page).evaluate((element: Table) => element.querySelector('[slot="filter:status"]')?.remove())
  await expect(filterButton(page)).toHaveCount(0)
  await expect(popover(page)).toHaveCount(0)
  await table(page).getByRole('button', { name: 'Choose overdue preset' }).click()
  await expect(customers(page)).toHaveText(['Kiwi'])
})

test('remote filter lookups abort superseded searches and pass the full row query', async ({ page, renderScenario }) => {
  await renderScenario(orders('filter-debounce="0" filterable search="acme"'))
  await table(page).evaluate((element: Table) => {
    element.dataSource = {
      getRows: async (request) => {
        element.setAttribute('data-row-request', JSON.stringify(request))
        return { rows: [], total: 0 }
      },
      getFilterValues: async (request) => {
        element.setAttribute('data-facet-request', JSON.stringify({ ...request, signal: undefined }))
        if (!request.search) return [{ value: 'Paid', count: 10 }]
        if (request.search === 'P') {
          await new Promise<void>((resolve) => {
            request.signal.addEventListener('abort', () => {
              element.setAttribute('data-aborted', 'true')
              resolve()
            })
          })
          return [{ value: 'Stale', count: 10 }]
        }
        return [{ value: 'Pending', count: 3 }]
      },
    }
  })
  await filterButton(page).click()
  await expect(popover(page).getByRole('checkbox', { name: /Paid/ })).toBeVisible()
  const search = popover(page).getByRole('searchbox', { name: 'Search values' })
  await search.fill('P')
  await expect(table(page)).toHaveAttribute('data-facet-request', /"search":"P"/)
  await search.fill('Pe')
  await expect(table(page)).toHaveAttribute('data-aborted', 'true')
  await expect(popover(page).getByRole('checkbox', { name: /Pending/ })).toBeVisible()
  await expect(popover(page).getByRole('checkbox', { name: /Stale/ })).toHaveCount(0)
  expect(JSON.parse((await table(page).getAttribute('data-row-request'))!)).toMatchObject({ search: 'acme', searchColumns: ['customer', 'status', 'total'] })
  expect(JSON.parse((await table(page).getAttribute('data-facet-request'))!)).toMatchObject({ column: 'status', search: 'Pe', rowSearch: 'acme' })
})

test('filter renderers replace both surfaces and apply through the table model', async ({ page, renderScenario }) => {
  await renderScenario(orders('inline-filters'))
  await table(page).evaluate((element: Table) => {
    const column = element.querySelector<import('../src/table-column').TableColumn>('c2-table-column[field="status"]')!
    column.renderFilter = ({ apply, close }) => {
      const button = document.createElement('button')
      button.textContent = 'Only overdue'
      button.addEventListener('click', () => {
        apply({ include: ['Overdue'] })
        close()
      })
      return button
    }
    column.renderInlineFilter = ({ apply }) => {
      const button = document.createElement('button')
      button.textContent = 'Only paid'
      button.addEventListener('click', () => apply({ include: ['Paid'] }))
      return button
    }
  })
  await filterButton(page).click()
  await popover(page).getByRole('button', { name: 'Only overdue' }).click()
  await expect(customers(page)).toHaveText(['Kiwi'])
  await table(page).getByRole('button', { name: 'Only paid' }).click()
  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
})

test('remote inline controls debounce and send only the final condition', async ({ page, renderScenario }) => {
  await renderScenario(orders('inline-filters filter-debounce="100"').replace('format="number"', 'format="number" filter-type="number"'))
  await table(page).evaluate((element: Table) => {
    const requests: unknown[] = []
    element.dataSource = {
      getRows: async (request) => {
        requests.push(request.filters)
        element.setAttribute('data-filters', JSON.stringify(requests))
        return { rows: [], total: 0 }
      },
    }
  })
  await expect(table(page)).toHaveAttribute('data-filters', '[{}]')
  await pauseFilterClock(page)
  const input = table(page).locator('[part="inline-filter-row"]').getByRole('spinbutton', { name: 'Filter Total' })
  await input.fill('1')
  await page.clock.runFor(50)
  expect(await table(page).getAttribute('data-filters')).toBe('[{}]')
  await input.fill('100')
  await page.clock.runFor(99)
  expect(await table(page).getAttribute('data-filters')).toBe('[{}]')
  await page.clock.runFor(1)
  await expect(table(page)).toHaveAttribute('data-filters', /"value":100/)
  expect(JSON.parse((await table(page).getAttribute('data-filters'))!)).toEqual([
    {},
    { total: { conditions: [{ operator: 'gte', type: 'number', value: 100 }] } },
  ])
})

test('replacing filters externally cancels an unapplied remote inline draft', async ({ page, renderScenario }) => {
  await renderScenario(orders('inline-filters filter-debounce="500"').replace('format="number"', 'format="number" filter-type="number"'))
  await table(page).evaluate((element: Table) => {
    element.dataSource = { getRows: async () => ({ rows: [], total: 0 }) }
  })
  await pauseFilterClock(page)
  const input = table(page).locator('[part="inline-filter-row"]').getByRole('spinbutton', { name: 'Filter Total' })
  await input.fill('500')
  await page.clock.runFor(250)
  await expect(input).toHaveValue('500')
  await table(page).evaluate((element: Table) => {
    element.filters = {}
  })
  await expect(input).toHaveValue('')
  await page.clock.runFor(500)
  await expect(table(page)).toHaveJSProperty('filters', {})
})

test('the first remote search request includes declared columns before the first render', async ({ page, renderScenario }) => {
  await renderScenario(orders())
  const request = await page.evaluate(async () => {
    const element = document.createElement('c2-table') as Table
    element.innerHTML = '<c2-table-column field="customer"></c2-table-column><c2-table-column field="amount"></c2-table-column>'
    element.search = 'order'
    return new Promise((resolve) => {
      element.dataSource = {
        getRows: async (request) => {
          resolve(request)
          return { rows: [], total: 0 }
        },
      }
      document.body.append(element)
    })
  })
  expect(request).toMatchObject({ search: 'order', searchColumns: ['customer', 'amount'] })
})

test("a filterable column's header lists its values with counts, and picking one filters the rows", async ({ page, renderScenario }) => {
  await renderScenario(orders())
  await table(page).evaluate((element) => {
    const events: unknown[] = []
    element.addEventListener('filter-change', (event) => {
      events.push((event as CustomEvent).detail)
      element.setAttribute('data-events', JSON.stringify(events))
    })
  })
  await expect(table(page).getByRole('button', { name: 'Filter Customer' })).toHaveCount(0)
  await expect(filterButton(page)).toHaveAttribute('aria-expanded', 'false')
  await filterButton(page).click()
  await expect(popover(page)).toBeVisible()
  await expect(filterButton(page)).toHaveAttribute('aria-expanded', 'true')
  // The empty status is listed as (Blanks); every value carries its count.
  await expect(popover(page).getByRole('checkbox')).toHaveCount(4)
  await expect(popover(page)).toContainText('(Blanks)')
  await popover(page).getByRole('checkbox', { name: /Paid/ }).click()

  await expect(customers(page)).toHaveText(['Acme', 'Brio'])
  await expect(filterButton(page)).toHaveAttribute('part', /filter-button-active/)
  expect(JSON.parse((await table(page).getAttribute('data-events'))!)).toEqual([{ filters: { status: { include: ['Paid'], exclude: [] } }, column: 'status' }])
  await expect(table(page)).toHaveJSProperty('filters', { status: { include: ['Paid'], exclude: [] } })

  await popover(page).getByRole('button', { name: 'Clear filter' }).click()
  await expect(customers(page)).toHaveCount(5)
  await expect(filterButton(page)).not.toHaveAttribute('part', /filter-button-active/)
  await accessible(page)
})

test('filters set in markup apply before the filter code loads, and the header shows them', async ({ page, renderScenario }) => {
  await renderScenario(orders(`filters='{"status":{"exclude":["Paid",""]}}'`))
  await expect(customers(page)).toHaveText(['Nordlys', 'Kiwi'])
  await expect(filterButton(page)).toHaveAttribute('part', /filter-button-active/)
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').some((entry) => entry.name.includes('table-filter')))
  expect(loaded).toBe(false)
})

test('Alt+ArrowDown opens the filter from the header, Escape closes it and gives the focus back, and it sorts', async ({ page, renderScenario }) => {
  await renderScenario(orders('sortable'))
  await table(page)
    .getByRole('columnheader', { name: /Status/ })
    .click()
  await page.keyboard.press('Alt+ArrowDown')
  await expect(popover(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(popover(page)).toBeHidden()
  await expect(table(page).getByRole('columnheader', { name: /Status/ })).toBeFocused()

  await filterButton(page).click()
  await popover(page).getByRole('button', { name: 'Sort Z to A' }).click()
  await expect(popover(page)).toBeHidden()
  await expect(table(page)).toHaveJSProperty('sortModel', [{ field: 'status', direction: 'desc' }])
})

test("a column's values count the rows the other filters let through, and a data source receives the filters", async ({ page, renderScenario }) => {
  await renderScenario(orders(`filterable filters='{"customer":{"include":["Acme","Kiwi"]}}'`))
  await filterButton(page).click()
  await expect(popover(page).getByRole('checkbox')).toHaveCount(2)

  await renderScenario(`<c2-table style="height:300px;width:420px" row-key="id" aria-label="Remote" filters='{"status":{"include":["Paid"]}}'>
  <c2-table-column field="id" header="Id" width="120px" filterable></c2-table-column>
</c2-table>`)
  const request = await table(page).evaluate(
    (element: HTMLElement & { dataSource: unknown }) =>
      new Promise((resolve) => {
        element.dataSource = {
          getRows: (request: unknown) => {
            resolve(request)
            return Promise.resolve({ rows: [{ id: 'A' }], total: 1 })
          },
        }
      }),
  )
  expect(request).toMatchObject({ start: 0, filters: { status: { include: ['Paid'] } } })
})

const RUN = [
  { id: 'E1', name: 'Ada', gross: 5200, net: 3900 },
  { id: 'E2', name: 'Grace', gross: 6100, net: 4400 },
  { id: 'E3', name: 'Alan', gross: 4800, net: 3700 },
]
const LAST = [
  { id: 'E1', name: 'Ada', gross: 5000, net: 3800 },
  { id: 'E2', name: 'Grace', gross: 6100, net: 4400 },
  { id: 'E3', name: 'Alan', gross: 4000, net: 3100 },
]

test('baseline: compare shows each change, variance-threshold marks the cells past it', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-table style="height:240px;width:620px" row-key="id" aria-label="Payroll" rows='${JSON.stringify(RUN)}' baseline='${JSON.stringify(LAST)}'>
  <c2-table-column field="name" header="Employee" width="140px"></c2-table-column>
  <c2-table-column field="gross" header="Gross" width="180px" align="end" format="currency" locale="en-US" format-options='{"maximumFractionDigits":0}' compare="delta" variance-threshold="0.1"></c2-table-column>
  <c2-table-column field="net" header="Net" width="160px" align="end" format="number" locale="en-US" compare="percent"></c2-table-column>
</c2-table>`)
  const gross = table(page).locator('[part~="cell-gross"]')
  await expect(gross.nth(0)).toContainText('+$200')
  await expect(gross.nth(0).locator('[part~="delta"]')).toHaveAttribute('title', 'Was $5,000')
  await expect(gross.nth(0)).not.toHaveAttribute('part', /cell-variance/)
  // 800 on 4,000 is 20%: past the 10% threshold.
  await expect(gross.nth(2)).toHaveAttribute('part', /cell-variance/)
  await expect(gross.nth(2).locator('[part~="delta"]')).toHaveAttribute('part', /delta-up/)
  await expect(table(page).locator('[part~="cell-net"]').nth(2)).toContainText('+19.4%')
  await expect(table(page).locator('[part~="cell-net"]').nth(1).locator('[part~="delta"]')).toHaveAttribute('part', /delta-flat/)
  await accessible(page)
})

test('filterable and baseline cost nothing on the read path: 50,000 rows render the same window', async ({ page, renderScenario }) => {
  const count = async (extra: string) => {
    await renderScenario(`<c2-table style="height:480px;width:520px" row-key="id" aria-label="Rows" ${extra}>
  <c2-table-column field="id" header="Id" width="160px"></c2-table-column>
  <c2-table-column field="name" header="Name" width="240px"></c2-table-column>
</c2-table>`)
    return table(page).evaluate(async (element: HTMLElement & { rows: unknown[]; updateComplete: Promise<boolean> }) => {
      element.rows = Array.from({ length: 50_000 }, (_, index) => ({ id: String(index), name: `Row ${index}` }))
      let done = await element.updateComplete
      while (!done) done = await element.updateComplete
      return element.shadowRoot!.querySelectorAll('.row--body').length
    })
  }
  const plain = await count('')
  expect(await count('filterable')).toBe(plain)
})

test("clicking another column's filter while one is open switches to it, and the focus moves into the panel", async ({ page, renderScenario }) => {
  await renderScenario(orders('filterable'))
  await filterButton(page).click()
  await expect(popover(page)).toBeVisible()
  await expect(popover(page).locator('c2-facet-list')).toBeFocused()
  await table(page).getByRole('button', { name: 'Filter Customer' }).click()
  await expect(popover(page)).toBeVisible()
  await expect(popover(page).getByRole('checkbox')).toHaveCount(5)
  await expect(table(page).getByRole('button', { name: 'Filter Customer' })).toHaveAttribute('aria-expanded', 'true')
})

test('a click outside the panel keeps its focus, a hidden selected row stays selected, and a filter returns to page 1', async ({ page, renderScenario }) => {
  await renderScenario(`<input aria-label="Elsewhere" />${orders('selection="multiple" paginated page-size="2" page="2"')}`)
  await filterButton(page).click()
  await page.getByRole('textbox', { name: 'Elsewhere' }).click()
  await expect(popover(page)).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Elsewhere' })).toBeFocused()

  await table(page).evaluate((element: HTMLElement & { value: string[]; filters: unknown; addRow(row: unknown): unknown }) => {
    element.value = ['O1', 'O2']
    element.filters = { status: { include: ['Paid'] } }
  })
  await expect(table(page)).toHaveJSProperty('page', 1)
  await table(page).evaluate((element: HTMLElement & { addRow(row: unknown): unknown }) =>
    element.addRow({ id: 'O9', customer: 'Zed', status: 'Paid', total: 1 }),
  )
  await expect(table(page)).toHaveJSProperty('value', ['O1', 'O2'])
})

test('a tree keeps the parents of a matching row, and a data source lists the options of a column', async ({ page, renderScenario }) => {
  const tree = [
    {
      id: 'A',
      name: 'Atlas',
      status: 'Open',
      children: [
        { id: 'A1', name: 'Atlas API', status: 'Paid' },
        { id: 'A2', name: 'Atlas UI', status: 'Open' },
      ],
    },
    { id: 'B', name: 'Brio', status: 'Paid' },
  ]
  await renderScenario(`<c2-tree-table style="height:300px;width:420px" row-key="id" aria-label="Projects" children-field="children" expanded-rows="A" filters='{"status":{"include":["Paid"]}}' rows='${JSON.stringify(tree)}'>
  <c2-table-column field="name" header="Name" width="200px"></c2-table-column>
  <c2-table-column field="status" header="Status" width="140px" filterable></c2-table-column>
</c2-tree-table>`)
  const names = page.locator('c2-tree-table [part~="cell-name"]')
  await expect(names).toHaveText([/Atlas\s*$/, /Atlas API/, /Brio/])
  await page.locator('c2-tree-table').getByRole('button', { name: 'Filter Status' }).click()
  await expect(page.locator('c2-tree-table [part="filter"]').getByRole('checkbox')).toHaveCount(2)

  await renderScenario(`<c2-table style="height:300px;width:420px" row-key="id" aria-label="Remote" filterable>
  <c2-table-column field="id" header="Id" width="120px"></c2-table-column>
  <c2-table-column field="status" header="Status" width="140px" options='["Paid","Open"]'></c2-table-column>
</c2-table>`)
  await table(page).evaluate((element: HTMLElement & { dataSource: unknown }) => {
    element.dataSource = { getRows: () => Promise.resolve({ rows: [{ id: 'A', status: 'Paid' }], total: 1 }) }
  })
  await expect(table(page).getByRole('button', { name: 'Filter Id' })).toHaveCount(0)
  await filterButton(page).click()
  await expect(popover(page).getByRole('checkbox')).toHaveCount(2)
})
