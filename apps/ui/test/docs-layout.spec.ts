/** The shared layout of the component pages: what comes first, the links to the sections, the cards and the directory. */
import { expect } from '@playwright/test'
import { test } from '../../../tests/fixture'
import { optsOutOfTextEnlargement } from '../../../tests/component-fixture'

test('a Docs page opens on the live example, then the import, then the description and the sections', async ({ page }) => {
  await page.goto('./components/scheduler/')
  const top = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node) => node.getBoundingClientRect().top)
  const order = await Promise.all(['.usage', '.code-block--single', '#about', '#editing'].map(top))
  expect(order).toEqual([...order].sort((a, b) => a - b))
  // For screen readers and for links from elsewhere.
  await expect(page.locator('#usage')).toHaveCSS('position', 'absolute')
  await expect(page.locator('#import')).toHaveCount(1)
  await expect(page.locator('.docs__toc')).toContainText('Editing')
  await expect(page.locator('.docs__toc')).not.toContainText('Import')
})

test('the name and the tabs stay in place from Docs to Gallery to API', async ({ page }) => {
  const boxes = []
  for (const view of ['', 'gallery/', 'api/']) {
    await page.goto(`./components/table/${view}`)
    boxes.push([await page.getByRole('heading', { level: 1 }).boundingBox(), await page.getByRole('navigation', { name: 'Page views' }).boundingBox()])
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Table')
  }
  expect(boxes[1]).toEqual(boxes[0])
  expect(boxes[2]).toEqual(boxes[0])
})

test('a section link brings its title under the line of links and stays marked until the reader scrolls', async ({ page }) => {
  await page.goto('./components/button/gallery/')
  const nav = page.getByRole('navigation', { name: 'On this page' })
  await expect(nav.getByRole('link', { name: 'Variants' })).toHaveAttribute('aria-current', 'true')
  await nav.getByRole('link', { name: 'Floating actions' }).click()
  await expect(nav.getByRole('link', { name: 'Floating actions' })).toHaveAttribute('aria-current', 'true')
  const line = await nav.evaluate((node) => node.getBoundingClientRect().height)
  await expect.poll(() => page.locator('#floating-actions').evaluate((node) => Math.round(node.getBoundingClientRect().top))).toBe(Math.round(56 + line + 24))
  await page.mouse.move(700, 500)
  await page.mouse.wheel(0, -4000)
  await expect(nav.getByRole('link', { name: 'Variants' })).toHaveAttribute('aria-current', 'true')
  await expect(nav.locator('[aria-current]')).toHaveCount(1)

  // Opened in a new tab, the link changes nothing here.
  await nav.getByRole('link', { name: 'Floating actions' }).click({ modifiers: ['ControlOrMeta'] })
  await expect(nav.getByRole('link', { name: 'Variants' })).toHaveAttribute('aria-current', 'true')
  // A scroll that comes with no wheel, key or touch, as a screen reader's: the page stays where the reader went.
  // Examples above the title may still be loading, and the page then goes on to it: wait until nothing moves.
  const settled = () =>
    page.locator('#floating-actions').evaluate(async (title) => {
      let last = ''
      for (let still = 0; still < 20;) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const place = `${window.scrollY} ${title.getBoundingClientRect().top} ${document.documentElement.scrollHeight}`
        still = place === last ? still + 1 : 0
        last = place
      }
      return Math.round(title.getBoundingClientRect().top)
    })
  const leave = async () => {
    await page.evaluate(() => new Promise((resolve) => (document.addEventListener('scrollend', resolve, { once: true }), window.scrollTo(0, 0))))
    await expect(nav.getByRole('link', { name: 'Variants' })).toHaveAttribute('aria-current', 'true')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  }
  await nav.getByRole('link', { name: 'Floating actions' }).click()
  expect(await settled()).toBe(Math.round(56 + line + 24))
  await leave()
  // The same after a link to a title that is already in its place, which scrolls nothing.
  await nav.getByRole('link', { name: 'Floating actions' }).click()
  expect(await settled()).toBe(Math.round(56 + line + 24))
  await nav.getByRole('link', { name: 'Floating actions' }).click()
  await leave()
})

