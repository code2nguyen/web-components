import type { Page } from '@playwright/test'
import { test, expect, props, watch, accessible } from '../../../../tests/component-fixture'

// The rows-per-page menu is a `c2-select`, whose `c2-list` and `c2-list-item` hosts state their roles through
// ElementInternals, which getByRole cannot see: find them by tag.
const pageSizeList = (page: Page) => page.locator('c2-table-pagination c2-list')
const pageSizeOption = (page: Page, name: string) => page.locator('c2-table-pagination c2-list-item', { hasText: name })

test('it shows the range of items and steps through it', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="10" page="3"></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await expect(host).toContainText('21–30 of 100')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(host).toContainText('31–40 of 100')
  await accessible(page)
})

test('changing the rows per page keeps the first row of the page visible', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="10" page="3" page-size-options="10,25,50"></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await watch(host, 'page-size-change')
  await page.getByRole('button', { name: 'Rows per page' }).click()
  await expect(pageSizeOption(page, '25')).toHaveHostAria('role', 'option')
  await pageSizeOption(page, '25').click()
  await expect(host).toHaveJSProperty('pageSize', 25)
  // Row 21 was the first row on show, so 25 rows a page puts it on page 1.
  await expect(host).toHaveJSProperty('page', 1)
  await expect(host).toContainText('1–25 of 100')
  await expect(host).toHaveAttribute('data-events', JSON.stringify([{ pageSize: 25, previousPageSize: 10, page: 1 }]))
})

test('hide-page-size and hide-range strip the row down to its arrows', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page="2" hide-page-size hide-range></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await expect(host).not.toContainText('Rows per page')
  await expect(host).not.toContainText('of 100')
  await expect(host.getByRole('button')).toHaveCount(2)
})

test('the labels and templates carry the whole wording', async ({ page, renderScenario }) => {
  await renderScenario(
    `<c2-table-pagination
      
       total-items="100"
       page-size="10"
       page="3"
       previous-label="Précédent"
       next-label="Suivant"
       page-size-label="Lignes par page :"
       range-template="{start} à {end} sur {total}"></c2-table-pagination>`,
  )
  const host = page.locator('c2-table-pagination')
  await expect(host).toContainText('21 à 30 sur 100')
  await expect(host).toContainText('Lignes par page :')
  await expect(page.getByRole('button', { name: 'Précédent' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Suivant' })).toBeVisible()
})

test('an empty page-size label shows no text, and the select keeps its name', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="10" page-size-label=""></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await expect(host.locator('.c2-pagination-page-size .c2-pagination-label')).toHaveCount(0)
  await expect(host.locator('[part="page-size"]')).toHaveAttribute('aria-label', 'Rows per page')
})

test('the rows-per-page dropdown has a floor, so one-digit options do not open a sliver', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="9" page-size="4" page-size-options="4,8"></c2-table-pagination>')
  const trigger = page.getByRole('button', { name: 'Rows per page' })
  await trigger.click()
  const list = await pageSizeList(page).boundingBox()
  const button = await trigger.boundingBox()
  // Wide enough for a three-digit option, and wider than a one-digit trigger — but no wider than it needs to be.
  expect(list!.width).toBeGreaterThan(48)
  expect(list!.width).toBeLessThan(70)
  expect(list!.width).toBeGreaterThan(button!.width)
})

test('a pager connects to a table that upgrades after the pager', async ({ page }) => {
  await page.goto('/packages/components/pagination/test/scenarios.html')
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.modulesReady === 'true')).toBe(true)
  await page.locator('main').evaluate(async (main) => {
    main.innerHTML = `<c2-table aria-label="Orders" page-size="2" rows='[{"id":1},{"id":2},{"id":3},{"id":4}]' style="height:240px;width:460px">
      <c2-table-column field="id" header="Id"></c2-table-column>
      <c2-table-pagination slot="footer" hide-page-size></c2-table-pagination>
    </c2-table>`
    await main.querySelector('c2-table-pagination')!.updateComplete
    if (customElements.get('c2-table')) throw new Error('Table already upgraded')
    const moduleUrl = '/packages/components/table/src/table.ts'
    await import(moduleUrl)
    await customElements.whenDefined('c2-table')
  })
  const pager = page.locator('c2-table-pagination')
  await expect(pager).toHaveJSProperty('totalItems', 4)
  await expect(pager).toHaveJSProperty('pageSize', 2)
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('c2-table')).toHaveJSProperty('page', 2)
  await expect(pager).toHaveJSProperty('page', 2)
})

test('page-size-options reads a JSON array or a list, as an attribute or assigned to the property', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="5" page-size-options="[5, 15]"></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await expect(host).toHaveJSProperty('pageSizeOptions', [5, 15])
  await props(host, { pageSizeOptions: '[5,20,40]' })
  await expect(host).toHaveJSProperty('pageSizeOptions', [5, 20, 40])
  await page.getByRole('button', { name: 'Rows per page' }).click()
  await expect(pageSizeOption(page, '40')).toBeVisible()
  await props(host, { pageSizeOptions: '5,30' })
  await expect(host).toHaveJSProperty('pageSizeOptions', [5, 30])
})

test('its built-in text follows the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(
    '<div lang="fr"><c2-table-pagination total-items="100" page-size="10" page-size-options="10,20" show-first-last></c2-table-pagination></div>',
  )
  const host = page.locator('c2-table-pagination')
  await expect(host).toContainText('1–10 sur 100')
  await expect(host).toContainText('Lignes par page :')
  // The names of the arrows and the landmark are those of c2-pagination.
  await expect(host.getByRole('navigation', { name: 'Pagination' })).toBeVisible()
  for (const name of ['Première', 'Précédent', 'Suivant', 'Dernière']) await expect(host.getByRole('button', { name })).toBeVisible()
})

test('the arrows show no text, and the first and last jumps reach both ends', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="10" page="3" show-first-last></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await expect(host.locator('.c2-pagination-nav-label')).toHaveCount(0)
  expect(await host.getByRole('button', { name: 'Next' }).boundingBox()).toMatchObject({ width: 36, height: 36 })
  await host.getByRole('button', { name: 'Last' }).click()
  await expect(host).toContainText('91–100 of 100')
  await host.getByRole('button', { name: 'First' }).click()
  await expect(host).toHaveJSProperty('page', 1)
})

test('the groups drop onto a second line in a narrow container, and stay on one in a wide one', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="10" page="3" style="width: 600px"></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  const wide = (await host.boundingBox())!.height
  await host.evaluate((element) => element.setAttribute('style', 'width: 220px'))
  await expect.poll(async () => (await host.boundingBox())!.height).toBeGreaterThan(wide)
})

test('taken out and put back, it keeps its page and still pages', async ({ page, renderScenario }) => {
  await renderScenario('<c2-table-pagination total-items="100" page-size="10" page="3"></c2-table-pagination>')
  const host = page.locator('c2-table-pagination')
  await host.evaluate((element) => {
    const parent = element.parentElement!
    element.remove()
    parent.append(element)
  })
  await expect(host).toContainText('21–30 of 100')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(host).toContainText('31–40 of 100')
  await page.getByRole('button', { name: 'Rows per page' }).click()
  await pageSizeOption(page, '25').click()
  await expect(host).toContainText('26–50 of 100')
})
