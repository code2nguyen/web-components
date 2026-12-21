import { test, expect, accessible } from '../../../../tests/component-fixture'
import type { Table } from '../src/table'
import type { Page } from '@playwright/test'

const markup = `<c2-table row-key="id" aria-label="Notes" virtual="variable" wrap style="width:540px;height:340px">
  <c2-table-column field="id" width="100px" pinned="start"></c2-table-column>
  <c2-table-column field="notes" width="1fr"></c2-table-column>
</c2-table>`

const table = (page: Page) => page.locator('c2-table')
const body = (page: Page, line: number) => table(page).locator(`.row--body[data-line="${line}"]`)

async function view(page: Page) {
  return table(page).evaluate((element: Table) => {
    const root = element.shadowRoot!
    const viewport = root.querySelector<HTMLElement>('.viewport')!
    const header = root.querySelector<HTMLElement>('.header-stack, .row--header')!.getBoundingClientRect()
    const rows = [...root.querySelectorAll<HTMLElement>('.row--body, .row--detail:not([hidden])')]
    const bottom = viewport.getBoundingClientRect().bottom
    const visible = rows.filter((row) => row.getBoundingClientRect().bottom > header.bottom + 0.5 && row.getBoundingClientRect().top < bottom - 0.5)
    const first = visible[0]
    return {
      mounted: root.querySelectorAll('.row--body').length,
      lines: visible.map((row) => Number(row.dataset.line)),
      first: Number(first?.dataset.line),
      firstTop: first ? first.getBoundingClientRect().top - header.bottom : 1000,
      gapTop: first ? first.getBoundingClientRect().top - header.bottom : 1000,
      gapBottom: visible.length ? bottom - visible.at(-1)!.getBoundingClientRect().bottom : 1000,
      scrollTop: viewport.scrollTop,
      scrollHeight: viewport.scrollHeight,
      reported: element.renderedRange.rows.map(({ line }) => line),
      rendered: [...root.querySelectorAll<HTMLElement>('.row--body:not(:has(.skeleton))')].map((row) => Number(row.dataset.line)),
    }
  })
}

async function rows(page: Page, count: number) {
  await table(page).evaluate((element: Table, count) => {
    element.rows = Array.from({ length: count }, (_, index) => ({ id: String(index), notes: `Note ${index} `.repeat((index % 9) * 5 + 1) }))
  }, count)
}

async function scrollTo(page: Page, index: number) {
  await table(page).evaluate((element: Table, index) => element.scrollToIndex(index), index)
  await expect.poll(async () => (await view(page)).lines).toContain(index)
}

test('measured wrapped rows stay bounded, reach distant indices and preserve grid keyboard navigation', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await rows(page, 10_000)
  await expect.poll(async () => (await view(page)).mounted).toBeLessThan(45)
  await expect(table(page).getByRole('grid')).toHaveAttribute('aria-rowcount', '10001')
  const heights = await table(page)
    .locator('.row--body')
    .evaluateAll((elements) => elements.map((row) => row.getBoundingClientRect().height))
  expect(Math.max(...heights)).toBeGreaterThan(Math.min(...heights) + 10)
  await scrollTo(page, 8000)
  await expect.poll(async () => (await view(page)).mounted).toBeLessThan(45)
  await expect.poll(async () => (await view(page)).gapTop).toBeLessThan(2)
  await expect.poll(async () => (await view(page)).gapBottom).toBeLessThan(2)
  await expect
    .poll(async () => {
      const result = await view(page)
      return result.reported.join(',') === result.rendered.join(',')
    })
    .toBe(true)
  await body(page, 8000).getByRole('gridcell').first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(body(page, 8001).getByRole('gridcell').first()).toBeFocused()
  await page.keyboard.press('Control+End')
  await expect(body(page, 9999).getByRole('gridcell').last()).toBeFocused()
  await expect.poll(async () => (await view(page)).lines).toContain(9999)
  await scrollTo(page, 0)
  await expect.poll(async () => (await view(page)).scrollTop).toBeLessThan(1)
  await accessible(page)
})

