import { checkDataRequests } from '../../../../tests/data-requests'
import { checkDataState } from '../../../../tests/data-state'
import { checkSelectionControls } from '../../../../tests/selection-controls'
import { test, expect, props, watch, accessible, slotPresenceMatrix, leavesAfterPress, wheelOver } from '../../../../tests/component-fixture'
import type { Page } from '@playwright/test'
import type {} from './scenario-api'

// Rows are `c2-list-item`s that state their role through ElementInternals, which getByRole cannot see: find them by
// tag. The listbox itself is a native element in the shadow root, so getByRole still reaches it.
const options = (page: Page) => page.locator('c2-virtual-list c2-list-item')

test('toolbar presence reconciles initially and after later mutations', async ({ page, renderScenario }) => {
  const toolbar = page.locator('c2-virtual-list').locator('[part="search"]')
  await slotPresenceMatrix(page, renderScenario, {
    markup: '<c2-virtual-list items="[]"><span slot="toolbar" data-slot-presence-probe>Tools</span></c2-virtual-list>',
    host: 'c2-virtual-list',
    slot: 'toolbar',
    assertPresent: async (present) => (present ? expect(toolbar).toBeVisible() : expect(toolbar).toBeHidden()),
  })
})

const PEOPLE = [
  { id: 'a', name: 'Ada Lovelace', team: 'Analytics' },
  { id: 'g', name: 'Grace Hopper', team: 'Compilers' },
  { id: 't', name: 'Alan Turing', team: 'Analytics' },
  { id: 'k', name: 'Katherine Johnson', team: 'Flight' },
]

const items = JSON.stringify(PEOPLE).replace(/'/g, '&#39;')

const list = (attributes = '') =>
  `<c2-virtual-list aria-label="People" item-key="id" label-field="name" description-field="team" items='${items}' ${attributes}></c2-virtual-list>`

test('renders one option per item, with its label and description', async ({ page, renderScenario }) => {
  await renderScenario(list())
  await expect(page.getByRole('listbox')).toBeVisible()
  await expect(options(page)).toHaveCount(4)
  await expect(options(page).first()).toHaveHostAria('role', 'option')
  await expect(options(page).first()).toContainText('Ada Lovelace')
  await expect(options(page).first()).toContainText('Analytics')
  await accessible(page)
})

test('falls back to a conventional label field, so a list of plain objects needs no configuration', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-virtual-list aria-label="Fruit" items='[{"name":"Apple"},{"name":"Pear"}]'></c2-virtual-list>`)
  await expect(options(page).first()).toContainText('Apple')
  await expect(options(page).last()).toContainText('Pear')
})

test('renders a list of bare strings', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-virtual-list aria-label="Fruit" items='["Apple","Pear"]'></c2-virtual-list>`)
  await expect(options(page).first()).toContainText('Apple')
  await expect(options(page).last()).toContainText('Pear')
})

test('windows a long list: the DOM stays small and the scrollbar spans everything', async ({ page, renderScenario }) => {
  await renderScenario(list())
  await props(page.locator('c2-virtual-list'), { itemKey: '', labelField: 'name' })
  await page.evaluate(() => window.virtualListScenario.fill(50_000))

  const before = await page.evaluate(() => window.virtualListScenario.stats())
  expect(before.renderedItems).toBeLessThan(60)
  expect(before.scrollHeight).toBeGreaterThan(50_000 * 30)
  expect(before.firstIndex).toBe(0)

  await page.evaluate(() => window.virtualListScenario.scrollTo(36_000))
  const after = await page.evaluate(() => window.virtualListScenario.stats())
  expect(after.renderedItems).toBeLessThan(60)
  expect(after.firstIndex).toBeGreaterThan(900)
  expect(after.scrollHeight).toBe(before.scrollHeight)
})

