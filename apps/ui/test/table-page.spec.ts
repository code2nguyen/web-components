import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { COMPONENT_TOPICS } from '../src/data/component-topics.mjs'

/** The Docs page of Table and its topics: `src/pages/components/table.astro` and `[componentId]/[topic].astro`. */
const example = (page: Page) => page.locator('.table-example')
const grid = (page: Page) => example(page).locator('c2-group-table')
const turnOn = async (page: Page, ...features: string[]) => {
  for (const feature of features) await example(page).locator('c2-switch', { hasText: feature }).click()
}
/** The code on the page as a reader copies it: the imports, the markup and the script. */
const codeOf = (page: Page) =>
  example(page).evaluate((root) => {
    const [imports, html, js] = [root.querySelector('.table-example__code > .code-block code')!, ...root.querySelectorAll('[data-code]')].map(
      (code) => code.textContent!,
    )
    return { imports, html, js } as { imports: string; html: string; js: string }
  })

const COMBINATIONS: [string, string[]][] = [
  ['as it opens', []],
  ['with the filter row, groups, editing and live updates', ['Filter row', 'Groups', 'Editing', 'Live updates']],
  ['with row details and editing', ['Row details', 'Editing']],
]
for (const [name, features] of COMBINATIONS)
  test(`the code beside the example makes the example, ${name}`, async ({ page }) => {
    await page.goto('./components/table/')
    await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
    await turnOn(page, ...features)
    const { imports, html, js } = await codeOf(page)

    // Every import is one an application can write.
    /** Whether a package exports what a specifier asks for, from its `package.json`: its files are not built in every job. */
    const exported = (specifier: string) => {
      const [, name, path] = /^(@[^/]+\/[^/]+|[^@/][^/]*)(.*)$/.exec(specifier)!
      const { exports } = JSON.parse(readFileSync(new URL(`../node_modules/${name}/package.json`, import.meta.url), 'utf8')) as {
        exports: Record<string, unknown>
      }
      return Object.keys(exports).some((key) => {
        const [before, after] = key.split('*') as [string, string?]
        return after === undefined ? key === `.${path}` : `.${path}`.startsWith(before) && path!.endsWith(after)
      })
    }
    const specifiers = [...imports.matchAll(/'([^']+)'/g)].map((match) => match[1]!)
    expect(specifiers.length).toBeGreaterThan(4)
    for (const specifier of specifiers) expect(exported(specifier), specifier).toBe(true)

    // The markup and the script on their own, in a page where the same elements are registered.
    const result = await page.evaluate(
      async ([html, js]) => {
        const account = (id: string, name: string, plan: string, seats: number) => ({
          id,
          account: name,
          plan,
          status: 'pastdue',
          owner: 'Ada',
          seats,
          mrr: seats * 10,
          growth: 0.05,
          renewal: '2027-03-01',
          contact: 'Grace',
          invoice: 'on March 1',
          used: 2,
        })
        const rows = [account('1', 'Acme', 'Team', 4), account('2', 'Brio', 'Business', 9)]
        const main = document.querySelector('main')!
        main.innerHTML = html!
        const sockets: { onmessage?: (event: { data: string }) => void }[] = []
        const run = new Function('fetch', 'html', 'WebSocket', `return (async () => {${js}\n; return table })()`)
        const table = await run(
          async () => ({ json: async () => rows }),
          (strings: TemplateStringsArray, ...values: unknown[]) => {
            const template = document.createElement('template')
            template.innerHTML = String.raw({ raw: strings }, ...values)
            return template.content.firstElementChild
          },
          function (this: object) {
            sockets.push(this)
          },
        )
        await table.updateComplete
        const text = () => table.shadowRoot.textContent.replace(/\s+/g, ' ')
        const seen = { tag: table.localName, text: text(), csv: (await table.toCSV()).split('\n').length, search: 0, cleared: 0, live: 0, detail: '' }
        const search = table.querySelector('c2-search-field')
        search.dispatchEvent(new CustomEvent('search', { detail: { value: 'brio' } }))
        const settled = async (test: () => boolean) => {
          for (let tries = 0; tries < 60 && !test(); tries++) await new Promise((resolve) => setTimeout(resolve, 50))
          return Number(test())
        }
        seen.search = await settled(() => text().includes('Brio') && !text().includes('Acme'))
        table.querySelector('c2-button').click()
        seen.cleared = await settled(() => text().includes('Brio') && text().includes('Acme'))
        if (sockets[0]) {
          sockets[0].onmessage!({ data: JSON.stringify({ ...rows[0], mrr: 77 }) })
          seen.live = table.rows[0].mrr
        }
        if (table.detailHeight) {
          table.expandDetail('1')
          await table.updateComplete
          seen.detail = table.shadowRoot.querySelector('[part~=detail]').textContent.trim()
        }
        let checked = ''
        if (table.editable) {
          // A wrong value, then a right one, pasted in the first cell of Seats.
          for (const seats of ['0', '7']) {
            const cell = table.shadowRoot.querySelector('[role=gridcell][data-column-id=seats]')
            cell.click()
            cell.focus()
            const paste = new ClipboardEvent('paste', { bubbles: true, composed: true, cancelable: true })
            Object.defineProperty(paste, 'clipboardData', { value: { getData: () => seats } })
            cell.dispatchEvent(paste)
            await settled(() => table.getChanges().updated[0]?.row.seats === Number(seats))
            checked += `${seats}:${(await table.validate()).map(({ message }: { message: string }) => message)} `
          }
        }
        // An update of the row that has a change is left out.
        const edited = table.editable && table.getChanges().updated[0].row
        if (edited && sockets[0]) {
          sockets[0].onmessage!({ data: JSON.stringify({ ...edited, seats: 1 }) })
          checked += table.getChanges().updated[0]?.row.seats
        }
        const errors = table.editable ? await table.querySelector('[field=seats]').validate({ value: 0 }) : ''
        return {
          ...seen,
          checked,
          errors,
          editable: table.editable,
          filterRow: table.inlineFilters,
          total: Boolean(table.shadowRoot.querySelector('[part~=summary-row]')),
        }
      },
      [html, js],
    )
    expect(result.text).toContain('Acme')
    expect(result.text).toContain('Past due')
    expect(result.text).toContain('+5%')
    expect(result).toMatchObject({ csv: 3, search: 1, cleared: 1 })
    expect(result.tag).toBe(features.includes('Groups') ? 'c2-group-table' : 'c2-table')
    expect(result.total).toBe(features.includes('Groups'))
    expect(result.filterRow).toBe(features.includes('Filter row'))
    expect(result.errors).toBe(features.includes('Editing') ? 'At least 1 seat' : '')
    // Both are changes to save; only the first is wrong.
    expect(result.checked).toBe(features.includes('Editing') ? `0:At least 1 seat 7: ${features.includes('Live updates') ? 7 : ''}` : '')
    expect(result.live).toBe(features.includes('Live updates') ? 77 : 0)
    expect(result.detail).toBe(features.includes('Row details') ? 'Grace. Last invoice on March 1. 2 of 4 seats in use.' : '')
  })