test('side by side, the code takes the place of the example and moves nothing', async ({ page }) => {
  await page.goto('./components/button/gallery/')
  const card = page.locator('figure.example[data-label="Soft"]')
  const before = await card.boundingBox()
  await card.getByRole('button', { name: 'Show code' }).click()
  await expect(card.locator('.example__code')).toBeVisible()
  await expect(card.locator('.example__canvas')).toBeHidden()
  await expect(card.getByRole('button', { name: 'Copy code' })).toHaveCSS('opacity', '1')
  expect(await card.boundingBox()).toEqual(before)
  await card.getByRole('button', { name: 'Hide code' }).click()
  await expect(card.locator('.example__canvas')).toBeVisible()
})

test('the directory filters by name, tag and keyword, and scales a preview instead of cutting it', async ({ page }) => {
  await page.goto('./components/')
  const main = page.locator('.gallery')
  // Mask Input is wider than its frame.
  const card = main.locator('.gallery__card', { has: page.getByRole('link', { name: 'Mask Input' }) })
  await card.scrollIntoViewIfNeeded()
  await expect(card.locator('.gallery__canvas')).toHaveClass(/ready/)
  const fits = () =>
    card.evaluate((node) => {
      const boxes = [...node.querySelectorAll('.gallery__fit *')].map((element) => element.getBoundingClientRect()).filter((box) => box.width > 1)
      const inside = {
        left: Math.min(...boxes.map((box) => box.left)),
        top: Math.min(...boxes.map((box) => box.top)),
        right: Math.max(...boxes.map((box) => box.right)),
        bottom: Math.max(...boxes.map((box) => box.bottom)),
      }
      const frame = node.querySelector('.gallery__canvas')!.getBoundingClientRect()
      return inside.top >= frame.top && inside.bottom <= frame.bottom && inside.left >= frame.left && inside.right <= frame.right
    })
  await expect.poll(fits).toBe(true)
  await page.setViewportSize({ width: 390, height: 780 })
  await expect.poll(fits).toBe(true)
  const filter = main.getByRole('searchbox', { name: 'Filter components' })
  await filter.fill('c2-date-')
  await expect(main.getByRole('link', { name: 'Date Strip' })).toBeVisible()
  await expect(main.getByRole('link', { name: 'Button', exact: true })).toBeHidden()
  await expect(main.getByRole('heading', { name: 'Buttons' })).toBeHidden()
  await filter.fill('nothing like this')
  await expect(main.getByRole('status')).toContainText('No component matches “nothing like this”.')
  await main.getByRole('button', { name: 'Clear' }).click()
  await expect(filter).toBeFocused()
  await expect(main.getByRole('link', { name: 'Button', exact: true })).toBeVisible()
})

test('an API entry on a phone shows its description, and nothing widens the page', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('./components/table/api/')
  await expect(page.locator('.api__entry').first().locator('.api__description')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  // The list of sections opens from the bar.
  const nav = page.getByRole('navigation', { name: 'Sections', exact: true })
  await expect(nav).toBeHidden()
  await page.getByRole('button', { name: 'Sections', exact: true }).click()
  await nav.getByRole('link', { name: /Methods/ }).click()
  await expect(nav).toBeHidden()
  // Under the bar, not behind it.
  await expect.poll(() => page.locator('#api-methods').evaluate((title) => Math.round(title.getBoundingClientRect().top))).toBeGreaterThan(112)
  expect(await page.locator('#api-methods').evaluate((title) => title.getBoundingClientRect().top)).toBeLessThan(200)

  // Loaded again, the page is where the reader was, not back at the section of the address.
  await page.evaluate(() => window.scrollBy(0, 2500))
  const place = await page.evaluate(() => window.scrollY)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!customElements.get('c2-details'))).toBe(true)
  await page.waitForLoadState('networkidle')
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - place)).toBeLessThan(200)

  // Names in a table of the text stay whole.
  await page.goto('./components/todo-list/')
  const name = page.locator('td > code', { hasText: /^highlight$/ }).first()
  await expect(name).toHaveCount(1)
  expect(await name.evaluate((code) => code.getClientRects().length === 1 && code.getBoundingClientRect().height < 30)).toBe(true)
})