test('single selection replaces, multiple selection toggles and extends with shift', async ({ page, renderScenario }) => {
  await renderScenario(list('selection="single"'))
  const host = page.locator('c2-virtual-list')
  await watch(host, 'selection-change')

  await options(page)
    .filter({ hasText: /Grace Hopper/ })
    .click()
  await expect(host).toHaveJSProperty('value', ['g'])
  await options(page)
    .filter({ hasText: /Alan Turing/ })
    .click()
  await expect(host).toHaveJSProperty('value', ['t'])
  await expect(options(page).filter({ hasText: /Alan Turing/ })).toHaveHostAria('aria-selected', 'true')
  await expect(options(page).filter({ hasText: /Grace Hopper/ })).toHaveHostAria('aria-selected', 'false')
  await expect(host).toHaveAttribute(
    'data-events',
    JSON.stringify([
      { value: ['g'], items: [PEOPLE[1]] },
      { value: ['t'], items: [PEOPLE[2]] },
    ]),
  )

  await props(host, { selection: 'multiple', value: [] })
  await options(page)
    .filter({ hasText: /Ada Lovelace/ })
    .click()
  await options(page)
    .filter({ hasText: /Katherine Johnson/ })
    .click({ modifiers: ['Shift'] })
  await expect(host).toHaveJSProperty('value', ['a', 'g', 't', 'k'])

  await options(page)
    .filter({ hasText: /Grace Hopper/ })
    .click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] })
  await expect(host).toHaveJSProperty('value', ['a', 't', 'k'])
})

test.describe('with a finger', () => {
  test.use({ hasTouch: true })

  for (const disabled of [false, true])
    test(`a tap on the label of a c2-checkbox${disabled ? ' that only shows the choice' : ''} chooses its row once`, async ({ page, renderScenario }) => {
      await renderScenario(list('selection="multiple" value="g"') + '<c2-checkbox hidden></c2-checkbox>')
      const host = page.locator('c2-virtual-list')
      await host.evaluate((element, disabled) => {
        const label = document.createElement('label')
        label.append('Seen', Object.assign(document.createElement('c2-checkbox'), { disabled }))
        element.shadowRoot!.querySelectorAll('c2-list-item')[0].append(label)
      }, disabled)
      await page.getByText('Seen').tap({ force: true })
      await expect(host).toHaveJSProperty('value', ['g', 'a'])
      await page.getByText('Seen').tap({ force: true })
      await expect(host).toHaveJSProperty('value', ['g'])
    })

  test('each tap adds a row to several, or takes it away', async ({ page, renderScenario }) => {
    await renderScenario(list('selection="multiple"'))
    const host = page.locator('c2-virtual-list')
    const row = (name: RegExp) => options(page).filter({ hasText: name })
    await row(/Ada Lovelace/).tap()
    await row(/Grace Hopper/).tap()
    await expect(host).toHaveJSProperty('value', ['a', 'g'])
    await row(/Ada Lovelace/).tap()
    await expect(host).toHaveJSProperty('value', ['g'])
    // A box in a row stands for the choice, also by its label, whose tap is two clicks. A button leaves the choice alone.
    await host.evaluate((element) => {
      const [button, label] = [document.createElement('button'), document.createElement('label')]
      button.textContent = 'Menu'
      label.append('Seen', Object.assign(document.createElement('input'), { type: 'checkbox' }))
      element.shadowRoot!.querySelectorAll('c2-list-item')[1].append(button, label)
    })
    await page.getByRole('button', { name: 'Menu' }).tap()
    await expect(host).toHaveJSProperty('value', ['g'])
    await page.getByText('Seen').tap()
    await expect(page.getByRole('checkbox', { name: 'Seen' })).toBeChecked()
    await expect(host).toHaveJSProperty('value', [])
    await row(/Ada Lovelace/).tap()
    await page.getByRole('button', { name: 'Menu' }).tap()
    await expect(host).toHaveJSProperty('value', ['a'])
    await page.getByRole('checkbox', { name: 'Seen' }).tap()
    await expect(host).toHaveJSProperty('value', ['a', 'g'])
    await page.getByRole('checkbox', { name: 'Seen' }).tap()
    await expect(host).toHaveJSProperty('value', ['a'])
    // One that only shows the choice is off, and gets no click from its label.
    await page.getByRole('checkbox', { name: 'Seen' }).evaluate((box: HTMLInputElement) => (box.disabled = true))
    await page.getByText('Seen').tap({ force: true })
    await expect(host).toHaveJSProperty('value', ['a', 'g'])
    await page.getByText('Seen').tap({ force: true })
    await expect(host).toHaveJSProperty('value', ['a'])
    // A box that passes the click of its label on to a field of its own, as `c2-checkbox` does, and a switch.
    await host.evaluate((element) => {
      const around = document.createElement('label')
      const box = document.createElement('span')
      const field = Object.assign(document.createElement('input'), { type: 'checkbox' })
      box.attachShadow({ mode: 'open' }).append(field)
      around.append('Around', box)
      around.addEventListener('click', (event) => event.composedPath()[0] === around && field.click())
      const notify = Object.assign(document.createElement('input'), { type: 'checkbox', role: 'switch', ariaLabel: 'Notify' })
      element.shadowRoot!.querySelectorAll('c2-list-item')[1].append(around, notify)
    })
    await page.getByRole('button', { name: 'Menu' }).tap()
    await expect(host).toHaveJSProperty('value', ['a'])
    await page.getByText('Around').tap()
    await expect(host).toHaveJSProperty('value', ['a', 'g'])
    await page.getByRole('switch', { name: 'Notify' }).tap()
    await expect(host).toHaveJSProperty('value', ['a', 'g'])
    await props(host, { value: ['g'] })
    // A scroll with a finger leaves nothing behind for a click that comes without a press.
    await row(/Ada Lovelace/).evaluate((element: HTMLElement) => {
      const touch = { bubbles: true, composed: true, pointerType: 'touch' }
      element.dispatchEvent(new PointerEvent('pointerdown', touch))
      element.dispatchEvent(new PointerEvent('pointercancel', touch))
      element.click()
    })
    await expect(host).toHaveJSProperty('value', ['a'])
    // The row is a plain one again: a tap in its middle could land on the box that is off, which gets no click.
    await host.evaluate((element) => element.shadowRoot!.querySelectorAll('c2-list-item > :is(button, label, input)').forEach((added) => added.remove()))
    // One choice is still one.
    await props(host, { selection: 'single', value: [] })
    await row(/Ada Lovelace/).tap()
    await row(/Grace Hopper/).tap()
    await expect(host).toHaveJSProperty('value', ['g'])
    // A mouse chooses that row alone, as ever.
    await props(host, { selection: 'multiple', value: ['g'] })
    await row(/Ada Lovelace/).click()
    await expect(host).toHaveJSProperty('value', ['a'])
  })
})