test('keyboard focus reveals horizontally overflowing measured cells between pinned columns', async ({ page, renderScenario }) => {
  await renderScenario(
    markup
      .replace('width="1fr"', 'width="400px"')
      .replace(
        '</c2-table>',
        '<c2-table-column field="extra" width="300px"></c2-table-column><c2-table-column field="status" width="80px" pinned="end"></c2-table-column></c2-table>',
      ),
  )
  await rows(page, 1000)
  await scrollTo(page, 200)
  const first = body(page, 200).getByRole('gridcell').first()
  await first.focus()
  const before = (await view(page)).scrollTop
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  const target = body(page, 200).getByRole('gridcell').nth(2)
  await expect(target).toBeFocused()
  await expect
    .poll(() =>
      target.evaluate((cell) => {
        const root = cell.getRootNode() as ShadowRoot
        const right = root.querySelector('.cell--header.cell--pinned-edge-end')!.getBoundingClientRect().left
        return cell.getBoundingClientRect().right - right
      }),
    )
    .toBeLessThan(2)
  expect(Math.abs((await view(page)).scrollTop - before)).toBeLessThan(2)
})

test('vertical navigation within an oversized measured column keeps its horizontal position', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('width="1fr"', 'width="900px"'))
  await rows(page, 1000)
  await body(page, 0).getByRole('gridcell').first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(body(page, 0).getByRole('gridcell').last()).toBeFocused()
  const left = await table(page)
    .locator('.viewport')
    .evaluate((viewport) => viewport.scrollLeft)
  await page.keyboard.press('ArrowDown')
  await expect(body(page, 1).getByRole('gridcell').last()).toBeFocused()
  await expect
    .poll(async () =>
      Math.abs(
        (await table(page)
          .locator('.viewport')
          .evaluate((viewport) => viewport.scrollLeft)) - left,
      ),
    )
    .toBeLessThan(2)
  await page.keyboard.press('ArrowDown')
  await expect(body(page, 2).getByRole('gridcell').last()).toBeFocused()
  await expect
    .poll(async () =>
      Math.abs(
        (await table(page)
          .locator('.viewport')
          .evaluate((viewport) => viewport.scrollLeft)) - left,
      ),
    )
    .toBeLessThan(2)
})

test('a pending detached update does not recreate virtual window observers', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('virtual="variable"', 'virtual="variable" virtual-columns'))
  await rows(page, 100)
  const count = await table(page).evaluate(async (element: Table) => {
    const original = window.ResizeObserver
    let constructed = 0
    window.ResizeObserver = new Proxy(original, {
      construct(target, args) {
        constructed++
        return Reflect.construct(target, args)
      },
    })
    const parent = element.parentElement!
    try {
      element.remove()
      element.overscan = 3
      while (!(await element.updateComplete)) {
        /* settle while detached */
      }
      return constructed
    } finally {
      window.ResizeObserver = original
      parent.append(element)
    }
  })
  expect(count).toBe(0)
  await scrollTo(page, 90)
})

test('uniform window measurement reconnects even after an update while detached', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('virtual="variable" wrap', 'virtual="always"'))
  await rows(page, 1000)
  await table(page).evaluate(async (element: Table) => {
    const parent = element.parentElement!
    element.remove()
    element.overscan = 3
    while (!(await element.updateComplete)) {
      /* settle while detached */
    }
    parent.append(element)
    await element.updateComplete
  })
  await expect.poll(async () => (await view(page)).mounted).toBeGreaterThan(10)
  const before = (await view(page)).mounted
  await table(page).evaluate((element: Table) => {
    element.style.height = '700px'
  })
  await expect.poll(async () => (await view(page)).mounted).toBeGreaterThan(before + 5)
})