test('cards with a row of their own leave no hole among the others', async ({ page }) => {
  await page.goto('./components/bar-chart/gallery/')
  const rows = await page
    .locator('.gallery-grid')
    .first()
    .evaluate((grid) => {
      const width = new Map<number, number>()
      for (const card of grid.querySelectorAll<HTMLElement>(':scope > .example'))
        width.set(card.offsetTop, (width.get(card.offsetTop) ?? -24) + card.offsetWidth + 24)
      return [...width.values()].map((used) => Math.round((used / grid.clientWidth) * 100))
    })
  expect(new Set(rows)).toEqual(new Set([100]))
})

test('a component with a layer of its own stays under the line of links, and out of sight behind its code', async ({ page }) => {
  await page.goto('./components/navigation-menu/gallery/')
  const nav = page.getByRole('navigation', { name: 'On this page' })
  const covered = await page
    .locator('.example__canvas')
    .first()
    .evaluate((canvas) => {
      const line = document.querySelector('.section-nav')!
      // As a sticky header in an example does.
      const header = document.createElement('div')
      header.style.cssText = 'position: relative; z-index: 10; width: 100%; height: 64px; background: red'
      canvas.prepend(header)
      window.scrollBy(0, header.getBoundingClientRect().top - 60)
      const { left, top, height } = line.getBoundingClientRect()
      const box = header.getBoundingClientRect()
      return { over: box.top < top + height && box.bottom > top, hit: !!document.elementFromPoint(left + 20, top + height / 2)?.closest('.section-nav') }
    })
  expect(covered).toEqual({ over: true, hit: true })
  await expect(nav).toBeVisible()

  await page.goto('./components/float-button/gallery/')
  const card = page.locator('figure.example[data-label="Default"]')
  await card.getByRole('button', { name: 'Show code' }).click()
  await expect(card.locator('.example__canvas')).toHaveCSS('opacity', '0')
})

test('the title of a card is at its top, and its code opens under it, in the same frame', async ({ page }) => {
  for (const [path, card, title, code, example] of [
    ['table/gallery/', 'figure.example[data-label="Default"]', '.example__label', '.example__code', '.example__canvas'],
    ['form/', '.usage', '.usage__title', '.usage__code', '.usage__canvas'],
  ]) {
    await page.goto(`./components/${path}`)
    const frame = page.locator(card!).first()
    await frame.getByRole('button', { name: 'Show code' }).click()
    const top = (selector: string) => frame.locator(selector).evaluate((node) => node.getBoundingClientRect().top)
    const order = [await top(title!), await top(code!), await top(example!)]
    expect(order).toEqual([...order].sort((a, b) => a - b))
    await expect(frame).toHaveCSS('border-top-width', '1px')
  }
})

