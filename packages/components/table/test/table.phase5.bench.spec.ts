import { test, expect } from './fixture'
import type { Table } from '../src/table'
import type { GroupTable } from '../src/group-table'
import type { TableColumnConfig, TableRow } from '../src/table-types'

test.describe('phase 5 benchmarks', () => {
  test.skip(!process.env.C2_BENCH, 'Run with C2_BENCH=1 and a single Chromium worker')
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  for (const kind of ['flat', 'grouped', 'remote'] as const) {
    test(`wide ${kind} table with pins, grouped headers and cell slots`, async ({ page, bench }) => {
      await bench()
      const measurements = await page.evaluate(async (kind) => {
        const main = document.querySelector('main')!
        const row = (index: number) => ({ id: String(index), group: index < 5000 ? 'North' : 'South', amount: index * 2 })
        const rows = Array.from({ length: 10_000 }, (_, index) => row(index))
        const columns: TableColumnConfig[] = [
          { field: 'id', width: '100px', pinned: 'start' },
          ...Array.from({ length: 120 }, (_, index) => ({
            id: `m${index}`,
            field: 'amount',
            width: '90px',
            headerGroup: 'metrics',
            cellSlot: index % 4 === 0,
          })),
          { id: 'total', field: 'amount', width: '100px', pinned: 'end' },
        ]
        const slotIds = columns.filter((column) => column.cellSlot).map((column) => column.id!)
        const samples: Record<string, { mount: number; scroll: number; cells: number; slots: number }[]> = { all: [], window: [] }
        for (let run = 0; run < 4; run++) {
          for (const virtualColumns of run % 2 ? [true, false] : [false, true]) {
            const element = document.createElement(kind === 'grouped' ? 'c2-group-table' : 'c2-table') as Table
            element.rowKey = 'id'
            element.virtual = 'always'
            element.virtualColumns = virtualColumns
            element.columns = columns
            element.headerGroups = [{ id: 'metrics', label: 'Metrics' }]
            if (kind === 'grouped') (element as GroupTable).groupBy = ['group']
            if (kind === 'remote')
              element.dataSource = {
                getRows: async ({ start, count }) => ({
                  total: 250_000,
                  rows: Array.from({ length: Math.min(count, 250_000 - start) }, (_, index) => row(start + index)),
                }),
              }
            else element.rows = rows
            element.addEventListener('range-change', ({ detail }) => {
              const ids = detail.columnIds ? slotIds.filter((id) => detail.columnIds!.includes(id)) : slotIds
              element.replaceChildren(
                ...detail.rows.flatMap(({ line }) =>
                  ids.map((id) => {
                    const child = document.createElement('span')
                    child.slot = `cell:${line}:${id}`
                    child.textContent = String(line)
                    return child
                  }),
                ),
              )
            })
            const start = performance.now()
            main.replaceChildren(element)
            while (!(await element.updateComplete)) {
              /* measure the settled window */
            }
            const viewport = element.shadowRoot!.querySelector<HTMLElement>('.viewport')!
            if (kind === 'remote') {
              while (!element.renderedRange.rows.length) {
                await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
                await element.updateComplete
              }
            }
            void viewport.offsetHeight
            const mount = performance.now() - start
            const cells = element.shadowRoot!.querySelectorAll('.row--body > .cell').length
            const slots = element.children.length
            const scrollStart = performance.now()
            viewport.scrollLeft = 6000
            viewport.scrollTop = 5000
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
            while (!(await element.updateComplete)) {
              /* measure the settled window */
            }
            void viewport.offsetHeight
            const scroll = performance.now() - scrollStart
            if (run) samples[virtualColumns ? 'window' : 'all'].push({ mount, scroll, cells, slots })
          }
        }
        return samples
      }, kind)
      const median = (data: typeof measurements.all, field: keyof (typeof measurements.all)[number]) =>
        data.map((sample) => sample[field]).sort((a, b) => a - b)[1]
      const result = Object.fromEntries(
        Object.entries(measurements).map(([mode, samples]) => [
          mode,
          Object.fromEntries((['mount', 'scroll', 'cells', 'slots'] as const).map((field) => [field, median(samples, field)])),
        ]),
      )
      console.log(kind, JSON.stringify(result))
      expect(result.window.cells).toBeLessThan(result.all.cells / 3)
      expect(result.window.slots).toBeLessThan(result.all.slots / 3)
    })
  }

  test('sorted and filtered realtime updates compared with row replacement', async ({ page, bench }) => {
    await bench()
    const result = await page.evaluate(async () => {
      const main = document.querySelector('main')!
      const original: TableRow[] = Array.from({ length: 100_000 }, (_, index) => ({
        id: String(index),
        score: (index * 7919) % 50000,
        active: index % 3 !== 0,
      }))
      const samples: Record<string, number[]> = { replacement: [], transaction: [] }
      for (let run = 0; run < 4; run++) {
        for (const transaction of run % 2 ? [true, false] : [false, true]) {
          const table = document.createElement('c2-table') as Table
          table.columns = [{ field: 'id' }, { field: 'score' }, { field: 'active' }]
          table.rows = original
          table.rowKey = 'id'
          table.virtual = 'always'
          table.sortModel = [{ field: 'score', direction: 'asc' }]
          table.filters = { active: { include: ['true'] } }
          main.replaceChildren(table)
          while (!(await table.updateComplete)) {
            /* settle */
          }
          if (transaction) {
            table.applyRowTransaction({ update: [original[0]] }) // Build the identity index once before timing a feed.
            await table.updateComplete
          }
          const viewport = table.shadowRoot!.querySelector<HTMLElement>('.viewport')!
          const start = performance.now()
          for (let tick = 0; tick < 25; tick++) {
            const index = tick * 977
            const row = { ...original[index], score: tick * 19, active: true }
            if (transaction) table.applyRowTransaction({ update: [row] })
            else {
              const next = table.rows.slice()
              next[index] = row
              table.rows = next
            }
            await table.updateComplete
            void viewport.offsetHeight
          }
          if (run) samples[transaction ? 'transaction' : 'replacement'].push(performance.now() - start)
        }
      }
      return Object.fromEntries(Object.entries(samples).map(([mode, values]) => [mode, values.sort((a, b) => a - b)[1]]))
    })
    console.log('realtime 25 updates / 100k rows', JSON.stringify(result))
    expect(result.transaction).toBeLessThan(result.replacement)
  })

  test('wrapped text and large detail panels', async ({ page, bench }) => {
    await bench()
    const result = await page.evaluate(async () => {
      const main = document.querySelector('main')!
      const table = document.createElement('c2-table') as Table
      table.rowKey = 'id'
      table.columns = [
        { field: 'id', width: '100px' },
        { field: 'notes', width: '400px' },
      ]
      table.rows = Array.from({ length: 1000 }, (_, index) => ({ id: String(index), notes: 'A note with several words. '.repeat((index % 10) + 1) }))
      table.virtual = 'always'
      const samples: Record<'uniform' | 'wrapped', { ms: number; rows: number }[]> = { uniform: [], wrapped: [] }
      main.replaceChildren(table)
      while (!(await table.updateComplete)) {
        /* settle */
      }
      const viewport = table.shadowRoot!.querySelector<HTMLElement>('.viewport')!
      for (let run = 0; run < 4; run++) {
        for (const wrap of [true, false]) {
          const start = performance.now()
          table.wrap = wrap
          while (!(await table.updateComplete)) {
            /* settle */
          }
          void viewport.offsetHeight
          if (run) samples[wrap ? 'wrapped' : 'uniform'].push({ ms: performance.now() - start, rows: table.shadowRoot!.querySelectorAll('.row--body').length })
        }
      }
      table.rows = Array.from({ length: 10_000 }, (_, index) => ({ id: String(index), notes: `Row ${index}` }))
      table.detailHeight = 320
      table.expandedDetails = Array.from({ length: 5000 }, (_, index) => String(index * 2))
      table.renderDetail = ({ key }) => `Detail ${key}`
      while (!(await table.updateComplete)) {
        /* settle */
      }
      const start = performance.now()
      table.scrollToIndex(8000)
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      while (!(await table.updateComplete)) {
        /* settle */
      }
      void viewport.offsetHeight
      return {
        uniform: samples.uniform.sort((a, b) => a.ms - b.ms)[1],
        wrapped: samples.wrapped.sort((a, b) => a.ms - b.ms)[1],
        details: {
          ms: performance.now() - start,
          rows: table.shadowRoot!.querySelectorAll('.row--body').length,
          found: Boolean(table.shadowRoot!.querySelector('[data-row-key="8000"]')),
        },
      }
    })
    console.log('variable heights', JSON.stringify(result))
    expect(result.wrapped.rows).toBe(1000)
    expect(result.uniform.rows).toBeLessThan(40)
    expect(result.details.rows).toBeLessThan(40)
    expect(result.details.found).toBe(true)
  })

  test('variable-height wrapped mount and distant scroll', async ({ page, bench }) => {
    await bench()
    const result = await page.evaluate(async () => {
      const main = document.querySelector('main')!
      const results: Record<string, { mount: number; scroll: number; rows: number }[]> = {}
      for (const count of [1000, 10000]) {
        const rows = Array.from({ length: count }, (_, index) => ({
          id: String(index),
          notes: `Note ${index} with variable length. `.repeat((index % 12) + 1),
        }))
        for (let run = 0; run < 4; run++) {
          for (const variable of run % 2 ? [true, false] : [false, true]) {
            const table = document.createElement('c2-table') as Table
            table.rowKey = 'id'
            table.virtual = variable ? 'variable' : 'never'
            table.wrap = true
            table.columns = [
              { field: 'id', width: '100px', pinned: 'start' },
              { field: 'notes', width: '360px' },
            ]
            table.rows = rows
            const start = performance.now()
            main.replaceChildren(table)
            while (!(await table.updateComplete)) {
              /* measure the settled window */
            }
            const viewport = table.shadowRoot!.querySelector<HTMLElement>('.viewport')!
            void viewport.offsetHeight
            const mount = performance.now() - start
            const mounted = table.shadowRoot!.querySelectorAll('.row--body').length
            const scrollStart = performance.now()
            table.scrollToIndex(Math.floor(count * 0.9))
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
            while (!(await table.updateComplete)) {
              /* measure the settled window */
            }
            void viewport.offsetHeight
            const scroll = performance.now() - scrollStart
            const key = `${count}-${variable ? 'variable' : 'all'}`
            if (run) (results[key] ??= []).push({ mount, scroll, rows: mounted })
          }
        }
      }
      const median = (data: { mount: number; scroll: number; rows: number }[], key: 'mount' | 'scroll' | 'rows') =>
        data.map((sample) => sample[key]).sort((a, b) => a - b)[1]
      return Object.fromEntries(
        Object.entries(results).map(([name, values]) => [
          name,
          { mount: median(values, 'mount'), scroll: median(values, 'scroll'), rows: median(values, 'rows') },
        ]),
      )
    })
    console.log('variable-height wraps', JSON.stringify(result))
    expect(result['1000-variable'].rows).toBeLessThan(45)
    expect(result['10000-variable'].rows).toBeLessThan(45)
    expect(result['10000-variable'].mount).toBeLessThan(result['10000-all'].mount)
  })
})