test('a switch changes the grid and marks its lines in the code', async ({ page }) => {
  await page.goto('./components/table/')
  await expect(page.locator('#used-in-blocks + ul')).toContainText('Chart from table')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
  await expect(example(page).locator('.is-marked')).toHaveCount(0)
  await turnOn(page, 'Groups')
  await expect(
    grid(page)
      .getByRole('row', { name: /Business/ })
      .first(),
  ).toBeVisible()
  await expect(example(page).locator('.is-marked', { hasText: 'group-by="plan"' })).toHaveCount(1)
  await turnOn(page, 'Groups')
  await expect(example(page).locator('.is-marked')).toHaveCount(0)

  await example(page).locator('c2-search-field input').fill('zebra')
  await expect(example(page).getByText('No account matches')).toBeVisible()
  await example(page).locator('c2-button', { hasText: 'Clear search and filters' }).click()
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
  await expect(example(page).locator('c2-search-field input')).toHaveValue('')
})

test('a switch never leaves the grid in a state the page does not show', async ({ page }) => {
  await page.goto('./components/table/')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
  const state = (feature: string) => example(page).locator('c2-switch', { hasText: feature })
  // Grouped rows have no details.
  await turnOn(page, 'Groups', 'Row details')
  await expect(state('Groups')).toHaveJSProperty('checked', false)
  await expect(grid(page).getByText('seats in use')).toBeVisible()
  await expect(example(page).locator('.is-marked', { hasText: 'group-by' })).toHaveCount(0)
  await turnOn(page, 'Groups')
  await expect(state('Row details')).toHaveJSProperty('checked', false)
  await turnOn(page, 'Groups')
  // A paste that adds rows leaves the live updates running.
  await turnOn(page, 'Editing', 'Live updates')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await example(page).locator('c2-search-field input').fill('Halden Logistics')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toHaveCount(0)
  await grid(page).getByRole('gridcell', { name: 'Halden Logistics' }).last().click()
  await page.evaluate(() => {
    const paste = new ClipboardEvent('paste', { bubbles: true, composed: true, cancelable: true })
    Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'Halden Logistics\n\n'.repeat(200) } })
    let focused = document.activeElement!
    while (focused.shadowRoot?.activeElement) focused = focused.shadowRoot.activeElement
    focused.dispatchEvent(paste)
  })
  const rows = () => grid(page).evaluate((table) => (table as unknown as { rows: { id?: string }[] }).rows)
  await expect.poll(async () => (await rows()).length).toBeGreaterThan(2000)
  expect((await rows()).every((row) => row.id)).toBe(true)
  await page.waitForTimeout(2600) // One round of the live updates.
  expect(errors).toEqual([])
  await turnOn(page, 'Editing', 'Live updates')
  await example(page).locator('c2-search-field input').fill('')
  // The filters leave with the row that shows them.
  await turnOn(page, 'Filter row')
  await grid(page).evaluate((table) => Object.assign(table, { filters: { account: { include: ['Kestrel Finance'] } } }))
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toHaveCount(0)
  await turnOn(page, 'Filter row')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
})