test('an API page shows whole code names, inside their column, at any width', async ({ page }) => {
  await page.goto('./components/table/api/')
  for (const width of [390, 720, 1000, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    const cut = await page.locator('.api__table, .api__variables').evaluateAll((tables) =>
      tables.flatMap((table) => {
        const edge = table.getBoundingClientRect().right
        return [...table.querySelectorAll('code')].filter((code) => code.getBoundingClientRect().right > edge + 1).map((code) => code.textContent)
      }),
    )
    expect(cut, `${width}px`).toEqual([])
  }
})

test('the API filter finds an entry by name or text, shows names first, and puts everything back', async ({ page }) => {
  await page.goto('./components/table/api/')
  const field = page.getByRole('searchbox', { name: 'Filter this API' })
  await expect(field).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Sections', exact: true })
  const attributes = nav.getByRole('link', { name: /^Attributes/ }).first()
  const all = (await attributes.textContent())!.replace(/\s+/g, ' ').trim()
  const group = page.locator('.api__group', { hasText: 'header-cell' }).first()
  await expect(group).not.toHaveAttribute('expanded')

  await page.keyboard.press('/')
  await page.keyboard.type('sort')
  await expect(page.locator('#api-attributes-sort')).toBeVisible()
  await expect(page.locator('#api-attributes-stripe')).toBeHidden()
  await expect(attributes).not.toHaveText(all)
  // A section without a match is no longer a link: using it would lose the filter.
  await expect(nav.locator('[data-api-nav="api-properties"]')).not.toHaveAttribute('href')
  await expect(page.locator('.api-filter__count')).toHaveText(/^\d+ of \d+$/)
  await expect(page).toHaveURL(/\?q=sort$/)
  // `row-key` only speaks of sorting.
  const names = await page.locator('.api__section').first().locator('[data-api-entry]:not([hidden]) [data-api-name]').allInnerTexts()
  expect(names.indexOf('row-key')).toBeGreaterThan(names.indexOf('sort-cycle'))

  await field.fill('header-cell hover')
  await expect(nav.getByText('c2-table-column', { exact: true })).not.toHaveAttribute('href')
  await expect(group).toHaveAttribute('expanded')
  await field.fill('nothing like this')
  await expect(page.getByText('Nothing in this API matches “nothing like this”.')).toBeVisible()
  await field.press('Escape')
  await expect(attributes).toHaveText(all)
  await expect(group).not.toHaveAttribute('expanded')
  await expect(page).not.toHaveURL(/q=/)

  // What is picked among the matches stays in view without the filter.
  const picked = page.locator('#api-css-c2-table__header-cell__hover--background')
  await field.fill('header-cell')
  await picked.locator('a').click()
  await field.press('Escape')
  await expect(page.locator('#api-attributes-sort')).toBeVisible()
  await expect(picked).toBeInViewport()

  // The link of a colleague.
  await page.goto('./components/table/api/?q=toCSV')
  await expect(field).toHaveValue('toCSV')
  await expect(page.locator('#api-methods-toCSV')).toBeVisible()
  await expect(page.locator('#api-attributes-sort')).toBeHidden()
})

test('a link to an API entry opens its group, and typing a slash in a field stays there', async ({ page }) => {
  await page.goto('./components/table/api/#api-css-c2-table__header-cell__hover--background')
  await expect(page.locator('#api-css-c2-table__header-cell__hover--background')).toBeInViewport()
  const filter = page.getByRole('searchbox', { name: 'Filter components' })
  await filter.focus()
  await page.keyboard.type('a/b')
  await expect(filter).toHaveValue('a/b')
})

test('a link to an API entry works when the groups load late', async ({ page }) => {
  await page.route(/\/_astro\/.*details.*\.js/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.continue()
  })
  await page.goto('./components/table/api/#api-css-c2-table__header-cell__hover--background')
  await expect.poll(() => page.evaluate(() => !!customElements.get('c2-details'))).toBe(true)
  await expect(page.locator('#api-css-c2-table__header-cell__hover--background')).toBeInViewport()
})

test('an API page lists what a script can use, and the values behind a type', async ({ page }) => {
  await page.goto('./components/table/api/')
  await expect(page.locator('#api-methods-toCSV')).toContainText('=> Promise<string>')
  await expect(page.locator('#api-properties-dataSource')).toBeVisible()
  await expect(page.locator('#api-attributes-selection .api__type')).toHaveText("'none' | 'single' | 'multiple'")
  // The variables of a part come before those of its states, whatever the order of the manifest.
  await page.goto('./components/scheduler/api/')
  const rows = page.locator('.api__group', { has: page.locator('#api-css-c2-scheduler__event--color') }).locator('.api__state, .api__variable')
  await expect(rows.first()).toHaveId(/^api-css-c2-scheduler__event--/)
})