test('a disabled item cannot be selected', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-virtual-list aria-label="People" selection="single" item-key="id" label-field="name" disabled-field="blocked"
       items='[{"id":"a","name":"Ada"},{"id":"b","name":"Blocked","blocked":true}]'></c2-virtual-list>`,
  )
  const host = page.locator('c2-virtual-list')
  await expect(options(page).filter({ hasText: 'Blocked' })).toHaveHostAria('aria-disabled', 'true')
  // `force`, because Playwright refuses to click an element the list has already marked `aria-disabled`.
  await options(page).filter({ hasText: 'Blocked' }).click({ force: true })
  await expect(host).toHaveJSProperty('value', [])
})

test('the keyboard walks the list and Enter selects', async ({ page, renderScenario }) => {
  await renderScenario(list('selection="single"'))
  const host = page.locator('c2-virtual-list')

  await options(page).first().focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', ['t'])

  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', ['k'])

  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await expect(host).toHaveJSProperty('value', ['a'])
})

test('the keyboard reaches an item far outside the rendered window', async ({ page, renderScenario }) => {
  await renderScenario(list())
  await page.evaluate(() => window.virtualListScenario.fill(50_000))
  await options(page).first().focus()
  await page.keyboard.press('End')
  await page.evaluate(() => window.virtualListScenario.settle())

  const stats = await page.evaluate(() => window.virtualListScenario.stats())
  expect(stats.lastIndex).toBe(49_999)
  await expect(page.locator('c2-virtual-list')).toHaveJSProperty('focusedIndex', 49_999)
})

test('the search property narrows the list and reports how many matched', async ({ page, renderScenario }) => {
  await renderScenario(list())
  const host = page.locator('c2-virtual-list')
  await watch(host, 'search-change')

  // `an` is in both Analytics teams and in Alan, but in no other name or team.
  await props(host, { search: 'an' })
  await expect(options(page)).toHaveCount(2)

  await props(host, { search: 'grace' })
  await expect(options(page)).toHaveText([/Grace Hopper/])
  await expect(host).toHaveAttribute(
    'data-events',
    JSON.stringify([
      { search: 'an', matchCount: 2 },
      { search: 'grace', matchCount: 1 },
    ]),
  )

  await props(host, { search: '' })
  await expect(options(page)).toHaveCount(4)
})

test('typing in the built-in search field filters, highlights, and shows a no-results message', async ({ page, renderScenario }) => {
  await renderScenario(list('searchable highlight search-debounce="0"'))
  await page.getByRole('searchbox').fill('lovelace')
  await expect(options(page)).toHaveCount(1)
  await expect(page.locator('c2-virtual-list').locator('mark')).toHaveText('Lovelace')

  await page.getByRole('searchbox').fill('nobody')
  await expect(options(page)).toHaveCount(0)
  await expect(page.locator('c2-virtual-list')).toContainText('No matches')
  await accessible(page)
})

test('search-fields limits what a query is matched against', async ({ page, renderScenario }) => {
  await renderScenario(list('search-fields="team"'))
  await props(page.locator('c2-virtual-list'), { search: 'analytics' })
  await expect(options(page)).toHaveCount(2)

  await props(page.locator('c2-virtual-list'), { search: 'ada' })
  await expect(options(page)).toHaveCount(0)
})

test('a matcher replaces the built-in field matching', async ({ page, renderScenario }) => {
  await renderScenario(list())
  await page.locator('c2-virtual-list').evaluate(async (element) => {
    const list = element as HTMLElement & { matcher: unknown; search: string; updateComplete: Promise<boolean> }
    list.matcher = (item: { id: string }, query: string) => item.id === query
    list.search = 'k'
    await list.updateComplete
  })
  await expect(options(page)).toHaveText([/Katherine Johnson/])
})

test('sort orders the list, and the attribute form parses field:direction', async ({ page, renderScenario }) => {
  await renderScenario(list('sort="name:desc"'))
  await expect(options(page).first()).toContainText('Katherine Johnson')

  await props(page.locator('c2-virtual-list'), { sort: { field: 'name', direction: 'asc' } })
  await expect(options(page).first()).toContainText('Ada Lovelace')
})

test('empty, loading and error states each replace the list', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-virtual-list aria-label="People" items="[]"></c2-virtual-list>`)
  const host = page.locator('c2-virtual-list')
  await expect(host).toContainText('No items')

  await props(host, { loading: true })
  await expect(host.locator('c2-spinner')).toBeVisible()

  await props(host, { loading: false, error: 'Could not load' })
  await expect(host).toContainText('Could not load')
})