test('a filter leaves with the column that shows it', async ({ page }) => {
  await page.goto('./components/table/')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
  await grid(page).evaluate((table) => Object.assign(table, { filters: { plan: { include: ['Team'] }, status: { include: ['active'] } } }))
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toHaveCount(0)
  await turnOn(page, 'Groups')
  await expect(
    grid(page)
      .getByRole('row', { name: /Business/ })
      .first(),
  ).toBeVisible()
  expect(await grid(page).evaluate((table) => Object.keys((table as unknown as { filters: object }).filters))).toEqual(['status'])
})

test('a live update leaves the row a person is editing alone', async ({ page }) => {
  await page.goto('./components/table/')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
  await turnOn(page, 'Editing')
  const wrong = grid(page).locator('.row--body').nth(5).locator('[data-column-id=seats]')
  await wrong.click()
  await page.keyboard.press('F2')
  await wrong.locator('input').fill('0')
  await page.keyboard.press('Enter')
  await expect(grid(page).locator('.cell--invalid')).toHaveCount(1)
  // The first two rounds are for this row (6th) and for others.
  await turnOn(page, 'Live updates')
  await page.waitForTimeout(5200)
  await expect(grid(page).locator('.cell--invalid')).toHaveCount(1)
})

test('on a phone the switches are a menu, and no column is cut', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('./components/table/')
  await expect(grid(page).getByRole('gridcell', { name: 'Pellworth Energy' })).toBeVisible()
  await expect(example(page).locator('c2-switch').first()).toBeHidden()
  const fits = () =>
    grid(page).evaluate((table) => {
      const viewport = table.shadowRoot!.querySelector('[part=viewport]')!
      return viewport.scrollWidth <= viewport.clientWidth
    })
  await expect.poll(fits).toBe(true)
  await example(page).locator('c2-menu c2-button').click()
  for (const feature of ['Groups', 'Editing']) {
    await example(page).locator('c2-menu-item', { hasText: feature }).click()
    await expect.poll(fits, feature).toBe(true)
  }
  await expect(example(page).locator('c2-menu c2-button')).toContainText('Options · 2')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('a link to a section that has moved goes on to its topic', async ({ page }) => {
  for (const [hash, url] of [
    ['editing', '/components/table/edit/#editing'],
    ['selecting-rows-row-keys', '/components/table/sort-and-select/#selecting-rows-row-keys'],
    ['filters-and-baselines', '/components/table/filter-and-search/#column-filters'],
  ]) {
    await page.goto(`./components/table/#${hash}`)
    await expect(page).toHaveURL(new RegExp(`${url}$`))
    await expect(page.locator(`[id="${url!.split('#')[1]}"]`)).toBeInViewport()
  }
})

test('every topic has its text, live examples and the way to the others', async ({ page }) => {
  test.slow()
  const topics = COMPONENT_TOPICS.table!
  for (const [index, topic] of topics.entries()) {
    const errors: string[] = []
    page.removeAllListeners('pageerror')
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`./components/table/${topic.id}/`)
    await expect(page.getByRole('heading', { level: 1, name: topic.title })).toBeVisible()
    const titles = topic.sections.map((section) => section.title.replaceAll('’', "'"))
    expect((await page.locator('article h2').allTextContents()).map((title) => title.replaceAll('’', "'").replace(/\s*#$/, '').trim())).toEqual(titles)
    // Its examples, and no other card of the gallery.
    const labels = topic.sections.flatMap((section) => section.examples ?? [])
    const cards = page.locator('article figure.example')
    expect(await cards.evaluateAll((figures) => figures.map((figure) => (figure as HTMLElement).dataset.label).sort())).toEqual([...labels].sort())
    for (const card of await cards.all()) {
      await card.scrollIntoViewIfNeeded()
      await expect.poll(async () => (await card.locator('.example__canvas').boundingBox())!.height, topic.id).toBeGreaterThan(100)
    }
    await expect(page.locator('.sidebar__topic a[aria-current="page"]')).toHaveText(topic.title)
    await expect(page.locator('.sidebar__topic a').first()).toBeVisible()
    const next = page.getByRole('navigation', { name: 'Topics of Table' }).locator('[rel=next]')
    if (topics[index + 1]) await expect(next).toContainText(topics[index + 1]!.title)
    else await expect(next).toHaveCount(0)
    expect(errors, topic.id).toEqual([])
  }
})

test('the site search finds a section by its title, from any page of the table', async ({ page }) => {
  const openSearch = async () => {
    // The script of the page listens once it has loaded.
    await page.waitForLoadState('load')
    await page.evaluate(() => customElements.whenDefined('c2-shortcut'))
    await page.keyboard.press('ControlOrMeta+k')
  }
  await page.goto('./components/table/')
  await openSearch()
  const palette = page.locator('.search-palette__command')
  await expect(palette).toBeVisible()
  await page.keyboard.type('row keys')
  const found = palette.locator('c2-command-item', { hasText: 'Selecting rows: row keys' })
  await expect(found).toBeVisible()
  await found.click()
  await expect(page).toHaveURL(/\/components\/table\/sort-and-select\/#selecting-rows-row-keys$/)

  // A section of the page that is already open.
  await openSearch()
  await expect(palette).toBeVisible()
  await page.keyboard.type('conditional row')
  await expect(palette.locator('c2-command-item', { hasText: 'Conditional row selection' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#conditional-row-selection$/)
  await expect(palette).toBeHidden()
  await expect(page.locator('#conditional-row-selection')).toBeInViewport()
})