test('a resize in an overscan row above the viewport keeps the same visible anchor', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await table(page).evaluate((element: Table) => {
    const nodes = new Map<string, HTMLElement>()
    element.columns = [
      { field: 'id', width: '100px' },
      {
        field: 'notes',
        width: '1fr',
        renderCell: ({ row }) => {
          const key = String(row.id)
          const cached = nodes.get(key)
          if (cached) return cached
          const node = document.createElement('div')
          node.dataset.resizable = key
          node.style.height = '38px'
          node.textContent = String(row.notes)
          nodes.set(key, node)
          return node
        },
      },
    ]
    // Property definitions win only if there are no declarative columns.
    element.replaceChildren()
    element.rows = Array.from({ length: 250 }, (_, index) => ({ id: String(index), notes: `Note ${index}` }))
  })
  await scrollTo(page, 120)
  const before = await view(page)
  expect(before.first).toBeGreaterThan(5)
  const above = before.first - 2
  await body(page, above)
    .locator('[data-resizable]')
    .evaluate((node) => {
      ;(node as HTMLElement).style.height = '138px'
    })
  await expect.poll(async () => (await view(page)).scrollTop).toBeGreaterThan(before.scrollTop + 90)
  const after = await view(page)
  expect(after.first).toBe(before.first)
  expect(Math.abs(after.firstTop - before.firstTop)).toBeLessThan(2)
  await body(page, above)
    .locator('[data-resizable]')
    .evaluate((node) => {
      ;(node as HTMLElement).style.height = '38px'
    })
  await expect.poll(async () => Math.abs((await view(page)).scrollTop - before.scrollTop)).toBeLessThan(2)
})

test('auto-height detail panels and width changes converge without rendering the dataset', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('virtual="variable"', 'virtual="variable" detail-height="80" detail-auto-height'))
  await table(page).evaluate((element: Table) => {
    element.renderDetail = ({ key }) => {
      const node = document.createElement('div')
      node.style.height = `${150 + (Number(key) % 4) * 80}px`
      node.textContent = `Details for ${key}`
      return node
    }
    element.expandedDetails = ['0', '50', '100', '150']
  })
  await rows(page, 1000)
  await expect(table(page).locator('.row--detail[data-line="0"]')).toBeVisible()
  expect((await table(page).locator('.row--detail[data-line="0"]').boundingBox())!.height).toBeGreaterThan(150)
  await scrollTo(page, 100)
  await expect(table(page).locator('.row--detail[data-line="100"]')).toBeVisible()
  await expect.poll(async () => (await view(page)).mounted).toBeLessThan(45)
  const top = await view(page)
  await table(page).evaluate((element: Table) => {
    element.style.width = '390px'
  })
  await expect(table(page)).toHaveCSS('width', '390px')
  await expect.poll(async () => (await view(page)).first).toBe(top.first)
  await expect.poll(async () => (await view(page)).gapTop).toBeLessThan(2)
  await scrollTo(page, 800)
  await table(page).evaluate((element: Table) => {
    element.setColumnFilter('id', { include: ['2', '3', '4'] })
  })
  await expect(table(page).locator('.row--body')).toHaveCount(3)
  await expect.poll(async () => (await view(page)).scrollTop).toBeLessThan(1)
  await table(page).evaluate(async (element: Table) => {
    element.setColumnFilter('id', undefined)
    await element.updateComplete
    element.pageSize = 10
    element.page = 3
  })
  await expect(table(page).getByRole('grid')).toHaveAttribute('aria-rowcount', '1001')
  await expect(body(page, 20)).toBeVisible()
})

test('measured remote rows request distant blocks while keeping a capped scroll span', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await table(page).evaluate((element: Table) => {
    element.blockSize = 50
    element.dataSource = {
      getRows: async ({ start, count }) => ({
        total: 250_000,
        rows: Array.from({ length: Math.min(count, 250_000 - start) }, (_, index) => ({
          id: String(start + index),
          notes: `Remote ${start + index} `.repeat(((start + index) % 6) + 1),
        })),
      }),
    }
  })
  await expect(body(page, 0)).toContainText('Remote 0')
  await scrollTo(page, 210_000)
  await expect(body(page, 210_000)).toContainText('Remote 210000')
  await expect.poll(async () => (await view(page)).mounted).toBeLessThan(45)
  await expect.poll(async () => (await view(page)).scrollHeight).toBeLessThan(8_201_000)
  await scrollTo(page, 249_999)
  await expect(body(page, 249_999)).toContainText('Remote 249999')
})