test('stable search, footer, and shared state parts coexist with assigned-only slots', async ({ page, renderScenario }) => {
  await renderScenario(
    '<c2-virtual-list searchable items="[]"><span class="slot-probe" slot="toolbar">Tools</span><span slot="footer">Footer</span><span slot="empty">Empty</span><span slot="loading">Loading</span><span slot="error">Error</span><span class="slot-probe" slot="no-results">None</span></c2-virtual-list>',
  )
  await page.addStyleTag({
    content:
      'c2-virtual-list::part(search){background:rgb(1,2,3)}c2-virtual-list::part(footer){background:rgb(4,5,6)}c2-virtual-list::part(state){background:rgb(7,8,9)}',
  })
  const host = page.locator('c2-virtual-list')
  await expect(host.locator('[part="search"]')).toHaveCSS('background-color', 'rgb(1, 2, 3)')
  await expect(host.locator('[part="footer"]')).toHaveCSS('background-color', 'rgb(4, 5, 6)')
  for (const state of [
    { loading: false, error: '' },
    { loading: true, error: '' },
    { loading: false, error: 'Failed' },
  ]) {
    await props(host, state)
    await expect(host.locator('[part="state"]')).toHaveCSS('background-color', 'rgb(7, 8, 9)')
  }
  await page.locator('.slot-probe').evaluateAll((nodes) => nodes.forEach((node) => ((node as HTMLElement).style.color = 'rgb(10, 11, 12)')))
  await expect
    .poll(() => page.locator('.slot-probe').evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).style.color)))
    .toEqual(Array(2).fill('rgb(10, 11, 12)'))
})