test('the API filter keeps its results in sight, gives way to a linked entry, and the list marks the section picked', async ({ page }) => {
  await page.goto('./components/table/api/')
  await expect(page.getByRole('searchbox', { name: 'Filter this API' })).toBeVisible()
  // From the middle of the page: the bar stays where it is, and the results start under it.
  await page.evaluate(() => window.scrollTo(0, 3000))
  await expect(page.locator('.api-filter')).toHaveClass(/is-stuck/)
  await page.keyboard.press('/')
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  expect(await page.evaluate(() => window.scrollY)).toBe(3000)
  await page.keyboard.type('sort')
  const box = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((node) => Math.round(node.getBoundingClientRect().top))
  await expect.poll(() => box('.api-filter')).toBe(56)
  expect(await box('.api-element h2')).toBeGreaterThan(100)
  expect(await box('.api-element h2')).toBeLessThan(200)

  // The list follows the page while the field keeps the focus.
  await page.locator('#api-methods').evaluate((title) => window.scrollBy(0, title.getBoundingClientRect().top - 130))
  await expect(page.locator('[data-api-nav="api-methods"]')).toHaveAttribute('aria-current', 'true')

  // An address with both, as copied by hand: the entry wins.
  await page.goto('./components/table/api/?q=sort-cycle#api-css-c2-table__header-cell__hover--background')
  await expect(page.locator('#api-css-c2-table__header-cell__hover--background')).toBeInViewport()
  await expect(page.getByRole('searchbox', { name: 'Filter this API' })).toHaveValue('')
  await expect(page).toHaveURL(/api\/#api-css-c2-table__header-cell__hover--background$/)

  // One the filter keeps stays among its matches, in a group the filter opened.
  await page.goto('./components/table/api/?q=header-cell#api-css-c2-table__header-cell__hover--background')
  await expect(page.locator('#api-css-c2-table__header-cell__hover--background')).toBeInViewport()
  await expect(page.getByRole('searchbox', { name: 'Filter this API' })).toHaveValue('header-cell')

  // A short section, whose neighbour is in sight too, and the last ones, which cannot reach the top.
  await page.goto('./components/attachment/api/')
  const nav = page.getByRole('navigation', { name: 'Sections', exact: true })
  for (const link of await nav.locator('[data-api-nav]').all()) {
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'true')
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await expect(nav.locator('[aria-current]')).toHaveCount(1)
    await expect(link).toHaveAttribute('aria-current', 'true')
  }
})

test('a description is written once, on every page and in the studio', async ({ page, request }) => {
  await page.goto('./components/bar-chart/api/')
  await expect(page.locator('#api-c2-chart-series-attributes-field')).toContainText('stats.cpu')
  expect((await page.locator('.api').allInnerTexts()).join()).not.toContain('<code class')
  expect(await (await request.get('./studio-manifests/c2-table.json')).text()).not.toContain('<code class')
})

test('a bar stuck under the header takes the focus without moving the page', async ({ page }) => {
  for (const [path, bar] of [
    ['button/gallery/', '.section-nav a'],
    ['table/api/', '.api-filter c2-text-field'],
  ]) {
    await page.goto(`./components/${path}`)
    await expect(page.locator(bar!).first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => window.scrollTo(0, 2000))
    await page.evaluate(() => new Promise((done) => setTimeout(done, 300)))
    const place = await page.evaluate(() => window.scrollY)
    await page.locator(bar!).first().focus()
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    expect(await page.evaluate(() => window.scrollY)).toBe(place)
  }
  // With the keyboard too, a section link brings its title under the bar.
  await page.goto('./components/button/gallery/')
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Sizes' }).press('Enter')
  await expect.poll(() => page.locator('#sizes').evaluate((title) => Math.round(title.getBoundingClientRect().top))).toBe(125)
})