test('intrinsic tracks and wrapped fixed-height modes retain their full layout', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('width="1fr"', 'width="auto"'))
  await rows(page, 100)
  await expect(table(page).locator('.row--body')).toHaveCount(100)
  await expect(table(page)).toHaveJSProperty('isVirtualized', false)
  await table(page).evaluate((element: Table) => {
    element.querySelector<HTMLElementTagNameMap['c2-table-column']>('[field="notes"]')!.width = '1fr'
  })
  await expect.poll(async () => (await view(page)).mounted).toBeLessThan(45)
  await table(page).evaluate((element: Table) => {
    element.virtual = 'never'
  })
  await expect(table(page).locator('.row--body')).toHaveCount(100)
})

test('measured tree lines survive expand and collapse with original row keys', async ({ page, renderScenario }) => {
  await renderScenario(
    markup
      .replaceAll('c2-table', 'c2-tree-table')
      .replaceAll('c2-tree-table-column', 'c2-table-column')
      .replace('virtual="variable"', 'virtual="variable" children-field="children" tree-expanded'),
  )
  const tree = page.locator('c2-tree-table')
  await tree.evaluate((element: HTMLElementTagNameMap['c2-tree-table']) => {
    element.rows = Array.from({ length: 200 }, (_, index) => ({
      id: `parent-${index}`,
      notes: `Parent ${index}`,
      children: Array.from({ length: 5 }, (_, child) => ({ id: `child-${index}-${child}`, notes: `Child ${index}/${child} `.repeat(child * 8 + 1) })),
    }))
  })
  const row = tree.locator('.row--body[data-row-key="parent-100"]')
  await expect(tree.getByRole('treegrid')).toHaveAttribute('aria-rowcount', '1201')
  await tree.evaluate((element: HTMLElementTagNameMap['c2-tree-table']) => element.scrollToIndex(600))
  await expect(row).toBeVisible()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await row.getByRole('gridcell').first().focus()
  await page.keyboard.press('ArrowLeft')
  await expect(row).toHaveAttribute('aria-expanded', 'false')
  await expect(tree.getByRole('treegrid')).toHaveAttribute('aria-rowcount', '1196')
  await expect.poll(() => tree.locator('.row--body').count()).toBeLessThan(45)
  await expect(row.getByRole('gridcell').first()).toBeFocused()
})

test('switching from measured or wrapped modes draws the uniform window immediately', async ({ page, renderScenario }) => {
  await renderScenario(markup)
  await rows(page, 1000)
  const result = await table(page).evaluate(async (element: Table) => {
    let renders = 0
    element.replaceChildren()
    element.columns = [
      {
        field: 'notes',
        width: '1fr',
        renderCell: ({ row }) => {
          renders++
          return row.notes
        },
      },
    ]
    element.virtual = 'never'
    while (!(await element.updateComplete)) {
      /* settle */
    }
    renders = 0
    element.virtual = 'always'
    element.wrap = false
    await element.updateComplete
    return { renders, rows: element.shadowRoot!.querySelectorAll('.row--body').length }
  })
  expect(result.renders).toBeLessThan(45)
  expect(result.rows).toBeLessThan(45)
})

test('keyed feed transactions keep selection, filtered rows, and the measured anchor', async ({ page, renderScenario }) => {
  await renderScenario(markup.replace('row-key="id"', 'row-key="id" selection="multiple" checkbox-selection'))
  await rows(page, 10_000)
  await table(page).evaluate(async (element: Table) => {
    element.value = ['300', '5000']
    element.setColumnFilter('notes', { conditions: [{ type: 'text', operator: 'contains', value: 'Note' }] })
    await element.updateComplete
  })
  await scrollTo(page, 5000)
  const before = await view(page)
  await table(page).evaluate(async (element: Table) => {
    for (let tick = 0; tick < 20; tick++) {
      element.applyRowTransaction({
        update: [
          { id: String(100 + tick), notes: 'Updated Note '.repeat(tick + 1) },
          { id: '5000', notes: `Note 5000 ${tick}` },
        ],
      })
      await element.updateComplete
    }
  })
  await expect(table(page)).toHaveJSProperty('value', ['300', '5000'])
  await expect(body(page, 5000)).toContainText('Note 5000 19')
  const after = await view(page)
  expect(after.mounted).toBeLessThan(45)
  expect(Math.abs(after.first - before.first)).toBeLessThanOrEqual(1)
})