test('a data source is asked only for the blocks the window needs, and search goes to the server', async ({ page, renderScenario }) => {
  await renderScenario(list('block-size="100"'))
  await page.evaluate(() => window.virtualListScenario.useDataSource(10_000))

  await expect(page.locator('c2-virtual-list')).toHaveJSProperty('itemCount', 10_000)
  expect(await page.evaluate(() => window.virtualListScenario.requestCount())).toBeLessThan(4)
  await expect(options(page).first()).toContainText('Ada Lovelace 1')

  await props(page.locator('c2-virtual-list'), { search: 'Ada Lovelace 1' })
  await page.evaluate(() => window.virtualListScenario.settle())
  // 1, 15, 22, … every name containing the string — far fewer than the 10 000 it started with.
  await expect(page.locator('c2-virtual-list')).not.toHaveJSProperty('itemCount', 10_000)
  await expect(options(page).first()).toContainText('Ada Lovelace 1')
})

test('rows a data source has not delivered yet render as skeletons, not as gaps', async ({ page, renderScenario }) => {
  await renderScenario(list('block-size="50"'))
  await page.evaluate(() => window.virtualListScenario.useDataSource(5_000))
  await page.evaluate(() => window.virtualListScenario.hold())
  await page.evaluate(() => window.virtualListScenario.scrollTo(60_000))

  await expect(page.locator('c2-virtual-list').locator('css=.skeleton').first()).toBeVisible()
  await page.evaluate(() => window.virtualListScenario.release())
  await expect(page.locator('c2-virtual-list').locator('css=.skeleton')).toHaveCount(0)
})

test('scrollToIndex brings a far item into view', async ({ page, renderScenario }) => {
  await renderScenario(list())
  await page.evaluate(() => window.virtualListScenario.fill(50_000))
  await page.locator('c2-virtual-list').evaluate((element) => (element as HTMLElement & { scrollToIndex(index: number): void }).scrollToIndex(30_000))
  await page.evaluate(() => window.virtualListScenario.settle())

  const stats = await page.evaluate(() => window.virtualListScenario.stats())
  expect(stats.firstIndex).toBeLessThanOrEqual(30_000)
  expect(stats.lastIndex).toBeGreaterThanOrEqual(30_000)
})

test('virtual="never" renders every row', async ({ page, renderScenario }) => {
  await renderScenario(list('virtual="never"'))
  await page.evaluate(() => window.virtualListScenario.fill(300))
  await expect(options(page)).toHaveCount(300)
})

test('refresh picks up an items array that was mutated in place', async ({ page, renderScenario }) => {
  await renderScenario(list())
  await expect(options(page)).toHaveCount(4)

  await page.locator('c2-virtual-list').evaluate(async (element) => {
    const host = element as HTMLElement & { items: unknown[]; refresh(): void; updateComplete: Promise<boolean> }
    host.items.push({ id: 'r', name: 'Radia Perlman', team: 'Networks' })
    host.refresh()
    await host.updateComplete
  })
  await expect(options(page)).toHaveCount(5)
})

test('a run of adjacent selected rows squares the corners between them', async ({ page, renderScenario }) => {
  await renderScenario(list('selection="multiple" value="g;t"'))
  const joins = () =>
    page
      .locator('c2-virtual-list')
      .evaluate((element) =>
        [...element.shadowRoot!.querySelectorAll('.item')].map(
          (row) => `${row.hasAttribute('joined-before') ? 'b' : ''}${row.hasAttribute('joined-after') ? 'a' : ''}` || '-',
        ),
      )

  // Grace and Alan are neighbours: the first squares its bottom, the second its top, and the run reads as one block.
  expect(await joins()).toEqual(['-', 'a', 'b', '-'])

  // The attributes have to actually reach `c2-list-item`'s rule, or the run still renders as two pills.
  const radii = await page.locator('c2-virtual-list').evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll('.item')]
      .slice(1, 3)
      .map((row) => getComputedStyle(row.shadowRoot!.querySelector('.c2-list-item')!))
      .map((style) => [style.borderTopLeftRadius, style.borderBottomLeftRadius]),
  )
  expect(radii).toEqual([
    ['6px', '0px'],
    ['0px', '6px'],
  ])

  // A gap in the selection joins nothing.
  await props(page.locator('c2-virtual-list'), { value: ['a', 't'] })
  expect(await joins()).toEqual(['-', '-', '-', '-'])
})