test('code that scrolls sideways opts out of the text enlargement of iOS', async ({ page }) => {
  await page.goto('./components/chart/')
  await optsOutOfTextEnlargement(page.locator('.example-code pre code').last())
})

test('on a phone the navigation opens on the page the reader is on', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('./components/shortcut/')
  const nav = page.getByRole('navigation', { name: 'Components', exact: true })
  const current = nav.getByRole('link', { name: 'Shortcut', exact: true })
  const open = () => page.getByRole('button', { name: 'Browse this section' }).click()
  const offCenter = () => current.evaluate((link) => Math.abs(link.getBoundingClientRect().top + link.clientHeight / 2 - innerHeight / 2))
  const upgraded = () => page.evaluate(() => !!customElements.get('c2-tree'))

  // The plain links first, then the tree that replaces them.
  let load = () => {}
  const held = new Promise<void>((resolve) => (load = resolve))
  await page.route(/\/_astro\/tree\..*\.js/, async (route) => {
    await held
    await route.continue()
  })
  await open()
  await expect.poll(offCenter).toBeLessThan(5)
  expect(await upgraded()).toBe(false)
  load()
  await expect.poll(upgraded).toBe(true)
  await expect(nav.getByRole('link', { name: 'Accordion', exact: true })).toBeHidden()
  await expect.poll(offCenter).toBeLessThan(5)

  // Again after the reader went elsewhere in the list.
  await nav.getByRole('link', { name: 'All components' }).scrollIntoViewIfNeeded()
  await expect(current).not.toBeInViewport()
  await nav.getByRole('button', { name: 'Close navigation' }).click()
  await expect(nav).toBeHidden()
  await open()
  await expect.poll(offCenter).toBeLessThan(5)

  // With the keyboard, the focus is on that page too, not on a link out of sight.
  await page.keyboard.press('Escape')
  await expect(nav).toBeHidden()
  await page.getByRole('button', { name: 'Browse this section' }).press('Enter')
  await expect(current).toBeFocused()
  await expect.poll(offCenter).toBeLessThan(5)
  await expect(
    nav
      .locator('c2-tree-item', { has: page.locator('> a[aria-current="page"]') })
      .locator('[part~="row"]')
      .first(),
  ).toHaveCSS('outline-style', 'solid')
})

test('Enter in the navigation of a phone follows a link, from the link and from its row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  for (const keys of [[], ['ArrowDown', 'ArrowUp']]) {
    await page.goto('./components/shortcut/gallery/')
    await page.getByRole('button', { name: 'Browse this section' }).press('Enter')
    const nav = page.getByRole('navigation', { name: 'Components', exact: true })
    await expect(nav.getByRole('link', { name: 'Accordion', exact: true })).toBeHidden()
    await expect(nav.getByRole('link', { name: 'Shortcut', exact: true })).toBeFocused()
    for (const key of keys) await page.keyboard.press(key)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/components\/shortcut\/$/)
  }
})

for (const means of ['the Tab key', 'a screen reader, which presses no key']) {
  test(`the navigation of a phone leaves the focus where ${means} put it before the tree loads`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 })
    await page.goto('./components/shortcut/')
    let load = () => {}
    const held = new Promise<void>((resolve) => (load = resolve))
    await page.route(/\/_astro\/tree\..*\.js/, async (route) => {
      await held
      await route.continue()
    })
    await page.getByRole('button', { name: 'Browse this section' }).click()
    const first = page.getByRole('navigation', { name: 'Components', exact: true }).getByRole('searchbox', { name: 'Filter components' })
    await expect(first).toBeVisible()
    // After the frame in which the drawer opens.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    if (means === 'the Tab key') await page.keyboard.press('Tab')
    else await first.evaluate((field) => field.focus())
    await expect(first).toBeFocused()
    load()
    await expect.poll(() => page.evaluate(() => !!customElements.get('c2-tree'))).toBe(true)
    await expect(page.getByRole('link', { name: 'Accordion', exact: true })).toBeHidden()
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await expect(first).toBeFocused()
  })
}