test('a selected run stays joined across the edge of the rendered window', async ({ page, renderScenario }) => {
  await renderScenario(list('selection="multiple"'))
  await page.evaluate(() => window.virtualListScenario.fill(4_000))
  // Keys fall back to the row index when no item-key resolves, so this selects a solid run of 40 rows.
  await props(page.locator('c2-virtual-list'), { itemKey: '', value: Array.from({ length: 40 }, (_, index) => String(index + 980)) })
  await page.evaluate(() => window.virtualListScenario.scrollTo(36_000))

  const rendered = await page.locator('c2-virtual-list').evaluate((element) =>
    [...element.shadowRoot!.querySelectorAll('.item')]
      .map((row) => ({
        index: Number((row as HTMLElement).dataset.index),
        before: row.hasAttribute('joined-before'),
        after: row.hasAttribute('joined-after'),
      }))
      .filter((row) => row.index >= 981 && row.index <= 1018),
  )
  // Every interior row of the run is joined on both sides, including the ones at the window boundary.
  expect(rendered.length).toBeGreaterThan(0)
  expect(rendered.every((row) => row.before && row.after)).toBe(true)
})

test('a part on what renderItem returns is reachable as c2-virtual-list::part()', async ({ page, renderScenario }) => {
  await renderScenario(list())
  const host = page.locator('c2-virtual-list')
  await host.evaluate(async (element) => {
    const virtualList = element as HTMLElement & {
      renderItem: (context: { item: { name: string; team: string } }) => unknown
      updateComplete: Promise<boolean>
    }
    virtualList.renderItem = ({ item }) => {
      const badge = document.createElement('span')
      badge.setAttribute('part', `team team-${item.team.toLowerCase()}`)
      badge.textContent = item.name
      return badge
    }
    await virtualList.updateComplete
  })
  await page.addStyleTag({ content: 'c2-virtual-list::part(team){border:1px solid rgb(1, 2, 3)}c2-virtual-list::part(team-flight){color:rgb(200, 0, 0)}' })
  const badges = host.locator('[part~="team"]')
  await expect(badges).toHaveCount(4)
  await expect(badges.first()).toHaveCSS('border-top-color', 'rgb(1, 2, 3)')
  await expect(badges.last()).toHaveCSS('color', 'rgb(200, 0, 0)')
  await expect(badges.first()).not.toHaveCSS('color', 'rgb(200, 0, 0)')
})

test('the empty and no-results messages follow the page language', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr"><c2-virtual-list aria-label="Personnes" items="[]"></c2-virtual-list></div>`)
  await expect(page.locator('c2-virtual-list')).toContainText('Aucun élément')
})

test('shared selection controls commit once and value assignments stay silent', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-virtual-list selection="multiple" item-key="id" disabled-field="blocked" items='[{"id":"a"},{"id":"b","blocked":true},{"id":"c"}]'></c2-virtual-list>`,
  )
  await checkSelectionControls(page.locator('c2-virtual-list'))
})

test('data state reports committed changes and retries a failed first request', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:240px"></c2-virtual-list>')
  const host = page.locator('c2-virtual-list')
  await checkDataState(host)
  await host.evaluate((node) => {
    let calls = 0
    Object.assign(node, {
      dataSource: {
        getItems() {
          if (++calls === 1) throw new Error('')
          return Promise.resolve({ items: [{ id: 'one' }], total: 1 })
        },
      },
    })
  })
  await expect(host).toHaveJSProperty('dataState', 'error')
  await host.evaluate((node) => (node as HTMLElement & { refresh(): void }).refresh())
  await expect(host).toHaveJSProperty('dataState', 'ready')
})

test('data request controls abort, refresh, retry and ignore stale replies', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-virtual-list></c2-virtual-list>`)
  await checkDataRequests(page.locator('c2-virtual-list'))
})

test('retry asks only for the failed block and keeps the rows and the position', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:300px" aria-label="People"></c2-virtual-list>')
  const list = page.locator('c2-virtual-list')
  await list.evaluate((node) => {
    const element = node as HTMLElement & { dataSource: unknown }
    let offline = false
    node.addEventListener('go-offline', () => (offline = true))
    node.addEventListener('go-online', () => ((offline = false), (node.dataset.asked = '')))
    element.dataSource = {
      getItems: async ({ start, count }: { start: number; count: number }) => {
        if (offline) throw new Error('offline')
        node.dataset.asked = `${node.dataset.asked ?? ''} ${start}`
        return { items: Array.from({ length: count }, (_, index) => `Row ${start + index}`), total: 5000 }
      },
    }
  })
  await expect(list).toHaveJSProperty('dataState', 'ready')
  const viewport = list.locator('.viewport')
  await list.evaluate((node) => node.dispatchEvent(new Event('go-offline')))
  await viewport.evaluate((node) => (node.scrollTop = 60_000))
  await expect(list).toHaveJSProperty('dataState', 'error')
  await list.evaluate((node) => {
    node.dispatchEvent(new Event('go-online'))
    ;(node as HTMLElement & { retry(): void }).retry()
  })
  await expect(list).toHaveJSProperty('dataState', 'ready')
  await expect(list).toHaveAttribute('data-asked', /\d/)
  await expect(viewport).toHaveJSProperty('scrollTop', 60_000)
  expect((await list.getAttribute('data-asked'))!.trim().split(' ')).not.toContain('0')
})

test('a data source that answers with nothing is an error, not endless loading', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list aria-label="People"></c2-virtual-list>')
  const list = page.locator('c2-virtual-list')
  await list.evaluate((node) => void Object.assign(node, { dataSource: { getItems: async () => undefined } }))
  await expect(list).toHaveJSProperty('dataState', 'error')
})

test('a request left from an outage does not bring the error back after a retry', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:600px" block-size="5" aria-label="People"></c2-virtual-list>')
  const list = page.locator('c2-virtual-list')
  await list.evaluate((node) => {
    let offline = false
    let hanging = 0
    node.addEventListener('go-offline', () => (offline = true))
    node.addEventListener('go-online', () => (offline = false))
    const getItems = async ({ start, count }: { start: number; count: number }) => {
      if (offline) {
        // The first request fails at once, the others hang until they time out.
        node.dataset.hanging = String(++hanging)
        if (hanging > 1) await new Promise((resolve) => node.addEventListener('time-out', resolve, { once: true }))
        throw new Error('offline')
      }
      return { items: Array.from({ length: count }, (_, index) => `Row ${start + index}`), total: 5000 }
    }
    Object.assign(node, { dataSource: { getItems } })
  })
  await expect(list).toHaveJSProperty('dataState', 'ready')
  await list.evaluate((node) => node.dispatchEvent(new Event('go-offline')))
  await list.locator('.viewport').evaluate((node) => (node.scrollTop = 20_000))
  await expect(list).toHaveJSProperty('dataState', 'error')
  expect(Number(await list.getAttribute('data-hanging'))).toBeGreaterThan(1)
  await list.evaluate(async (node) => {
    node.dispatchEvent(new Event('go-online'))
    ;(node as HTMLElement & { retry(): void }).retry()
    // `loading` until the missing rows are in, not `ready` over placeholders.
    node.dataset.retrying = (node as HTMLElement & { dataState: string }).dataState
    await new Promise((resolve) => setTimeout(resolve, 50))
    node.dispatchEvent(new Event('time-out'))
    await new Promise((resolve) => setTimeout(resolve))
  })
  await expect(list).toHaveJSProperty('dataState', 'ready')
  await expect(list).toHaveAttribute('data-retrying', 'loading')
  await expect(list.locator('.viewport')).toHaveJSProperty('scrollTop', 20_000)
})

test('retry reloads when the source reported its own error and answered with no rows', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:300px" aria-label="People"></c2-virtual-list>')
  const host = page.locator('c2-virtual-list')
  await host.evaluate((node) => {
    let asked = 0
    const load = async () => {
      if (++asked > 1) return { items: [{ id: 1, label: 'Row' }], total: 1 }
      Object.assign(node, { error: 'Offline' })
      return { items: [], total: 0 }
    }
    Object.assign(node, { dataSource: { getItems: load } })
  })
  await expect(host).toHaveJSProperty('dataState', 'error')
  await host.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await expect(host).toHaveJSProperty('dataState', 'ready')
})

test('retry keeps the loaded rows when the ones that failed are out of view', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:300px" block-size="20" aria-label="People"></c2-virtual-list>')
  const list = page.locator('c2-virtual-list')
  await list.evaluate((node) => {
    const getItems = async ({ start, count }: { start: number; count: number }) => {
      node.dataset.asked = `${node.dataset.asked ?? ''} ${start}`
      if (start >= 100) throw new Error('offline')
      return { items: Array.from({ length: count }, (_, index) => `Row ${start + index}`), total: 5000 }
    }
    Object.assign(node, { dataSource: { getItems } })
  })
  await expect(list).toHaveJSProperty('dataState', 'ready')
  const viewport = list.locator('.viewport')
  await viewport.evaluate((node) => (node.scrollTop = 20_000))
  await expect(list).toHaveJSProperty('dataState', 'error')
  await viewport.evaluate((node) => {
    const scrolled = new Promise((resolve) => node.addEventListener('scroll', () => requestAnimationFrame(resolve), { once: true }))
    node.scrollTop = 40
    return scrolled
  })
  await list.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await expect(list).toHaveJSProperty('dataState', 'ready')
  await expect(viewport).toHaveJSProperty('scrollTop', 40)
  expect((await list.getAttribute('data-asked'))!.match(/ 0(?= |$)/g)).toHaveLength(1)
})

test('retry reloads for an error of the application with the text of an earlier request error', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:300px" aria-label="People"></c2-virtual-list>')
  const host = page.locator('c2-virtual-list')
  await host.evaluate((node) => {
    let asked = 0
    const load = async () => {
      node.dataset.asked = String(++asked)
      if (asked === 1) return { items: Array.from({ length: 100 }, (_, id) => ({ id, label: String(id) })), total: 200 }
      if (asked === 2) throw new Error('Failed to fetch')
      return { items: Array.from({ length: 100 }, (_, id) => ({ id, label: String(id) })), total: 200 }
    }
    Object.assign(node, { blockSize: 100, dataSource: { getItems: load } })
  })
  await expect(host).toHaveJSProperty('dataState', 'ready')
  const retry = () => host.evaluate((node) => (node as HTMLElement & { retry(): void }).retry())
  await host.evaluate((node) => (node as HTMLElement & { refresh(): void }).refresh())
  await expect(host).toHaveJSProperty('dataState', 'error')
  await retry()
  await expect(host).toHaveJSProperty('dataState', 'ready')
  const asked = Number(await host.getAttribute('data-asked'))
  await host.evaluate((node) => Object.assign(node, { error: 'Failed to fetch' }))
  await expect(host).toHaveJSProperty('dataState', 'error')
  await retry()
  await expect(host).toHaveJSProperty('dataState', 'ready')
  expect(Number(await host.getAttribute('data-asked'))).toBeGreaterThan(asked)
})

test('an error the source sets itself is kept when it answers with nothing', async ({ page, renderScenario }) => {
  await renderScenario('<c2-virtual-list style="height:300px" aria-label="People"></c2-virtual-list>')
  const list = page.locator('c2-virtual-list')
  await list.evaluate(async (node) => {
    const answered = new Promise((resolve) => {
      const getItems = async () => {
        Object.assign(node, { error: 'You are offline' })
        setTimeout(resolve)
        return undefined
      }
      Object.assign(node, { dataSource: { getItems } })
    })
    await answered
  })
  await expect(list).toHaveJSProperty('error', 'You are offline')
})

test('sort reads JSON or field:direction, as an attribute or assigned to the property', async ({ page, renderScenario }) => {
  await renderScenario(list(`sort='{"field":"name","direction":"desc"}'`))
  await expect(options(page).first()).toContainText('Katherine Johnson')
  await props(page.locator('c2-virtual-list'), { sort: '{"field":"name","direction":"asc"}' })
  await expect(options(page).first()).toContainText('Ada Lovelace')
  await props(page.locator('c2-virtual-list'), { sort: 'name:desc' })
  await expect(options(page).first()).toContainText('Katherine Johnson')
  // `sort` is reflected: a field holding `:` must read back as itself.
  const entry = { field: 'meta:name', direction: 'desc' }
  await props(page.locator('c2-virtual-list'), { sort: entry })
  await expect(page.locator('c2-virtual-list')).toHaveAttribute('sort', JSON.stringify(entry))
})

test('Tab and Shift+Tab leave a row, a component of its own, after a click on its label', async ({ page, renderScenario, tab }) => {
  await renderScenario(list())
  await leavesAfterPress(options(page).nth(1), options(page).nth(1).getByText('Grace Hopper'), tab)
})

test('the wheel over it moves the page while it has nothing to scroll', async ({ page, renderScenario }) => {
  await renderScenario(`<c2-virtual-list aria-label="Fruit" items='[{"name":"Apple"},{"name":"Pear"}]'></c2-virtual-list>`)
  expect(await wheelOver(page, page.locator('c2-virtual-list .viewport'))).toBeGreaterThan(0)
})
